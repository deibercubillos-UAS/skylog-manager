// Skylog V2.0 — Cotizaciones.
//  GET  — historial de la organización (incluye form para reabrir/editar).
//  POST — registra una cotización nueva al descargar (asigna número consecutivo
//         COT-AÑO-###, con reintento ante colisión) y guarda/actualiza el cliente.
//  PUT  — actualiza una cotización existente (conserva su número) y su cliente.
// Todo bajo la sesión del usuario (RLS verifica la organización).
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';
import { siguienteConsecutivo, numeroCotizacion } from '@/lib/v2/cotizaciones';

export const dynamic = 'force-dynamic';

const clean = (s) => {
  if (s == null) return null;
  const t = String(s).trim().slice(0, 200);
  return t || null;
};

// Resuelve persona + verifica pertenencia a la organización. Devuelve {error|personId}.
async function guard(supabase, organizationId) {
  const user = await getAuthUser(supabase);
  if (!user) return { error: Response.json({ error: 'No autenticado' }, { status: 401 }) };
  if (!organizationId) return { error: Response.json({ error: 'organizationId requerido' }, { status: 400 }) };
  const { error: resolveError, personId, organizationIds } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return { error: Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 }) };
  if (!personId) return { error: Response.json({ error: 'Esta cuenta no tiene una Persona vinculada' }, { status: 404 }) };
  if (!(organizationIds || []).includes(organizationId)) {
    return { error: Response.json({ error: 'No perteneces a esta organización' }, { status: 403 }) };
  }
  return { personId };
}

// Upsert del cliente (por documento dentro de la organización; sin documento, inserta).
async function upsertCliente(supabase, organizationId, personId, cliente) {
  const nombre = clean(cliente && cliente.nombre);
  if (!nombre) return { error: Response.json({ error: 'cliente.nombre es requerido' }, { status: 400 }) };
  const documento = clean(cliente.documento);
  const datos = {
    nombre,
    contacto: clean(cliente.contacto),
    ciudad: clean(cliente.ciudad),
    telefono: clean(cliente.telefono),
    direccion: clean(cliente.direccion),
    correo: clean(cliente.correo),
  };
  if (documento) {
    const { data: existente, error: findError } = await supabase
      .from('cotizacion_clientes')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('documento', documento)
      .maybeSingle();
    if (findError) return { error: dbError(findError, 'cotizaciones/cliente') };
    if (existente) {
      const { data: up, error: upError } = await supabase
        .from('cotizacion_clientes')
        .update({ ...datos, updated_at: new Date().toISOString() })
        .eq('id', existente.id)
        .select('id')
        .single();
      if (upError) return { error: dbError(upError, 'cotizaciones/cliente') };
      return { clienteId: up.id, nombre, documento };
    }
  }
  const { data: ins, error: insError } = await supabase
    .from('cotizacion_clientes')
    .insert({ organization_id: organizationId, documento: documento || null, ...datos, created_by: personId })
    .select('id')
    .single();
  if (insError) return { error: dbError(insError, 'cotizaciones/cliente') };
  return { clienteId: ins.id, nombre, documento };
}

export async function GET(request) {
  const supabase = await createClientSSR();
  const organizationId = new URL(request.url).searchParams.get('organizationId');
  const g = await guard(supabase, organizationId);
  if (g.error) return g.error;

  const { data, error } = await supabase
    .from('cotizaciones')
    .select('id, numero, anio, consecutivo, cliente_nombre, cliente_documento, total, form, created_at')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) return Response.json({ error: 'No se pudieron listar las cotizaciones' }, { status: 500 });
  return Response.json({ cotizaciones: data || [] });
}

export async function POST(request) {
  const supabase = await createClientSSR();
  const body = await request.json().catch(() => ({}));
  const { organizationId, cliente, total, detalle, form } = body || {};
  const g = await guard(supabase, organizationId);
  if (g.error) return g.error;
  const personId = g.personId;

  const cli = await upsertCliente(supabase, organizationId, personId, cliente);
  if (cli.error) return cli.error;

  const anio = new Date().getFullYear();
  const totalInt = Number.isFinite(Number(total)) ? Math.round(Number(total)) : null;
  const detalleJson = Array.isArray(detalle) ? detalle.slice(0, 100) : null;
  const formJson = form && typeof form === 'object' ? form : null;
  for (let intento = 0; intento < 6; intento += 1) {
    const { data: ultimo, error: maxError } = await supabase
      .from('cotizaciones')
      .select('consecutivo')
      .eq('organization_id', organizationId)
      .eq('anio', anio)
      .order('consecutivo', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (maxError) return dbError(maxError, 'cotizaciones/siguiente');
    const consecutivo = siguienteConsecutivo(ultimo?.consecutivo || 0);
    const numero = numeroCotizacion(anio, consecutivo);
    const { data: ins, error: insError } = await supabase
      .from('cotizaciones')
      .insert({
        organization_id: organizationId,
        anio,
        consecutivo,
        numero,
        cliente_id: cli.clienteId,
        cliente_nombre: cli.nombre,
        cliente_documento: cli.documento,
        total: totalInt,
        detalle: detalleJson,
        form: formJson,
        created_by: personId,
      })
      .select('id')
      .single();
    if (!insError) return Response.json({ id: ins.id, numero, anio, consecutivo, clienteId: cli.clienteId });
    if (insError.code === '23505') continue; // colisión de consecutivo: reintentar
    return dbError(insError, 'cotizaciones');
  }
  return Response.json({ error: 'No se pudo asignar un número único; reintenta.' }, { status: 409 });
}

export async function PUT(request) {
  const supabase = await createClientSSR();
  const body = await request.json().catch(() => ({}));
  const { id, organizationId, cliente, total, detalle, form } = body || {};
  if (!id) return Response.json({ error: 'id requerido' }, { status: 400 });
  const g = await guard(supabase, organizationId);
  if (g.error) return g.error;

  const cli = await upsertCliente(supabase, organizationId, g.personId, cliente);
  if (cli.error) return cli.error;

  const totalInt = Number.isFinite(Number(total)) ? Math.round(Number(total)) : null;
  const detalleJson = Array.isArray(detalle) ? detalle.slice(0, 100) : null;
  const formJson = form && typeof form === 'object' ? form : null;
  const { data, error } = await supabase
    .from('cotizaciones')
    .update({
      cliente_id: cli.clienteId,
      cliente_nombre: cli.nombre,
      cliente_documento: cli.documento,
      total: totalInt,
      detalle: detalleJson,
      form: formJson,
    })
    .eq('id', id)
    .eq('organization_id', organizationId)
    .select('id, numero')
    .maybeSingle();
  if (error) return dbError(error, 'cotizaciones/update');
  if (!data) return Response.json({ error: 'Cotización no encontrada' }, { status: 404 });
  return Response.json({ id: data.id, numero: data.numero });
}
