// Skylog V2.0 — Cotizaciones: GET devuelve una VISTA PREVIA del siguiente número
// (COT-AÑO-###) para mostrarlo en el formulario. El número definitivo se asigna al
// descargar el PDF (POST /api/cotizaciones), que es atómico con reintento.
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

  const anio = new Date().getFullYear();
  const { data } = await supabase
    .from('cotizaciones')
    .select('consecutivo')
    .eq('organization_id', organizationId)
    .eq('anio', anio)
    .order('consecutivo', { ascending: false })
    .limit(1)
    .maybeSingle();
  const consecutivo = (data?.consecutivo || 0) + 1;
  return Response.json({ numero: `COT-${anio}-${String(consecutivo).padStart(3, '0')}`, anio, consecutivo });
}
