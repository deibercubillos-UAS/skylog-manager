'use client';

// Skylog V2.0 — SMS-F: Objetivos SMS (BSC) — vincula los objetivos de
// seguridad operacional declarados en la política con los indicadores SPI
// que los miden. Cierra el hallazgo de 17-implementacion-sms-uas.md §4:
// "los indicadores no son una lista suelta, son la medición de los
// objetivos declarados en la política". Ver 40-sms.md §5.9 sub-frente SMS-F.
import { useCallback, useEffect, useState } from 'react';
import { SectionHero, StatCard } from '../../_components/SectionHero';
import { Button } from '@skylog/ui';
import ObjectiveFormPanel from './_ObjectiveFormPanel';
import PolicyPanel from './_PolicyPanel';
import { downloadPoliticaPdf, downloadObjetivosPdf } from '@/lib/v2/smsObjetivosDoc';
import { fetchDutyContext, pickOrganizationId } from '@/lib/v2/dutyContextClient';

const MONTH_LABEL = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const TABS = [
  { key: 'objetivos', label: 'Objetivos', icon: 'flag' },
  { key: 'politicas', label: 'Políticas', icon: 'gavel' },
];

export default function SmsObjetivosPage() {
  const [context, setContext] = useState(null);
  const [organizationId, setOrganizationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [objectives, setObjectives] = useState([]);
  const [indicators, setIndicators] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [tab, setTab] = useState('objetivos');
  const [pdfBusy, setPdfBusy] = useState(false);

  const currentOrg = context?.organizations?.find((o) => o.id === organizationId);
  const isManager = currentOrg?.permissions?.['O2'] === 'edit';
  const isPolicyManager = currentOrg?.permissions?.['V3'] === 'edit';

  const loadAll = useCallback(async (orgId) => {
    if (!orgId) return;
    const [objectivesRes, indicatorsRes] = await Promise.all([
      fetch(`/api/sms/objectives?organizationId=${orgId}`),
      fetch(`/api/sms/indicators?organizationId=${orgId}`),
    ]);
    const [objectivesData, indicatorsData] = await Promise.all([objectivesRes.json(), indicatorsRes.json()]);
    if (objectivesRes.ok) setObjectives(objectivesData.objectives || []);
    // Los objetivos se miden SOLO con KPI (indicadores propios, is_official=false); los SPI oficiales no.
    if (indicatorsRes.ok) setIndicators((indicatorsData.indicators || []).filter((i) => i.active !== false && !i.is_official));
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
        setOrganizationId(pickOrganizationId(data));
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (organizationId) loadAll(organizationId);
  }, [organizationId, loadAll]);

  async function handleDelete(o) {
    if (!confirm(`¿Eliminar el objetivo "${o.title}"?`)) return;
    const res = await fetch(`/api/sms/objectives/${o.id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      return;
    }
    await loadAll(organizationId);
  }

  async function handleDownloadPdf() {
    setPdfBusy(true);
    setError(null);
    try {
      const org = { orgName: currentOrg?.name, nit: currentOrg?.nit, logoUrl: currentOrg?.logoUrl };
      if (tab === 'politicas') {
        // La política vigente no está en este estado (la maneja PolicyPanel), se consulta al vuelo.
        const res = await fetch(`/api/sms/governance/policy?organizationId=${organizationId}`);
        const data = await res.json();
        await downloadPoliticaPdf({ ...org, policy: res.ok ? data.current : null });
      } else {
        await downloadObjetivosPdf({ ...org, objectives });
      }
    } catch (e) {
      setError(e.message || 'No se pudo generar el PDF');
    } finally {
      setPdfBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-navy-400">Cargando…</p>;

  if (!context?.personId) {
    return (
      <div>
        <SectionHero eyebrow="SMS" title="Objetivos SMS" description="Objetivos de seguridad operacional vinculados a los indicadores que los miden." />
        <p className="text-sm text-navy-400 mt-4">Esta cuenta no tiene todavía un registro de Persona vinculado.</p>
      </div>
    );
  }

  const withIndicators = objectives.filter((o) => o.indicators?.length).length;

  return (
    <div className="space-y-6">
      <SectionHero
        eyebrow="SMS"
        title="Objetivos y Políticas"
        description="Balanced Scorecard — la política declara los objetivos y los KPI los miden; no son listas sueltas (MAUT-5.0-22-017 §7.3.5.1)."
        cta={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={handleDownloadPdf} disabled={pdfBusy}>
              <span className="material-symbols-outlined text-base align-middle mr-1">picture_as_pdf</span>
              {pdfBusy ? 'Generando…' : tab === 'politicas' ? 'Descargar política PDF' : 'Descargar objetivos PDF'}
            </Button>
            {tab === 'objetivos' && isManager && (
              <Button
                onClick={() => {
                  setEditTarget(null);
                  setShowForm(true);
                }}
              >
                <span className="material-symbols-outlined text-base align-middle mr-1">add</span>
                Nuevo objetivo
              </Button>
            )}
          </div>
        }
      />

      {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

      <div className="flex gap-1 p-1 bg-navy-50 rounded-xl w-fit">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
              tab === t.key ? 'bg-white text-primary-700 shadow-sm' : 'text-navy-400 hover:text-navy-600'
            }`}
          >
            <span className="material-symbols-outlined text-base">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'politicas' ? (
        <PolicyPanel organizationId={organizationId} isManager={isPolicyManager} fullName={context.fullName} />
      ) : (
      <>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <StatCard icon="flag" label="Objetivos activos" value={objectives.filter((o) => o.status === 'activo').length} />
        <StatCard icon="link" label="Con KPI vinculado" value={withIndicators} />
        <StatCard icon="monitoring" label="KPI disponibles" value={indicators.length} />
      </div>

      <div className="space-y-3">
        {objectives.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 text-center rounded-2xl border border-dashed border-navy-200 bg-navy-50/50 py-12 px-6">
            <span className="flex items-center justify-center w-12 h-12 rounded-2xl bg-white shadow-sm text-navy-300">
              <span className="material-symbols-outlined text-2xl">flag</span>
            </span>
            <p className="text-sm font-semibold text-navy">Sin objetivos SMS todavía</p>
            {isManager && <p className="text-xs text-navy-400">Declara el primer objetivo y vincúlalo a uno o más KPI.</p>}
          </div>
        ) : (
          objectives.map((o) => {
            const sinKpi = o.indicators.length === 0;
            return (
            <div key={o.id} className={`bg-white rounded-2xl border p-4 ${sinKpi ? 'border-amber-300' : 'border-navy-100'}`}>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-start gap-3 min-w-0">
                  <span className={`flex items-center justify-center w-11 h-11 rounded-xl shrink-0 shadow-sm text-white ${sinKpi ? 'bg-amber-400' : 'bg-primary'}`}>
                    <span className="material-symbols-outlined text-xl">flag</span>
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-navy">{o.title}</p>
                    {sinKpi && (
                      <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-bold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
                        <span className="material-symbols-outlined text-[13px]">warning</span>
                        Sin KPI que lo mida
                      </span>
                    )}
                  </div>
                </div>
                {isManager && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditTarget(o);
                        setShowForm(true);
                      }}
                      className="text-xs font-semibold text-primary-700 hover:underline"
                    >
                      Editar
                    </button>
                    <button type="button" onClick={() => handleDelete(o)} className="w-8 h-8 flex items-center justify-center rounded-full text-red-500 hover:bg-red-50">
                      <span className="material-symbols-outlined text-lg">delete</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-navy-50">
                {sinKpi ? (
                  <div className="flex items-start gap-2 w-full text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    <span className="material-symbols-outlined text-[16px] text-amber-600 shrink-0 mt-0.5">info</span>
                    <span>
                      Este objetivo no tiene ningún KPI que lo mida, así que no puede hacerse seguimiento.
                      {isManager ? (
                        <>
                          {' '}
                          <button type="button" onClick={() => { setEditTarget(o); setShowForm(true); }} className="font-bold underline underline-offset-2 hover:text-amber-900">
                            Vincula un KPI
                          </button>{' '}
                          para empezar a medirlo.
                        </>
                      ) : (
                        ' Pide a un gestor que le vincule un KPI.'
                      )}
                    </span>
                  </div>
                ) : (
                  o.indicators.map((ind) => (
                    <span key={ind.id} className="flex items-center gap-1.5 text-xs font-medium text-navy-600 bg-navy-50 rounded-full px-2.5 py-1.5">
                      <span className="material-symbols-outlined text-[14px] text-blue-500">monitoring</span>
                      {ind.name}
                      {ind.latest ? (
                        <span className="text-navy-400">
                          · {ind.latest.rate} ({MONTH_LABEL[ind.latest.month]} {ind.latest.year})
                        </span>
                      ) : (
                        <span className="text-navy-300">· sin datos mensuales</span>
                      )}
                    </span>
                  ))
                )}
              </div>
            </div>
            );
          })
        )}
      </div>

      <ObjectiveFormPanel open={showForm} onClose={() => setShowForm(false)} organizationId={organizationId} objective={editTarget} indicators={indicators} onSaved={() => loadAll(organizationId)} />
      </>
      )}
    </div>
  );
}
