import { describe, it, expect } from 'vitest';
import {
  resolveInternalToleranceZone,
  validateMatrixCompleteness,
  evaluateInternalHazard,
  normalizeApprovalRules,
  requiredApproverForZone,
  isAcceptanceComplete,
  canApproveRisk,
  DEFAULT_APPROVAL_RULES,
} from './internalRiskMatrix.js';

const tolerability = [
  { probabilityCode: 5, severityCode: 'A', zone: 'inaceptable' },
  { probabilityCode: 1, severityCode: 'E', zone: 'aceptable' },
];

describe('resolveInternalToleranceZone', () => {
  it('encuentra una celda configurada', () => {
    expect(resolveInternalToleranceZone(tolerability, 5, 'A')).toEqual({ zone: 'inaceptable', configured: true });
  });

  it('reporta no configurado si la celda no existe', () => {
    expect(resolveInternalToleranceZone(tolerability, 3, 'C')).toEqual({ zone: null, configured: false });
  });
});

describe('validateMatrixCompleteness', () => {
  it('detecta combinaciones faltantes', () => {
    const result = validateMatrixCompleteness(
      [{ code: 5 }, { code: 1 }],
      [{ code: 'A' }, { code: 'E' }],
      tolerability
    );
    expect(result.complete).toBe(false);
    expect(result.missing).toContainEqual({ probabilityCode: 5, severityCode: 'E' });
  });

  it('confirma una matriz completa', () => {
    const full = [
      { probabilityCode: 1, severityCode: 'A', zone: 'x' },
      { probabilityCode: 1, severityCode: 'E', zone: 'x' },
    ];
    const result = validateMatrixCompleteness([{ code: 1 }], [{ code: 'A' }, { code: 'E' }], full);
    expect(result.complete).toBe(true);
  });
});

describe('evaluateInternalHazard', () => {
  it('evalúa solo el inicial si no hay residual', () => {
    const result = evaluateInternalHazard({ tolerability, probabilityCode: 5, severityCode: 'A' });
    expect(result.initialZone).toBe('inaceptable');
    expect(result.residualZone).toBeNull();
  });

  it('evalúa inicial y residual cuando ambos vienen', () => {
    const result = evaluateInternalHazard({
      tolerability,
      probabilityCode: 5,
      severityCode: 'A',
      residualProbabilityCode: 1,
      residualSeverityCode: 'E',
    });
    expect(result.initialZone).toBe('inaceptable');
    expect(result.residualZone).toBe('aceptable');
    expect(result.configured).toBe(true);
  });
});

describe('normalizeApprovalRules', () => {
  it('completa zonas faltantes con el valor por defecto', () => {
    expect(normalizeApprovalRules({})).toEqual(DEFAULT_APPROVAL_RULES);
  });

  it('respeta un aprobador válido declarado por la organización', () => {
    const r = normalizeApprovalRules({ tolerable: 'jefe_pilotos', inaceptable: 'sag' });
    expect(r.tolerable).toBe('jefe_pilotos');
    expect(r.inaceptable).toBe('sag');
    expect(r.aceptable).toBe('auto');
  });

  it('descarta un aprobador no reconocido y usa el por defecto', () => {
    expect(normalizeApprovalRules({ tolerable: 'inventado' }).tolerable).toBe('gerente_sms');
  });
});

describe('requiredApproverForZone', () => {
  it('devuelve el aprobador de la zona', () => {
    expect(requiredApproverForZone({ inaceptable: 'srb' }, 'inaceptable')).toBe('srb');
  });
  it('null si la zona no existe o no está evaluada', () => {
    expect(requiredApproverForZone({}, null)).toBeNull();
    expect(requiredApproverForZone({}, 'zona_rara')).toBeNull();
  });
});

describe('isAcceptanceComplete', () => {
  const rules = { aceptable: 'auto', tolerable: 'gerente_sms', inaceptable: 'srb' };

  it('sin zona evaluada no está completa', () => {
    expect(isAcceptanceComplete({}, rules).reason).toBe('sin_zona');
  });

  it('una zona automática (aceptable) queda completa sin aprobación', () => {
    const r = isAcceptanceComplete({ initialZone: 'aceptable' }, rules);
    expect(r.complete).toBe(true);
    expect(r.needsApproval).toBe(false);
  });

  it('evalúa la zona residual, no la inicial', () => {
    const r = isAcceptanceComplete({ initialZone: 'inaceptable', residualZone: 'aceptable' }, rules);
    expect(r.zone).toBe('aceptable');
    expect(r.complete).toBe(true);
  });

  it('una zona que exige aprobación sin aprobador registrado no está completa', () => {
    const r = isAcceptanceComplete({ residualZone: 'inaceptable' }, rules);
    expect(r.complete).toBe(false);
    expect(r.needsApproval).toBe(true);
    expect(r.requiredApprover).toBe('srb');
    expect(r.reason).toBe('falta_aprobacion');
  });

  it('completa cuando el aprobador registrado coincide con el rol exigido', () => {
    const r = isAcceptanceComplete({ residualZone: 'tolerable', acceptedBy: 'p1', acceptedRole: 'gerente_sms' }, rules);
    expect(r.complete).toBe(true);
  });

  it('rechaza si el rol que aprobó no es el exigido', () => {
    const r = isAcceptanceComplete({ residualZone: 'inaceptable', acceptedBy: 'p1', acceptedRole: 'gerente_sms' }, rules);
    expect(r.complete).toBe(false);
    expect(r.reason).toBe('rol_incorrecto');
  });
});

describe('canApproveRisk', () => {
  it('auto no se aprueba manualmente', () => {
    expect(canApproveRisk('auto', { role: 'admin' })).toBe(false);
  });
  it('rol exacto aprueba su capacidad', () => {
    expect(canApproveRisk('gerente_sms', { role: 'gerente_sms' })).toBe(true);
    expect(canApproveRisk('gerente_sms', { role: 'piloto' })).toBe(false);
  });
  it('el Gerente General (admin) aprueba cualquier capacidad de rol', () => {
    expect(canApproveRisk('jefe_pilotos', { role: 'admin' })).toBe(true);
  });
  it('comité: gestores y jefe de pilotos por rol', () => {
    expect(canApproveRisk('srb', { role: 'gerente_sms' })).toBe(true);
    expect(canApproveRisk('sag', { role: 'jefe_pilotos' })).toBe(true);
  });
  it('comité: integrante solo si pertenece a ese comité', () => {
    expect(canApproveRisk('srb', { role: 'piloto', committees: ['srb'] })).toBe(true);
    expect(canApproveRisk('srb', { role: 'piloto', committees: ['sag'] })).toBe(false);
  });
});
