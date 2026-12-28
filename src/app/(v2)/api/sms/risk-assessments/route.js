// Skylog V2.0 — F3. Evaluación probabilidad/severidad/mitigación/residual de
// un peligro, contra la matriz de riesgo YA CONFIGURADA de la organización
// (risk_matrices — regla C3). `initial_zone`/`residual_zone` se calculan
// server-side con evaluateInternalHazard() — nunca se confía en el valor que
// mande el cliente (regla S2).
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { evaluateInternalHazard, isAcceptanceComplete, canApproveRisk, requiredApproverForZone, normalizeApprovalRules } from '@skylog/domain';
import { membershipsCanEdit } from '@/lib/v2/permissions';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';
import { createNotifications } from '@/lib/v2/notify';

// Aprobadores por rol → se avisa a ese rol; por comité (srb/sag) → a las personas
// del comité. Si no hay nadie en el comité, cae al Gerente SMS como respaldo.
const APPROVER_ROLE = { admin: 'admin', jefe_pilotos: 'jefe_pilotos', gerente_sms: 'gerente_sms' };

export async function POST(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { hazardId, probabilityCode, severityCode, mitigation, residualProbabilityCode, residualSeverityCode } = body;
  if (!hazardId || probabilityCode == null || !severityCode) {
    return Response.json({ error: 'hazardId, probabilityCode y severityCode son requeridos' }, { status: 400 });
  }

  const { error: resolveError, personId, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene un registro de Persona vinculado todavía' }, { status: 404 });

  const { data: hazard, error: hazardError } = await supabase
    .from('hazards')
    .select('id, organization_id, description')
    .eq('id', hazardId)
    .maybeSingle();
  if (hazardError) return Response.json({ error: 'Error verificando el peligro' }, { status: 500 });
  if (!hazard) return Response.json({ error: 'Peligro no encontrado' }, { status: 404 });
  if (!membershipsCanEdit(memberships, hazard.organization_id, 'P3')) {
    return Response.json({ error: 'Solo un gestor puede evaluar un peligro' }, { status: 403 });
  }

  const { data: matrix, error: matrixError } = await supabase
    .from('risk_matrices')
    .select('tolerability, approval_rules')
    .eq('organization_id', hazard.organization_id)
    .maybeSingle();
  if (matrixError) return Response.json({ error: 'Error leyendo la matriz de riesgo' }, { status: 500 });
  if (!matrix) return Response.json({ error: 'Esta organización todavía no configuró su matriz de riesgo (POST /api/sms/risk-matrix)' }, { status: 409 });

  const evaluation = evaluateInternalHazard({
    tolerability: matrix.tolerability,
    probabilityCode,
    severityCode,
    residualProbabilityCode,
    residualSeverityCode,
  });
  if (!evaluation.configured) {
    return Response.json({ error: 'La combinación evaluada no tiene una celda configurada en la matriz de riesgo' }, { status: 409 });
  }

  const { data, error } = await supabase
    .from('risk_assessments')
    .insert({
      hazard_id: hazardId,
      organization_id: hazard.organization_id,
      probability_code: probabilityCode,
      severity_code: severityCode,
      initial_zone: evaluation.initialZone,
      mitigation: mitigation || null,
      residual_probability_code: residualProbabilityCode || null,
      residual_severity_code: residualSeverityCode || null,
      residual_zone: evaluation.residualZone,
      // Zona efectiva sobre la que se decidirá la aceptación (residual si hay
      // mitigación, si no la inicial). La aprobación se registra luego (PATCH).
      acceptance_zone: evaluation.residualZone || evaluation.initialZone || null,
      created_by: personId,
    })
    .select()
    .single();
  if (error) return dbError(error, 'sms/risk-assessments');

  // Si la zona efectiva exige aprobación, avisar por la campana al rol/comité
  // aprobador (mejor esfuerzo; nunca rompe la evaluación).
  try {
    const rules = normalizeApprovalRules(matrix.approval_rules || {});
    const effectiveZone = evaluation.residualZone || evaluation.initialZone || null;
    const approver = effectiveZone ? requiredApproverForZone(rules, effectiveZone) : null;
    if (approver && approver !== 'auto') {
      const notif = {
        organizationId: hazard.organization_id,
        type: 'sms_riesgo_aprobacion',
        title: 'Riesgo por aprobar',
        body: `El peligro «${hazard.description || ''}» quedó en zona ${effectiveZone} y requiere tu aprobación.`,
        link: '/sms/riesgos',
        actorPersonId: personId,
        dedupeKey: `riesgo-aprobacion:${data.id}`,
      };
      if (APPROVER_ROLE[approver]) {
        notif.roles = [APPROVER_ROLE[approver]];
      } else {
        // Comité (srb/sag): a sus integrantes; si no hay, respaldo al Gerente SMS.
        const { data: cm } = await supabase
          .from('sms_committee_members')
          .select('person_id')
          .eq('organization_id', hazard.organization_id)
          .eq('committee', approver);
        const personIds = (cm || []).map((c) => c.person_id);
        if (personIds.length) notif.personIds = personIds;
        else notif.roles = ['gerente_sms'];
      }
      await createNotifications(notif);
    }
  } catch (e) {
    console.error('[risk-assessments] aviso de aprobación falló:', e.message);
  }

  return Response.json({ riskAssessment: data });
}

// Registra la DECISIÓN de aceptación/aprobación de un riesgo ya evaluado. El
// dominio decide quién puede aprobar según la zona efectiva y la regla
// configurada de la organización (approval_rules). Una zona 'auto' no requiere
// este paso; una zona que exige aprobación solo la acepta el rol/comité
// correspondiente (regla S2: la autoridad para aceptar no la pone el cliente).
export async function PATCH(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { assessmentId, note } = body;
  if (!assessmentId) return Response.json({ error: 'assessmentId es requerido' }, { status: 400 });

  const { error: resolveError, personId, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene un registro de Persona vinculado todavía' }, { status: 404 });

  const { data: assessment, error: loadError } = await supabase
    .from('risk_assessments')
    .select('id, organization_id, initial_zone, residual_zone')
    .eq('id', assessmentId)
    .maybeSingle();
  if (loadError) return Response.json({ error: 'Error leyendo la evaluación' }, { status: 500 });
  if (!assessment) return Response.json({ error: 'Evaluación no encontrada' }, { status: 404 });

  const membership = (memberships || []).find((m) => m.organization_id === assessment.organization_id);
  if (!membership) return Response.json({ error: 'No perteneces a esta organización' }, { status: 403 });

  const { data: matrix, error: matrixError } = await supabase
    .from('risk_matrices')
    .select('approval_rules')
    .eq('organization_id', assessment.organization_id)
    .maybeSingle();
  if (matrixError) return Response.json({ error: 'Error leyendo la matriz de riesgo' }, { status: 500 });
  const approvalRules = matrix?.approval_rules || {};

  const effectiveZone = assessment.residual_zone || assessment.initial_zone || null;
  const approver = requiredApproverForZone(approvalRules, effectiveZone);
  if (!approver) return Response.json({ error: 'La evaluación no tiene una zona válida para aceptar' }, { status: 409 });
  if (approver === 'auto') {
    return Response.json({ error: 'Esta zona no requiere aprobación explícita; ya se considera aceptada' }, { status: 409 });
  }

  // Para un aprobador de comité, reunir los comités del aprobador en esta org.
  let committees = [];
  if (approver === 'srb' || approver === 'sag') {
    const { data: cm } = await supabase
      .from('sms_committee_members')
      .select('committee')
      .eq('organization_id', assessment.organization_id)
      .eq('person_id', personId);
    committees = (cm || []).map((c) => c.committee);
  }

  if (!canApproveRisk(approver, { role: membership.role, committees })) {
    const who = approver === 'srb' || approver === 'sag' ? `del comité ${approver.toUpperCase()}` : `con rol ${approver}`;
    return Response.json({ error: `Un riesgo en zona ${effectiveZone} solo lo puede aprobar quien actúa ${who}` }, { status: 403 });
  }

  const { data, error } = await supabase
    .from('risk_assessments')
    .update({
      acceptance_zone: effectiveZone,
      accepted_by: personId,
      accepted_role: approver,
      accepted_at: new Date().toISOString(),
      acceptance_note: note ? String(note).slice(0, 2000) : null,
    })
    .eq('id', assessmentId)
    .eq('organization_id', assessment.organization_id)
    .select()
    .single();
  if (error) return dbError(error, 'sms/risk-assessments');

  const status = isAcceptanceComplete(
    { initialZone: data.initial_zone, residualZone: data.residual_zone, acceptedBy: data.accepted_by, acceptedRole: data.accepted_role },
    approvalRules
  );
  return Response.json({ riskAssessment: data, acceptance: status });
}
