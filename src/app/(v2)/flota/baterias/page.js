'use client';

// Skylog V2.0 — Flota & Equipo, Fase 2: Batería + Componente
// (30-entidades.md §3.2 · 31-esquema-datos.md §2), a pedido explícito del
// usuario en una sola página. Baterías son intercambiables por diseño (sin
// `aircraft_id`, mismo criterio ya documentado en producción); Componentes
// cuelgan de una aeronave con reloj de uso desde `installed_at_aircraft_hours`
// hasta que se retiran/reemplazan. Fase 2 deliberadamente NO incluye
// (35-frontend.md §3.7): ETA, Documento de propiedad (Fase 3) ni el
// programa/eventos de mantenimiento por modelo (Fase 4).

import { Fragment, useCallback, useEffect, useState } from 'react';
import BrandLoader from '@/components/BrandLoader';
import { Field, Button } from '@skylog/ui';
import { SectionHero, StatCard } from '../../_components/SectionHero';
import IconSelectField from '../../_components/IconSelectField';
import HelpHint from '../../_components/HelpHint';
import { fetchDutyContext, pickOrganizationId } from '@/lib/v2/dutyContextClient';

const HEALTH_STATUSES = [
  { key: 'buena', label: 'Buena' },
  { key: 'regular', label: 'Regular' },
  { key: 'mala', label: 'Mala' },
];
const COMPONENT_PRESETS = ['Hélices', 'Motores', 'ESC', 'Cámara'];

