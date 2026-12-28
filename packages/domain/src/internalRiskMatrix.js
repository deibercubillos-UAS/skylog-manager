// internalRiskMatrix — la matriz de riesgo del SMS interno de la organización:
// CONFIGURABLE (regla C3, 01-reglas.md §5b), a diferencia de riskAnalysis.js
// (MAUT-5.0-12-055, fija por la autoridad, regla C2). Nunca deben mezclarse —
// son dos entidades distintas (18-analisis-riesgos-vuelo.md R1).
//
// Sin semilla OACI Doc 9859 hardcodeada a propósito: 40-sms.md §5.2 dice que
// "hoy se siembra OACI Doc 9859, se conserva", pero los valores exactos de esa
// semilla no están verificados contra una fuente en docs/skylog-v2/ — fabricar
// probabilidad/severidad/tolerabilidad "OACI" sin haber leído el documento
// violaría la regla V1 (no fabricar contenido normativo). Cada organización
// configura su propia matriz desde cero hasta que se consiga y verifique esa
// fuente (pendiente, documentado en 51-bitacora.md).

/**
 * Resuelve la zona de tolerabilidad para una combinación probabilidad×severidad
 * contra la matriz YA CONFIGURADA por la organización — nunca una tabla fija
 * (a diferencia de riskAnalysis.js#toleranceZone). `tolerability` es un array
 * de { probabilityCode, severityCode, zone }.
 */
export function resolveInternalToleranceZone(tolerability, probabilityCode, severityCode) {
  const cell = (tolerability || []).find(
    (c) => c.probabilityCode === probabilityCode && c.severityCode === severityCode
  );
  if (!cell) {
    return { zone: null, configured: false };
  }
  return { zone: cell.zone, configured: true };
}

/**
 * Valida que una matriz tenga una celda por cada combinación de los niveles
 * declarados de probabilidad/severidad — una matriz incompleta no debe usarse
 * para evaluar peligros reales (dejaría combinaciones sin criterio).
 */
export function validateMatrixCompleteness(probabilityLevels, severityLevels, tolerability) {
  const missing = [];
  for (const p of probabilityLevels || []) {
    for (const s of severityLevels || []) {
      const found = (tolerability || []).some((c) => c.probabilityCode === p.code && c.severityCode === s.code);
      if (!found) missing.push({ probabilityCode: p.code, severityCode: s.code });
    }
  }
  return { complete: missing.length === 0, missing };
}

/**
 * Evalúa un peligro registrado contra la matriz configurada de la
 * organización. `residual` es opcional — solo se evalúa si se proveen ambos
 * códigos residuales.
 */
export function evaluateInternalHazard({ tolerability, probabilityCode, severityCode, residualProbabilityCode, residualSeverityCode }) {
  const initial = resolveInternalToleranceZone(tolerability, probabilityCode, severityCode);
  if (!residualProbabilityCode || !residualSeverityCode) {
    return { initialZone: initial.zone, configured: initial.configured, residualZone: null };
  }
  const residual = resolveInternalToleranceZone(tolerability, residualProbabilityCode, residualSeverityCode);
  return { initialZone: initial.zone, configured: initial.configured && residual.configured, residualZone: residual.zone };
}

// —— Criterio de aceptación del riesgo (configurable por organización, C3) ——
// Cada zona exige un aprobador, que la organización define en approval_rules.
// 'auto' = la zona no requiere una aprobación explícita (típico de Aceptable).
export const RISK_ZONES = ['aceptable', 'tolerable', 'inaceptable'];
export const RISK_APPROVERS = ['auto', 'admin', 'jefe_pilotos', 'gerente_sms', 'srb', 'sag'];

// Valor por defecto cuando la organización aún no configuró su regla: la zona
// Aceptable es automática; Tolerable la aprueba el Gerente SMS; Inaceptable el
// comité (SRB). Es un punto de partida sensato, no una norma de la autoridad.
export const DEFAULT_APPROVAL_RULES = Object.freeze({
  aceptable: 'auto',
  tolerable: 'gerente_sms',
  inaceptable: 'srb',
});

/**
 * Normaliza la regla de aprobación de una organización: toma los valores
 * válidos declarados y completa con el valor por defecto las zonas faltantes o
 * con un aprobador no reconocido. Devuelve siempre las tres zonas.
 */
export function normalizeApprovalRules(approvalRules) {
  const out = {};
  for (const zone of RISK_ZONES) {
    const v = approvalRules && approvalRules[zone];
    out[zone] = RISK_APPROVERS.includes(v) ? v : DEFAULT_APPROVAL_RULES[zone];
  }
  return out;
}

/**
 * Aprobador exigido por una zona dada, según la regla de la organización.
 * Devuelve uno de RISK_APPROVERS, o null si la zona no existe/no está evaluada.
 */
export function requiredApproverForZone(approvalRules, zone) {
  if (!zone || !RISK_ZONES.includes(zone)) return null;
  return normalizeApprovalRules(approvalRules)[zone];
}

/**
 * ¿La aceptación de un peligro está completa? Se evalúa sobre su zona
 * EFECTIVA (la residual si existe, si no la inicial). Si esa zona exige un
 * aprobador distinto de 'auto', la aceptación solo está completa cuando se
 * registró quién aceptó (accepted_by) con el rol correcto (accepted_role).
 *
 * `assessment`: { initialZone, residualZone, acceptedBy, acceptedRole }.
 * Devuelve { complete, zone, requiredApprover, needsApproval, reason }.
 */
export function isAcceptanceComplete(assessment, approvalRules) {
  const a = assessment || {};
  const zone = a.residualZone || a.initialZone || null;
  if (!zone) {
    return { complete: false, zone: null, requiredApprover: null, needsApproval: false, reason: 'sin_zona' };
  }
  const requiredApprover = requiredApproverForZone(approvalRules, zone);
  const needsApproval = requiredApprover != null && requiredApprover !== 'auto';
  if (!needsApproval) {
    return { complete: true, zone, requiredApprover, needsApproval: false, reason: null };
  }
  if (!a.acceptedBy) {
    return { complete: false, zone, requiredApprover, needsApproval: true, reason: 'falta_aprobacion' };
  }
  if (a.acceptedRole && a.acceptedRole !== requiredApprover) {
    return { complete: false, zone, requiredApprover, needsApproval: true, reason: 'rol_incorrecto' };
  }
  return { complete: true, zone, requiredApprover, needsApproval: true, reason: null };
}

/**
 * ¿Una persona puede aprobar el riesgo en la capacidad que exige la zona?
 * - approver de rol ('admin'|'jefe_pilotos'|'gerente_sms'): su rol debe
 *   coincidir; el Gerente General ('admin') puede aprobar cualquier capacidad
 *   de rol por ser la máxima autoridad de la organización.
 * - approver de comité ('srb'|'sag'): lo registra quien participa en ese comité
 *   (gestores y Jefe de Pilotos por rol, o integrante del comité).
 * `auto` no se aprueba manualmente.
 * `actor`: { role, committees }.
 */
export function canApproveRisk(approver, actor) {
  const role = actor && actor.role;
  const committees = (actor && actor.committees) || [];
  if (!approver || approver === 'auto') return false;
  if (approver === 'srb' || approver === 'sag') {
    if (['admin', 'superadmin', 'gerente_sms', 'jefe_pilotos'].includes(role)) return true;
    return Array.isArray(committees) && committees.includes(approver);
  }
  if (!RISK_APPROVERS.includes(approver)) return false;
  if (role === 'admin' || role === 'superadmin') return true;
  return role === approver;
}
