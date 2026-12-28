// Skylog V2.0 — Opción B: recepción de logs DJI auto-subidos desde el teléfono del
// operador (la app BitaFly lee Android/data/dji.go.v5/files/FlightRecord y sube los
// .txt). Este endpoint NO crea el vuelo: guarda el .txt crudo en R2, lo parsea, lo
// CRUZA con la misión programada (serial de aeronave + día + coords de despegue
// dentro de la zona) y lo deja como PENDIENTE pre-cruzado en `dji_sync_imports`.
// El operador confirma luego en Bitácora (ajusta condición visual) y recién ahí se
// crea el vuelo con el chequeo §100.540 (F5) — igual que la importación manual.
//
// Idempotencia doble: (organización, sha256 del archivo) único aquí; y al confirmar,
// /api/flights rechaza el duplicado por (org, piloto, despegue). Re-subir el mismo
// archivo devuelve el pendiente existente sin duplicar.
//
// Seguridad: el .txt va a R2 (bucket privado 'documents'); la fila la escribe la API
// con service role. La lectura de pendientes la filtra la RLS de `dji_sync_imports`.
import { createClientSSR, createAdminClient } from '@/lib/supabaseServer';
import { getAuthUser } from '@/lib/v2/authUser';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { parseDjiTxtBuffer, errorText } from '@/lib/djiParser';
import { storagePut } from '@/lib/storage';
import { checkRateLimit } from '@/lib/rateLimiter';
import { checkDjiImportBatch, DJI_IMPORT_LIMITS, dayKey, validateZoneGeo, outsideByMeters } from '@skylog/domain';
import crypto from 'crypto';

// Cada log se descifra (WASM) y, si es reciente, pide sus llaves a DJI: puede tardar varios segundos.
export const maxDuration = 60;

const BUCKET = 'documents';
// El despegue real puede quedar a unos metros del borde de la zona planeada (error GPS,
// punto de despegue junto al área). Se acepta el cruce si el despegue está dentro o a lo
// sumo este margen fuera del borde de la zona de la misión.
const MATCH_MARGIN_M = 500;

// Vuelos que cruzan medianoche: si el aterrizaje es "menor" que el despegue, aterrizó al día siguiente.
function combineDateTime(fecha, hora) {
  return `${fecha}T${hora}:00`;
}

// Cruce con "lo programado": misiones programadas de ESA aeronave, ese día, cuyo despegue
// cae dentro (o casi) de la zona planeada. Devuelve el id de la mejor o null.
async function matchMission(admin, { organizationId, aircraftId, takeoffDayKey, lat, lng }) {
  if (!aircraftId) return null;
  const { data: missions, error } = await admin
    .from('missions')
    .select('id, scheduled_at, zone_geo')
    .eq('organization_id', organizationId)
    .eq('aircraft_id', aircraftId)
    .eq('status', 'programada');
  if (error) return null;
  const sameDay = (missions || []).filter((m) => dayKey(m.scheduled_at) === takeoffDayKey);
  if (sameDay.length === 0) return null;

  // Preferir las que tienen geometría y cuyo despegue cae cerca de la zona.
  if (lat != null && lng != null) {
    let best = null;
    for (const m of sameDay) {
      const zone = validateZoneGeo(m.zone_geo);
      if (!zone) continue;
      const outside = outsideByMeters({ lat, lng }, zone); // negativo = dentro
      if (outside <= MATCH_MARGIN_M && (best === null || outside < best.outside)) {
        best = { id: m.id, outside };
      }
    }
    if (best) return best.id;
  }

  // Sin geometría verificable: solo se acepta si hay UNA sola misión de esa aeronave ese
  // día (no hay ambigüedad). Si hay varias sin poder verificar coords, se deja sin cruzar
  // para que el operador elija al confirmar.
  return sameDay.length === 1 ? sameDay[0].id : null;
}