// Chip con punto de color + texto (no depende solo del color: accesible).
function Chip({ tone, children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${tone}`}>
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {children}
    </span>
  );
}

function formatDate(iso) {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function usedHours(c) {
  const end = c.status === 'retirado' ? Number(c.retired_at_aircraft_hours) : Number(c.aircraft?.total_hours || 0);
  return Math.max(0, end - Number(c.installed_at_aircraft_hours || 0));
}

export default function BateriasComponentesPage() {
  const [context, setContext] = useState(null);
  const [organizationId, setOrganizationId] = useState('');
  const [batteries, setBatteries] = useState([]);
  const [components, setComponents] = useState([]);
  const [fleet, setFleet] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [showBatteryForm, setShowBatteryForm] = useState(false);
  const [batteryForm, setBatteryForm] = useState({ serialNumber: '', brand: '', model: '', healthStatus: '' });

  const [aircraftFilter, setAircraftFilter] = useState('');
  const [showComponentForm, setShowComponentForm] = useState(false);
  const [componentForm, setComponentForm] = useState({ aircraftId: '', componentType: '', serialNumber: '', name: '', installedAtAircraftHours: '' });
  const [editingComponentId, setEditingComponentId] = useState(null);
  const [componentEditForm, setComponentEditForm] = useState({ componentType: '', serialNumber: '', name: '', installedAtAircraftHours: '' });

  // Horas acumuladas de una aeronave de la flota (para prellenar el reloj de uso de un componente nuevo).
  const aircraftHours = (id) => {
    const a = fleet.find((x) => x.id === id);
    return a ? Number(a.total_hours || 0).toFixed(1) : '';
  };

  const currentOrg = context?.organizations?.find((o) => o.id === organizationId);
  const isManager = currentOrg?.permissions?.['J2'] === 'edit';
  const canSeeComponents = (currentOrg?.permissions?.['J3'] || 'none') !== 'none';

  const loadBatteries = useCallback(async (orgId) => {
    if (!orgId) return;
    const res = await fetch(`/api/flota/batteries?organizationId=${orgId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error cargando baterías');
    setBatteries(data.batteries || []);
  }, []);

  const loadComponents = useCallback(async (orgId, aircraftId) => {
    if (!orgId) return;
    if (!canSeeComponents) { setComponents([]); return; } // sin J3 no se pide (evita 403)
    const qs = aircraftId ? `&aircraftId=${aircraftId}` : '';
    const res = await fetch(`/api/flota/components?organizationId=${orgId}${qs}`);
    if (res.status === 403) { setComponents([]); return; } // sin permiso para ver componentes (el piloto): no es un error
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error cargando componentes');
    setComponents(data.components || []);
  }, [canSeeComponents]);

  const loadFleet = useCallback(async (orgId) => {
    if (!orgId) return;
    const res = await fetch(`/api/flota/aircraft?organizationId=${orgId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error cargando la flota');
    setFleet(data.aircraft || []);
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const ctxRes = await fetchDutyContext();
        const ctx = await ctxRes.json();
        if (!ctxRes.ok) throw new Error(ctx.error || 'Error cargando contexto');
        setContext(ctx);
        const firstOrgId = pickOrganizationId(ctx);
        setOrganizationId(firstOrgId);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!organizationId) return;
    Promise.all([loadBatteries(organizationId), loadFleet(organizationId), loadComponents(organizationId, aircraftFilter)]).catch((e) =>
      setError(e.message)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  useEffect(() => {
    if (organizationId) loadComponents(organizationId, aircraftFilter).catch((e) => setError(e.message));
  }, [aircraftFilter, organizationId, loadComponents]);

  async function handleCreateBattery(e) {
    e.preventDefault();
    if (!organizationId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/flota/batteries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, ...batteryForm, healthStatus: batteryForm.healthStatus || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error registrando la batería');
      setBatteryForm({ serialNumber: '', brand: '', model: '', healthStatus: '' });
      setShowBatteryForm(false);
      await loadBatteries(organizationId);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleBatteryStatus(b) {
    setBusy(true);
    setError(null);
    try {
      const nextStatus = b.status === 'operativo' ? 'baja' : 'operativo';
      const res = await fetch(`/api/flota/batteries/${b.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error actualizando la batería');
      await loadBatteries(organizationId);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateComponent(e) {
    e.preventDefault();
    if (!organizationId || !componentForm.aircraftId || !componentForm.componentType) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/flota/components', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, ...componentForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error agregando el componente');
      setComponentForm({ aircraftId: componentForm.aircraftId, componentType: '', serialNumber: '', name: '', installedAtAircraftHours: aircraftHours(componentForm.aircraftId) });
      setShowComponentForm(false);
      await loadComponents(organizationId, aircraftFilter);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function startEditComponent(c) {
    setEditingComponentId(c.id);
    setComponentEditForm({
      componentType: c.component_type || '',
      serialNumber: c.serial_number || '',
      name: c.name || '',
      installedAtAircraftHours: c.installed_at_aircraft_hours != null ? String(Number(c.installed_at_aircraft_hours)) : '',
    });
  }

  async function handleSaveComponentEdit(id) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/flota/components/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'edit', ...componentEditForm }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error editando el componente');
      setEditingComponentId(null);
      await loadComponents(organizationId, aircraftFilter);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRetireComponent(c, action) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/flota/components/${c.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error actualizando el componente');
      await loadComponents(organizationId, aircraftFilter);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  // Panel de edición de un componente. Se reutiliza en la tabla (escritorio) y en las tarjetas (móvil).
  function componentEditPanel(c) {
    return (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-x-4">
          <Field label="Tipo" value={componentEditForm.componentType} onChange={(e) => setComponentEditForm((f) => ({ ...f, componentType: e.target.value }))} />
          <Field label="N.º de serie" value={componentEditForm.serialNumber} onChange={(e) => setComponentEditForm((f) => ({ ...f, serialNumber: e.target.value }))} />
          <Field label="Nombre" value={componentEditForm.name} onChange={(e) => setComponentEditForm((f) => ({ ...f, name: e.target.value }))} />
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-xs font-medium text-navy-400">Horas al instalar</span>
              <HelpHint title="Reloj de uso del componente">
                Horas que llevaba la aeronave cuando se instaló. Las horas de uso se cuentan desde aquí; cámbialo solo para corregir.
              </HelpHint>
            </div>
            <Field type="number" step="0.1" min="0" value={componentEditForm.installedAtAircraftHours} onChange={(e) => setComponentEditForm((f) => ({ ...f, installedAtAircraftHours: e.target.value }))} />
          </div>
        </div>
        <Button type="button" onClick={() => handleSaveComponentEdit(c.id)} disabled={busy || !componentEditForm.componentType.trim()} className="mt-1">
          <span className="material-symbols-outlined text-base align-middle mr-1">save</span>
          {busy ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </>
    );
  }

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center py-24">
        <div className="text-center space-y-3">
          <BrandLoader bare />
          <p className="text-xs font-black text-navy-300 uppercase tracking-widest animate-pulse">Cargando…</p>
        </div>
      </div>
    );
  }

  if (!context?.personId) {
    return (
      <div className="space-y-4">
        <SectionHero eyebrow="Flota & Equipo" title="Baterías y Componentes" description="Baterías intercambiables y componentes instalados por aeronave." />
        <p className="text-sm text-navy-400">Esta cuenta no tiene todavía un registro de Persona vinculado.</p>
      </div>
    );
  }

  const operativeBatteries = batteries.filter((b) => b.status === 'operativo').length;
  const activeComponents = components.filter((c) => c.status === 'activo').length;

  return (
    <div className="space-y-6">
      <SectionHero
        eyebrow="Flota & Equipo"
        title="Baterías y Componentes"
        description="Baterías intercambiables y componentes instalados por aeronave."
        metric={{ value: batteries.length, label: 'Baterías registradas' }}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon="battery_full" label="Baterías" value={batteries.length} />
        <StatCard icon="check_circle" label="Operativas" value={operativeBatteries} />
        <StatCard icon="battery_alert" label="De baja" value={batteries.length - operativeBatteries} />
        {canSeeComponents && <StatCard icon="settings" label="Componentes activos" value={activeComponents} />}
      </div>

      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</p>}

      {/* Baterías */}
      <div className="bg-white rounded-[2rem] border border-navy-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
        <div className="px-6 py-3.5 border-b border-navy-50 bg-navy-50/30 flex items-center justify-between gap-2">
          <h3 className="font-black text-xs uppercase text-navy-300 tracking-widest flex items-center gap-1.5">
            Baterías
            <HelpHint title="Se cargan solas desde los vuelos">
              Al importar un vuelo DJI, la batería del log se registra sola en tu organización con su <b>número de serie</b> y sus <b>ciclos</b> reales (se actualizan si el log trae un número mayor). Usa <b>Nueva batería</b> solo para registrar una que todavía no haya aparecido en ningún vuelo.
            </HelpHint>
          </h3>
          {isManager && (
            <button
              type="button"
              onClick={() => setShowBatteryForm((s) => !s)}
              className="text-xs font-bold text-primary-600 hover:text-primary-700 flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-base">{showBatteryForm ? 'close' : 'add'}</span>
              {showBatteryForm ? 'Cerrar' : 'Nueva batería'}
            </button>
          )}
        </div>

        {showBatteryForm && (
          <form onSubmit={handleCreateBattery} className="p-5 border-b border-navy-50 grid grid-cols-1 sm:grid-cols-2 gap-x-4 bg-navy-50/20">
            <Field label="Número de serie" value={batteryForm.serialNumber} onChange={(e) => setBatteryForm((f) => ({ ...f, serialNumber: e.target.value }))} required />
            <Field label="Marca (opcional)" value={batteryForm.brand} onChange={(e) => setBatteryForm((f) => ({ ...f, brand: e.target.value }))} placeholder="Ej. DJI" />
            <Field label="Modelo (opcional)" value={batteryForm.model} onChange={(e) => setBatteryForm((f) => ({ ...f, model: e.target.value }))} placeholder="Ej. TB65" />
            <IconSelectField icon="favorite" label="Salud (opcional)" value={batteryForm.healthStatus} onChange={(e) => setBatteryForm((f) => ({ ...f, healthStatus: e.target.value }))}>
              <option value="">Sin especificar</option>
              {HEALTH_STATUSES.map((h) => (
                <option key={h.key} value={h.key}>{h.label}</option>
              ))}
            </IconSelectField>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={busy || !batteryForm.serialNumber} className="w-full">
                {busy ? 'Guardando…' : 'Registrar batería'}
              </Button>
            </div>
          </form>
        )}

        {/* Escritorio: tabla */}
        <table className="hidden md:table w-full text-left">
          <thead>
            <tr className="bg-navy-50/50 text-xs font-black text-navy-300 uppercase tracking-widest">
              <th className="px-6 py-2.5">Serie</th>
              <th className="px-6 py-2.5">Marca / Modelo</th>
              <th className="px-6 py-2.5">Ciclos</th>
              <th className="px-6 py-2.5">Salud</th>
              <th className="px-6 py-2.5">Estado</th>
              {isManager && <th className="px-6 py-2.5 text-right">Acción</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-50">
            {batteries.length === 0 ? (
              <tr>
                <td colSpan={isManager ? 6 : 5} className="py-10 text-center opacity-40">
                  <span className="material-symbols-outlined text-4xl text-navy-300 mb-2 block">battery_full</span>
                  <p className="text-xs font-black uppercase tracking-widest text-navy-500">Sin baterías registradas</p>
                </td>
              </tr>
            ) : (
              batteries.map((b) => (
                <tr key={b.id} className="hover:bg-navy-50/40 transition-colors">
                  <td className="px-6 py-2.5 text-xs font-bold text-navy font-mono whitespace-nowrap">{b.serial_number}</td>
                  <td className="px-6 py-2.5 text-xs font-semibold text-navy-500 whitespace-nowrap">{[b.brand, b.model].filter(Boolean).join(' ') || '—'}</td>
                  <td className="px-6 py-2.5 text-xs font-black text-navy-700 tabular-nums whitespace-nowrap">{Number(b.cycles).toFixed(0)}</td>
                  <td className="px-6 py-2.5 text-xs font-semibold text-navy-500 whitespace-nowrap">
                    {HEALTH_STATUSES.find((h) => h.key === b.health_status)?.label || '—'}
                  </td>
                  <td className="px-6 py-2.5 whitespace-nowrap">
                    {b.status === 'operativo'
                      ? <Chip tone="bg-emerald-50 text-emerald-600 border-emerald-100">Operativa</Chip>
                      : <Chip tone="bg-amber-50 text-amber-600 border-amber-100">De baja</Chip>}
                  </td>
                  {isManager && (
                    <td className="px-6 py-2.5 text-right whitespace-nowrap">
                      <button type="button" disabled={busy} onClick={() => handleToggleBatteryStatus(b)} className="text-xs font-bold text-navy-400 hover:text-navy-600">
                        {b.status === 'operativo' ? 'Marcar de baja' : 'Marcar operativa'}
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Móvil: una tarjeta por batería */}
        <div className="md:hidden p-4 space-y-3">
          {batteries.length === 0 ? (
            <div className="py-10 text-center opacity-40">
              <span className="material-symbols-outlined text-4xl text-navy-300 mb-2 block">battery_full</span>
              <p className="text-xs font-black uppercase tracking-widest text-navy-500">Sin baterías registradas</p>
            </div>
          ) : (
            batteries.map((b) => (
              <div key={b.id} className="rounded-2xl border border-navy-100 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-navy font-mono truncate">{b.serial_number}</p>
                    {[b.brand, b.model].filter(Boolean).length > 0 && (
                      <p className="text-xs font-semibold text-navy-400 truncate mt-0.5">{[b.brand, b.model].filter(Boolean).join(' ')}</p>
                    )}
                  </div>
                  {b.status === 'operativo'
                    ? <Chip tone="bg-emerald-50 text-emerald-600 border-emerald-100">Operativa</Chip>
                    : <Chip tone="bg-amber-50 text-amber-600 border-amber-100">De baja</Chip>}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-navy-500">
                  <span className="font-black text-navy-700"><span className="font-semibold text-navy-300">Ciclos</span> {Number(b.cycles).toFixed(0)}</span>
                  <span><span className="text-navy-300">Salud</span> {HEALTH_STATUSES.find((h) => h.key === b.health_status)?.label || '—'}</span>
                </div>
                {isManager && (
                  <div className="mt-3 pt-3 border-t border-navy-50">
                    <button type="button" disabled={busy} onClick={() => handleToggleBatteryStatus(b)} className="inline-flex items-center gap-1 text-xs font-bold text-navy-500 min-h-[40px]">
                      <span className="material-symbols-outlined text-base">{b.status === 'operativo' ? 'battery_alert' : 'check_circle'}</span>
                      {b.status === 'operativo' ? 'Marcar de baja' : 'Marcar operativa'}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Componentes */}
      {canSeeComponents && (
      <div className="bg-white rounded-[2rem] border border-navy-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
        <div className="px-6 py-3.5 border-b border-navy-50 bg-navy-50/30 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-black text-xs uppercase text-navy-300 tracking-widest flex items-center gap-1.5">
            Componentes
            <HelpHint title="Reloj de uso por componente">
              Cada componente cuenta sus horas desde las de la aeronave al instalarlo. Al agregarlo se toman <b>las horas que lleva la aeronave</b> en ese momento; solo cambian si tú editas ese dato (p. ej. una pieza usada que ya traía horas).
            </HelpHint>
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative inline-flex items-center gap-1.5 rounded-xl border border-navy-200 bg-white pl-2.5 pr-2 py-1.5 shadow-sm hover:border-primary-300 focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-100 transition-colors cursor-pointer">
              <span className="material-symbols-outlined text-base text-navy-300">flight</span>
              <select
                value={aircraftFilter}
                onChange={(e) => setAircraftFilter(e.target.value)}
                className="appearance-none bg-transparent border-0 pr-5 text-xs font-semibold text-navy-700 focus:outline-none focus:ring-0 cursor-pointer"
              >
                <option value="">Todas las aeronaves</option>
                {fleet.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.model?.brand} {a.model?.model} — {a.serial_number}
                  </option>
                ))}
              </select>
              <span className="material-symbols-outlined text-base text-navy-400 absolute right-2 pointer-events-none">expand_more</span>
            </label>
            {isManager && (
              <Button
                type="button"
                variant={showComponentForm ? 'ghost' : 'primary'}
                onClick={() => {
                  const target = aircraftFilter || componentForm.aircraftId;
                  setComponentForm((f) => ({ ...f, aircraftId: target, installedAtAircraftHours: aircraftHours(target) }));
                  setShowComponentForm((s) => !s);
                }}
                className="text-xs px-3 py-1.5 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-base align-middle mr-1">{showComponentForm ? 'close' : 'add'}</span>
                {showComponentForm ? 'Cerrar' : 'Agregar componente'}
              </Button>
            )}
          </div>
        </div>

        {showComponentForm && (
          <form onSubmit={handleCreateComponent} className="p-5 border-b border-navy-50 bg-navy-50/20">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
              <IconSelectField
                icon="flight"
                label="Aeronave"
                value={componentForm.aircraftId}
                onChange={(e) => setComponentForm((f) => ({ ...f, aircraftId: e.target.value, installedAtAircraftHours: aircraftHours(e.target.value) }))}
                required
              >
                <option value="">Selecciona…</option>
                {fleet.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.model?.brand} {a.model?.model} — {a.serial_number}
                  </option>
                ))}
              </IconSelectField>
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-xs font-medium text-navy-400">Horas de la aeronave al instalar</span>
                  <HelpHint title="Reloj de uso del componente">
                    Se toma automáticamente de las horas que lleva la aeronave seleccionada. Cámbialo solo si la pieza ya traía horas o corriges una instalación anterior.
                  </HelpHint>
                </div>
                <Field
                  type="number"
                  step="0.1"
                  min="0"
                  value={componentForm.installedAtAircraftHours}
                  onChange={(e) => setComponentForm((f) => ({ ...f, installedAtAircraftHours: e.target.value }))}
                  placeholder="0.0"
                />
              </div>
              <Field
                label="N.º de serie (opcional)"
                value={componentForm.serialNumber}
                onChange={(e) => setComponentForm((f) => ({ ...f, serialNumber: e.target.value }))}
              />
              <Field
                label="Nombre (opcional)"
                value={componentForm.name}
                onChange={(e) => setComponentForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ej. Hélice 9453 lado izquierdo"
              />
            </div>
            <span className="block text-xs font-medium text-navy-400 mb-1.5">Tipo de componente</span>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {COMPONENT_PRESETS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setComponentForm((f) => ({ ...f, componentType: t }))}
                  className={`px-3 h-8 rounded-full text-xs font-medium border transition-colors ${
                    componentForm.componentType === t ? 'border-primary bg-primary/10 text-primary-700' : 'border-navy-200 text-navy-400 hover:border-navy-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <Field
              label="Otro (o precisa el tipo)"
              value={componentForm.componentType}
              onChange={(e) => setComponentForm((f) => ({ ...f, componentType: e.target.value }))}
              placeholder="Ej. Tren de aterrizaje"
            />
            <Button type="submit" disabled={busy || !componentForm.aircraftId || !componentForm.componentType} className="w-full mt-1">
              {busy ? 'Guardando…' : 'Instalar componente'}
            </Button>
          </form>
        )}

        {/* Escritorio: tabla */}
        <table className="hidden md:table w-full text-left">
          <thead>
            <tr className="bg-navy-50/50 text-xs font-black text-navy-300 uppercase tracking-widest">
              <th className="px-6 py-2.5">Aeronave</th>
              <th className="px-6 py-2.5">Tipo</th>
              <th className="px-6 py-2.5">Serie</th>
              <th className="px-6 py-2.5">Instalado</th>
              <th className="px-6 py-2.5">Horas de uso</th>
              <th className="px-6 py-2.5">Estado</th>
              {isManager && <th className="px-6 py-2.5 text-right">Acción</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-50">
            {components.length === 0 ? (
              <tr>
                <td colSpan={isManager ? 7 : 6} className="py-10 text-center opacity-40">
                  <span className="material-symbols-outlined text-4xl text-navy-300 mb-2 block">settings</span>
                  <p className="text-xs font-black uppercase tracking-widest text-navy-500">Sin componentes registrados</p>
                </td>
              </tr>
            ) : (
              components.map((c) => {
                const isEditingComp = editingComponentId === c.id;
                return (
                  <Fragment key={c.id}>
                    <tr className="hover:bg-navy-50/40 transition-colors">
                      <td className="px-6 py-2.5 text-xs font-bold text-navy whitespace-nowrap">
                        {c.aircraft?.model?.brand} {c.aircraft?.model?.model} — {c.aircraft?.serial_number}
                      </td>
                      <td className="px-6 py-2.5 text-xs font-semibold text-navy-500 whitespace-nowrap">{c.component_type}</td>
                      <td className="px-6 py-2.5 text-xs font-semibold text-navy-500 font-mono whitespace-nowrap">{c.serial_number || '—'}{c.name && <span className="block text-[11px] font-normal text-navy-400">{c.name}</span>}</td>
                      <td className="px-6 py-2.5 text-xs font-semibold text-navy-500 whitespace-nowrap">{formatDate(c.installed_at)}</td>
                      <td className="px-6 py-2.5 text-xs font-black text-navy-700 tabular-nums whitespace-nowrap">{usedHours(c).toFixed(1)}h</td>
                      <td className="px-6 py-2.5 whitespace-nowrap">
                        {c.status === 'activo'
                          ? <Chip tone="bg-emerald-50 text-emerald-600 border-emerald-100">Activo</Chip>
                          : <Chip tone="bg-navy-50 text-navy-400 border-navy-100">Retirado</Chip>}
                      </td>
                      {isManager && (
                        <td className="px-6 py-2.5 text-right whitespace-nowrap space-x-2">
                          <button type="button" disabled={busy} onClick={() => (isEditingComp ? setEditingComponentId(null) : startEditComponent(c))} className="text-xs font-bold text-primary-600 hover:text-primary-700">
                            {isEditingComp ? 'Cancelar' : 'Editar'}
                          </button>
                          {c.status === 'activo' && (
                            <>
                              <button type="button" disabled={busy} onClick={() => handleRetireComponent(c, 'replace')} className="text-xs font-bold text-navy-400 hover:text-navy-600">
                                Reemplazar
                              </button>
                              <button type="button" disabled={busy} onClick={() => handleRetireComponent(c, 'retire')} className="text-xs font-bold text-navy-400 hover:text-red-600">
                                Retirar
                              </button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                    {isManager && isEditingComp && (
                      <tr>
                        <td colSpan={7} className="px-6 py-4 bg-navy-50/30">{componentEditPanel(c)}</td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>

        {/* Móvil: una tarjeta por componente */}
        <div className="md:hidden p-4 space-y-3">
          {components.length === 0 ? (
            <div className="py-10 text-center opacity-40">
              <span className="material-symbols-outlined text-4xl text-navy-300 mb-2 block">settings</span>
              <p className="text-xs font-black uppercase tracking-widest text-navy-500">Sin componentes registrados</p>
            </div>
          ) : (
            components.map((c) => {
              const isEditingComp = editingComponentId === c.id;
              return (
                <div key={c.id} className="rounded-2xl border border-navy-100 bg-white overflow-hidden">
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-navy truncate">{c.component_type}</p>
                        <p className="text-xs font-semibold text-navy-400 truncate mt-0.5">{c.aircraft?.model?.brand} {c.aircraft?.model?.model} — {c.aircraft?.serial_number}</p>
                      </div>
                      {c.status === 'activo'
                        ? <Chip tone="bg-emerald-50 text-emerald-600 border-emerald-100">Activo</Chip>
                        : <Chip tone="bg-navy-50 text-navy-400 border-navy-100">Retirado</Chip>}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-navy-500">
                      {c.serial_number && <span className="font-mono"><span className="font-sans text-navy-300">Serie</span> {c.serial_number}</span>}
                      <span><span className="text-navy-300">Instalado</span> {formatDate(c.installed_at)}</span>
                      <span className="font-black text-navy-700"><span className="font-semibold text-navy-300">Uso</span> {usedHours(c).toFixed(1)}h</span>
                    </div>
                    {c.name && <p className="mt-1 text-xs text-navy-400">{c.name}</p>}
                    {isManager && (
                      <div className="mt-3 pt-3 border-t border-navy-50 flex flex-wrap items-center gap-4">
                        <button type="button" disabled={busy} onClick={() => (isEditingComp ? setEditingComponentId(null) : startEditComponent(c))} className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 min-h-[40px]">
                          <span className="material-symbols-outlined text-base">{isEditingComp ? 'close' : 'edit'}</span>
                          {isEditingComp ? 'Cancelar' : 'Editar'}
                        </button>
                        {c.status === 'activo' && (
                          <>
                            <button type="button" disabled={busy} onClick={() => handleRetireComponent(c, 'replace')} className="inline-flex items-center gap-1 text-xs font-bold text-navy-400 min-h-[40px]">
                              <span className="material-symbols-outlined text-base">swap_horiz</span>
                              Reemplazar
                            </button>
                            <button type="button" disabled={busy} onClick={() => handleRetireComponent(c, 'retire')} className="inline-flex items-center gap-1 text-xs font-bold text-navy-400 min-h-[40px]">
                              <span className="material-symbols-outlined text-base">delete</span>
                              Retirar
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                  {isManager && isEditingComp && <div className="px-4 pb-4 pt-3 border-t border-navy-50 bg-navy-50/30">{componentEditPanel(c)}</div>}
                </div>
              );
            })
          )}
        </div>
      </div>
      )}
    </div>
  );
}
