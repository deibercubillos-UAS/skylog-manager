// Skylog V2.0 — Formatos: Lista de chequeo pre-vuelo. Devuelve las listas de la categoría «Prevuelo» que configuró la
// organización (nombre, versión y pasos) para imprimirlas como formato. No inventa pasos: lo que no esté configurado
// sale como renglones en blanco. Solo gestores (AC1).
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { membershipsCanView } from '@/lib/v2/permissions';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  const checklistId = searchParams.get('checklistId');
  if (!organizationId) return Response.json({ error: 'organizationId es requerido' }, { status: 400 });

  const { error: resolveError, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!membershipsCanView(memberships, organizationId, 'AC1')) return Response.json({ error: 'Solo un gestor puede ver los formatos' }, { status: 403 });

  let query = supabase.from('checklists').select('id, name, version, description, steps').eq('organization_id', organizationId).eq('category', 'Prevuelo').order('name');
  if (checklistId) query = query.eq('id', checklistId);
  const { data, error } = await query;
  if (error) return dbError(error, 'reportes/prevuelo');

  const { data: org } = await supabase.from('organizations').select('nit').eq('id', organizationId).maybeSingle();
  return Response.json({
    org: { nit: org?.nit || null },
    checklists: (data || []).map((c) => ({ id: c.id, name: c.name, version: c.version || '', description: c.description || '', steps: Array.isArray(c.steps) ? c.steps.filter((s) => typeof s === 'string' && s.trim()) : [] })),
  });
}
