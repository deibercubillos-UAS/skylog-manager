// Skylog V2.0 — entidad Operación (forma mínima). Registro de un vuelo real —
// el insumo que F5 necesita para evaluar §100.540(c)(1)/(d)(1). No es el
// libro de vuelo completo (eso es Programación/Despacho, fuera de alcance de
// F5) — solo lo mínimo para que el motor de cumplimiento tenga datos reales.
//
// Registra vuelos que YA ocurrieron (carga manual o log DJI importado). Si el vuelo lleva al
// piloto a exceder el límite mensual (90h) o diario (6-8h según línea de vista) de §100.540,
// se REGISTRA IGUAL y se devuelve `dutyWarnings`: rechazarlo dejaría el libro de vuelo sin un
// vuelo real, que es peor evidencia que un vuelo con la advertencia visible. Es la misma regla que
// el cierre de vuelo del Despacho (packages/domain/flightLimits.js). Lo que SÍ bloquea es iniciar
// servicio o despachar cuando el piloto ya está en el límite (lib/v2/serviceGates.js).
import { createClientSSR, createAdminClient } from '@/lib/supabaseServer';
import { resolveCurrentPerson, getRecentFlights } from '@/lib/v2/duty';
import { evaluateFlightLimits, fetchAllPages, FLIGHT_PILOT_ROLES, validateReplayPayload, validateZoneGeo, evaluateZoneExcursion, normalizeReplay } from '@skylog/domain';
import { membershipsCanView, membershipsCanEdit } from '@/lib/v2/permissions';
import { createNotifications } from '@/lib/v2/notify';
import { verifyFlightImport } from '@/lib/v2/flightImportToken';
import { getAuthUser } from '@/lib/v2/authUser';
import { asBogotaInstant } from '@/lib/v2/dispatchContext';
import { dbError } from '@/lib/v2/apiErrors';
import { isPlatformSuperadmin } from '@/lib/v2/platformAdmin';
import { orgAllowsOutsideFleet } from '@/lib/v2/fleetPolicy';

const VISUAL_CONDITIONS = ['VLOS', 'EVLOS', 'BVLOS'];
const PAGE_SIZE = 200;

