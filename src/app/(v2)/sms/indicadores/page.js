'use client';

// Skylog V2.0 — SMS, Indicadores (SPI), Fase 3 del Asistente de implantación
// ("Aseguramiento" — 40-sms.md §5.2). Primer módulo real construido sobre las
// APIs ya existentes (`/api/sms/indicators*`), que hasta ahora no tenían
// ninguna pantalla en V2. Cálculo (tasas/líneas de alerta/meta/activación)
// siempre server-side (packages/domain/safetyIndicators.js) — esta página
// solo muestra lo que la API ya calculó, nunca recalcula nada por su cuenta.
//
// Restyle (2026-10-01, a pedido del usuario — "se ve plano, no continúa con
// el diseño que traíamos"): migrado del shell `PageHero`/`KPIStrip` de
// `@skylog/ui` (el único rezagado junto con Evaluación de Riesgo) al mismo
// lenguaje visual `SectionHero`/`StatCard` + tarjetas de icono-color ya
// establecido en Objetivos/Mejora Continua/Capacitación SMS/MSMS — sin
// cambios de lógica, solo de presentación.
import { useCallback, useEffect, useState } from 'react';
import { SectionHero, StatCard } from '../../_components/SectionHero';
import { Field, Button } from '@skylog/ui';
import { MONTH_LABELS, DEFENSE_TYPE_LABELS } from '@/lib/safetyIndicatorStats';
import { fetchDutyContext, pickOrganizationId } from '@/lib/v2/dutyContextClient';
import { generateIndicatorsReportPdf } from '@/lib/v2/reportGenerators';

const now = new Date();
const CURRENT_YEAR = now.getFullYear();
const CURRENT_MONTH = now.getMonth() + 1;

// Tipos de medición de un indicador (ver migración 20261209 y el dominio).
const MEASUREMENT_LABELS = {
  rate_cycles: 'Tasa por mil ciclos de vuelo',
  rate_other: 'Tasa por otro denominador',
  count: 'Conteo (número)',
  percentage: 'Porcentaje (%)',
};
const DENOMINATOR_UNIT_LABELS = {
  ciclos_vuelo: 'ciclos de vuelo',
  horas_vuelo: 'horas de vuelo',
  horas_hombre: 'horas-hombre',
  operaciones: 'operaciones',
};
const isRate = (mt) => mt === 'rate_cycles' || mt === 'rate_other';
// Unidad con la que se muestra el valor del mes.
const valueUnit = (mt) => (mt === 'percentage' ? '%' : mt === 'count' ? '' : '‰');
// Etiqueta del campo numérico principal al capturar el dato del mes.
const numeratorLabel = (mt) => (mt === 'count' ? 'Cantidad' : mt === 'percentage' ? 'Numerador' : 'Eventos');
// Etiqueta del campo del denominador (solo rate_other / percentage).
const denominatorLabel = (ind) =>
  ind.measurement_type === 'percentage'
    ? 'Base (total)'
    : `Denominador (${DENOMINATOR_UNIT_LABELS[ind.denominator_unit] || 'horas de vuelo'})`;
const needsDenominator = (ind) => ind.measurement_type === 'rate_other' || ind.measurement_type === 'percentage';

