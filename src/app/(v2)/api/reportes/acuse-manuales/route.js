// Skylog V2.0 — Formatos: Acuse de recibo de manuales y documentación. Lista los manuales vigentes de la organización
// (título, categoría, versión y fecha de vigencia) y, si se elige una persona, sus datos y la fecha en que ya confirmó
// la lectura de cada versión en BitaFly. Con `list=1` devuelve las personas activas para elegir. Solo gestores (AC1).
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { membershipsCanView } from '@/lib/v2/permissions';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';
import { INVITE_ROLE_LABELS } from '@skylog/domain';

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  const personId = searchParams.get('personId');
  if (!organizationId) return Response.json({ error: 'organizationId es requerido' }, { status: 400 });

  const { error: resolveError, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!membershipsCanView(memberships, organizationId, 'AC1')) return Response.json({ error: 'Solo un gestor puede ver los formatos' }, { status: 403 });

  const { data: members, error: membersError } = await supabase
    .from('memberships')
    .select('role, person:people(id, full_name, email)')
    .eq('organization_id', organizationId)
    .eq('status', 'activa');
  if (membersError) return dbError(membersError, 'reportes/acuse-manuales members');
  const people = (members || [])
    .filter((m) => m.person)
    .map((m) => ({ id: m.person.id, fullName: m.person.full_name, email: m.person.email, role: m.role, roleLabel: INVITE_ROLE_LABELS[m.role] || m.role }))
    .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''));

  if (searchParams.get('list')) return Response.json({ people });

  const { data: manuals, error: manualsError } = await supabase
    .from('manuales')
    .select('id, title, category, current_version_id')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .order('category')
    .order('title');
  if (manualsError) return dbError(manualsError, 'reportes/acuse-manuales manuales');

  const versionIds = (manuals || []).map((m) => m.current_version_id).filter(Boolean);
  const versionById = new Map();
  if (versionIds.length) {
    const { data: versions, error: versionsError } = await supabase.from('manual_versions').select('id, version, effective_date').in('id', versionIds);
    if (versionsError) return dbError(versionsError, 'reportes/acuse-manuales versiones');
    (versions || []).forEach((v) => versionById.set(v.id, v));
  }

  const person = personId ? people.find((p) => p.id === personId) || null : null;
  if (personId && !person) return Response.json({ error: 'Esa persona no es miembro activo de la organización' }, { status: 404 });
  const ackByVersion = new Map();
  if (person && versionIds.length) {
    const { data: acks, error: acksError } = await supabase.from('manual_acknowledgments').select('version_id, acknowledged_at').eq('person_id', person.id).in('version_id', versionIds);
    if (acksError) return dbError(acksError, 'reportes/acuse-manuales acks');
    (acks || []).forEach((a) => ackByVersion.set(a.version_id, a.acknowledged_at));
  }

  const { data: org } = await supabase.from('organizations').select('nit').eq('id', organizationId).maybeSingle();

  return Response.json({
    org: { nit: org?.nit || null },
    person: person ? { fullName: person.fullName, roleLabel: person.roleLabel } : null,
    manuals: (manuals || []).map((m) => {
      const v = versionById.get(m.current_version_id);
      return { title: m.title, category: m.category || '', version: v?.version || '', effectiveDate: v?.effective_date || null, acknowledgedAt: ackByVersion.get(m.current_version_id) || null };
    }),
  });
}