// GET — listado real para Bitácora (Operación), por organización (no solo
// del piloto autenticado): el Gerente General necesita ver el nombre del
// piloto asignado a cada vuelo de su organización, no únicamente los suyos.
// La visibilidad real la sigue decidiendo la RLS de `flights`
// (flights_select: el propio piloto ve los suyos, un gestor ve todos los de
// su org) — aquí solo se pide por `organization_id` y se deja que Postgres
// filtre filas; nunca se asume el rol en el cliente.
export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { error: resolveError, personId, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ flights: [] });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  const orgIds = (memberships || []).map((m) => m.organization_id);
  if (!organizationId || !orgIds.includes(organizationId)) {
    return Response.json({ error: 'organizationId requerido y con membresía activa' }, { status: 400 });
  }

  // Pilotos que pueden figurar en un vuelo (miembros activos con rol que vuela): para cambiar el piloto al editar (D6).
  if (searchParams.get('pilots') === '1') {
    if (!membershipsCanEdit(memberships, organizationId, 'D6')) return Response.json({ error: 'Tu rol no puede cambiar el piloto de un vuelo' }, { status: 403 });
    const { data: members, error: membersError } = await supabase
      .from('memberships')
      .select('person_id, role, people(full_name)')
      .eq('organization_id', organizationId)
      .eq('status', 'activa')
      .in('role', FLIGHT_PILOT_ROLES);
    if (membersError) return Response.json({ error: 'Error consultando los pilotos' }, { status: 500 });
    return Response.json({ pilots: (members || []).map((m) => ({ id: m.person_id, name: m.people?.full_name || '—', role: m.role })).sort((a, b) => a.name.localeCompare(b.name, 'es')) });
  }

  // Vuelos anulados (solo quien puede editar/anular, D6): la RLS los oculta para todos, así que los lee el servidor.
  if (searchParams.get('voided') === '1') {
    if (!membershipsCanEdit(memberships, organizationId, 'D6')) return Response.json({ error: 'Tu rol no puede ver los vuelos anulados' }, { status: 403 });
    const { data: voided, error: voidedError } = await createAdminClient()
      .from('flights')
      .select('id, takeoff_at, landing_at, total_time, mission_type, voided_at, void_reason, pilot:pilot_person_id(full_name), voider:voided_by(full_name)')
      .eq('organization_id', organizationId)
      .not('voided_at', 'is', null)
      .order('voided_at', { ascending: false })
      .limit(100);
    if (voidedError) return Response.json({ error: 'Error consultando vuelos anulados' }, { status: 500 });
    return Response.json({ voided: voided || [] });
  }

  // Se piden las columnas una por una, SIN `replay_track`: es la traza completa (hasta 400 puntos por vuelo) y
  // traerla para descartarla multiplicaba el peso de la consulta por 200 filas. Solo se pregunta cuáles la tienen.
  const offset = Math.max(0, parseInt(searchParams.get('offset') || '0', 10) || 0);
  const { data: flights, error } = await supabase
    .from('flights')
    .select('id, organization_id, pilot_person_id, aircraft_id, mission_id, takeoff_at, landing_at, total_time, visual_condition, mission_type, flight_order, weather_observation_id, replay_path, created_at, location, notes, external_ref, alerts, source, flight_rules, zone_report_status, pilot:pilot_person_id(full_name), aircraft:aircraft_id(serial_number, model:model_id(brand, model)), weather:weather_observation_id(observed_at, payload)')
    .eq('organization_id', organizationId)
    .order('takeoff_at', { ascending: false })
    .order('id')
    .range(offset, offset + PAGE_SIZE - 1);
  if (error) return Response.json({ error: 'Error consultando vuelos' }, { status: 500 });

  const ids = flights.map((f) => f.id);
  // Solo se pregunta por los ids de ESTA página qué vuelos tienen replay (la traza completa pesa; no se trae).
  const { data: replayRows } = ids.length ? await supabase.from('flights').select('id').in('id', ids).not('replay_track', 'is', null) : { data: [] };
  const replayIds = new Set((replayRows || []).map((r) => r.id));
  const slimFlights = flights.map((f) => ({ ...f, has_replay: replayIds.has(f.id) }));

  // Totales de TODA la organización (no solo de la página cargada): las tarjetas de la Bitácora los muestran. Solo en la primera página.
  let totals = null;
  if (offset === 0) {
    const all = await fetchAllPages((a, b) => supabase.from('flights').select('takeoff_at, total_time').eq('organization_id', organizationId).order('takeoff_at', { ascending: false }).order('id').range(a, b));
    if (!all.error) {
      const monthKey = new Date().toISOString().slice(0, 7);
      totals = {
        count: all.rows.length,
        hours: all.rows.reduce((sum, f) => sum + Number(f.total_time || 0), 0),
        monthHours: all.rows.filter((f) => String(f.takeoff_at).slice(0, 7) === monthKey).reduce((sum, f) => sum + Number(f.total_time || 0), 0),
        truncated: all.truncated,
      };
    }
  }

  return Response.json({ flights: slimFlights, hasMore: flights.length === PAGE_SIZE, totals, isManager: membershipsCanView(memberships, organizationId, 'D1') });
}

