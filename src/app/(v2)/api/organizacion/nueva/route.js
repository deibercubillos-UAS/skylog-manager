// Skylog V2.0 — crear una organización adicional desde una cuenta que ya existe. Solo quien es Gerente General (admin)
// o superadmin en alguna organización puede hacerlo: así no se abre un registro masivo de pruebas gratuitas desde
// cuentas de piloto. Queda como Gerente General de la nueva, con la prueba gratuita del plan piloto.
import { createClientSSR, createAdminClient } from '@/lib/supabaseServer';
import { getAuthUser } from '@/lib/v2/authUser';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { checkRateLimit, getClientIp } from '@/lib/rateLimiter';
import { PLAN_PRICING } from '@/lib/v2/planLimits';
import { dbError } from '@/lib/v2/apiErrors';
import { normalizeNit } from '@skylog/domain';
import { logAudit } from '@/lib/v2/auditLog';

export async function POST(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });
  if (!(await checkRateLimit(`org-nueva:${user.id}:${getClientIp(request)}`, { limit: 5, windowMs: 3_600_000 })).allowed) {
    return Response.json({ error: 'Demasiados intentos. Intenta más tarde.' }, { status: 429 });
  }

  const { error: resolveError, personId, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene una Persona vinculada' }, { status: 404 });
  if (!(memberships || []).some((m) => ['admin', 'superadmin'].includes(m.role))) {
    return Response.json({ error: 'Solo el Gerente General de una organización puede crear otra.' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const companyName = String(body?.companyName || '').trim();
  const nit = normalizeNit(body?.nit);
  const nitType = String(body?.nitType || '').trim().slice(0, 20) || null;
  if (companyName.length < 2) return Response.json({ error: 'Escribe el nombre de la organización.' }, { status: 400 });
  if (companyName.length > 150) return Response.json({ error: 'El nombre es demasiado largo (máximo 150 caracteres).' }, { status: 400 });
  if (!/^[A-Z0-9]{5,20}$/.test(nit)) return Response.json({ error: 'Escribe un NIT o documento válido (entre 5 y 20 caracteres).' }, { status: 400 });

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('v2_create_organization_for_person', {
    p: { person_id: personId, company_name: companyName, nit, nit_type: nitType, email: user.email || null, trial_days: PLAN_PRICING.piloto.monthly.trialDays },
  });
  if (error) {
    if (/ya existe una organización/i.test(error.message)) {
      return Response.json({ error: 'Ya existe una organización registrada con ese NIT.' }, { status: 409 });
    }
    // Función aún no aplicada en la base: la migración la pega el dueño en el SQL Editor.
    if (/v2_create_organization_for_person/.test(error.message) && /(does not exist|could not find|schema cache)/i.test(error.message)) {
      return Response.json({ error: 'Falta aplicar en la base la migración 20261222120000 (crear organización adicional).' }, { status: 503 });
    }
    return dbError(error, 'organizacion/nueva');
  }
  await logAudit({ organizationId: data.organization_id, action: 'create', module: 'Organización', entityLabel: `Organización creada desde una cuenta existente: ${companyName}` });
  return Response.json({ ok: true, organizationId: data.organization_id });
}
