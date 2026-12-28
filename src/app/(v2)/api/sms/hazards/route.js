// Skylog V2.0 — F3. Catálogo de peligros identificados por la organización.
import { createClientSSR, createAdminClient } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { membershipsCanEdit } from '@/lib/v2/permissions';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';
import { createNotifications } from '@/lib/v2/notify';

export async function POST(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { organizationId, description, source, missionType, relatedBarrierId } = body;
  if (!organizationId || !description) return Response.json({ error: 'organizationId y description son requeridos' }, { status: 400 });

  const { error: resolveError, personId, memberships, organizationIds } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene un registro de Persona vinculado todavía' }, { status: 404 });
  // Un gestor (P2) registra peligros oficiales ('aceptado'). Cualquier otro
  // miembro activo de la organización (p. ej. el piloto) puede PROPONER un
  // peligro que reconoce en la zona: queda 'propuesto' hasta que el gestor lo
  // revise. Quien no es miembro de la organización no puede.
  const isManager = membershipsCanEdit(memberships, organizationId, 'P2');
  if (!isManager && !organizationIds.includes(organizationId)) {
    return Response.json({ error: 'Sin membresía activa en esta organización' }, { status: 403 });
  }
  const status = isManager ? 'aceptado' : 'propuesto';

  if (relatedBarrierId) {
    const { data: barrier, error: barrierError } = await supabase
      .from('barriers')
      .select('id')
      .eq('id', relatedBarrierId)
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (barrierError) return Response.json({ error: 'Error verificando la barrera' }, { status: 500 });
    if (!barrier) return Response.json({ error: 'La barrera no existe o no pertenece a esta organización' }, { status: 404 });
  }

  // Escritura con la llave de servicio (como PATCH/DELETE): ya validamos
  // sesión, membresía y rol en código; así un piloto puede proponer sin depender
  // de una política RLS de inserción por rol.
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('hazards')
    .insert({
      organization_id: organizationId,
      description,
      source: source || 'observacion',
      mission_type: missionType || null,
      related_barrier_id: relatedBarrierId || null,
      created_by: personId,
      status,
    })
    .select()
    .single();
  if (error) return dbError(error, 'sms/hazards');

  // Si lo PROPONE un piloto, avisar por la campana al gestor SMS para que lo
  // revise (mejor esfuerzo; no rompe la creación).
  if (status === 'propuesto') {
    try {
      await createNotifications({
        organizationId,
        type: 'sms_peligro_propuesto',
        title: 'Peligro propuesto por revisar',
        body: `Se propuso un nuevo peligro: «${description}». Revísalo para aceptarlo o rechazarlo.`,
        link: '/sms/riesgos',
        roles: ['gerente_sms', 'admin'],
        actorPersonId: personId,
        dedupeKey: `peligro-propuesto:${data.id}`,
      });
    } catch (e) {
      console.error('[hazards] aviso de peligro propuesto falló:', e.message);
    }
  }

  return Response.json({ hazard: data });
}

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  if (!organizationId) return Response.json({ error: 'organizationId es requerido' }, { status: 400 });

  const { data, error } = await supabase
    .from('hazards')
    .select('*, risk_assessments(*)')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });
  if (error) return dbError(error, 'sms/hazards');
  return Response.json({ hazards: data });
}