// GET ?organizationId=&status=pendiente — lista de logs subidos para la pantalla de revisión.
// La RLS de `dji_sync_imports` filtra la visibilidad (el operador que subió + los gestores de la org).
export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });
  const { error: resolveError, personId, organizationIds } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError || !personId) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  if (!organizationId || !organizationIds.includes(organizationId)) {
    return Response.json({ error: 'organizationId requerido y con membresía activa' }, { status: 400 });
  }
  const status = searchParams.get('status') || 'pendiente';
  if (!['pendiente', 'confirmado', 'descartado'].includes(status)) {
    return Response.json({ error: 'status inválido' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('dji_sync_imports')
    .select('id, file_name, takeoff_at, landing_at, total_time, aircraft_serial, aircraft_model, match_status, status, uploaded_by, created_at, mission:mission_id(name, zone, scheduled_at)')
    .eq('organization_id', organizationId)
    .eq('status', status)
    .order('takeoff_at', { ascending: false })
    .limit(100);
  if (error) return Response.json({ error: 'Error consultando los logs pendientes' }, { status: 500 });

  // `currentPersonId` deja que la pantalla sepa cuáles puede confirmar (solo el piloto que los subió).
  return Response.json({ imports: data || [], currentPersonId: personId });
}

export async function POST(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { error: resolveError, personId, organizationIds } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene un registro de Persona vinculado todavía' }, { status: 404 });

  // Tope por encabezado antes de leer el cuerpo (ver djiImportLimits.js), y de nuevo con los tamaños reales.
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > DJI_IMPORT_LIMITS.maxBytesPerRequest + 1024 * 1024) {
    return Response.json({ error: 'Los archivos juntos pesan demasiado. Sube menos logs por vez.' }, { status: 413 });
  }

  const form = await request.formData();
  const organizationId = form.get('organizationId');
  if (!organizationId || !organizationIds.includes(organizationId)) {
    return Response.json({ error: 'organizationId requerido y con membresía activa' }, { status: 400 });
  }
  const files = form.getAll('files').filter((f) => f && typeof f !== 'string');
  if (files.length === 0) return Response.json({ error: 'No se recibió ningún archivo' }, { status: 400 });
  const batch = checkDjiImportBatch(files.map((f) => f.size));
  if (!batch.ok) return Response.json({ error: batch.error }, { status: batch.status });

  // Ritmo por persona (en memoria, por instancia): cada log gasta una llamada a DJI con la llave compartida.
  for (let i = 0; i < files.length; i++) {
    if (!(await checkRateLimit(`dji-sync:${personId}`, { limit: DJI_IMPORT_LIMITS.filesPerWindow, windowMs: DJI_IMPORT_LIMITS.windowMs })).allowed) {
      return Response.json({ error: 'Subiste muchos logs en poco tiempo. Espera unos minutos e inténtalo de nuevo.' }, { status: 429 });
    }
  }

  const admin = createAdminClient();

  // Flota de la organización, para cruzar el serial del dron del log.
  const normSerial = (s) => (typeof s === 'string' ? s.trim().toUpperCase() : '');
  const { data: fleet } = await admin
    .from('aircraft')
    .select('id, serial_number, model:model_id(brand, model)')
    .eq('organization_id', organizationId);
  const fleetBySerial = new Map((fleet || []).filter((a) => a.serial_number).map((a) => [normSerial(a.serial_number), a]));

  const results = [];
  for (const file of files) {
    try {
      const buf = Buffer.from(await file.arrayBuffer());
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

      // Idempotencia: si ya se subió este archivo a esta organización, se devuelve tal cual (no duplica).
      const { data: existing } = await admin
        .from('dji_sync_imports')
        .select('id, status, match_status, mission_id, takeoff_at')
        .eq('organization_id', organizationId)
        .eq('file_sha256', sha256)
        .maybeSingle();
      if (existing) {
        results.push({ fileName: file.name, id: existing.id, status: existing.status, matchStatus: existing.match_status, duplicate: true });
        continue;
      }

      const parsed = await parseDjiTxtBuffer(buf);
      if (!parsed.fecha || !parsed.hora_despegue) {
        results.push({ fileName: file.name, error: 'No se pudo leer la fecha/hora de despegue del log' });
        continue;
      }

      const takeoffAt = combineDateTime(parsed.fecha, parsed.hora_despegue);
      let landingFecha = parsed.fecha;
      if (parsed.hora_aterrizaje && parsed.hora_aterrizaje < parsed.hora_despegue) {
        const d = new Date(`${parsed.fecha}T00:00:00`);
        d.setDate(d.getDate() + 1);
        landingFecha = d.toISOString().slice(0, 10);
      }
      const landingAt = parsed.hora_aterrizaje ? combineDateTime(landingFecha, parsed.hora_aterrizaje) : null;
      const totalTime = parsed._meta?.duracion_s ? Number((parsed._meta.duracion_s / 3600).toFixed(2)) : null;

      const aircraftSerial = parsed._meta?.serial_aeronave_full || parsed.serial_aeronave || null;
      const matchedAircraft = aircraftSerial ? fleetBySerial.get(normSerial(aircraftSerial)) || null : null;
      const lat = parsed._meta?.lat_inicio ?? null;
      const lng = parsed._meta?.lng_inicio ?? null;

      // Cruce con misión programada (serial + día + coords).
      let missionId = null;
      if (matchedAircraft) {
        missionId = await matchMission(admin, {
          organizationId,
          aircraftId: matchedAircraft.id,
          takeoffDayKey: parsed.fecha, // día de despegue en Colombia (ya viene en fecha calendario)
          lat,
          lng,
        });
      }

      const matchStatus = !aircraftSerial
        ? 'sin_serial'
        : !matchedAircraft
          ? 'fuera_de_flota'
          : missionId
            ? 'matched'
            : 'sin_mision';

      // Guardar el .txt crudo en R2 (para re-parsear al confirmar).
      const storageKey = `dji-sync/${organizationId}/${sha256}.txt`;
      const { error: putError } = await storagePut({ bucket: BUCKET, key: storageKey, body: buf, contentType: 'text/plain' });
      if (putError) {
        results.push({ fileName: file.name, error: 'No se pudo guardar el archivo. Intenta de nuevo.' });
        continue;
      }

      const { data: inserted, error: insertError } = await admin
        .from('dji_sync_imports')
        .insert({
          organization_id: organizationId,
          uploaded_by: personId,
          file_sha256: sha256,
          storage_key: storageKey,
          file_name: file.name,
          takeoff_at: takeoffAt,
          landing_at: landingAt,
          total_time: totalTime,
          aircraft_serial: aircraftSerial,
          aircraft_id: matchedAircraft?.id || null,
          aircraft_model: parsed._meta?.modelo_aeronave || null,
          battery_serial: parsed._meta?.serial_bateria || null,
          battery_cycles: parsed._meta?.ciclos_bateria ?? null,
          takeoff_lat: lat,
          takeoff_lng: lng,
          mission_id: missionId,
          match_status: matchStatus,
          status: 'pendiente',
        })
        .select('id')
        .single();
      if (insertError) {
        // Carrera: otro request subió el mismo archivo a la vez → ya existe, no es error para el cliente.
        if (insertError.code === '23505') {
          results.push({ fileName: file.name, duplicate: true, matchStatus });
          continue;
        }
        console.error('[dji-sync] no se pudo registrar el pendiente:', { error: insertError.message });
        results.push({ fileName: file.name, error: 'No se pudo registrar el log subido.' });
        continue;
      }

      results.push({
        fileName: file.name,
        id: inserted.id,
        status: 'pendiente',
        matchStatus,
        matched: matchStatus === 'matched',
        takeoffAt,
        aircraftModel: parsed._meta?.modelo_aeronave || null,
      });
    } catch (e) {
      console.error('[dji-sync] no se pudo procesar un log:', { bytes: file.size, error: e?.message, detail: e?.detail || errorText(e) });
      results.push({ fileName: file.name, error: (e instanceof Error && e.message) || 'No se pudo leer este log' });
    }
  }

  return Response.json({ results });
}
