// Skylog V2.0 — Tripulación (Flota & Equipo). Roster de la organización
// sobre `people`/`memberships`, ya construidas desde F5 (30-entidades.md §2:
// Cuenta/Persona/Membresía) — esta es la primera pantalla real de gestión
// sobre esas tablas. GET usa el cliente de sesión (las políticas SELECT de
// compañeros de organización ya existen); POST (alta de un tripulante) usa
// `createAdminClient()` con verificación manual de permiso, mismo patrón que
// el alta automática de baterías (decisión 110) — `people`/`memberships`
// solo tienen SELECT hoy, sin política de escritura (decisión 57: deliberado
// hasta que un flujo de alta real las necesitara).
import { createClientSSR, createAdminClient } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { membershipsCanEdit, membershipsCanView } from '@/lib/v2/permissions';
import { loadJoinContextByOrgId, decideJoin } from '@/lib/v2/joinOrganization';
import { getAuthUser } from '@/lib/v2/authUser';
import { pickReusablePerson } from '@skylog/domain';

const ASSIGNABLE_ROLES = ['admin', 'jefe_pilotos', 'gerente_sms', 'piloto'];

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { error: resolveError, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  const orgIds = (memberships || []).map((m) => m.organization_id);
  if (!organizationId || !orgIds.includes(organizationId)) {
    return Response.json({ error: 'organizationId requerido y con membresía activa' }, { status: 400 });
  }
  if (!membershipsCanView(memberships, organizationId, 'K1')) {
    return Response.json({ error: 'Tu rol no puede ver la tripulación' }, { status: 403 });
  }

  const { data: rosterRaw, error } = await supabase
    .from('memberships')
    .select('id, role, status, started_at, person:person_id(id, full_name, document_type, document_number, phone, email, license_number, medical_cert_expiry, emergency_contact_name, emergency_contact_phone)')
    .eq('organization_id', organizationId)
    .eq('status', 'activa')
    .order('role', { ascending: true });
  if (error) return Response.json({ error: 'Error consultando la tripulación' }, { status: 500 });

  // Para un gestor: quién ya tiene acceso (cuenta). Quien no lo tiene puede ser invitado por correo (Etapa C).
  // Solo se expone el booleano, nunca los datos de la cuenta.
  const isManager = membershipsCanEdit(memberships, organizationId, 'K2');
  // El contacto de emergencia es un dato personal: solo lo ve quien puede editar a las personas (K4), para completarlo.
  const canSeeEmergency = membershipsCanEdit(memberships, organizationId, 'K4');
  const roster = (rosterRaw || []).map((m) => {
    if (canSeeEmergency) return m;
    const { emergency_contact_name: _n, emergency_contact_phone: _p, ...person } = m.person || {};
    return { ...m, person };
  });
  let withAccess = roster;
  if (isManager && (roster || []).length) {
    const { data: accounts } = await createAdminClient().from('accounts').select('person_id').in('person_id', roster.map((m) => m.person.id));
    const have = new Set((accounts || []).map((a) => a.person_id));
    withAccess = roster.map((m) => ({ ...m, has_account: have.has(m.person.id) }));
  }

  return Response.json({ roster: withAccess, isManager });
}

