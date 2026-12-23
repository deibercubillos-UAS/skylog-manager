// Skylog V2.0 — Formatos: Expediente de Tripulación (roster con membresía activa, instantánea). Por persona: datos,
// vigencia del certificado médico y horas de vuelo acumuladas, en total y por línea de vista (VLOS / EVLOS / BVLOS).
// Las horas salen de los vuelos registrados (los anulados no cuentan). Solo gestores.
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { membershipsCanView } from '@/lib/v2/permissions';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';
import { fetchAllPages } from '@skylog/domain';

const LOS = ['VLOS', 'EVLOS', 'BVLOS'];

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  if (!organizationId) return Response.json({ error: 'organizationId es requerido' }, { status: 400 });

  const { error: resolveError, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!membershipsCanView(memberships, organizationId, 'AC2')) return Response.json({ error: 'Solo un gestor puede ver reportes' }, { status: 403 });

  const { data, error } = await supabase
    .from('memberships')
    .select('person:person_id(id, full_name, document_type, document_number, medical_cert_expiry, email)')
    .eq('organization_id', organizationId)
    .eq('status', 'activa');
  if (error) return dbError(error, 'reportes/tripulacion');

  const flights = await fetchAllPages((a, b) => supabase.from('flights').select('pilot_person_id, total_time, visual_condition').eq('organization_id', organizationId).not('pilot_person_id', 'is', null).order('takeoff_at').order('id').range(a, b));
  if (flights.error) return dbError(flights.error, 'reportes/tripulacion vuelos');

  const hoursBy = new Map();
  for (const f of flights.rows) {
    const h = hoursBy.get(f.pilot_person_id) || { flights: 0, hours: 0, VLOS: 0, EVLOS: 0, BVLOS: 0, other: 0 };
    const t = Number(f.total_time) || 0;
    h.flights += 1;
    h.hours += t;
    const los = String(f.visual_condition || '').trim().toUpperCase();
    h[LOS.includes(los) ? los : 'other'] += t;
    hoursBy.set(f.pilot_person_id, h);
  }

  // Una persona aparece una sola vez aunque tenga más de una membresía activa en la organización.
  const seen = new Set();
  const members = [];
  for (const m of data || []) {
    if (!m.person || seen.has(m.person.id)) continue;
    seen.add(m.person.id);
    members.push({ ...m.person, hours: hoursBy.get(m.person.id) || { flights: 0, hours: 0, VLOS: 0, EVLOS: 0, BVLOS: 0, other: 0 } });
  }
  members.sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '', 'es'));
  return Response.json({ members, truncated: flights.truncated });
}
