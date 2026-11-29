// Skylog V2.0 — Cotizaciones: GET lista los clientes cotizados de la organización
// para autocompletar en el formulario (el filtrado por texto se hace del lado del
// cliente sobre esta lista, para no inyectar texto del usuario en el filtro SQL).
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { getAuthUser } from '@/lib/v2/authUser';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const organizationId = new URL(request.url).searchParams.get('organizationId');
  if (!organizationId) return Response.json({ error: 'organizationId requerido' }, { status: 400 });

  const { personId, organizationIds } = await resolveCurrentPerson(supabase, user.id);
  if (!personId || !(organizationIds || []).includes(organizationId)) {
    return Response.json({ error: 'No autorizado' }, { status: 403 });
  }

  const { data, error } = await supabase
    .from('cotizacion_clientes')
    .select('id, nombre, documento, contacto, ciudad, telefono, direccion, correo')
    .eq('organization_id', organizationId)
    .order('nombre', { ascending: true })
    .limit(500);
  if (error) return Response.json({ error: 'No se pudieron listar los clientes' }, { status: 500 });
  return Response.json({ clientes: data || [] });
}
