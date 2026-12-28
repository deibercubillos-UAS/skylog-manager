'use client';

// Skylog V2.0 — Opción B: bandeja de logs DJI auto-subidos desde el teléfono del operador.
// Lista los pendientes (pre-cruzados con la misión programada), deja elegir la condición
// visual y confirmar → crea el vuelo (POST .../[id]/confirm, que reusa /api/flights con el
// chequeo §100.540) o descartar. Solo el piloto que subió el log puede confirmarlo.
import { useCallback, useEffect, useState } from 'react';
import { isFolderImportAvailable, syncDjiFolderNow, enableDjiBackgroundSync } from '@/lib/flightImportBridge';

const VISUAL_CONDITIONS = ['VLOS', 'EVLOS', 'BVLOS'];

const MATCH_BADGE = {
  matched: { label: 'Cruzó con misión', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  sin_mision: { label: 'Sin misión ese día/zona', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  fuera_de_flota: { label: 'Dron fuera de la flota', cls: 'bg-red-50 text-red-700 border-red-200' },
  sin_serial: { label: 'Log sin serial', cls: 'bg-navy-50 text-navy-400 border-navy-200' },
};

function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return String(iso).slice(0, 16).replace('T', ' ');
  }
}

export default function DjiPendingImports({ organizationId, onConfirmed }) {
  const [rows, setRows] = useState([]);
  const [currentPersonId, setCurrentPersonId] = useState(null);
  const [visual, setVisual] = useState({}); // id -> 'VLOS' | 'EVLOS' | 'BVLOS'
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState(null);
  const native = isFolderImportAvailable();

  const load = useCallback(async (orgId) => {
    if (!orgId) return;
    setError(null);
    try {
      const res = await fetch(`/api/integraciones/dji/upload?organizationId=${orgId}&status=pendiente`);
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'No se pudieron cargar los logs subidos'); return; }
      setRows(data.imports || []);
      setCurrentPersonId(data.currentPersonId || null);
    } catch {
      setError('No se pudieron cargar los logs subidos');
    }
  }, []);

  // En la app (Android con carpeta FlightRecord): escanea y sube los .txt nuevos a la bandeja,
  // luego recarga la lista. Es no-op en web.
  const sync = useCallback(async (orgId) => {
    if (!orgId || !native) { await load(orgId); return; }
    setSyncing(true);
    setSyncNote(null);
    // Asegura la sincronización periódica en segundo plano (atada a esta organización).
    enableDjiBackgroundSync(orgId);
    try {
      const r = await syncDjiFolderNow(orgId);
      if (r.ran && r.uploaded > 0) setSyncNote(`${r.uploaded} log(s) nuevo(s) subido(s).`);
      else if (r.ran && r.failed > 0) setSyncNote(`No se pudieron subir ${r.failed} log(s). Reintenta.`);
    } catch {
      setSyncNote('No se pudo escanear la carpeta de DJI Fly.');
    } finally {
      setSyncing(false);
      await load(orgId);
    }
  }, [native, load]);

  useEffect(() => { sync(organizationId); }, [organizationId, sync]);

  async function confirm(row) {
    setBusyId(row.id);
    setError(null);
    try {
      const res = await fetch(`/api/integraciones/dji/upload/${row.id}/confirm`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ visualCondition: visual[row.id] || 'VLOS' }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'No se pudo confirmar el vuelo'); return; }
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      onConfirmed?.(data.dutyWarnings || []);
    } catch {
      setError('No se pudo confirmar el vuelo');
    } finally {
      setBusyId(null);
    }
  }

  async function discard(row) {
    setBusyId(row.id);
    setError(null);
    try {
      const res = await fetch(`/api/integraciones/dji/upload/${row.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'No se pudo descartar'); return; }
      setRows((prev) => prev.filter((r) => r.id !== row.id));
    } catch {
      setError('No se pudo descartar');
    } finally {
      setBusyId(null);
    }
  }

  // En web sin pendientes no hay nada que mostrar. En la app se muestra siempre (botón de sincronizar).
  if (rows.length === 0 && !native) return null;

  return (
    <div className="bg-white rounded-[2rem] border border-primary-200 shadow-sm overflow-hidden">
      <div className="px-6 py-3.5 flex items-center justify-between gap-2 bg-primary-50/40 border-b border-primary-100">
        <h3 className="font-black text-xs uppercase text-navy-400 tracking-widest flex items-center gap-2">
          <span className="material-symbols-outlined text-base text-primary-600">cloud_download</span>
          Logs de DJI Fly por confirmar{rows.length > 0 ? ` (${rows.length})` : ''}
        </h3>
        {native && (
          <button
            type="button"
            onClick={() => sync(organizationId)}
            disabled={syncing}
            className="inline-flex items-center gap-1 rounded-lg border border-primary-300 text-primary-700 px-2.5 py-1 text-xs font-bold hover:bg-primary-50 disabled:opacity-50"
          >
            <span className={`material-symbols-outlined text-sm ${syncing ? 'animate-spin' : ''}`}>sync</span>
            {syncing ? 'Sincronizando…' : 'Sincronizar'}
          </button>
        )}
      </div>

      {syncNote && <p className="mx-5 mt-4 text-sm text-navy-500 bg-navy-50 border border-navy-100 rounded-xl px-3 py-2">{syncNote}</p>}
      {rows.length === 0 && native && !syncing && (
        <p className="px-5 py-6 text-sm text-navy-400 text-center">No hay logs nuevos para confirmar. Pulsa <span className="font-semibold">Sincronizar</span> tras volar.</p>
      )}
      {error && <p className="mx-5 mt-4 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</p>}

      <ul className="divide-y divide-navy-50">
        {rows.map((row) => {
          const badge = MATCH_BADGE[row.match_status] || MATCH_BADGE.sin_serial;
          const mine = currentPersonId && row.uploaded_by === currentPersonId;
          const busy = busyId === row.id;
          return (
            <li key={row.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-navy-700 text-sm truncate">
                    {row.aircraft_model || 'Aeronave desconocida'}
                    {row.aircraft_serial ? ` · ${row.aircraft_serial}` : ''}
                  </p>
                  <p className="text-xs text-navy-400 mt-0.5">
                    Despegue {fmtDate(row.takeoff_at)}
                    {row.total_time != null ? ` · ${Number(row.total_time).toFixed(2)} h` : ''}
                  </p>
                  {row.mission && (
                    <p className="text-xs text-emerald-700 mt-0.5 truncate">
                      Misión: {row.mission.name || row.mission.zone || 'programada'}
                    </p>
                  )}
                </div>
                <span className={`shrink-0 text-[11px] font-bold px-2 py-1 rounded-lg border ${badge.cls}`}>{badge.label}</span>
              </div>

              {mine ? (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs text-navy-400 font-semibold">Línea de vista</label>
                  <select
                    value={visual[row.id] || 'VLOS'}
                    onChange={(e) => setVisual((v) => ({ ...v, [row.id]: e.target.value }))}
                    disabled={busy}
                    className="text-sm rounded-lg border border-navy-200 px-2 py-1.5 bg-white"
                  >
                    {VISUAL_CONDITIONS.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => confirm(row)}
                    disabled={busy}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg bg-primary-600 text-white px-3 py-1.5 text-xs font-bold hover:bg-primary-700 disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-sm">check</span>
                    {busy ? 'Confirmando…' : 'Confirmar vuelo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => discard(row)}
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-lg border border-navy-200 text-navy-500 px-3 py-1.5 text-xs font-bold hover:bg-navy-50 disabled:opacity-50"
                  >
                    Descartar
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-navy-400 italic">Lo confirma el piloto que subió el log.</p>
                  <button
                    type="button"
                    onClick={() => discard(row)}
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-lg border border-navy-200 text-navy-500 px-3 py-1.5 text-xs font-bold hover:bg-navy-50 disabled:opacity-50"
                  >
                    Descartar
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
