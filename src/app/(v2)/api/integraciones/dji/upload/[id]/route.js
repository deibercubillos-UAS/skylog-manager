// Skylog V2.0 — Opción B: descartar un log DJI pendiente (no era un vuelo, o se subió por error).
// Marca el pendiente como 'descartado' y borra el .txt crudo de R2. Lo puede hacer el operador que
// lo subió o un gestor de la organización.
import { createClientSSR, createAdminClient } from '@/lib/supabaseServer';
import { getAuthUser } from '@/lib/v2/authUser';
import { resolveCurrentPerson, isDutyManager } from '@/lib/v2/duty';
import { storageRemove } from '@/lib/storage';

const BUCKET = 'documents';

export async function DELETE(request, { params }) {
  const { id } = await params;
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { error: resolveError, personId, organizationIds, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError || !personId) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });

  const admin = createAdminClient();
  const { data: pend, error: pendErr } = await admin
    .from('dji_sync_imports')
    .select('id, organization_id, uploaded_by, storage_key, status')
    .eq('id', id)
    .maybeSingle();
  if (pendErr) return Response.json({ error: 'Error consultando el log pendiente' }, { status: 500 });
  if (!pend) return Response.json({ error: 'Log pendiente no encontrado' }, { status: 404 });
  if (!organizationIds.includes(pend.organization_id)) {
    return Response.json({ error: 'Sin membresía activa en esa organización' }, { status: 403 });
  }
  if (pend.uploaded_by !== personId && !isDutyManager(memberships, pend.organization_id)) {
    return Response.json({ error: 'No puedes descartar este log' }, { status: 403 });
  }
  if (pend.status === 'confirmado') {
    return Response.json({ error: 'Este log ya se confirmó como vuelo; no se puede descartar' }, { status: 409 });
  }

  await admin
    .from('dji_sync_imports')
    .update({ status: 'descartado', updated_at: new Date().toISOString() })
    .eq('id', id);
  // Best-effort: el .txt crudo ya no se necesita.
  if (pend.storage_key) await storageRemove({ bucket: BUCKET, keys: [pend.storage_key] }).catch(() => {});

  return Response.json({ ok: true });
}
