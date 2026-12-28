'use client';

// Skylog V2.0 — SMS · Gestión del riesgo (pantalla unificada). Reúne en un
// solo lugar, por cada peligro, todo su ciclo: identificación, evaluación
// contra la matriz (zona inicial/residual, server-side), controles con avances
// y evidencia, el CRITERIO DE ACEPTACIÓN (quién aprueba según la zona y la
// regla configurable de la organización) y el KPI que lo mide con su avance.
// Antes esto estaba partido entre "Tarjeta de riesgo" y "Matriz de peligros".
//
// La zona la calcula el servidor (evaluateInternalHazard) y la autoridad para
// aceptar la impone el servidor (canApproveRisk); el cliente solo muestra.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { SectionHero, StatCard } from '../../_components/SectionHero';
import IconSelectField from '../../_components/IconSelectField';
import DocumentSlot from '../../_components/DocumentSlot';
import AvanceEvidence from './_AvanceEvidence';
import { Field, Button } from '@skylog/ui';
import {
  DEFAULT_PROBABILITY_LEVELS,
  DEFAULT_SEVERITY_LEVELS,
  buildDefaultTolerability,
  ZONE_STYLES,
  ZONE_CYCLE,
} from '@/lib/v2/riskMatrixDefaults';
import {
  normalizeApprovalRules,
  requiredApproverForZone,
  canApproveRisk,
} from '@skylog/domain';
import { fetchDutyContext, pickOrganizationId } from '@/lib/v2/dutyContextClient';
import { generateHazardRiskPdf } from '@/lib/v2/reportGenerators';

const ZONES = Object.entries(ZONE_STYLES).map(([value, s]) => ({ value, label: s.label, color: s.soft }));
const RISK_ZONE_LIST = ['aceptable', 'tolerable', 'inaceptable'];
const APPROVER_OPTIONS = [
  { value: 'auto', label: 'Automático (sin aprobación)' },
  { value: 'admin', label: 'Gerente General' },
  { value: 'jefe_pilotos', label: 'Jefe de Pilotos' },
  { value: 'gerente_sms', label: 'Gerente SMS' },
  { value: 'srb', label: 'Comité SRB' },
  { value: 'sag', label: 'Comité SAG' },
];
const APPROVER_LABEL = Object.fromEntries(APPROVER_OPTIONS.map((o) => [o.value, o.label]));

