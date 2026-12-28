// Skylog V2.0 — Conexión a la cuenta DJI Fly del operador (bóveda de credenciales).
// El operador entrega su cuenta DJI y su contraseña; se guardan CIFRADAS (AES-256-GCM
// con DJI_CREDENTIALS_KEY) para que, más adelante, un servicio aparte descargue sus
// registros de vuelo. Requiere consentimiento explícito y es revocable.
//
// Seguridad: tabla `dji_connections` con RLS sin políticas (ver migración). Todo pasa
// por service role (createAdminClient). La contraseña NUNCA se devuelve al cliente:
// el GET solo expone la cuenta enmascarada y metadatos. Campos explícitos siempre.
import { createClientSSR, createAdminClient } from '@/lib/supabaseServer';
import { getAuthUser } from '@/lib/v2/authUser';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { encryptSecret, vaultConfigured, maskAccount } from '@/lib/v2/credentialVault';

export const CONSENT_VERSION = 'dji-fly-1.0';

async function resolveMember(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return { error: Response.json({ error: 'No autenticado' }, { status: 401 }) };
  const { error, personId, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (error || !personId) return { error: Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 }) };
  return { personId, memberships: memberships || [] };
}

function belongsToOrg(memberships, organizationId) {
  return (memberships || []).some((m) => m.organization_id === organizationId);
}

// GET ?organizationId= — estado de la conexión (sin secretos).
export async function GET(request) {
  const { error, personId, memberships } = await resolveMember(request);
  if (error) return error;
  const organizationId = new URL(request.url).searchParams.get('organizationId');
  if (!organizationId || !belongsToOrg(memberships, organizationId)) {
    return Response.json({ error: 'Organización inválida' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error: dbErr } = await admin
    .from('dji_connections')
    .select('dji_account, status, consent_version, consent_accepted_at, last_sync_at, last_error, updated_at')
    .eq('organization_id', organizationId)
    .eq('person_id', personId)
    .maybeSingle();
  if (dbErr) return Response.json({ error: dbErr.message }, { status: 500 });

  return Response.json({
    configured: vaultConfigured(),
    connected: !!data && data.status === 'conectado',
    account: data ? maskAccount(data.dji_account) : null,
    status: data?.status || null,
    consentVersion: data?.consent_version || null,
    consentAcceptedAt: data?.consent_accepted_at || null,
    lastSyncAt: data?.last_sync_at || null,
    lastError: data?.last_error || null,
  });
}

// POST { organizationId, djiAccount, password, consent } — conecta/actualiza.
export async function POST(request) {
  const { error, personId, memberships } = await resolveMember(request);
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const organizationId = body.organizationId;
  const djiAccount = typeof body.djiAccount === 'string' ? body.djiAccount.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!organizationId || !belongsToOrg(memberships, organizationId)) {
    return Response.json({ error: 'Organización inválida' }, { status: 400 });
  }
  if (body.consent !== true) {
    return Response.json({ error: 'Debes aceptar el uso de la información para conectar tu cuenta DJI.' }, { status: 400 });
  }
  if (!djiAccount || !password) {
    return Response.json({ error: 'La cuenta DJI y la contraseña son obligatorias.' }, { status: 400 });
  }
  if (!vaultConfigured()) {
    return Response.json({ error: 'La bóveda de credenciales no está configurada en el servidor (falta DJI_CREDENTIALS_KEY). Avisa al administrador.' }, { status: 503 });
  }

  let secretEnc;
  try {
    secretEnc = encryptSecret(password);
  } catch {
    return Response.json({ error: 'No se pudo cifrar la credencial.' }, { status: 500 });
  }

  const admin = createAdminClient();
  const { error: upErr } = await admin
    .from('dji_connections')
    .upsert({
      organization_id: organizationId,
      person_id: personId,
      dji_account: djiAccount,
      secret_enc: secretEnc,
      status: 'conectado',
      consent_version: CONSENT_VERSION,
      consent_accepted_at: new Date().toISOString(),
      last_error: null,
      created_by: personId,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'organization_id,person_id' });
  if (upErr) return Response.json({ error: upErr.message }, { status: 500 });

  return Response.json({ ok: true, connected: true, account: maskAccount(djiAccount) });
}

// DELETE ?organizationId= — revoca y borra la credencial.
export async function DELETE(request) {
  const { error, personId, memberships } = await resolveMember(request);
  if (error) return error;
  const organizationId = new URL(request.url).searchParams.get('organizationId');
  if (!organizationId || !belongsToOrg(memberships, organizationId)) {
    return Response.json({ error: 'Organización inválida' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error: delErr } = await admin
    .from('dji_connections')
    .delete()
    .eq('organization_id', organizationId)
    .eq('person_id', personId);
  if (delErr) return Response.json({ error: delErr.message }, { status: 500 });

  return Response.json({ ok: true, connected: false });
}
