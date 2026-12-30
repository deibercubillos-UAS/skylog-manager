// Skylog V2.0 — Formatos: Cronograma de programación anual. Proyecta al año elegido las fechas del cronograma de
// capacitación SMS de la organización (sesiones recurrentes: semanal, quincenal, mensual o cada N días). Solo lo que está
// configurado: las demás actividades del año (auditorías, simulacros, comités…) se anotan a mano en el formato. Solo gestores.
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { membershipsCanView } from '@/lib/v2/permissions';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';
import { occurrencesInRange } from '@skylog/domain';

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  const year = Number(searchParams.get('year')) || new Date().getFullYear();
  if (!organizationId) return Response.json({ error: 'organizationId es requerido' }, { status: 400 });
  if (year < 2000 || year > 2100) return Response.json({ error: 'El año no es válido' }, { status: 400 });

  const { error: resolveError, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!membershipsCanView(memberships, organizationId, 'AC1')) return Response.json({ error: 'Solo un gestor puede ver los formatos' }, { status: 403 });

  const { data, error } = await supabase
    .from('sms_training_sessions')
    .select('id, topic, recurrence, recurrence_days, start_date')
    .eq('organization_id', organizationId)
    .order('start_date');
  if (error) return dbError(error, 'reportes/cronograma-anual');

  const activities = [];
  for (const s of data || []) {
    let dates = [];
    try {
      dates = occurrencesInRange({ recurrence: s.recurrence, recurrenceDays: s.recurrence_days, startDate: s.start_date }, `${year}-01-01`, `${year}-12-31`);
    } catch { /* recurrencia inválida: la actividad sale sin fechas */ }
    activities.push({ name: s.topic, group: 'Capacitación SMS', recurrence: s.recurrence === 'personalizado' ? `cada ${s.recurrence_days} días` : s.recurrence, dates });
  }
  const { data: org } = await supabase.from('organizations').select('nit').eq('id', organizationId).maybeSingle();
  return Response.json({ year, activities, org: { nit: org?.nit || null } });
}
