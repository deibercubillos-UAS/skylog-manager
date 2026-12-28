// Skylog V2.0 — Opción B: confirmar un log DJI pendiente y crear el vuelo.
// Re-parsea el .txt crudo guardado en R2, regenera el token de importación firmado y
// crea el vuelo REUSANDO /api/flights tal cual (petición interna autenticada con la
// misma sesión) — así todo el motor regulatorio (límites §100.540, salida de zona,
// automatización de baterías, dedup por piloto+despegue) corre sin duplicarse. Después
// enlaza la misión cruzada (el POST /api/flights no setea mission_id) y marca el
// pendiente como confirmado.
//
// Solo el operador que subió el log (el piloto que voló) puede confirmarlo: el vuelo se
// atribuye a quien confirma, igual que la importación manual.
import { createClientSSR, createAdminClient } from '@/lib/supabaseServer';
import { getAuthUser } from '@/lib/v2/authUser';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { parseDjiTxtBuffer, errorText } from '@/lib/djiParser';
import { storageDownload } from '@/lib/storage';
import { signFlightImport } from '@/lib/v2/flightImportToken';
import { buildTelemetryTrack } from '@skylog/domain';

export const maxDuration = 60;
const BUCKET = 'documents';

function combineDateTime(fecha, hora) {
  return `${fecha}T${hora}:00`;
}

export async function POST(request, { params }) {
  const { id } = await params;
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { error: resolveError, personId, organizationIds } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError || !personId) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });

  const body = await request.json().catch(() => ({}));
  const { visualCondition, missionType, flightRules } = body;

  const admin = createAdminClient();
  const { data: pend, error: pendErr } = await admin
    .from('dji_sync_imports')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (pendErr) return Response.json({ error: 'Error consultando el log pendiente' }, { status: 500 });
  if (!pend) return Response.json({ error: 'Log pendiente no encontrado' }, { status: 404 });
  if (!organizationIds.includes(pend.organization_id)) {
    return Response.json({ error: 'Sin membresía activa en esa organización' }, { status: 403 });
  }
  if (pend.status !== 'pendiente') {
    return Response.json({ error: 'Este log ya fue procesado' }, { status: 409 });
  }
  // El vuelo queda a nombre de quien confirma: solo el piloto que subió el log lo confirma.
  if (pend.uploaded_by !== personId) {
    return Response.json({ error: 'Solo el piloto que subió este log puede confirmarlo' }, { status: 403 });
  }

  // Re-parsear el .txt crudo desde R2 (no se confía en el resumen guardado para crear el vuelo).
  const { data: buf, error: dlErr } = await storageDownload({ bucket: BUCKET, key: pend.storage_key });
  if (dlErr || !buf) return Response.json({ error: 'No se pudo recuperar el archivo del log' }, { status: 500 });

  let parsed;
  try {
    parsed = await parseDjiTxtBuffer(buf);
  } catch (e) {
    return Response.json({ error: errorText(e) || 'No se pudo leer el log' }, { status: 422 });
  }
  if (!parsed.fecha || !parsed.hora_despegue) {
    return Response.json({ error: 'El log no tiene fecha/hora de despegue' }, { status: 422 });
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
  if (!landingAt || !totalTime) {
    return Response.json({ error: 'Log incompleto: falta hora de aterrizaje o duración' }, { status: 422 });
  }

  const aircraftSerial = parsed._meta?.serial_aeronave_full || parsed.serial_aeronave || null;
  const batterySerial = parsed._meta?.serial_bateria || null;
  const batteryCycles = parsed._meta?.ciclos_bateria ?? null;
  const replayTrack = buildTelemetryTrack(parsed._frames);

  const importToken = signFlightImport({ personId, takeoffAt, landingAt, totalTime, batterySerial, batteryCycles, aircraftSerial });

  // Crear el vuelo reusando /api/flights (petición interna con la misma sesión): así corre
  // todo el chequeo §100.540, la verificación de propiedad por serial, salida de zona y baterías.
  const flightsUrl = new URL('/api/flights', request.url);
  const flightRes = await fetch(flightsUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: request.headers.get('cookie') || '' },
    body: JSON.stringify({
      organizationId: pend.organization_id,
      takeoffAt,
      landingAt,
      totalTime,
      visualCondition,
      missionType,
      flightRules,
      aircraftSerial,
      batterySerial,
      batteryCycles,
      replayTrack,
      importToken,
    }),
  });
  const payload = await flightRes.json().catch(() => ({}));
  if (!flightRes.ok) {
    return Response.json({ error: payload.error || 'No se pudo registrar el vuelo' }, { status: flightRes.status });
  }

  const flightId = payload.flight?.id || null;
  // Enlazar la misión cruzada (el POST /api/flights no toca mission_id).
  if (flightId && pend.mission_id) {
    const { error: linkErr } = await admin.from('flights').update({ mission_id: pend.mission_id }).eq('id', flightId);
    if (linkErr) console.error('[dji-sync] no se pudo enlazar la misión al vuelo:', linkErr.message);
  }
  await admin
    .from('dji_sync_imports')
    .update({ status: 'confirmado', flight_id: flightId, updated_at: new Date().toISOString() })
    .eq('id', id);

  return Response.json({ ok: true, flight: payload.flight, dutyWarnings: payload.dutyWarnings || [] });
}