export async function POST(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { organizationId, takeoffAt, landingAt, totalTime, visualCondition, missionType, flightOrder, aircraftId, aircraftSerial, batterySerial, batteryCycles, replayTrack, zoneGeo, location, notes, externalRef, flightRules, alerts, importToken } = body;

  if (!organizationId || !takeoffAt || !landingAt || !totalTime) {
    return Response.json({ error: 'organizationId, takeoffAt, landingAt y totalTime son requeridos' }, { status: 400 });
  }
  if (visualCondition && !VISUAL_CONDITIONS.includes(visualCondition)) {
    return Response.json({ error: 'visualCondition debe ser uno de: ' + VISUAL_CONDITIONS.join(', ') }, { status: 400 });
  }
  const FLIGHT_RULES = ['VMC', 'IMC', 'NIGHT'];
  if (flightRules && !FLIGHT_RULES.includes(flightRules)) {
    return Response.json({ error: 'flightRules debe ser uno de: ' + FLIGHT_RULES.join(', ') }, { status: 400 });
  }
  const takeoffDate = new Date(takeoffAt);
  if (new Date(landingAt) <= takeoffDate) {
    return Response.json({ error: 'landingAt debe ser posterior a takeoffAt' }, { status: 400 });
  }
  // La duración se suma a las horas de la aeronave y a los límites de §100.540: no puede pasar del tiempo entre
  // despegue y aterrizaje (6 min de margen por redondeo del log). Antes se aceptaba cualquier valor positivo.
  const windowHours = (new Date(landingAt) - takeoffDate) / 3600000;
  if (!(Number(totalTime) > 0) || Number(totalTime) > windowHours + 0.1) {
    return Response.json({ error: 'La duración del vuelo no puede ser mayor que el tiempo entre despegue y aterrizaje' }, { status: 400 });
  }

  const { error: resolveError, personId, organizationIds, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene un registro de Persona vinculado todavía' }, { status: 404 });
  if (!organizationIds.includes(organizationId)) {
    return Response.json({ error: 'Sin membresía activa en esa organización' }, { status: 403 });
  }
  // D4/D5: «importado» solo si los datos vienen firmados por /api/flights/import-dji para esta persona (no basta mandar
  // una serie de batería); todo lo demás es carga manual, que el Piloto no tiene (auditoría 2026-10-16).
  const imported = verifyFlightImport(importToken, { personId, takeoffAt, landingAt, totalTime, batterySerial, batteryCycles, aircraftSerial });
  if (!membershipsCanEdit(memberships, organizationId, imported ? 'D4' : 'D5')) {
    return Response.json({ error: imported ? 'Tu rol no puede importar vuelos' : 'Tu rol no puede registrar un vuelo a mano; importa el registro del control' }, { status: 403 });
  }

  // Cruce por serial — solo se importan vuelos de la flota de ESTA organización. El serial del dron va
  // firmado en el token (no se confía en el cliente). Si el log trae serial y NO está en la flota, se
  // bloquea: no es un vuelo de la empresa. El hardware manda: se asigna la aeronave cuyo serial coincide
  // (no la que el cliente haya elegido). Si el log no trae serial (algunos modelos de consumo), se
  // permite con la aeronave que el gestor asigne — no se puede verificar la propiedad por hardware.
  // Cuenta master (superadmin) y organizaciones con la marca `allow_flights_outside_fleet` (p. ej. BitaFly): pueden cargar el log
  // de un dron que no está en la flota. En ese caso el vuelo se guarda sin aeronave (no suma horas a ninguna) y el serial del
  // log queda anotado en las notas para no perder el dato.
  const isMaster = isPlatformSuperadmin(memberships) || (imported && (await orgAllowsOutsideFleet(createAdminClient(), organizationId)));
  let resolvedAircraftId = aircraftId;
  let notesText = notes;
  if (imported && typeof aircraftSerial === 'string' && aircraftSerial.trim()) {
    const normSerial = (s) => (typeof s === 'string' ? s.trim().toUpperCase() : '');
    const { data: orgFleet, error: fleetError } = await supabase
      .from('aircraft')
      .select('id, serial_number')
      .eq('organization_id', organizationId);
    if (fleetError) return Response.json({ error: 'Error verificando la aeronave del log' }, { status: 500 });
    const own = (orgFleet || []).find((a) => normSerial(a.serial_number) === normSerial(aircraftSerial));
    if (!own && isMaster) {
      resolvedAircraftId = null;
      const marca = `Dron fuera de la flota (serial del log: ${aircraftSerial.trim()})`;
      notesText = typeof notes === 'string' && notes.trim() ? `${notes.trim()}\n${marca}` : marca;
    } else if (!own) {
      return Response.json({ error: `El dron de este log (serial ${aircraftSerial.trim()}) no está registrado en la flota de tu organización. Regístralo en Flota & Equipo antes de importar sus vuelos.` }, { status: 409 });
    }
    else resolvedAircraftId = own.id;
  }

  // La Bitácora (formulario y logs DJI) manda la hora de Colombia SIN zona («2026-11-12T10:00:00»). Guardada así, Postgres
  // la toma como UTC y el vuelo queda 5 horas antes (se veía a las 05:00, podía caer en el día anterior y salir como
  // nocturno en el reporte mensual). Desde aquí se usa el instante real; la firma de importación ya se verificó arriba
  // con el texto original. El Despacho ya enviaba la hora con zona.
  const takeoffInstant = asBogotaInstant(takeoffAt);
  const landingInstant = asBogotaInstant(landingAt);

  // El mismo vuelo (piloto + despegue) no se registra dos veces: duplicaría horas de la aeronave y del piloto.
  const { data: duplicate } = await supabase
    .from('flights')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('pilot_person_id', personId)
    .eq('takeoff_at', takeoffInstant)
    .limit(1);
  if (duplicate?.length) return Response.json({ error: 'Este vuelo ya está registrado en la bitácora' }, { status: 409 });

  const { data: recentFlights, error: recentError } = await getRecentFlights(supabase, personId, 32);
  if (recentError) return Response.json({ error: 'Error consultando vuelos previos' }, { status: 500 });

  const limits = evaluateFlightLimits(recentFlights, { personId, takeoffAt: takeoffInstant, totalTime: Number(totalTime), lineOfSight: visualCondition || 'VLOS' });

  if (resolvedAircraftId) {
    const { data: aircraftRow, error: aircraftError } = await supabase
      .from('aircraft')
      .select('id')
      .eq('id', resolvedAircraftId)
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (aircraftError) return Response.json({ error: 'Error verificando la aeronave' }, { status: 500 });
    if (!aircraftRow) return Response.json({ error: 'La aeronave no pertenece a esta organización' }, { status: 400 });
  }

  // Replay — nunca se confía ciegamente en el jsonb que manda el cliente (aunque sea un eco de lo que el propio servidor le
  // devolvió segundos antes, en /api/flights/import-dji): `validateReplayPayload` acepta el formato v2 (por columnas) o la
  // lista antigua de puntos, guarda solo columnas conocidas con números finitos y topa tamaño y eventos. Un valor inválido se
  // descarta en silencio (el vuelo se guarda igual, solo sin replay) en vez de romper la confirmación por un dato extra.
  const replayCheck = replayTrack == null ? null : validateReplayPayload(replayTrack);
  const validReplayTrack = replayCheck?.ok ? replayCheck.value : null;

  // Zona de operación del vuelo (decisión del usuario: la zona vive en el vuelo). Se valida la
  // geometría que manda el cliente; una inválida se descarta en silencio (el vuelo se guarda igual,
  // solo sin zona, igual que el replay). La evaluación de salida se hace más abajo, tras el insert.
  const validZoneGeo = zoneGeo == null ? null : validateZoneGeo(zoneGeo);

  // El vuelo se escribe con la llave de servicio, no con la sesión: aquí ya se verificó la persona, la membresía y el rol
  // (D4/D5), el token de importación, la ventana de duración y que la aeronave sea de la organización. Con la sesión, la RLS
  // dejaba a cualquier piloto insertar vuelos directo por PostgREST saltándose todo eso (auditoría 2026-11-12); la
  // política restrictiva de `flights` (supabase/pending/20261112140000) deja el insert solo a los gestores.
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('flights')
    .insert({
      organization_id: organizationId,
      pilot_person_id: personId,
      aircraft_id: resolvedAircraftId || null,
      takeoff_at: takeoffInstant,
      landing_at: landingInstant,
      total_time: totalTime,
      visual_condition: visualCondition || null,
      mission_type: missionType || null,
      // Orden de vuelo: código del cliente. En carga manual/importación lo ingresa el gestor;
      // cuando el vuelo nace de una misión, se hereda de missions.flight_order (flujo de despacho).
      flight_order: typeof flightOrder === 'string' && flightOrder.trim() ? flightOrder.trim().slice(0, 60) : null,
      replay_track: validReplayTrack,
      zone_geo: validZoneGeo,
      location: typeof location === 'string' && location.trim() ? location.trim().slice(0, 300) : null,
      notes: typeof notesText === 'string' && notesText.trim() ? notesText.trim().slice(0, 2000) : null,
      external_ref: typeof externalRef === 'string' && externalRef.trim() ? externalRef.trim().slice(0, 100) : null,
      flight_rules: flightRules || null,
      // Alertas del log DJI (solo llegan de una importación); forma mínima: lista, tamaño acotado.
      alerts: Array.isArray(alerts) && alerts.length > 0 ? alerts.slice(0, 50) : null,
      // Cómo entró el vuelo: un log DJI importado trae la serie de batería; si no, es captura manual.
      source: imported ? 'importado' : 'manual',
    })
    .select('*, aircraft:aircraft_id(serial_number, model:model_id(brand, model))')
    .single();

  if (error) return dbError(error, 'flights');

  // ② derivado — nunca read-calculate-write: el total de horas de la
  // aeronave se actualiza vía RPC, mismo patrón ya probado en v1.
  if (resolvedAircraftId) {
    const { error: rpcError } = await admin.rpc('increment_aircraft_hours', { p_id: resolvedAircraftId, p_hours: Number(totalTime) });
    if (rpcError) console.error('[flights] increment_aircraft_hours falló:', rpcError.message);
  }

  // Automatización de baterías desde el log DJI (a pedido del usuario):
  // `batterySerial`/`batteryCycles` solo llegan cuando el vuelo viene de un
  // log real importado (import-dji), nunca del formulario manual. Se busca
  // la batería por serie dentro de la organización; si no existe, se crea
  // sola (el gestor no tiene que registrarla a mano); los ciclos se
  // actualizan solo si el log reporta un valor mayor al ya guardado
  // (`set_battery_cycles_if_greater`, nunca un incremento — el dato del log
  // ya es el total acumulado que reporta la propia batería).
  //
  // Usa `createAdminClient()` aquí a propósito: crear/leer la batería no es
  // una edición de inventario del gestor (RLS de `batteries` exige
  // `v2_is_duty_manager`, correcto para ese caso) — es un registro derivado
  // de telemetría real ya validada arriba (vuelo dentro de límites, persona
  // y organización verificadas). Sin esto, un piloto sin rol de gestor
  // (el caso más común de "Carga manual RC/RC2" — un operador independiente
  // importando sus propios logs) no podría crear la fila aunque el dato sea
  // legítimo.
  if (imported && batterySerial) {
    let batteryId = null;
    const { data: existingBattery, error: batteryLookupError } = await admin
      .from('batteries')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('serial_number', batterySerial)
      .maybeSingle();
    if (batteryLookupError) {
      console.error('[flights] búsqueda de batería falló:', batteryLookupError.message);
    } else if (existingBattery) {
      batteryId = existingBattery.id;
    } else {
      const { data: newBattery, error: batteryInsertError } = await admin
        .from('batteries')
        .insert({ organization_id: organizationId, serial_number: batterySerial, created_by: personId })
        .select('id')
        .single();
      if (batteryInsertError) console.error('[flights] creación automática de batería falló:', batteryInsertError.message);
      else batteryId = newBattery.id;
    }

    if (batteryId && batteryCycles != null) {
      // Con la llave de servicio: las funciones de contadores aceptan al servidor además de a un miembro (la ruta ya
      // verificó persona y organización). Antes se llamaban con la sesión del piloto, y cualquier miembro podía
      // invocarlas directo; la migración pendiente 20261112140000 las deja solo para gestores y el servidor.
      const { error: cyclesError } = await admin.rpc('set_battery_cycles_if_greater', { p_id: batteryId, p_cycles: Number(batteryCycles) });
      if (cyclesError) console.error('[flights] set_battery_cycles_if_greater falló:', cyclesError.message);
    }
  }

  // Salida de zona: si el vuelo trae zona y traza GPS real, se evalúa la traza contra la zona con los
  // umbrales configurables de la organización (margen + tiempo sostenido). Si el dron se salió, se
  // marca el vuelo, se le PIDE al piloto el reporte de motivos y se AVISA al Gerente SMS para que
  // verifique y haga seguimiento. Best-effort: nunca rompe el registro del vuelo (igual que los correos).
  let zoneExcursion = null;
  if (validZoneGeo && validReplayTrack) {
    try {
      const { points } = normalizeReplay(validReplayTrack);
      const { data: org } = await admin
        .from('organizations')
        .select('zone_excursion_margin_m, zone_excursion_min_duration_s')
        .eq('id', organizationId)
        .maybeSingle();
      const result = evaluateZoneExcursion(points, validZoneGeo, {
        marginM: org?.zone_excursion_margin_m,
        minDurationS: org?.zone_excursion_min_duration_s,
      });
      if (result.applicable) {
        zoneExcursion = result;
        await admin
          .from('flights')
          .update({ zone_excursion: result, zone_report_status: result.outside ? 'pendiente' : null })
          .eq('id', data.id);

        if (result.outside) {
          const label = `El vuelo salió de la zona de operación (hasta ${result.maxExceedM} m fuera del perímetro)`;
          const link = `/operacion/bitacora?vuelo=${data.id}`;
          // Al piloto: debe registrar los motivos.
          await createNotifications({
            organizationId, personIds: [personId], type: 'zona_excursion',
            title: 'Tu vuelo salió de la zona de operación',
            body: `${label}. Registra los motivos para el seguimiento de seguridad operacional (SMS).`,
            link, actorPersonId: personId, includeActor: true,
            dedupeKey: `zona_excursion_piloto:${data.id}`,
            metadata: { flightId: data.id, maxExceedM: result.maxExceedM },
          }, admin);
          // Al Gerente SMS: para que verifique y prepare el seguimiento del caso.
          await createNotifications({
            organizationId, roles: ['gerente_sms'], type: 'zona_excursion',
            title: 'Salida de zona detectada en un vuelo',
            body: `${label}. Queda pendiente el reporte de motivos del piloto.`,
            link, actorPersonId: personId,
            dedupeKey: `zona_excursion_sms:${data.id}`,
            metadata: { flightId: data.id, maxExceedM: result.maxExceedM },
          }, admin);
        }
      }
    } catch (e) {
      console.error('[flights] evaluación de salida de zona falló:', e.message);
    }
  }

  return Response.json({ flight: data, checks: { monthly: limits.monthly, daily: limits.daily }, dutyWarnings: limits.warnings, zoneExcursion });
}