// POST — agregar un tripulante. Si ya existe una Persona con el mismo documento o correo y es segura de reutilizar
// (solo ha estado en ESTA organización, 30-entidades.md §2/E1), se reutiliza y solo se crea la Membresía nueva; si
// no, se crea la Persona también. Una coincidencia con alguien de otra empresa no se revela ni se vincula (ver abajo).
export async function POST(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { organizationId, fullName, documentType, documentNumber, email, phone, licenseNumber, medicalCertExpiry, role } = body;
  if (!organizationId || !fullName || !role) {
    return Response.json({ error: 'organizationId, fullName y role son requeridos' }, { status: 400 });
  }
  if (!ASSIGNABLE_ROLES.includes(role)) {
    return Response.json({ error: 'role debe ser uno de: ' + ASSIGNABLE_ROLES.join(', ') }, { status: 400 });
  }

  const { error: resolveError, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!membershipsCanEdit(memberships, organizationId, 'K2')) {
    return Response.json({ error: 'Solo un gestor puede agregar tripulantes' }, { status: 403 });
  }
  if (role === 'admin' && !membershipsCanEdit(memberships, organizationId, 'K5')) {
    return Response.json({ error: 'Solo un Gerente General puede asignar el rol de Gerente General' }, { status: 403 });
  }

  const admin = createAdminClient();

  // Cupo de tripulantes del plan y cargo único (un Jefe de Pilotos y un Gerente SMS por empresa): la misma regla que ya
  // aplican la invitación y la unión por NIT; agregar directamente se la saltaba (auditoría 2026-10-16).
  if (role !== 'admin') {
    const decision = decideJoin(await loadJoinContextByOrgId(admin, { id: organizationId }), role);
    if (!decision.ok) return Response.json({ error: decision.message, reason: decision.reason }, { status: 409 });
  }

  // Reutilizar una Persona existente (E1) solo cuando es segura: todas sus membresías son de ESTA organización y, si
  // tiene cuenta, ya estuvo aquí. Si el documento o el correo coinciden con alguien de otra empresa (o con una cuenta que
  // nunca estuvo aquí) NO se vincula y NO se avisa: se crea una ficha propia, con lo que el gestor escribió, y la
  // respuesta es la misma que para cualquier alta. Antes respondía «ya está registrada en BitaFly», y cualquier
  // gestor (registrar una empresa es gratis) podía comprobar si una cédula o un correo existen en la plataforma
  // (auditoría 2026-11-12, oráculo del roster). Quien ya tiene cuenta se vincula invitándolo por correo, donde acepta él.
  const candidateIds = new Set();
  if (documentNumber) {
    const { data } = await admin.from('people').select('id').eq('document_number', documentNumber).limit(10);
    for (const r of data || []) candidateIds.add(r.id);
  }
  if (email) {
    const { data } = await admin.from('people').select('id').eq('email', email).limit(10);
    for (const r of data || []) candidateIds.add(r.id);
  }
  let personId = null;
  if (candidateIds.size) {
    const ids = [...candidateIds];
    const [{ data: history }, { data: accounts }] = await Promise.all([
      admin.from('memberships').select('person_id, organization_id').in('person_id', ids),
      admin.from('accounts').select('person_id').in('person_id', ids),
    ]);
    personId = pickReusablePerson(ids, history, (accounts || []).map((a) => a.person_id), organizationId);
  }

  if (!personId) {
    const { data: newPerson, error: personError } = await admin
      .from('people')
      .insert({
        full_name: fullName,
        document_type: documentType || null,
        document_number: documentNumber || null,
        email: email || null,
        phone: phone || null,
        license_number: licenseNumber || null,
        medical_cert_expiry: medicalCertExpiry || null,
      })
      .select('id')
      .single();
    if (personError) {
      console.error('[roster] alta de persona falló:', personError.message);
      return Response.json({ error: 'No se pudo agregar al tripulante' }, { status: 500 });
    }
    personId = newPerson.id;
  }

  const { data: membership, error: membershipError } = await admin
    .from('memberships')
    .insert({ organization_id: organizationId, person_id: personId, role, status: 'activa', started_at: new Date().toISOString() })
    .select('id, role, status, started_at, person:person_id(id, full_name, document_type, document_number, phone, email, license_number, medical_cert_expiry)')
    .single();

  if (membershipError) {
    if (membershipError.code === '23505') {
      return Response.json({ error: 'Esta persona ya es miembro activo de esta organización' }, { status: 409 });
    }
    console.error('[roster] alta de membresía falló:', membershipError.message);
    return Response.json({ error: 'No se pudo agregar al tripulante' }, { status: 500 });
  }

  return Response.json({ membership });
}