const CTRL_STATUS = {
  pendiente: { label: 'Pendiente', cls: 'bg-navy-100 text-navy-500 border-navy-200', dot: 'bg-navy-400' },
  en_progreso: { label: 'En progreso', cls: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
  implementado: { label: 'Implementado', cls: 'bg-blue-50 text-blue-700 border-blue-200', dot: 'bg-blue-500' },
  verificado: { label: 'Verificado', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' },
};
const CTRL_STATUS_ORDER = ['pendiente', 'en_progreso', 'implementado', 'verificado'];
const CTRL_TYPE_LABEL = { preventivo: 'Preventivo', mitigador: 'Mitigador', recuperacion: 'Recuperación' };
const MEASURE_UNIT = (mt) => (mt === 'percentage' ? '%' : mt === 'count' ? '' : '‰');
const MONTHS_ES = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function zoneMeta(zone) {
  return ZONES.find((z) => z.value === zone) || { label: zone || '—', color: 'bg-navy-100 text-navy-400' };
}
function fmtDate(d) {
  if (!d) return '—';
  return new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('es-CO');
}

function LevelListEditor({ label, levels, onChange }) {
  const [code, setCode] = useState('');
  const [text, setText] = useState('');

  function add() {
    if (!code.trim() || !text.trim()) return;
    onChange([...levels, { code: code.trim(), label: text.trim() }]);
    setCode('');
    setText('');
  }

  return (
    <div>
      <p className="text-xs font-semibold text-navy-500 mb-1.5">{label}</p>
      <div className="space-y-1 mb-2">
        {levels.map((l, i) => (
          <div key={l.code} className="flex items-center justify-between text-xs bg-navy-50 rounded-lg px-2 py-1">
            <span>
              <span className="font-mono text-navy-400">{l.code}</span> — {l.label}
            </span>
            <button type="button" onClick={() => onChange(levels.filter((_, j) => j !== i))} className="text-red-500">
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          </div>
        ))}
        {levels.length === 0 && <p className="text-xs text-navy-300">Sin niveles todavía.</p>}
      </div>
      <div className="flex gap-1.5">
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código" className="w-16 text-xs border border-navy-200 rounded px-2 py-1" />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nombre del nivel" className="flex-1 text-xs border border-navy-200 rounded px-2 py-1" />
        <button type="button" onClick={add} className="text-xs text-primary-700 font-semibold px-2">
          Agregar
        </button>
      </div>
    </div>
  );
}

function RiskMatrixPanel({ organizationId, isManager, onSaved }) {
  const [matrix, setMatrix] = useState(null);
  const [probabilityLevels, setProbabilityLevels] = useState([]);
  const [severityLevels, setSeverityLevels] = useState([]);
  const [tolerability, setTolerability] = useState([]);
  const [approvalRules, setApprovalRules] = useState(normalizeApprovalRules({}));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [missing, setMissing] = useState(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    if (!organizationId) return;
    const res = await fetch(`/api/sms/risk-matrix?organizationId=${organizationId}`);
    const data = await res.json();
    if (res.ok && data.riskMatrix) {
      setMatrix(data.riskMatrix);
      setProbabilityLevels(data.riskMatrix.probability_levels || []);
      setSeverityLevels(data.riskMatrix.severity_levels || []);
      setTolerability(data.riskMatrix.tolerability || []);
      setApprovalRules(normalizeApprovalRules(data.riskMatrix.approval_rules || {}));
    }
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  function cellZone(pCode, sCode) {
    return tolerability.find((c) => c.probabilityCode === pCode && c.severityCode === sCode)?.zone || '';
  }
  function setCellZone(pCode, sCode, zone) {
    const rest = tolerability.filter((c) => !(c.probabilityCode === pCode && c.severityCode === sCode));
    setTolerability(zone ? [...rest, { probabilityCode: pCode, severityCode: sCode, zone }] : rest);
  }
  function cycleCellZone(pCode, sCode) {
    const current = cellZone(pCode, sCode);
    const next = ZONE_CYCLE[(ZONE_CYCLE.indexOf(current) + 1) % ZONE_CYCLE.length];
    setCellZone(pCode, sCode, next);
  }

  function loadTemplate() {
    setProbabilityLevels(DEFAULT_PROBABILITY_LEVELS.map((l) => ({ ...l })));
    setSeverityLevels(DEFAULT_SEVERITY_LEVELS.map((l) => ({ ...l })));
    setTolerability(buildDefaultTolerability());
    setApprovalRules(normalizeApprovalRules({}));
  }

  async function handleSave() {
    setBusy(true);
    setError(null);
    setMissing(null);
    try {
      const res = await fetch('/api/sms/risk-matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, probabilityLevels, severityLevels, tolerability, approvalRules }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando la matriz');
      setMatrix(data.riskMatrix);
      setApprovalRules(normalizeApprovalRules(data.riskMatrix.approval_rules || {}));
      setEditing(false);
      if (!data.completeness?.complete) setMissing(data.completeness?.missing || []);
      if (onSaved) onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const hasLevels = probabilityLevels.length > 0 && severityLevels.length > 0;
  const editMode = isManager && (editing || !matrix);

  function cancelEdit() {
    if (matrix) {
      setProbabilityLevels(matrix.probability_levels || []);
      setSeverityLevels(matrix.severity_levels || []);
      setTolerability(matrix.tolerability || []);
      setApprovalRules(normalizeApprovalRules(matrix.approval_rules || {}));
    }
    setError(null);
    setMissing(null);
    setEditing(false);
  }

  return (
    <div className="rounded-2xl border border-navy-100 bg-gradient-to-br from-red-50 to-white overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-navy-50">
        <span className="flex items-center justify-center w-10 h-10 rounded-xl shrink-0 shadow-sm bg-red-500 text-white">
          <span className="material-symbols-outlined text-xl">grid_view</span>
        </span>
        <div>
          <p className="text-sm font-bold text-navy">Matriz de riesgo y criterio de aceptación</p>
          <p className="text-xs text-navy-400">Niveles de probabilidad/severidad, la tolerabilidad de cada combinación y quién aprueba cada zona</p>
        </div>
        {isManager && matrix && !editing && (
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
              <span className="material-symbols-outlined text-[13px]">check_circle</span>
              Registrada
            </span>
            <Button onClick={() => setEditing(true)} className="text-xs px-3 py-1.5">
              <span className="material-symbols-outlined text-[16px] align-middle mr-1">edit</span>
              Editar
            </Button>
          </div>
        )}
      </div>

      {!matrix && !hasLevels && (
        <div className="mx-4 mt-4 mb-4 rounded-xl border border-dashed border-primary-200 bg-primary-50/50 p-5 text-center">
          <span className="material-symbols-outlined text-3xl text-primary-500">grid_view</span>
          <p className="text-xs font-semibold text-navy mt-1.5">Aún no configuras tu matriz de evaluación de riesgo</p>
          <p className="text-[11px] text-navy-400 max-w-md mx-auto mt-1">
            Puedes partir de una plantilla de referencia (5 niveles de probabilidad × 5 de severidad) y personalizarla luego —
            no es un formato oficial, es solo un punto de partida para que lo ajustes a tu organización.
          </p>
          {isManager && (
            <button
              type="button"
              onClick={loadTemplate}
              className="inline-flex items-center gap-1.5 mt-3 bg-primary hover:bg-primary-600 text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
              Cargar plantilla de referencia
            </button>
          )}
        </div>
      )}

      {editMode && hasLevels && (
        <div className="px-4 pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <LevelListEditor label="Niveles de probabilidad" levels={probabilityLevels} onChange={setProbabilityLevels} />
            <LevelListEditor label="Niveles de severidad" levels={severityLevels} onChange={setSeverityLevels} />
          </div>
        </div>
      )}

      {hasLevels && (
        <div className={`px-4 pb-4 ${isManager ? '' : 'pt-4'}`}>
          <div className="overflow-x-auto">
            <table className="border-collapse mx-auto">
              <thead>
                <tr>
                  <th className="p-1.5"></th>
                  {severityLevels.map((s) => (
                    <th key={s.code} className="p-1.5 text-center">
                      <p className="text-[10px] font-black text-navy-400">{s.code}</p>
                      <p className="text-[9px] font-semibold text-navy-300 max-w-[64px] truncate">{s.label}</p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {probabilityLevels.map((p) => (
                  <tr key={p.code}>
                    <td className="p-1.5 text-right pr-2">
                      <p className="text-[10px] font-black text-navy-400">{p.code}</p>
                      <p className="text-[9px] font-semibold text-navy-300 max-w-[80px] truncate">{p.label}</p>
                    </td>
                    {severityLevels.map((s) => {
                      const zone = cellZone(p.code, s.code);
                      const style = zone ? ZONE_STYLES[zone]?.solid : 'bg-navy-50 text-navy-300';
                      return (
                        <td key={s.code} className="p-1">
                          <button
                            type="button"
                            disabled={!editMode}
                            onClick={() => cycleCellZone(p.code, s.code)}
                            title={zone ? ZONE_STYLES[zone]?.label : 'Sin definir'}
                            className={`size-10 flex items-center justify-center rounded-lg text-[11px] font-black transition-all ${style} ${
                              editMode ? 'cursor-pointer hover:scale-105' : 'cursor-default'
                            }`}
                          >
                            {p.code}
                            {s.code}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-center gap-5 pt-3 mt-3 border-t border-navy-50">
            {Object.entries(ZONE_STYLES).map(([key, z]) => (
              <div key={key} className="flex items-center gap-1.5">
                <span className={`size-2.5 rounded-full ${z.dot}`} />
                <span className="text-[10px] font-semibold text-navy-400">{z.label}</span>
              </div>
            ))}
          </div>
          {editMode && <p className="text-center text-[10px] text-navy-300 pt-2">Clic en una celda para cambiar su zona de tolerabilidad</p>}

          {/* Criterio de aceptación: quién aprueba cada zona */}
          <div className="mt-4 pt-3 border-t border-navy-50">
            <p className="text-xs font-bold uppercase tracking-wide text-navy-400 mb-2">Criterio de aceptación — quién aprueba cada zona</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {RISK_ZONE_LIST.map((zone) => (
                <div key={zone} className="rounded-xl border border-navy-100 bg-white p-2.5">
                  <span className={`inline-block text-[10px] font-bold rounded-full px-2 py-0.5 mb-1.5 ${zoneMeta(zone).color}`}>{zoneMeta(zone).label}</span>
                  {editMode ? (
                    <select
                      value={approvalRules[zone]}
                      onChange={(e) => setApprovalRules((r) => ({ ...r, [zone]: e.target.value }))}
                      className="w-full text-xs border border-navy-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-300"
                    >
                      {APPROVER_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-xs font-semibold text-navy-700">{APPROVER_LABEL[approvalRules[zone]] || '—'}</p>
                  )}
                </div>
              ))}
            </div>
            <p className="text-[10px] text-navy-300 mt-1.5">Un riesgo en una zona «automática» se da por aceptado; las demás exigen que el rol o comité indicado lo apruebe en la tarjeta del peligro.</p>
          </div>

          {editMode && (
            <div className="pt-3 flex items-center gap-3">
              {error && <p className="text-xs text-red-600">{error}</p>}
              {missing && missing.length > 0 && <p className="text-xs text-amber-600">Faltan {missing.length} combinación(es) por definir.</p>}
              <div className="ml-auto flex items-center gap-2">
                {matrix && (
                  <Button variant="ghost" onClick={cancelEdit} disabled={busy} className="text-xs px-3 py-1.5">Cancelar</Button>
                )}
                <Button onClick={handleSave} disabled={busy} className="text-xs px-3 py-1.5">
                  {busy ? 'Guardando…' : 'Guardar matriz'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BarriersPanel({ organizationId, isManager, barriers, onCreated }) {
  const [form, setForm] = useState({ description: '', category: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/sms/barriers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, description: form.description, category: form.category || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error registrando la barrera');
      setForm({ description: '', category: '' });
      onCreated();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-navy-100 bg-gradient-to-br from-amber-50 to-white overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-navy-50">
        <span className="flex items-center justify-center w-10 h-10 rounded-xl shrink-0 shadow-sm bg-amber-500 text-white">
          <span className="material-symbols-outlined text-xl">shield</span>
        </span>
        <div>
          <p className="text-sm font-bold text-navy">Barreras</p>
          <p className="text-xs text-navy-400">Controles/mitigaciones declarados por la organización — los peligros pueden asociarse a una</p>
        </div>
      </div>

      <div className="p-5 bg-white/60">
        {barriers.length === 0 ? (
          <p className="text-sm text-navy-300 mb-3">Sin barreras registradas todavía.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {barriers.map((b) => (
              <span key={b.id} className="flex items-center gap-1.5 text-xs font-medium bg-amber-50 text-amber-800 rounded-full px-3 py-1.5">
                <span className="material-symbols-outlined text-[14px] text-amber-500">shield</span>
                {b.description}
                {b.category && <span className="text-amber-500">· {b.category}</span>}
              </span>
            ))}
          </div>
        )}

        {isManager && (
          <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-2">
            <Field
              label="Descripción"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Ej. Checklist pre-vuelo obligatorio"
              className="flex-1 min-w-[220px]"
              required
            />
            <Field label="Categoría (opcional)" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="w-48" />
            <Button type="submit" disabled={busy} className="mb-3 text-xs px-3 py-1.5">
              {busy ? 'Guardando…' : 'Agregar'}
            </Button>
          </form>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </div>
  );
}

// Enlace de las listas de chequeo con el nivel de riesgo (FRAT): peso por paso
// + dos umbrales total→zona. La ejecución (puntaje por vuelo) ocurre en Despacho.
function ChecklistRiskPanel({ organizationId, isManager }) {
  const [checklists, setChecklists] = useState([]);
  const [weights, setWeights] = useState({});
  const [config, setConfig] = useState(null);
  const [tol, setTol] = useState('1');
  const [ina, setIna] = useState('3');
  const [open, setOpen] = useState(false);
  const [savingThr, setSavingThr] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const [cardRes, listsRes] = await Promise.all([
      fetch(`/api/sms/risk-card?organizationId=${organizationId}`),
      fetch(`/api/checklists?organizationId=${organizationId}`),
    ]);
    const card = await cardRes.json();
    const lists = await listsRes.json();
    if (cardRes.ok) {
      setConfig(card.config);
      if (card.config) {
        setTol(String(card.config.tolerable_threshold));
        setIna(String(card.config.inaceptable_threshold));
      }
      const m = {};
      (card.weights || []).forEach((w) => { m[`${w.checklist_id}:${w.position}`] = w.weight; });
      setWeights(m);
    } else setError(card.error);
    if (listsRes.ok) setChecklists(lists.checklists || []);
  }, [organizationId]);

  useEffect(() => { load().catch((e) => setError(e.message)); }, [load]);

  const stepText = (s) => (typeof s === 'string' ? s : s?.text || String(s));
  const maxTotal = Object.values(weights).reduce((a, b) => a + (b > 0 ? b : 0), 0);
  const weightedCount = Object.keys(weights).length;
  const tolN = Number(tol);
  const inaN = Number(ina);

  async function saveThresholds() {
    setSavingThr(true); setError(null);
    try {
      const res = await fetch('/api/sms/risk-card', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, tolerableThreshold: tolN, inaceptableThreshold: inaN }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Error guardando los umbrales');
      setConfig(d.config);
    } catch (e) { setError(e.message); } finally { setSavingThr(false); }
  }

  async function saveWeight(checklistId, position, value) {
    const w = String(value).trim() === '' ? 0 : Number(value);
    if (!Number.isInteger(w) || w < 0) return;
    const key = `${checklistId}:${position}`;
    if ((weights[key] || 0) === w) return;
    setWeights((m) => { const n = { ...m }; if (w > 0) n[key] = w; else delete n[key]; return n; });
    const res = await fetch('/api/sms/risk-card/weights', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId, checklistId, position, weight: w }),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || 'No se pudo guardar el peso'); load(); }
  }

  const thresholdsValid = Number.isInteger(tolN) && tolN >= 0 && Number.isInteger(inaN) && inaN > tolN;

  return (
    <div className="rounded-2xl border border-navy-100 bg-gradient-to-br from-sky-50 to-white overflow-hidden">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center gap-3 px-5 py-4 border-b border-navy-50 text-left">
        <span className="flex items-center justify-center w-10 h-10 rounded-xl shrink-0 shadow-sm bg-sky-500 text-white">
          <span className="material-symbols-outlined text-xl">rule</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-navy">Enlace con listas de chequeo</p>
          <p className="text-xs text-navy-400">Asigna un peso a cada paso; al despachar, las respuestas «no» suman y el total define la zona y el GO/NO-GO.</p>
        </div>
        <span className="material-symbols-outlined text-navy-300">{open ? 'expand_less' : 'expand_more'}</span>
      </button>

      {open && (
        <div className="p-5 bg-white/60 space-y-5">
          {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>}

          <div className="rounded-xl border border-navy-100 bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-navy-400 mb-2">Umbrales del puntaje</p>
            {isManager ? (
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-navy-500">
                  Tolerable desde
                  <input type="number" min="0" value={tol} onChange={(e) => setTol(e.target.value)} className="mt-1 block w-24 text-sm border border-navy-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-300" />
                </label>
                <label className="text-xs text-navy-500">
                  Inaceptable desde
                  <input type="number" min="1" value={ina} onChange={(e) => setIna(e.target.value)} className="mt-1 block w-24 text-sm border border-navy-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-300" />
                </label>
                <Button onClick={saveThresholds} disabled={savingThr || !thresholdsValid} className="text-sm">
                  {savingThr ? 'Guardando…' : 'Guardar umbrales'}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-navy-600">Tolerable desde <b>{config?.tolerable_threshold ?? '—'}</b> · Inaceptable desde <b>{config?.inaceptable_threshold ?? '—'}</b></p>
            )}
            {thresholdsValid && (
              <div className="flex flex-wrap gap-1.5 mt-3 text-[11px] font-semibold">
                <span className={`rounded-full px-2 py-0.5 ${zoneMeta('aceptable').color}`}>Aceptable: 0–{tolN - 1}</span>
                <span className={`rounded-full px-2 py-0.5 ${zoneMeta('tolerable').color}`}>Tolerable: {tolN}–{inaN - 1}</span>
                <span className={`rounded-full px-2 py-0.5 ${zoneMeta('inaceptable').color}`}>Inaceptable: ≥ {inaN}</span>
                <span className="rounded-full px-2 py-0.5 bg-navy-100 text-navy-500">Puntaje máximo posible: {maxTotal}</span>
              </div>
            )}
            {thresholdsValid && maxTotal > 0 && maxTotal < inaN && (
              <p className="text-[11px] text-amber-600 mt-2">El puntaje máximo posible ({maxTotal}) no alcanza el umbral inaceptable ({inaN}): ninguna combinación llegaría a NO-GO.</p>
            )}
          </div>

          {checklists.length === 0 ? (
            <p className="text-xs text-navy-400">No hay listas de chequeo. Créalas en <a className="underline" href="/listas-de-chequeo">Listas de chequeo</a> y vuelve para asignarles peso.</p>
          ) : (
            <div className="space-y-3">
              {!isManager && <p className="text-[11px] text-navy-400">Solo un gestor puede editar los pesos.</p>}
              {checklists.map((cl) => {
                const steps = Array.isArray(cl.steps) ? cl.steps : [];
                return (
                  <div key={cl.id} className="rounded-xl border border-navy-100 bg-white overflow-hidden">
                    <div className="px-4 py-2.5 bg-navy-50/40 border-b border-navy-50 flex items-center gap-2">
                      <span className="material-symbols-outlined text-base text-navy-400">{cl.icon || 'checklist'}</span>
                      <p className="text-sm font-semibold text-navy">{cl.name}</p>
                      <span className="text-[11px] text-navy-400">· {cl.category}</span>
                    </div>
                    {steps.length === 0 ? (
                      <p className="px-4 py-3 text-xs text-navy-300">Esta lista no tiene pasos.</p>
                    ) : (
                      <ul className="divide-y divide-navy-50">
                        {steps.map((s, i) => {
                          const key = `${cl.id}:${i}`;
                          const wv = weights[key] || 0;
                          return (
                            <li key={i} className="px-4 py-2 flex items-center gap-3">
                              <span className="text-sm text-navy-700 min-w-0 flex-1">{i + 1}. {stepText(s)}</span>
                              {isManager ? (
                                <input
                                  type="number" min="0" defaultValue={wv || ''} placeholder="0"
                                  onBlur={(e) => saveWeight(cl.id, i, e.target.value)}
                                  onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
                                  className="w-16 shrink-0 text-sm text-center border border-navy-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary-300"
                                  aria-label={`Peso del paso ${i + 1}`}
                                />
                              ) : (
                                <span className={`shrink-0 text-[11px] font-bold rounded-full px-2 py-0.5 ${wv > 0 ? 'bg-primary-50 text-primary-700' : 'text-navy-300'}`}>{wv > 0 ? `+${wv}` : '—'}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
              <p className="text-[11px] text-navy-400">{weightedCount} paso(s) con peso · el peso suma al puntaje cuando el piloto responde «no» en el despacho.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Tarjeta completa de UN peligro: identificación, evaluación, controles con
// evidencia, criterio de aceptación y el KPI que lo mide.
function HazardCard({ hazard, matrix, approvalRules, isManager, canApproveAs, barriers, controls, indicators, roster, currentOrg, organizationId, onChanged, onNewControl, onEditHazard, onDeleteHazard, onReviewHazard }) {
  const [expanded, setExpanded] = useState(false);
  const [evalOpen, setEvalOpen] = useState(false);
  const [evalForm, setEvalForm] = useState({ probabilityCode: '', severityCode: '', mitigation: '', residualProbabilityCode: '', residualSeverityCode: '' });
  const [evalBusy, setEvalBusy] = useState(false);
  const [error, setError] = useState(null);
  const [expandedCtrl, setExpandedCtrl] = useState(null);
  const [avance, setAvance] = useState({ note: '', pct: '' });
  const [avanceBusy, setAvanceBusy] = useState(false);
  const [acceptNote, setAcceptNote] = useState('');
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [monthlyByKpi, setMonthlyByKpi] = useState({});

  const assessments = hazard.risk_assessments || [];
  const latest = assessments[assessments.length - 1];
  const barrier = barriers.find((b) => b.id === hazard.related_barrier_id);
  const probabilityLevels = matrix?.probability_levels || [];
  const severityLevels = matrix?.severity_levels || [];
  const linkedKpis = indicators.filter((i) => !i.is_official && i.hazard_id === hazard.id);

  const effectiveZone = latest ? (latest.residual_zone || latest.initial_zone || null) : null;
  const requiredApprover = effectiveZone ? requiredApproverForZone(approvalRules, effectiveZone) : null;
  const needsApproval = requiredApprover && requiredApprover !== 'auto';
  const isAccepted = needsApproval ? !!latest?.accepted_by : !!latest;

  // Carga perezosa de los avances de los KPI vinculados al abrir la tarjeta.
  useEffect(() => {
    if (!expanded || linkedKpis.length === 0) return;
    linkedKpis.forEach((k) => {
      if (monthlyByKpi[k.id]) return;
      fetch(`/api/sms/indicators/monthly?indicatorId=${k.id}`)
        .then((r) => (r.ok ? r.json() : { monthly: [] }))
        .then((d) => setMonthlyByKpi((m) => ({ ...m, [k.id]: d.monthly || [] })))
        .catch(() => {});
    });
  }, [expanded, linkedKpis, monthlyByKpi]);

  async function handleEval(e) {
    e.preventDefault();
    setEvalBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/sms/risk-assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hazardId: hazard.id,
          probabilityCode: evalForm.probabilityCode,
          severityCode: evalForm.severityCode,
          mitigation: evalForm.mitigation || null,
          residualProbabilityCode: evalForm.residualProbabilityCode || null,
          residualSeverityCode: evalForm.residualSeverityCode || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error evaluando el peligro');
      setEvalForm({ probabilityCode: '', severityCode: '', mitigation: '', residualProbabilityCode: '', residualSeverityCode: '' });
      setEvalOpen(false);
      onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setEvalBusy(false);
    }
  }

  async function handleApprove() {
    setAcceptBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/sms/risk-assessments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assessmentId: latest.id, note: acceptNote || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo registrar la aprobación');
      setAcceptNote('');
      onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setAcceptBusy(false);
    }
  }

  async function changeStatus(control, status) {
    const res = await fetch(`/api/sms/hazard-controls/${control.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || 'No se pudo cambiar el estado'); }
    onChanged();
  }
  async function handleDeleteControl(control) {
    if (!confirm('¿Eliminar este control y todos sus avances?')) return;
    const res = await fetch(`/api/sms/hazard-controls/${control.id}`, { method: 'DELETE' });
    if (!res.ok) { const d = await res.json().catch(() => ({})); return setError(d.error); }
    onChanged();
  }
  async function handleAddAvance(control) {
    if (!avance.note.trim()) return;
    setAvanceBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/sms/control-updates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, controlId: control.id, note: avance.note, progressPct: avance.pct }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Error registrando el avance');
      setAvance({ note: '', pct: '' });
      onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setAvanceBusy(false);
    }
  }
  async function handleDeleteAvance(u) {
    if (!confirm('¿Eliminar este avance?')) return;
    const res = await fetch(`/api/sms/control-updates/${u.id}`, { method: 'DELETE' });
    if (!res.ok) { const d = await res.json().catch(() => ({})); return setError(d.error); }
    onChanged();
  }

  const acceptedPerson = roster.find((p) => p.person_id === latest?.accepted_by || p.id === latest?.accepted_by);

  return (
    <div className="bg-white rounded-2xl border border-navy-100 overflow-hidden">
      {/* Identificación */}
      <div className="px-4 py-3 bg-navy-50/40 border-b border-navy-50 flex items-start justify-between gap-3">
        <button type="button" onClick={() => setExpanded((v) => !v)} className="flex items-start gap-2.5 min-w-0 text-left">
          <span className="flex items-center justify-center w-9 h-9 rounded-xl shrink-0 bg-violet-100 text-violet-600">
            <span className="material-symbols-outlined text-xl">warning</span>
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-navy leading-snug">{hazard.description}</p>
            <p className="text-[11px] text-navy-400 mt-0.5">
              {hazard.source || 'observación'}
              {hazard.mission_type ? ` · ${hazard.mission_type}` : ''}
              {barrier ? ` · Barrera: ${barrier.description}` : ''}
              {` · ${controls.length} control${controls.length === 1 ? '' : 'es'}`}
              {linkedKpis.length > 0 ? ` · ${linkedKpis.length} KPI` : ''}
            </p>
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          {hazard.status === 'propuesto' && (
            <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-amber-100 text-amber-800">Propuesto</span>
          )}
          {hazard.status === 'rechazado' && (
            <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-navy-100 text-navy-500">Rechazado</span>
          )}
          {isManager && hazard.status === 'propuesto' && onReviewHazard && (
            <>
              <button type="button" onClick={() => onReviewHazard(hazard, 'aceptado')} className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100">Aceptar</button>
              <button type="button" onClick={() => onReviewHazard(hazard, 'rechazado')} className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-red-50 text-red-600 hover:bg-red-100">Rechazar</button>
            </>
          )}
          {latest && (
            <span className={`text-[10px] font-semibold rounded-full px-2 py-0.5 ${zoneMeta(effectiveZone).color}`}>{zoneMeta(effectiveZone).label}</span>
          )}
          {latest && needsApproval && (
            <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${isAccepted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {isAccepted ? 'Aceptado' : 'Pend. aprobación'}
            </span>
          )}
          {isManager && (
            <>
              <button type="button" onClick={() => onEditHazard(hazard)} className="w-7 h-7 flex items-center justify-center rounded-full text-navy-400 hover:bg-navy-50" aria-label="Editar peligro">
                <span className="material-symbols-outlined text-base">edit</span>
              </button>
              <button type="button" onClick={() => onDeleteHazard(hazard)} className="w-7 h-7 flex items-center justify-center rounded-full text-red-500 hover:bg-red-50" aria-label="Eliminar peligro">
                <span className="material-symbols-outlined text-base">delete</span>
              </button>
            </>
          )}
          <button type="button" onClick={() => setExpanded((v) => !v)} className="w-7 h-7 flex items-center justify-center rounded-full text-navy-300 hover:bg-navy-50" aria-label="Expandir">
            <span className="material-symbols-outlined text-base">{expanded ? 'expand_less' : 'expand_more'}</span>
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 space-y-5">
          {error && <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>}

          {/* 1 · Evaluación */}
          <section>
            <p className="text-xs font-bold uppercase tracking-wide text-navy-400 mb-2">1 · Evaluación del riesgo</p>
            {latest ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`font-semibold rounded-full px-2 py-0.5 ${zoneMeta(latest.initial_zone).color}`}>Inicial: {zoneMeta(latest.initial_zone).label}</span>
                {latest.residual_zone && (
                  <span className={`font-semibold rounded-full px-2 py-0.5 ${zoneMeta(latest.residual_zone).color}`}>Residual: {zoneMeta(latest.residual_zone).label}</span>
                )}
                {latest.mitigation && <span className="text-navy-500">· Mitigación: {latest.mitigation}</span>}
              </div>
            ) : isManager ? (
              !evalOpen ? (
                <button type="button" onClick={() => setEvalOpen(true)} className="text-xs font-semibold text-primary-700 hover:underline">Evaluar contra la matriz</button>
              ) : !matrix ? (
                <p className="text-xs text-amber-600">Configura la matriz de riesgo arriba antes de evaluar.</p>
              ) : (
                <form onSubmit={handleEval} className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 bg-navy-50/50 rounded-xl p-3">
                  <Field as="select" label="Probabilidad" value={evalForm.probabilityCode} onChange={(e) => setEvalForm((f) => ({ ...f, probabilityCode: e.target.value }))} required>
                    <option value="">Selecciona…</option>
                    {probabilityLevels.map((p) => (<option key={p.code} value={p.code}>{p.code} — {p.label}</option>))}
                  </Field>
                  <Field as="select" label="Severidad" value={evalForm.severityCode} onChange={(e) => setEvalForm((f) => ({ ...f, severityCode: e.target.value }))} required>
                    <option value="">Selecciona…</option>
                    {severityLevels.map((s) => (<option key={s.code} value={s.code}>{s.code} — {s.label}</option>))}
                  </Field>
                  <Field as="textarea" label="Mitigación (opcional)" value={evalForm.mitigation} onChange={(e) => setEvalForm((f) => ({ ...f, mitigation: e.target.value }))} rows={2} className="sm:col-span-2" />
                  <Field as="select" label="Probabilidad residual (opcional)" value={evalForm.residualProbabilityCode} onChange={(e) => setEvalForm((f) => ({ ...f, residualProbabilityCode: e.target.value }))}>
                    <option value="">—</option>
                    {probabilityLevels.map((p) => (<option key={p.code} value={p.code}>{p.code} — {p.label}</option>))}
                  </Field>
                  <Field as="select" label="Severidad residual (opcional)" value={evalForm.residualSeverityCode} onChange={(e) => setEvalForm((f) => ({ ...f, residualSeverityCode: e.target.value }))}>
                    <option value="">—</option>
                    {severityLevels.map((s) => (<option key={s.code} value={s.code}>{s.code} — {s.label}</option>))}
                  </Field>
                  <div className="sm:col-span-2 mb-1 flex gap-2">
                    <Button type="submit" disabled={evalBusy} className="text-xs px-3 py-1.5">{evalBusy ? 'Guardando…' : 'Guardar evaluación'}</Button>
                    <Button type="button" variant="ghost" onClick={() => setEvalOpen(false)} className="text-xs px-3 py-1.5">Cancelar</Button>
                  </div>
                </form>
              )
            ) : (
              <p className="text-xs text-navy-300">Sin evaluar todavía.</p>
            )}
          </section>

          {/* 2 · Controles + evidencia */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold uppercase tracking-wide text-navy-400">2 · Controles y evidencia</p>
              {isManager && (
                <button type="button" onClick={() => onNewControl(hazard.id)} className="text-xs font-bold text-primary-700 hover:text-primary-800 flex items-center gap-1">
                  <span className="material-symbols-outlined text-base">add</span>Control
                </button>
              )}
            </div>
            {controls.length === 0 ? (
              <p className="text-xs text-navy-300">Sin controles definidos para este peligro todavía.</p>
            ) : (
              <ul className="divide-y divide-navy-50 rounded-xl border border-navy-100">
                {controls.map((c) => {
                  const cExpanded = expandedCtrl === c.id;
                  return (
                    <li key={c.id} className="px-3 py-2.5">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="flex items-center justify-center w-8 h-8 rounded-lg shrink-0 bg-navy-50 text-navy-400">
                            <span className="material-symbols-outlined text-lg">shield</span>
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-navy leading-snug">{c.description}</p>
                            <p className="text-[11px] text-navy-400 mt-0.5 flex flex-wrap gap-x-2">
                              {c.control_type && <span>{CTRL_TYPE_LABEL[c.control_type]}</span>}
                              {c.responsible && <span>· {c.responsible}</span>}
                              {c.due_date && <span>· vence {fmtDate(c.due_date)}</span>}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isManager ? (
                            <select
                              value={c.status}
                              onChange={(e) => changeStatus(c, e.target.value)}
                              className={`text-[11px] font-bold uppercase tracking-wide rounded-full border px-2.5 py-1 appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary-300 ${CTRL_STATUS[c.status].cls}`}
                            >
                              {CTRL_STATUS_ORDER.map((s) => (<option key={s} value={s}>{CTRL_STATUS[s].label}</option>))}
                            </select>
                          ) : (
                            <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide rounded-full border px-2.5 py-1 ${CTRL_STATUS[c.status].cls}`}><span className={`w-1.5 h-1.5 rounded-full ${CTRL_STATUS[c.status].dot}`} />{CTRL_STATUS[c.status].label}</span>
                          )}
                          {isManager && (
                            <button type="button" onClick={() => handleDeleteControl(c)} className="w-7 h-7 flex items-center justify-center rounded-full text-red-500 hover:bg-red-50" aria-label="Eliminar control">
                              <span className="material-symbols-outlined text-base">delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <button type="button" onClick={() => { setExpandedCtrl(cExpanded ? null : c.id); setAvance({ note: '', pct: '' }); }} className="mt-2 text-xs font-semibold text-primary-700 hover:underline flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]">{cExpanded ? 'expand_less' : 'timeline'}</span>
                        {c.updates.length > 0 ? `Avances (${c.updates.length})` : 'Registrar avance'}
                      </button>

                      {cExpanded && (
                        <div className="mt-3 pl-2 border-l-2 border-navy-100 space-y-3">
                          {c.updates.length === 0 && <p className="text-xs text-navy-300">Sin avances registrados todavía.</p>}
                          {c.updates.map((u) => (
                            <div key={u.id} className="bg-navy-50/40 rounded-xl p-3">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs text-navy-700 whitespace-pre-wrap min-w-0">{u.note}</p>
                                <div className="flex items-center gap-2 shrink-0">
                                  {u.progress_pct != null && <span className="text-[11px] font-bold text-primary-700 bg-primary-50 rounded-full px-2 py-0.5">{u.progress_pct}%</span>}
                                  {isManager && (
                                    <button type="button" onClick={() => handleDeleteAvance(u)} className="text-navy-300 hover:text-red-600" aria-label="Eliminar avance">
                                      <span className="material-symbols-outlined text-[16px]">close</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                              <p className="text-[11px] text-navy-400 mt-1">{new Date(u.created_at).toLocaleDateString('es-CO')}</p>
                              {u.has_evidence && (
                                <div className="mt-2">
                                  <DocumentSlot label="Evidencia (anterior)" endpoint={`/api/sms/control-updates/${u.id}/evidence`} has={u.has_evidence} canUpload={false} canView onChanged={onChanged} />
                                </div>
                              )}
                              <AvanceEvidence update={u} isManager={isManager} roster={roster} orgName={currentOrg?.name} nit={currentOrg?.nit} logoUrl={currentOrg?.logoUrl} />
                            </div>
                          ))}

                          {isManager && (
                            <div className="bg-white border border-navy-100 rounded-xl p-3 space-y-2">
                              <textarea value={avance.note} onChange={(e) => setAvance((a) => ({ ...a, note: e.target.value }))} rows={2} placeholder="Describe el avance del control…" className="w-full text-sm bg-white border border-navy-200 rounded-lg px-3 py-2 placeholder:text-navy-300 focus:outline-none focus:ring-2 focus:ring-primary-300" />
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <label className="flex items-center gap-1.5 text-xs text-navy-500">
                                  Avance
                                  <input type="number" min="0" max="100" value={avance.pct} onChange={(e) => setAvance((a) => ({ ...a, pct: e.target.value }))} placeholder="%" className="w-16 text-sm bg-white border border-navy-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary-300" />
                                  %
                                </label>
                                <Button onClick={() => handleAddAvance(c)} disabled={avanceBusy || !avance.note.trim()} className="text-sm">
                                  <span className="material-symbols-outlined text-base align-middle mr-1">add</span>
                                  {avanceBusy ? 'Guardando…' : 'Agregar avance'}
                                </Button>
                              </div>
                              <p className="text-[11px] text-navy-400">Tras agregar el avance podrás adjuntar fotos, documentos y la lista de asistencia en su tarjeta.</p>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 3 · Criterio de aceptación */}
          <section>
            <p className="text-xs font-bold uppercase tracking-wide text-navy-400 mb-2">3 · Criterio de aceptación</p>
            {!latest ? (
              <p className="text-xs text-navy-300">Evalúa el peligro para conocer su zona y quién debe aceptarlo.</p>
            ) : (
              <div className="rounded-xl border border-navy-100 bg-navy-50/40 p-3 text-xs space-y-1.5">
                <p className="text-navy-600">
                  Zona efectiva <span className={`font-semibold rounded-full px-2 py-0.5 ${zoneMeta(effectiveZone).color}`}>{zoneMeta(effectiveZone).label}</span>
                  {' · '}Aprueba: <b>{APPROVER_LABEL[requiredApprover] || '—'}</b>
                </p>
                {!needsApproval ? (
                  <p className="text-emerald-700 font-semibold flex items-center gap-1"><span className="material-symbols-outlined text-[15px]">check_circle</span>Esta zona se considera aceptada automáticamente.</p>
                ) : isAccepted ? (
                  <p className="text-emerald-700">
                    <span className="material-symbols-outlined text-[15px] align-middle mr-1">verified</span>
                    Aprobado como <b>{APPROVER_LABEL[latest.accepted_role] || latest.accepted_role}</b>
                    {acceptedPerson?.full_name ? ` por ${acceptedPerson.full_name}` : ''}
                    {latest.accepted_at ? ` · ${fmtDate(latest.accepted_at)}` : ''}
                    {latest.acceptance_note ? ` · "${latest.acceptance_note}"` : ''}
                  </p>
                ) : canApproveAs(requiredApprover) ? (
                  <div className="space-y-2">
                    <p className="text-amber-700 font-semibold">Pendiente de tu aprobación como {APPROVER_LABEL[requiredApprover]}.</p>
                    <textarea value={acceptNote} onChange={(e) => setAcceptNote(e.target.value)} rows={2} placeholder="Nota de la decisión (opcional): condiciones, acta, etc." className="w-full text-sm bg-white border border-navy-200 rounded-lg px-3 py-2 placeholder:text-navy-300 focus:outline-none focus:ring-2 focus:ring-primary-300" />
                    <Button onClick={handleApprove} disabled={acceptBusy} className="text-xs px-3 py-1.5">
                      <span className="material-symbols-outlined text-[15px] align-middle mr-1">task_alt</span>
                      {acceptBusy ? 'Registrando…' : `Aprobar como ${APPROVER_LABEL[requiredApprover]}`}
                    </Button>
                  </div>
                ) : (
                  <p className="text-amber-700">Pendiente de aprobación de {APPROVER_LABEL[requiredApprover]}. Tu rol no tiene esa facultad.</p>
                )}
              </div>
            )}
          </section>

          {/* 4 · KPI vinculado */}
          <section>
            <p className="text-xs font-bold uppercase tracking-wide text-navy-400 mb-2">4 · KPI que mide este peligro</p>
            {linkedKpis.length === 0 ? (
              <p className="text-xs text-navy-300">Ningún KPI mide este peligro todavía. Créalo en <a className="underline" href="/sms/indicadores">Indicadores</a>.</p>
            ) : (
              <ul className="space-y-1.5">
                {linkedKpis.map((k) => {
                  const rows = monthlyByKpi[k.id] || [];
                  const last = rows[rows.length - 1];
                  const unit = MEASURE_UNIT(k.measurement_type);
                  return (
                    <li key={k.id} className="flex items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/40 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-navy truncate">{k.name}</p>
                        <p className="text-[11px] text-navy-400">
                          {k.target_type === 'improvement' ? `Meta: mejora ${k.expected_improvement_pct != null ? `${Math.round(k.expected_improvement_pct * 100)}%` : ''}` : (k.target_value != null ? `Meta: ${k.target_value}${unit}` : 'Sin meta')}
                          {rows.length > 0 ? ` · ${rows.length} mes(es) cargado(s)` : ' · sin avances'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {last ? (
                          <>
                            <p className="text-sm font-black text-blue-700">{last.value != null ? `${last.value}${unit}` : '—'}</p>
                            <p className="text-[10px] text-navy-400">{MONTHS_ES[last.month] || last.month} {last.year}</p>
                          </>
                        ) : (
                          <a href="/sms/indicadores" className="text-[11px] text-blue-700 underline">ver</a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

// Ventana flotante para definir un control — patrón de diálogo de BitaFly.
function ControlFormDialog({ open, onClose, organizationId, hazards, presetHazardId, onSaved }) {
  const [form, setForm] = useState({ hazardId: '', description: '', controlType: '', responsible: '', dueDate: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setForm({ hazardId: presetHazardId || '', description: '', controlType: '', responsible: '', dueDate: '' });
    setError(null);
  }, [open, presetHazardId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/sms/hazard-controls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, ...form }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando el control');
      onSaved();
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  const dialog = (
    <div className="fixed inset-0 z-[400] flex items-end sm:items-center justify-center bg-navy/50 backdrop-blur-sm p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Nuevo control" onClick={onClose}>
      <form onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()} className="bg-white w-full sm:max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl">
        <header className="relative isolate overflow-hidden bg-gradient-to-br from-navy via-navy to-[#0f1420] text-white px-5 py-4 rounded-t-3xl">
          <div className="absolute -right-10 -top-14 w-44 h-44 rounded-full bg-primary/30 blur-3xl -z-10" aria-hidden="true" />
          <div className="flex items-start gap-3">
            <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-white/10 border border-white/15 shrink-0">
              <span className="material-symbols-outlined text-xl text-primary-200">shield</span>
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-[11px] font-bold uppercase tracking-widest text-primary-300 leading-none mb-1">SMS · Gestión del riesgo</p>
              <h2 className="font-black tracking-tight leading-tight text-lg">Nuevo control</h2>
              <p className="text-xs text-navy-300 mt-1">Una defensa sobre un peligro; luego registras sus avances y evidencias.</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="shrink-0 -mr-1.5 -mt-1 size-9 flex items-center justify-center rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors">
              <span className="material-symbols-outlined text-[22px]">close</span>
            </button>
          </div>
        </header>

        <div className="px-5 py-5 space-y-4">
          <IconSelectField icon="report_problem" label="Peligro" value={form.hazardId} onChange={(e) => setForm((f) => ({ ...f, hazardId: e.target.value }))} required>
            <option value="">Selecciona el peligro…</option>
            {hazards.map((h) => (
              <option key={h.id} value={h.id}>
                {h.description.length > 80 ? `${h.description.slice(0, 80)}…` : h.description}
              </option>
            ))}
          </IconSelectField>

          <label className="block text-xs font-bold uppercase tracking-wide text-navy-400">
            Control / defensa
            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={3}
              required
              autoFocus
              placeholder="Ej. Lista de verificación de enlace C2 antes de cada vuelo"
              className="mt-1 w-full text-base md:text-sm bg-white border border-navy-200 rounded-xl px-3 py-2 normal-case font-normal text-navy placeholder:text-navy-300 focus:outline-none focus:ring-2 focus:ring-primary-300"
            />
          </label>

          <IconSelectField icon="category" label="Tipo (opcional)" value={form.controlType} onChange={(e) => setForm((f) => ({ ...f, controlType: e.target.value }))}>
            <option value="">Sin especificar</option>
            <option value="preventivo">Preventivo</option>
            <option value="mitigador">Mitigador</option>
            <option value="recuperacion">Recuperación</option>
          </IconSelectField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-bold uppercase tracking-wide text-navy-400">
              Responsable (opcional)
              <input
                value={form.responsible}
                onChange={(e) => setForm((f) => ({ ...f, responsible: e.target.value }))}
                placeholder="Nombre o cargo"
                className="mt-1 w-full min-h-[44px] text-base md:text-sm bg-white border border-navy-200 rounded-xl px-3 normal-case font-normal text-navy placeholder:text-navy-300 focus:outline-none focus:ring-2 focus:ring-primary-300"
              />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wide text-navy-400">
              Fecha límite (opcional)
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
                className="mt-1 w-full min-h-[44px] text-base md:text-sm bg-white border border-navy-200 rounded-xl px-3 normal-case font-normal text-navy focus:outline-none focus:ring-2 focus:ring-primary-300"
              />
            </label>
          </div>

          {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</p>}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="min-h-[44px] px-4 rounded-xl border border-navy-200 text-sm font-bold text-navy-600 hover:bg-navy-50 transition-colors">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy || !form.hazardId || !form.description.trim()}
              className="min-h-[44px] px-4 rounded-xl text-sm font-bold text-white bg-primary-600 hover:bg-primary-700 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-base">save</span>
              {busy ? 'Guardando…' : 'Crear control'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );

  return typeof document === 'undefined' ? null : createPortal(dialog, document.body);
}

export default function RiesgosPage() {
  const [context, setContext] = useState(null);
  const [organizationId, setOrganizationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [matrix, setMatrix] = useState(null);
  const [barriers, setBarriers] = useState([]);
  const [hazards, setHazards] = useState([]);
  const [controls, setControls] = useState([]);
  const [indicators, setIndicators] = useState([]);
  const [roster, setRoster] = useState([]);

  const [showControlForm, setShowControlForm] = useState(false);
  const [presetHazardId, setPresetHazardId] = useState('');
  const [showHazardForm, setShowHazardForm] = useState(false);
  const [editHazardId, setEditHazardId] = useState(null);
  const [hazardForm, setHazardForm] = useState({ description: '', source: '', missionType: '' });
  const [hazardBusy, setHazardBusy] = useState(false);
  const [hazardError, setHazardError] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const currentOrg = context?.organizations?.find((o) => o.id === organizationId);
  const isManager = currentOrg?.permissions?.['P2'] === 'edit';
  const canViewRoster = (currentOrg?.permissions?.['K1'] || 'none') !== 'none';
  const approvalRules = normalizeApprovalRules(matrix?.approval_rules || {});
  const canApproveAs = useCallback(
    (approver) => canApproveRisk(approver, { role: currentOrg?.role, committees: currentOrg?.committees || [] }),
    [currentOrg],
  );

  const loadMatrix = useCallback(async (orgId) => {
    const res = await fetch(`/api/sms/risk-matrix?organizationId=${orgId}`);
    const data = await res.json();
    if (res.ok) setMatrix(data.riskMatrix);
  }, []);
  const loadBarriers = useCallback(async (orgId) => {
    const res = await fetch(`/api/sms/barriers?organizationId=${orgId}`);
    const data = await res.json();
    if (res.ok) setBarriers(data.barriers || []);
  }, []);
  const loadHazards = useCallback(async (orgId) => {
    const res = await fetch(`/api/sms/hazards?organizationId=${orgId}`);
    const data = await res.json();
    if (res.ok) setHazards(data.hazards || []);
  }, []);
  const loadControls = useCallback(async (orgId) => {
    const res = await fetch(`/api/sms/hazard-controls?organizationId=${orgId}`);
    const data = await res.json();
    if (res.ok) setControls(data.controls || []);
  }, []);
  const loadIndicators = useCallback(async (orgId) => {
    const res = await fetch(`/api/sms/indicators?organizationId=${orgId}`);
    const data = await res.json();
    if (res.ok) setIndicators(data.indicators || []);
  }, []);

  const reloadHazardData = useCallback((orgId) => {
    const id = orgId || organizationId;
    if (!id) return;
    loadHazards(id);
    loadControls(id);
    loadIndicators(id);
  }, [organizationId, loadHazards, loadControls, loadIndicators]);

  async function handleDownloadPdf() {
    setPdfBusy(true);
    setError(null);
    try {
      await generateHazardRiskPdf(hazards, {
        controls,
        indicators,
        roster,
        approvalRules,
        matrix,
        orgName: currentOrg?.name,
        logoUrl: currentOrg?.logoUrl,
        nit: currentOrg?.nit,
        format: { code: 'SMS-RIE', version: '1.0' },
      });
    } catch (e) {
      setError(e.message || 'No se pudo generar el PDF');
    } finally {
      setPdfBusy(false);
    }
  }

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchDutyContext();
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error cargando contexto');
        setContext(data);
        setOrganizationId(pickOrganizationId(data));
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!organizationId) return;
    loadMatrix(organizationId);
    loadBarriers(organizationId);
    loadHazards(organizationId);
    loadControls(organizationId);
    loadIndicators(organizationId);
  }, [organizationId, loadMatrix, loadBarriers, loadHazards, loadControls, loadIndicators]);

  useEffect(() => {
    if (!organizationId || !canViewRoster) return;
    fetch(`/api/flota/roster?organizationId=${organizationId}`)
      .then((r) => (r.ok ? r.json() : { roster: [] }))
      .then((d) => setRoster(d.roster || []))
      .catch(() => {});
  }, [organizationId, canViewRoster]);

  function startNewHazard() {
    setEditHazardId(null);
    setHazardForm({ description: '', source: '', missionType: '' });
    setHazardError(null);
    setShowHazardForm(true);
  }
  function startEditHazard(h) {
    setEditHazardId(h.id);
    setHazardForm({ description: h.description || '', source: h.source || '', missionType: h.mission_type || '' });
    setHazardError(null);
    setShowHazardForm(true);
  }
  function closeHazardForm() {
    setShowHazardForm(false);
    setEditHazardId(null);
    setHazardForm({ description: '', source: '', missionType: '' });
    setHazardError(null);
  }
  async function handleSaveHazard(e) {
    e.preventDefault();
    setHazardBusy(true);
    setHazardError(null);
    try {
      const res = await fetch(editHazardId ? `/api/sms/hazards/${editHazardId}` : '/api/sms/hazards', {
        method: editHazardId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editHazardId
            ? { description: hazardForm.description, source: hazardForm.source || null, missionType: hazardForm.missionType || null }
            : { organizationId, description: hazardForm.description, source: hazardForm.source || null, missionType: hazardForm.missionType || null },
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || (editHazardId ? 'Error guardando el peligro' : 'Error registrando el peligro'));
      closeHazardForm();
      reloadHazardData(organizationId);
    } catch (err) {
      setHazardError(err.message);
    } finally {
      setHazardBusy(false);
    }
  }
  async function handleReviewHazard(h, status) {
    setError(null);
    try {
      const res = await fetch(`/api/sms/hazards/${h.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar el peligro');
      reloadHazardData(organizationId);
    } catch (err) {
      setError(err.message);
    }
  }
  async function handleDeleteHazard(h) {
    const n = controls.filter((c) => c.hazard_id === h.id).length;
    const extra = n > 0 ? ` y sus ${n} control${n === 1 ? '' : 'es'} (con avances y evidencias)` : '';
    if (!confirm(`¿Eliminar el peligro "${h.description.slice(0, 80)}"${extra}? También se borra su evaluación de riesgo. No se puede deshacer.`)) return;
    const res = await fetch(`/api/sms/hazards/${h.id}`, { method: 'DELETE' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setError(d.error || 'No se pudo eliminar el peligro');
    reloadHazardData(organizationId);
  }

  if (loading) return <p className="text-sm text-navy-400">Cargando…</p>;

  if (!context?.personId) {
    return (
      <div>
        <SectionHero eyebrow="SMS" title="Gestión del riesgo" description="Peligros, evaluación, controles, aceptación y KPI en un solo lugar." />
        <p className="text-sm text-navy-400 mt-4">Esta cuenta no tiene todavía un registro de Persona vinculado.</p>
      </div>
    );
  }

  const evaluated = hazards.filter((h) => h.risk_assessments?.length).length;
  const pendingApproval = hazards.filter((h) => {
    const a = (h.risk_assessments || [])[((h.risk_assessments || []).length) - 1];
    if (!a) return false;
    const zone = a.residual_zone || a.initial_zone;
    const ap = requiredApproverForZone(approvalRules, zone);
    return ap && ap !== 'auto' && !a.accepted_by;
  }).length;

  return (
    <div className="space-y-6">
      <SectionHero
        eyebrow="SMS"
        title="Gestión del riesgo"
        description="Cada peligro con su evaluación contra la matriz, sus controles y evidencia, el criterio de aceptación (quién aprueba cada zona) y el KPI que lo mide."
        cta={
          <div className="flex flex-wrap gap-2">
            {hazards.length > 0 && (
              <Button variant="secondary" onClick={handleDownloadPdf} disabled={pdfBusy}>
                <span className="material-symbols-outlined text-base align-middle mr-1">download</span>
                {pdfBusy ? 'Generando…' : 'Descargar PDF'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => (showHazardForm && !editHazardId ? closeHazardForm() : startNewHazard())}>
              <span className="material-symbols-outlined text-base align-middle mr-1">report_problem</span>
              {isManager ? 'Nuevo peligro' : 'Proponer peligro'}
            </Button>
            {isManager && hazards.length > 0 && (
              <Button onClick={() => { setPresetHazardId(''); setShowControlForm(true); }}>
                <span className="material-symbols-outlined text-base align-middle mr-1">add</span>
                Nuevo control
              </Button>
            )}
          </div>
        }
      />

      {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon="warning" color="violet" label="Peligros" value={hazards.length} />
        <StatCard icon="fact_check" color="emerald" label="Evaluados" value={evaluated} />
        <StatCard icon="shield" color="amber" label="Controles" value={controls.length} />
        <StatCard icon="gavel" color="red" label="Pend. aprobación" value={pendingApproval} />
      </div>

      <RiskMatrixPanel organizationId={organizationId} isManager={isManager} onSaved={() => loadMatrix(organizationId)} />
      <BarriersPanel organizationId={organizationId} isManager={isManager} barriers={barriers} onCreated={() => loadBarriers(organizationId)} />
      <ChecklistRiskPanel organizationId={organizationId} isManager={isManager} />

      {showHazardForm && (
        <form onSubmit={handleSaveHazard} className="rounded-2xl border border-navy-100 bg-white p-4 space-y-3">
          <p className="text-sm font-bold text-navy">{editHazardId ? 'Editar peligro' : isManager ? 'Nuevo peligro' : 'Proponer peligro'}</p>
          {!isManager && !editHazardId && (
            <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">Tu propuesta quedará pendiente de revisión; el gestor SMS la aceptará o rechazará.</p>
          )}
          <div>
            <label className="text-xs font-medium text-navy-400 block mb-1">Peligro</label>
            <input value={hazardForm.description} onChange={(e) => setHazardForm((f) => ({ ...f, description: e.target.value }))} required className="w-full text-sm border border-navy-200 rounded-lg px-3 py-2" placeholder="Ej. Pérdida de enlace de control en zona urbana" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-navy-400 block mb-1">Origen (opcional)</label>
              <input value={hazardForm.source} onChange={(e) => setHazardForm((f) => ({ ...f, source: e.target.value }))} className="w-full text-sm border border-navy-200 rounded-lg px-3 py-2" placeholder="Ej. observación, reporte SMS, auditoría" />
            </div>
            <div>
              <label className="text-xs font-medium text-navy-400 block mb-1">Descripción (opcional)</label>
              <input value={hazardForm.missionType} onChange={(e) => setHazardForm((f) => ({ ...f, missionType: e.target.value }))} className="w-full text-sm border border-navy-200 rounded-lg px-3 py-2" placeholder="Detalle o contexto del peligro" />
            </div>
          </div>
          {hazardError && <p className="text-xs text-red-600">{hazardError}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={hazardBusy} className="text-xs px-3 py-1.5">{hazardBusy ? 'Guardando…' : editHazardId ? 'Guardar cambios' : isManager ? 'Registrar peligro' : 'Enviar propuesta'}</Button>
            <Button type="button" variant="secondary" onClick={closeHazardForm} className="text-xs px-3 py-1.5">Cancelar</Button>
          </div>
        </form>
      )}

      <div>
        <p className="text-sm font-bold text-navy mb-2 flex items-center gap-2">
          <span className="material-symbols-outlined text-violet-500">warning</span>
          Peligros
        </p>
        {hazards.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 text-center rounded-2xl border border-dashed border-navy-200 bg-navy-50/50 py-10 px-6">
            <span className="flex items-center justify-center w-12 h-12 rounded-2xl bg-white shadow-sm text-navy-300">
              <span className="material-symbols-outlined text-2xl">warning</span>
            </span>
            <p className="text-sm font-semibold text-navy">Sin peligros registrados todavía</p>
            <p className="text-xs text-navy-400">{isManager ? 'Usa «Nuevo peligro» arriba para registrar el primero; luego lo evalúas, le defines controles y su criterio de aceptación.' : 'Todavía no se han registrado peligros.'}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {hazards.map((h) => (
              <HazardCard
                key={h.id}
                hazard={h}
                matrix={matrix}
                approvalRules={approvalRules}
                isManager={isManager}
                canApproveAs={canApproveAs}
                barriers={barriers}
                controls={controls.filter((c) => c.hazard_id === h.id)}
                indicators={indicators}
                roster={roster}
                currentOrg={currentOrg}
                organizationId={organizationId}
                onChanged={() => reloadHazardData(organizationId)}
                onNewControl={(hazardId) => { setPresetHazardId(hazardId); setShowControlForm(true); }}
                onEditHazard={startEditHazard}
                onDeleteHazard={handleDeleteHazard}
                onReviewHazard={handleReviewHazard}
              />
            ))}
          </div>
        )}
      </div>

      <ControlFormDialog
        open={showControlForm}
        onClose={() => setShowControlForm(false)}
        organizationId={organizationId}
        hazards={hazards}
        presetHazardId={presetHazardId}
        onSaved={() => reloadHazardData(organizationId)}
      />
    </div>
  );
}
