// Skylog V2.0 — Cotizaciones: POST registra una cotización al descargar el PDF.
// Guarda/actualiza el cliente (upsert por documento dentro de la organización) y
// asigna el número consecutivo del año (COT-AÑO-###), con reintento si dos
// descargas compiten por el mismo consecutivo (índice único org+año+consecutivo).
// Numeración y escritura bajo la sesión del usuario (RLS verifica la organización).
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

// GET — historial de cotizaciones de la organización (más recientes primero).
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
    .from('cotizaciones')
    .select('id, numero, anio, consecutivo, cliente_nombre, cliente_documento, total, created_at')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) return Response.json({ error: 'No se pudieron listar las cotizaciones' }, { status: 500 });
  return Response.json({ cotizaciones: data || [] });
}

export async function POST(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { organizationId, cliente, total, detalle } = body || {};
  if (!organizationId || !cliente || !clean(cliente.nombre)) {
    return Response.json({ error: 'organizationId y cliente.nombre son requeridos' }, { status: 400 });
  }

  const { error: resolveError, personId, organizationIds } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene una Persona vinculada' }, { status: 404 });
  if (!(organizationIds || []).includes(organizationId)) {
    return Response.json({ error: 'No perteneces a esta organización' }, { status: 403 });
  }

  const nombre = clean(cliente.nombre);
  const documento = clean(cliente.documento);
  const datos = {
    nombre,
    contacto: clean(cliente.contacto),
    ciudad: clean(cliente.ciudad),
    telefono: clean(cliente.telefono),
    direccion: clean(cliente.direccion),
    correo: clean(cliente.correo),
  };

  // Upsert del cliente (por documento dentro de la organización; sin documento se inserta).
  let clienteId = null;
  if (documento) {
    const { data: existente, error: findError } = await supabase
      .from('cotizacion_clientes')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('documento', documento)
      .maybeSingle();
    if (findError) return dbError(findError, 'cotizaciones/cliente');
    if (existente) {
      const { data: up, error: upError } = await supabase
        .from('cotizacion_clientes')
        .update({ ...datos, updated_at: new Date().toISOString() })
        .eq('id', existente.id)
        .select('id')
        .single();
      if (upError) return dbError(upError, 'cotizaciones/cliente');
      clienteId = up.id;
    } else {
      const { data: ins, error: insError } = await supabase
        .from('cotizacion_clientes')
        .insert({ organization_id: organizationId, documento, ...datos, created_by: personId })
        .select('id')
        .single();
      if (insError) return dbError(insError, 'cotizaciones/cliente');
      clienteId = ins.id;
    }
  } else {
    const { data: ins, error: insError } = await supabase
      .from('cotizacion_clientes')
      .insert({ organization_id: organizationId, documento: null, ...datos, created_by: personId })
      .select('id')
      .single();
    if (insError) return dbError(insError, 'cotizaciones/cliente');
    clienteId = ins.id;
  }

  // Numeración progresiva por organización y año, con reintento ante colisión.
  const anio = new Date().getFullYear();
  const totalInt = Number.isFinite(Number(total)) ? Math.round(Number(total)) : null;
  const detalleJson = Array.isArray(detalle) ? detalle.slice(0, 100) : null;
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
    const { error: insError } = await supabase.from('cotizaciones').insert({
      organization_id: organizationId,
      anio,
      consecutivo,
      numero,
      cliente_id: clienteId,
      cliente_nombre: nombre,
      cliente_documento: documento,
      total: totalInt,
      detalle: detalleJson,
      created_by: personId,
    });
    if (!insError) return Response.json({ numero, anio, consecutivo, clienteId });
    if (insError.code === '23505') continue; // colisión de consecutivo: reintentar
    return dbError(insError, 'cotizaciones');
  }
  return Response.json({ error: 'No se pudo asignar un número único; reintenta.' }, { status: 409 });
}