function IndicatorDetail({ indicator, organizationId, isManager, hazards = [], onUpdated }) {
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: indicator.name,
    hazardId: indicator.hazard_id || '',
    measurementType: indicator.measurement_type || 'rate_cycles',
    denominatorUnit: indicator.denominator_unit || 'horas_vuelo',
    targetType: indicator.target_type || (isRate(indicator.measurement_type || 'rate_cycles') ? 'improvement' : 'fixed'),
    targetValue: indicator.target_value ?? '',
    targetDirection: indicator.target_direction || 'lower_better',
    expectedImprovementPct: indicator.expected_improvement_pct ?? '',
    active: indicator.active,
  });
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [monthly, setMonthly] = useState([]);
  const [monthlyForm, setMonthlyForm] = useState({ year: CURRENT_YEAR, month: CURRENT_MONTH, events: '', denominator: '' });
  const [monthlyBusy, setMonthlyBusy] = useState(false);
  const [monthlyError, setMonthlyError] = useState(null);

  const [analysis, setAnalysis] = useState(null);
  const [analysisError, setAnalysisError] = useState(null);
  const [analysisBusy, setAnalysisBusy] = useState(false);

  const [actionPlans, setActionPlans] = useState([]);
  const [planForm, setPlanForm] = useState({ defenseType: 'T', rootCause: '', triggerUnderControl: '', plan: '', officialDocument: '', executionDays: '' });
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState(null);

  const loadMonthly = useCallback(async () => {
    const res = await fetch(`/api/sms/indicators/monthly?indicatorId=${indicator.id}`);
    const data = await res.json();
    if (res.ok) setMonthly(data.monthly || []);
  }, [indicator.id]);

  const loadActionPlans = useCallback(async () => {
    const res = await fetch(`/api/sms/indicators/action-plans?indicatorId=${indicator.id}`);
    const data = await res.json();
    if (res.ok) setActionPlans(data.actionPlans || []);
  }, [indicator.id]);

  useEffect(() => {
    loadMonthly();
    loadActionPlans();
  }, [loadMonthly, loadActionPlans]);

  async function handleEditSubmit(e) {
    e.preventDefault();
    setEditBusy(true);
    setEditError(null);
    try {
      // En un indicador oficial el nombre y la medición son inmutables (taxonomía
      // MAUT: tasa por mil ciclos); sí se puede editar su meta. En un KPI propio
      // se edita todo: nombre, cómo se mide y la meta.
      const mt = indicator.is_official ? 'rate_cycles' : editForm.measurementType;
      const tt = isRate(mt) ? editForm.targetType : 'fixed';
      const payload = {
        indicatorId: indicator.id,
        organizationId,
        active: editForm.active,
        measurementType: mt,
        denominatorUnit: editForm.denominatorUnit,
        targetType: tt,
        targetValue: editForm.targetValue === '' ? null : Number(editForm.targetValue),
        targetDirection: editForm.targetDirection,
        expectedImprovementPct: editForm.expectedImprovementPct === '' ? null : Number(editForm.expectedImprovementPct),
      };
      if (!indicator.is_official) {
        payload.name = editForm.name;
        payload.hazardId = editForm.hazardId || null;
      }
      const res = await fetch('/api/sms/indicators', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando el indicador');
      setEditOpen(false);
      if (onUpdated) await onUpdated();
    } catch (e) {
      setEditError(e.message);
    } finally {
      setEditBusy(false);
    }
  }

  async function handleDelete() {
    setDeleteBusy(true);
    setEditError(null);
    try {
      const res = await fetch('/api/sms/indicators', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ indicatorId: indicator.id, organizationId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Error eliminando el KPI');
      setConfirmDelete(false);
      setEditOpen(false);
      if (onUpdated) await onUpdated();
    } catch (e) {
      setEditError(e.message);
    } finally {
      setDeleteBusy(false);
    }
  }

  async function handleMonthlySubmit(e) {
    e.preventDefault();
    setMonthlyBusy(true);
    setMonthlyError(null);
    try {
      const res = await fetch('/api/sms/indicators/monthly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          indicatorId: indicator.id,
          year: Number(monthlyForm.year),
          month: Number(monthlyForm.month),
          events: Number(monthlyForm.events),
          denominator: needsDenominator(indicator) ? Number(monthlyForm.denominator) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando el dato mensual');
      setMonthlyForm((f) => ({ ...f, events: '', denominator: '' }));
      await loadMonthly();
    } catch (e) {
      setMonthlyError(e.message);
    } finally {
      setMonthlyBusy(false);
    }
  }

  async function handleAnalysis() {
    setAnalysisBusy(true);
    setAnalysisError(null);
    setAnalysis(null);
    try {
      const res = await fetch(`/api/sms/indicators/analysis?indicatorId=${indicator.id}&year=${CURRENT_YEAR}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error calculando el análisis');
      setAnalysis(data);
    } catch (e) {
      setAnalysisError(e.message);
    } finally {
      setAnalysisBusy(false);
    }
  }

  async function handlePlanSubmit(e) {
    e.preventDefault();
    setPlanBusy(true);
    setPlanError(null);
    try {
      const res = await fetch('/api/sms/indicators/action-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          indicatorId: indicator.id,
          defenseType: planForm.defenseType,
          rootCause: planForm.rootCause,
          triggerUnderControl: planForm.triggerUnderControl,
          plan: planForm.plan,
          officialDocument: planForm.officialDocument || null,
          executionDays: planForm.executionDays ? Number(planForm.executionDays) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error registrando el plan de acción');
      setPlanForm({ defenseType: 'T', rootCause: '', triggerUnderControl: '', plan: '', officialDocument: '', executionDays: '' });
      await loadActionPlans();
    } catch (e) {
      setPlanError(e.message);
    } finally {
      setPlanBusy(false);
    }
  }

  return (
    <div className="mt-3 pt-4 border-t border-navy-50 space-y-5">
      {/* Editar el indicador */}
      {isManager && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-navy-500 uppercase tracking-wide">Editar indicador</p>
            <button
              type="button"
              onClick={() => {
                setEditError(null);
                setEditForm({
                  name: indicator.name,
                  hazardId: indicator.hazard_id || '',
                  measurementType: indicator.measurement_type || 'rate_cycles',
                  denominatorUnit: indicator.denominator_unit || 'horas_vuelo',
                  targetType: indicator.target_type || (isRate(indicator.measurement_type || 'rate_cycles') ? 'improvement' : 'fixed'),
                  targetValue: indicator.target_value ?? '',
                  targetDirection: indicator.target_direction || 'lower_better',
                  expectedImprovementPct: indicator.expected_improvement_pct ?? '',
                  active: indicator.active,
                });
                setEditOpen((v) => !v);
              }}
              className="flex items-center gap-1 text-xs font-semibold text-primary-700 hover:text-primary-800"
            >
              <span className="material-symbols-outlined text-[15px]">{editOpen ? 'close' : 'edit'}</span>
              {editOpen ? 'Cancelar' : 'Editar'}
            </button>
          </div>
          {editOpen && (
            <form onSubmit={handleEditSubmit} className="bg-navy-50/60 rounded-xl p-2.5 space-y-2">
              <div className="flex flex-wrap items-end gap-2">
                <Field
                  label="Nombre"
                  value={indicator.is_official ? indicator.name : editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  className="flex-1 min-w-[220px]"
                  disabled={indicator.is_official}
                  required={!indicator.is_official}
                />
                {indicator.is_official ? (
                  <Field label="Cómo se mide" value="Tasa por mil ciclos de vuelo (oficial)" className="w-64" disabled />
                ) : (
                  <Field
                    as="select"
                    label="Cómo se mide"
                    value={editForm.measurementType}
                    onChange={(e) => {
                      const mt = e.target.value;
                      setEditForm((f) => ({ ...f, measurementType: mt, targetType: isRate(mt) ? f.targetType : 'fixed' }));
                    }}
                    className="w-56"
                  >
                    <option value="count">Conteo (número)</option>
                    <option value="percentage">Porcentaje (%)</option>
                    <option value="rate_cycles">Tasa por mil ciclos de vuelo</option>
                    <option value="rate_other">Tasa por otro denominador</option>
                  </Field>
                )}
                {!indicator.is_official && editForm.measurementType === 'rate_other' && (
                  <Field
                    as="select"
                    label="Denominador"
                    value={editForm.denominatorUnit}
                    onChange={(e) => setEditForm((f) => ({ ...f, denominatorUnit: e.target.value }))}
                    className="w-44"
                  >
                    {Object.entries(DENOMINATOR_UNIT_LABELS).map(([k, l]) => (
                      <option key={k} value={k}>{l}</option>
                    ))}
                  </Field>
                )}
              </div>

              <div className="flex flex-wrap items-end gap-2">
                {isRate(editForm.measurementType) && (
                  <Field
                    as="select"
                    label="Tipo de meta"
                    value={editForm.targetType}
                    onChange={(e) => setEditForm((f) => ({ ...f, targetType: e.target.value }))}
                    className="w-48"
                  >
                    <option value="improvement">% de mejora (metodología MAUT)</option>
                    <option value="fixed">Valor fijo</option>
                  </Field>
                )}
                {isRate(editForm.measurementType) && editForm.targetType === 'improvement' ? (
                  <Field
                    label="Mejora esperada (0,1 = 10%)"
                    type="number"
                    step="any"
                    value={editForm.expectedImprovementPct}
                    onChange={(e) => setEditForm((f) => ({ ...f, expectedImprovementPct: e.target.value }))}
                    className="w-48"
                  />
                ) : (
                  <>
                    <Field
                      label={`Meta (${valueUnit(editForm.measurementType) || 'número'})`}
                      type="number"
                      step="any"
                      value={editForm.targetValue}
                      onChange={(e) => setEditForm((f) => ({ ...f, targetValue: e.target.value }))}
                      className="w-40"
                      required
                    />
                    <Field
                      as="select"
                      label="Dirección"
                      value={editForm.targetDirection}
                      onChange={(e) => setEditForm((f) => ({ ...f, targetDirection: e.target.value }))}
                      className="w-44"
                    >
                      <option value="higher_better">Más es mejor (≥ meta)</option>
                      <option value="lower_better">Menos es mejor (≤ meta)</option>
                    </Field>
                  </>
                )}
                {!indicator.is_official && (
                  <Field
                    as="select"
                    label="Peligro que mide (opcional)"
                    value={editForm.hazardId}
                    onChange={(e) => setEditForm((f) => ({ ...f, hazardId: e.target.value }))}
                    className="w-64"
                  >
                    <option value="">— Ninguno —</option>
                    {hazards.map((h) => (
                      <option key={h.id} value={h.id}>{h.description.length > 60 ? `${h.description.slice(0, 60)}…` : h.description}</option>
                    ))}
                  </Field>
                )}
                <label className="flex items-center gap-1.5 text-xs font-semibold text-navy-600 mb-3">
                  <input
                    type="checkbox"
                    checked={editForm.active}
                    onChange={(e) => setEditForm((f) => ({ ...f, active: e.target.checked }))}
                    className="rounded border-navy-300"
                  />
                  Activo
                </label>
                <Button type="submit" disabled={editBusy} className="mb-3 text-xs px-3 py-1.5">
                  {editBusy ? 'Guardando…' : 'Guardar cambios'}
                </Button>
              </div>
              {indicator.is_official && (
                <p className="text-[11px] text-navy-400">
                  En un SPI oficial el nombre y la medición (tasa por mil ciclos, MAUT-1.0-22-005) son fijos; puedes ajustar la meta, su tipo y si está activo.
                </p>
              )}
              {!indicator.is_official && editForm.measurementType !== indicator.measurement_type && (
                <p className="text-[11px] text-amber-600">
                  Cambiar cómo se mide no recalcula los datos ya capturados (quedan con su valor histórico). Revisa los meses anteriores si cambia la unidad.
                </p>
              )}
              {editError && <p className="text-xs text-red-600">{editError}</p>}

              {!indicator.is_official && (
                <div className="mt-1 pt-2.5 border-t border-navy-100">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => { setEditError(null); setConfirmDelete(true); }}
                      className="flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700"
                    >
                      <span className="material-symbols-outlined text-[15px]">delete</span>
                      Eliminar este KPI
                    </button>
                  ) : (
                    <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 space-y-2">
                      <p className="text-[11px] text-red-700">
                        Se eliminará <strong>{indicator.name}</strong> junto con sus avances mensuales, planes de acción y el vínculo con cualquier objetivo. Esta acción no se puede deshacer.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDelete}
                          disabled={deleteBusy}
                          className="text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md px-3 py-1.5 disabled:opacity-60"
                        >
                          {deleteBusy ? 'Eliminando…' : 'Sí, eliminar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          disabled={deleteBusy}
                          className="text-xs font-semibold text-navy-600 hover:text-navy-800"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </form>
          )}
        </div>
      )}

      {/* Datos mensuales */}
      <div>
        <p className="text-xs font-bold text-navy-500 uppercase tracking-wide mb-1">Datos mensuales</p>
        <p className="text-[11px] text-navy-400 mb-2">
          Medición: <span className="font-semibold text-navy-600">{MEASUREMENT_LABELS[indicator.measurement_type] || MEASUREMENT_LABELS.rate_cycles}</span>
          {indicator.measurement_type === 'rate_cycles' && ' — usa los “ciclos de vuelo del mes” de arriba como denominador.'}
        </p>
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {monthly.map((m) => {
            const v = Number(m.value ?? m.rate);
            const unit = valueUnit(indicator.measurement_type);
            return (
              <span key={`${m.year}-${m.month}`} className="flex items-center gap-1 text-[11px] font-semibold bg-blue-50 text-blue-700 rounded-full px-2.5 py-1">
                {MONTH_LABELS[m.month - 1]} {m.year}
                <span className="text-blue-400">·</span>
                {indicator.measurement_type === 'count' ? v : `${v.toFixed(2)}${unit}`}
              </span>
            );
          })}
          {monthly.length === 0 && <span className="text-xs text-navy-300">Sin datos capturados todavía.</span>}
        </div>
        {isManager && (
          <form onSubmit={handleMonthlySubmit} className="flex flex-wrap items-end gap-2 bg-navy-50/60 rounded-xl p-2.5">
            <Field label="Año" type="number" value={monthlyForm.year} onChange={(e) => setMonthlyForm((f) => ({ ...f, year: e.target.value }))} className="w-24" />
            <Field as="select" label="Mes" value={monthlyForm.month} onChange={(e) => setMonthlyForm((f) => ({ ...f, month: e.target.value }))} className="w-32">
              {MONTH_LABELS.map((l, i) => (
                <option key={l} value={i + 1}>
                  {l}
                </option>
              ))}
            </Field>
            <Field label={numeratorLabel(indicator.measurement_type)} type="number" min="0" value={monthlyForm.events} onChange={(e) => setMonthlyForm((f) => ({ ...f, events: e.target.value }))} className="w-28" required />
            {needsDenominator(indicator) && (
              <Field label={denominatorLabel(indicator)} type="number" min="0" step="any" value={monthlyForm.denominator} onChange={(e) => setMonthlyForm((f) => ({ ...f, denominator: e.target.value }))} className="w-40" required />
            )}
            <Button type="submit" disabled={monthlyBusy} className="mb-3 text-xs px-3 py-1.5">
              {monthlyBusy ? 'Guardando…' : 'Guardar'}
            </Button>
          </form>
        )}
        {monthlyError && <p className="text-xs text-red-600 mt-1">{monthlyError}</p>}
      </div>

      {/* Análisis (líneas de alerta / meta / activación) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-bold text-navy-500 uppercase tracking-wide">Análisis {CURRENT_YEAR}</p>
          <button
            type="button"
            onClick={handleAnalysis}
            disabled={analysisBusy}
            className="flex items-center gap-1 text-xs font-semibold text-primary-700 hover:text-primary-800"
          >
            <span className="material-symbols-outlined text-[15px]">insights</span>
            {analysisBusy ? 'Calculando…' : 'Calcular'}
          </button>
        </div>
        {analysisError && <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-2.5 py-1.5">{analysisError}</p>}
        {analysis && analysis.mode === 'fixed' && (
          <div className="space-y-2">
            <div className="bg-violet-50 border border-violet-100 rounded-xl px-3 py-2 text-center">
              <p className="text-[10px] font-bold text-violet-400 uppercase tracking-wide">
                Meta ({analysis.direction === 'higher_better' ? 'más es mejor' : 'menos es mejor'})
              </p>
              <p className="text-sm font-black text-violet-700">
                {analysis.target != null
                  ? `${analysis.direction === 'higher_better' ? '≥ ' : '≤ '}${Number(analysis.target).toFixed(indicator.measurement_type === 'count' ? 0 : 2)}${valueUnit(indicator.measurement_type)}`
                  : '—'}
              </p>
            </div>
            <div
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                analysis.activation?.triggered ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{analysis.activation?.triggered ? 'warning' : 'check_circle'}</span>
              {analysis.activation?.triggered ? 'Meta incumplida en al menos un mes del año' : 'Meta cumplida en todos los meses capturados'}
            </div>
          </div>
        )}
        {analysis && analysis.mode !== 'fixed' && analysis.alertLines && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { label: 'Línea 1', value: analysis.alertLines.line1 },
                { label: 'Línea 2', value: analysis.alertLines.line2 },
                { label: 'Línea 3', value: analysis.alertLines.line3 },
                { label: 'Meta', value: analysis.target },
              ].map((s) => (
                <div key={s.label} className="bg-violet-50 border border-violet-100 rounded-xl px-2.5 py-2 text-center">
                  <p className="text-[10px] font-bold text-violet-400 uppercase tracking-wide">{s.label}</p>
                  <p className="text-sm font-black text-violet-700">{s.value != null ? Number(s.value).toFixed(3) : '—'}</p>
                </div>
              ))}
            </div>
            <div
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                analysis.activation?.triggered ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{analysis.activation?.triggered ? 'warning' : 'check_circle'}</span>
              {analysis.activation?.triggered ? `Alerta activada — ${analysis.activation.condition}` : 'Sin alerta activada'}
            </div>
          </div>
        )}
      </div>

      {/* Planes de acción */}
      <div>
        <p className="text-xs font-bold text-navy-500 uppercase tracking-wide mb-2">Planes de acción</p>
        {actionPlans.length === 0 ? (
          <p className="text-xs text-navy-300 mb-2">Sin planes de acción registrados.</p>
        ) : (
          <div className="space-y-1.5 mb-2.5">
            {actionPlans.map((p) => (
              <div key={p.id} className="flex items-start gap-2.5 bg-amber-50/70 border border-amber-100 rounded-xl px-3 py-2">
                <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-amber-500 text-white shrink-0 shadow-sm">
                  <span className="material-symbols-outlined text-[15px]">build</span>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-navy">
                    {DEFENSE_TYPE_LABELS[p.defense_type] || p.defense_type} — <span className="font-medium text-navy-600">{p.plan}</span>
                  </p>
                  <p className="text-[11px] text-navy-400 mt-0.5">Causa raíz: {p.root_cause}</p>
                </div>
              </div>
            ))}
          </div>
        )}
        {isManager && (
          <form onSubmit={handlePlanSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 bg-navy-50/60 rounded-xl p-2.5">
            <Field as="select" label="Tipo de defensa" value={planForm.defenseType} onChange={(e) => setPlanForm((f) => ({ ...f, defenseType: e.target.value }))}>
              {Object.entries(DEFENSE_TYPE_LABELS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Field>
            <Field
              label="Documento oficial (opcional)"
              value={planForm.officialDocument}
              onChange={(e) => setPlanForm((f) => ({ ...f, officialDocument: e.target.value }))}
            />
            <Field label="Causa raíz" value={planForm.rootCause} onChange={(e) => setPlanForm((f) => ({ ...f, rootCause: e.target.value }))} required />
            <Field
              label="Desencadenante bajo control"
              value={planForm.triggerUnderControl}
              onChange={(e) => setPlanForm((f) => ({ ...f, triggerUnderControl: e.target.value }))}
              required
            />
            <Field
              as="textarea"
              label="Plan"
              value={planForm.plan}
              onChange={(e) => setPlanForm((f) => ({ ...f, plan: e.target.value }))}
              rows={2}
              className="sm:col-span-2"
              required
            />
            <Field label="Días de ejecución (opcional)" type="number" value={planForm.executionDays} onChange={(e) => setPlanForm((f) => ({ ...f, executionDays: e.target.value }))} />
            <div className="flex items-end mb-3">
              <Button type="submit" disabled={planBusy} className="text-xs px-3 py-1.5">
                {planBusy ? 'Guardando…' : 'Registrar plan'}
              </Button>
            </div>
            {planError && <p className="text-xs text-red-600 sm:col-span-2">{planError}</p>}
          </form>
        )}
      </div>
    </div>
  );
}

export default function IndicadoresPage() {
  const [context, setContext] = useState(null);
  const [organizationId, setOrganizationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [indicators, setIndicators] = useState([]);
  const [seedBusy, setSeedBusy] = useState(false);
  const [newIndicator, setNewIndicator] = useState({
    name: '',
    measurementType: 'count',
    denominatorUnit: 'horas_vuelo',
    targetType: 'fixed',
    targetValue: '',
    targetDirection: 'higher_better',
    expectedImprovementPct: '',
    hazardId: '',
  });
  const [hazards, setHazards] = useState([]);
  const [newBusy, setNewBusy] = useState(false);
  const [newError, setNewError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [tab, setTab] = useState('spi'); // 'spi' (oficiales) | 'kpi' (propios) — pestañas para no mezclarlos

  const [pdfBusy, setPdfBusy] = useState(false);
  const [cycles, setCycles] = useState([]);
  const [cycleForm, setCycleForm] = useState({ year: CURRENT_YEAR, month: CURRENT_MONTH, cycles: '' });
  const [cycleBusy, setCycleBusy] = useState(false);
  const [cycleError, setCycleError] = useState(null);

  const currentOrg = context?.organizations?.find((o) => o.id === organizationId);
  const isManager = currentOrg?.permissions?.['R2'] === 'edit';
  // Pestaña activa: se muestra solo una familia a la vez para no mezclar SPI y KPI.
  const visible = indicators.filter((i) => (tab === 'spi' ? i.is_official : !i.is_official));

  const loadIndicators = useCallback(async (orgId) => {
    if (!orgId) return;
    const res = await fetch(`/api/sms/indicators?organizationId=${orgId}`);
    const data = await res.json();
    if (res.ok) setIndicators(data.indicators || []);
  }, []);

  const loadCycles = useCallback(async (orgId) => {
    if (!orgId) return;
    const res = await fetch(`/api/sms/indicators/cycles?organizationId=${orgId}&year=${CURRENT_YEAR}`);
    const data = await res.json();
    if (res.ok) setCycles(data.monthlyCycles || []);
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchDutyContext();
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error cargando contexto');
        setContext(data);
        const firstOrgId = pickOrganizationId(data);
        setOrganizationId(firstOrgId);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const loadHazards = useCallback(async (orgId) => {
    if (!orgId) return;
    const res = await fetch(`/api/sms/hazards?organizationId=${orgId}`);
    const data = await res.json();
    if (res.ok) setHazards(data.hazards || []);
  }, []);

  useEffect(() => {
    if (!organizationId) return;
    loadIndicators(organizationId);
    loadCycles(organizationId);
    loadHazards(organizationId);
  }, [organizationId, loadIndicators, loadCycles, loadHazards]);

  async function handleSeed() {
    setSeedBusy(true);
    try {
      const res = await fetch('/api/sms/indicators/seed-official', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId }),
      });
      const data = await res.json();
      if (res.ok) await loadIndicators(organizationId);
      else setError(data.error);
    } finally {
      setSeedBusy(false);
    }
  }

  async function handleDownloadPdf() {
    setPdfBusy(true);
    try {
      const res = await fetch(`/api/sms/indicators/export?organizationId=${organizationId}&as=json`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo preparar el reporte');
      await generateIndicatorsReportPdf(data.indicators, data.monthly, {
        orgName: currentOrg?.name,
        logoUrl: currentOrg?.logoUrl,
        format: { code: 'SMS-IND', version: '1.0' },
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setPdfBusy(false);
    }
  }

  async function handleNewIndicator(e) {
    e.preventDefault();
    setNewBusy(true);
    setNewError(null);
    try {
      const res = await fetch('/api/sms/indicators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          name: newIndicator.name,
          measurementType: newIndicator.measurementType,
          denominatorUnit: newIndicator.denominatorUnit,
          targetType: isRate(newIndicator.measurementType) ? newIndicator.targetType : 'fixed',
          targetValue: newIndicator.targetValue === '' ? null : Number(newIndicator.targetValue),
          targetDirection: newIndicator.targetDirection,
          expectedImprovementPct: newIndicator.expectedImprovementPct ? Number(newIndicator.expectedImprovementPct) : null,
          hazardId: newIndicator.hazardId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error creando el indicador');
      setNewIndicator({ name: '', measurementType: 'count', denominatorUnit: 'horas_vuelo', targetType: 'fixed', targetValue: '', targetDirection: 'higher_better', expectedImprovementPct: '', hazardId: '' });
      await loadIndicators(organizationId);
    } catch (e) {
      setNewError(e.message);
    } finally {
      setNewBusy(false);
    }
  }

  async function handleCycleSubmit(e) {
    e.preventDefault();
    setCycleBusy(true);
    setCycleError(null);
    try {
      const res = await fetch('/api/sms/indicators/cycles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, year: Number(cycleForm.year), month: Number(cycleForm.month), cycles: Number(cycleForm.cycles) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando los ciclos');
      setCycleForm((f) => ({ ...f, cycles: '' }));
      await loadCycles(organizationId);
    } catch (e) {
      setCycleError(e.message);
    } finally {
      setCycleBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-navy-400">Cargando…</p>;

  if (!context?.personId) {
    return (
      <div>
        <SectionHero eyebrow="SMS" title="Indicadores (SPI/KPI)" description="SPI oficiales de la Aerocivil y KPI propios que miden los objetivos." />
        <p className="text-sm text-navy-400 mt-4">Esta cuenta no tiene todavía un registro de Persona vinculado.</p>
      </div>
    );
  }

  const officialCount = indicators.filter((i) => i.is_official).length;
  const ownCount = indicators.filter((i) => !i.is_official).length;

  return (
    <div className="space-y-6">
      <SectionHero
        eyebrow="SMS"
        title="Indicadores (SPI/KPI)"
        description="SPI: los indicadores oficiales de la Aerocivil. KPI: los propios de la organización, que miden los objetivos. Líneas de alerta, meta y planes de acción sobre datos mensuales reales."
      />

      {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <StatCard icon="verified" color="primary" label="SPI (oficiales)" value={officialCount} />
        <StatCard icon="add_chart" color="blue" label="KPI (propios)" value={ownCount} />
        <StatCard icon="event_available" color="violet" label="Meses con ciclos capturados" value={cycles.length} />
      </div>

      {/* Ciclos de vuelo del mes — denominador único */}
      <div className="rounded-2xl border border-navy-100 bg-gradient-to-br from-sky-50 to-white overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-navy-50">
          <span className="flex items-center justify-center w-10 h-10 rounded-xl shrink-0 shadow-sm bg-sky-500 text-white">
            <span className="material-symbols-outlined text-xl">sync_alt</span>
          </span>
          <div>
            <p className="text-sm font-bold text-navy">Ciclos de vuelo del mes</p>
            <p className="text-xs text-navy-400">Denominador único compartido por todos los indicadores de esta organización</p>
          </div>
        </div>
        <div className="p-5 bg-white/60">
          <div className="flex flex-wrap gap-1.5 mb-3">
            {cycles.map((c) => (
              <span key={`${c.year}-${c.month}`} className="text-[11px] font-semibold bg-sky-50 text-sky-700 rounded-full px-2.5 py-1">
                {MONTH_LABELS[c.month - 1]} {c.year}: {c.cycles} ciclos
              </span>
            ))}
            {cycles.length === 0 && <span className="text-xs text-navy-300">Sin ciclos capturados en {CURRENT_YEAR}.</span>}
          </div>
          {isManager && (
            <form onSubmit={handleCycleSubmit} className="flex flex-wrap items-end gap-2">
              <Field label="Año" type="number" value={cycleForm.year} onChange={(e) => setCycleForm((f) => ({ ...f, year: e.target.value }))} className="w-24" />
              <Field as="select" label="Mes" value={cycleForm.month} onChange={(e) => setCycleForm((f) => ({ ...f, month: e.target.value }))} className="w-32">
                {MONTH_LABELS.map((l, i) => (
                  <option key={l} value={i + 1}>
                    {l}
                  </option>
                ))}
              </Field>
              <Field label="Ciclos" type="number" min="0" value={cycleForm.cycles} onChange={(e) => setCycleForm((f) => ({ ...f, cycles: e.target.value }))} className="w-24" required />
              <Button type="submit" disabled={cycleBusy} className="mb-3 text-xs px-3 py-1.5">
                {cycleBusy ? 'Guardando…' : 'Guardar'}
              </Button>
            </form>
          )}
          {cycleError && <p className="text-xs text-red-600">{cycleError}</p>}
        </div>
      </div>

      {/* Catálogo de indicadores */}
      <div className="rounded-2xl border border-navy-100 bg-gradient-to-br from-primary-50 to-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-navy-50">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex items-center justify-center w-10 h-10 rounded-xl shrink-0 shadow-sm bg-primary text-white">
              <span className="material-symbols-outlined text-xl">monitoring</span>
            </span>
            <div>
              <p className="text-sm font-bold text-navy">Catálogo de indicadores</p>
              <p className="text-xs text-navy-400">{tab === 'spi' ? 'SPI — indicadores oficiales de la Aerocivil (MAUT-1.0-22-005)' : 'KPI — indicadores propios de la organización, miden los objetivos'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(officialCount > 0 || ownCount > 0) && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={pdfBusy}
                  className="flex items-center gap-1.5 bg-primary hover:bg-primary-600 text-white px-3 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                  title="Descargar el formato PDF de indicadores y avances (encabezado de marca; incluye los que están en cero o sin datos)"
                >
                  <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                  {pdfBusy ? 'Generando…' : 'Descargar PDF'}
                </button>
                <a
                  href={`/api/sms/indicators/export?organizationId=${organizationId}`}
                  className="flex items-center gap-1.5 bg-navy-50 hover:bg-navy-100 text-navy-700 px-3 py-2 rounded-xl text-xs font-bold transition-colors"
                  title="Descargar en Excel con encabezado de formato (incluye los que están en cero o sin datos)"
                >
                  <span className="material-symbols-outlined text-[16px]">table_view</span>
                  Excel
                </a>
              </>
            )}
            {isManager && tab === 'spi' && officialCount === 0 && (
              <button
                type="button"
                onClick={handleSeed}
                disabled={seedBusy}
                className="flex items-center gap-1.5 bg-primary hover:bg-primary-600 text-white px-3 py-2 rounded-xl text-xs font-bold transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                {seedBusy ? 'Sembrando…' : 'Sembrar catálogo oficial (11)'}
              </button>
            )}
          </div>
        </div>

        {/* Pestañas: SPI (oficiales) · KPI (propios) — una familia a la vez */}
        <div className="flex gap-1 px-5 pt-3 border-b border-navy-50">
          {[
            { key: 'spi', label: 'SPI · Oficiales', count: officialCount, active: 'border-primary text-primary-700', dot: 'bg-primary' },
            { key: 'kpi', label: 'KPI · Propios', count: ownCount, active: 'border-blue-500 text-blue-700', dot: 'bg-blue-500' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => { setTab(t.key); setExpandedId(null); }}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 -mb-px transition-colors ${tab === t.key ? t.active : 'border-transparent text-navy-400 hover:text-navy-600'}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${t.dot}`} />
              {t.label}
              <span className="text-[10px] font-semibold text-navy-400 bg-navy-100 rounded-full px-1.5 py-0.5">{t.count}</span>
            </button>
          ))}
        </div>

        <div className="p-5 bg-white/60">
          {visible.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 text-center rounded-2xl border border-dashed border-navy-200 bg-navy-50/50 py-10 px-6">
              <span className="flex items-center justify-center w-12 h-12 rounded-2xl bg-white shadow-sm text-navy-300">
                <span className="material-symbols-outlined text-2xl">monitoring</span>
              </span>
              <p className="text-sm font-semibold text-navy">{tab === 'spi' ? 'Sin SPI oficiales todavía' : 'Sin KPI propios todavía'}</p>
              {isManager && <p className="text-xs text-navy-400">{tab === 'spi' ? 'Siembra el catálogo oficial (11) con el botón de arriba.' : 'Agrega un KPI propio en el formulario de abajo.'}</p>}
            </div>
          ) : (
            <div className="space-y-2">
              {visible.map((ind) => {
                const expanded = expandedId === ind.id;
                return (
                  <div key={ind.id} className="bg-white rounded-xl border border-navy-100 overflow-hidden">
                    <button type="button" onClick={() => setExpandedId(expanded ? null : ind.id)} className="w-full flex items-center justify-between gap-3 px-3.5 py-3 text-left">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 shadow-sm ${ind.is_official ? 'bg-primary text-white' : 'bg-blue-500 text-white'}`}>
                          <span className="material-symbols-outlined text-base">{ind.is_official ? 'verified' : 'add_chart'}</span>
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-navy truncate">{ind.name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            {ind.is_official ? (
                              <>
                                <span className="text-[10px] font-semibold text-primary-700 bg-primary-50 rounded-full px-1.5 py-0.5">SPI</span>
                                {ind.taxonomy_code && <span className="text-[10px] font-mono text-primary-600">{ind.taxonomy_code}</span>}
                              </>
                            ) : (
                              <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 rounded-full px-1.5 py-0.5">KPI</span>
                            )}
                            {!ind.is_official && (
                              <span className="text-[10px] font-medium text-navy-500 bg-navy-50 rounded-full px-1.5 py-0.5">
                                {MEASUREMENT_LABELS[ind.measurement_type] || MEASUREMENT_LABELS.rate_cycles}
                              </span>
                            )}
                            {ind.target_type === 'fixed' && ind.target_value != null ? (
                              <span className="text-[10px] text-navy-400">
                                Meta: {ind.target_direction === 'higher_better' ? '≥ ' : '≤ '}
                                {Number(ind.target_value).toFixed(ind.measurement_type === 'count' ? 0 : 2)}{valueUnit(ind.measurement_type)}
                              </span>
                            ) : ind.expected_improvement_pct != null ? (
                              <span className="text-[10px] text-navy-400">Meta mejora: {(Number(ind.expected_improvement_pct) * 100).toFixed(0)}%</span>
                            ) : null}
                            {ind.active === false && (
                              <span className="text-[10px] font-semibold text-navy-500 bg-navy-100 rounded-full px-1.5 py-0.5">Inactivo</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-navy-300 text-lg shrink-0">{expanded ? 'expand_less' : 'expand_more'}</span>
                    </button>
                    {expanded && (
                      <div className="px-3.5 pb-3.5">
                        <IndicatorDetail indicator={ind} organizationId={organizationId} isManager={isManager} hazards={hazards} onUpdated={() => loadIndicators(organizationId)} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {isManager && tab === 'kpi' && (
            <form onSubmit={handleNewIndicator} className="mt-4 pt-4 border-t border-navy-50 space-y-2">
              <div className="flex flex-wrap items-end gap-2">
                <Field
                  label="Nuevo KPI (propio)"
                  value={newIndicator.name}
                  onChange={(e) => setNewIndicator((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Ej. Capacitaciones SMS dictadas en el mes"
                  className="flex-1 min-w-[220px]"
                  required
                />
                <Field
                  as="select"
                  label="Cómo se mide"
                  value={newIndicator.measurementType}
                  onChange={(e) => {
                    const mt = e.target.value;
                    setNewIndicator((f) => ({ ...f, measurementType: mt, targetType: isRate(mt) ? f.targetType : 'fixed' }));
                  }}
                  className="w-56"
                >
                  <option value="count">Conteo (número)</option>
                  <option value="percentage">Porcentaje (%)</option>
                  <option value="rate_cycles">Tasa por mil ciclos de vuelo</option>
                  <option value="rate_other">Tasa por otro denominador</option>
                </Field>
                {newIndicator.measurementType === 'rate_other' && (
                  <Field
                    as="select"
                    label="Denominador"
                    value={newIndicator.denominatorUnit}
                    onChange={(e) => setNewIndicator((f) => ({ ...f, denominatorUnit: e.target.value }))}
                    className="w-44"
                  >
                    {Object.entries(DENOMINATOR_UNIT_LABELS).map(([k, l]) => (
                      <option key={k} value={k}>{l}</option>
                    ))}
                  </Field>
                )}
              </div>

              <div className="flex flex-wrap items-end gap-2">
                {isRate(newIndicator.measurementType) && (
                  <Field
                    as="select"
                    label="Tipo de meta"
                    value={newIndicator.targetType}
                    onChange={(e) => setNewIndicator((f) => ({ ...f, targetType: e.target.value }))}
                    className="w-48"
                  >
                    <option value="improvement">% de mejora (metodología MAUT)</option>
                    <option value="fixed">Valor fijo</option>
                  </Field>
                )}
                {isRate(newIndicator.measurementType) && newIndicator.targetType === 'improvement' ? (
                  <Field
                    label="Mejora esperada (0,1 = 10%)"
                    type="number"
                    step="any"
                    value={newIndicator.expectedImprovementPct}
                    onChange={(e) => setNewIndicator((f) => ({ ...f, expectedImprovementPct: e.target.value }))}
                    className="w-48"
                  />
                ) : (
                  <>
                    <Field
                      label={`Meta (${valueUnit(newIndicator.measurementType) || 'número'})`}
                      type="number"
                      step="any"
                      value={newIndicator.targetValue}
                      onChange={(e) => setNewIndicator((f) => ({ ...f, targetValue: e.target.value }))}
                      className="w-40"
                      required
                    />
                    <Field
                      as="select"
                      label="Dirección"
                      value={newIndicator.targetDirection}
                      onChange={(e) => setNewIndicator((f) => ({ ...f, targetDirection: e.target.value }))}
                      className="w-44"
                    >
                      <option value="higher_better">Más es mejor (≥ meta)</option>
                      <option value="lower_better">Menos es mejor (≤ meta)</option>
                    </Field>
                  </>
                )}
                <Field
                  as="select"
                  label="Peligro que mide (opcional)"
                  value={newIndicator.hazardId}
                  onChange={(e) => setNewIndicator((f) => ({ ...f, hazardId: e.target.value }))}
                  className="w-64"
                >
                  <option value="">— Ninguno —</option>
                  {hazards.map((h) => (
                    <option key={h.id} value={h.id}>{h.description.length > 60 ? `${h.description.slice(0, 60)}…` : h.description}</option>
                  ))}
                </Field>
                <Button type="submit" disabled={newBusy || !newIndicator.name.trim()} className="mb-3 text-xs px-3 py-1.5">
                  {newBusy ? 'Creando…' : 'Agregar KPI'}
                </Button>
              </div>
              <p className="text-[11px] text-navy-400">Si enlazas el KPI a un peligro, aparecerá en su tarjeta dentro de <a className="underline" href="/sms/riesgos">Gestión del riesgo</a>.</p>
            </form>
          )}
          {newError && <p className="text-xs text-red-600 mt-1">{newError}</p>}
        </div>
      </div>
    </div>
  );
}
