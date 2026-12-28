'use client';

// Skylog V2.0 — conectar la cuenta DJI Fly del operador (bóveda de credenciales).
// El operador entrega su cuenta y contraseña DJI; se guardan CIFRADAS en el servidor
// (AES-256-GCM) para que BitaFly descargue sus registros de vuelo. Consentimiento
// explícito y revocable. La contraseña nunca vuelve al cliente (el estado solo trae
// la cuenta enmascarada). Es una conexión por usuario dentro de su organización.
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@skylog/ui';

export default function DjiConnection({ organizationId }) {
  const [state, setState] = useState(null); // { configured, connected, account, ... }
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);

  const refresh = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/integraciones/dji?organizationId=${encodeURIComponent(organizationId)}`);
      const data = await res.json();
      if (res.ok) setState(data);
    } catch { /* se reintenta al reabrir */ } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => { refresh(); }, [refresh]);

  async function connect(e) {
    e.preventDefault();
    setError('');
    if (!consent) { setError('Debes aceptar el uso de la información.'); return; }
    if (!account.trim() || !password) { setError('Completa la cuenta y la contraseña.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/integraciones/dji', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, djiAccount: account.trim(), password, consent: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo conectar');
      setAccount(''); setPassword(''); setConsent(false); setEditing(false);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!confirm('¿Desconectar tu cuenta DJI? Se borrará la credencial guardada.')) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/integraciones/dji?organizationId=${encodeURIComponent(organizationId)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo desconectar');
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-xs text-navy-400">Cargando…</p>;

  const connected = state?.connected;

  return (
    <div className="space-y-3">
      {/* Qué se guarda y para qué — consentimiento informado */}
      <div className="rounded-xl bg-amber-50 border border-amber-100 p-3 text-xs text-amber-900 space-y-1.5">
        <p className="font-semibold">Uso de tu cuenta DJI</p>
        <ul className="list-disc pl-4 space-y-0.5">
          <li>Guardamos tu cuenta DJI y tu contraseña <b>cifrada</b> (AES-256-GCM) en el servidor.</li>
          <li>Se usa <b>únicamente</b> para descargar tus registros de vuelo desde DJI a tu bitácora. No envía comandos ni se comparte con terceros.</li>
          <li>Puedes <b>desconectar</b> cuando quieras; la credencial se borra.</li>
          <li>Acceder a DJI con usuario y contraseña puede ir en contra de los términos de DJI; lo haces bajo tu responsabilidad.</li>
        </ul>
      </div>

      {state && state.configured === false && (
        <p className="text-xs text-red-600">La bóveda de credenciales no está configurada en el servidor (falta <code>DJI_CREDENTIALS_KEY</code>). Avisa al administrador antes de conectar.</p>
      )}

      {connected && !editing ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
          <div className="text-sm">
            <p className="font-semibold text-emerald-800 flex items-center gap-1">
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              Cuenta DJI conectada
            </p>
            <p className="text-xs text-navy-500">{state.account} · desde {state.consentAcceptedAt ? new Date(state.consentAcceptedAt).toLocaleDateString('es-CO') : '—'}</p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="text-xs px-3 py-1.5" onClick={() => setEditing(true)}>Cambiar</Button>
            <Button type="button" variant="ghost" className="text-xs px-3 py-1.5 text-red-600" onClick={disconnect} disabled={busy}>Desconectar</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={connect} className="space-y-2.5">
          <div>
            <label className="text-xs font-medium text-navy-600">Cuenta DJI (correo)</label>
            <input type="email" autoComplete="off" value={account} onChange={(e) => setAccount(e.target.value)} placeholder="tucuenta@dji.com" className="mt-1 w-full text-sm border border-navy-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary-300" />
          </div>
          <div>
            <label className="text-xs font-medium text-navy-600">Contraseña DJI</label>
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="mt-1 w-full text-sm border border-navy-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary-300" />
          </div>
          <label className="flex items-start gap-2 text-xs text-navy-600 cursor-pointer">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 rounded border-navy-300" />
            Acepto que BitaFly guarde mi credencial DJI cifrada y la use solo para descargar mis registros de vuelo.
          </label>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || !consent} className="text-xs px-3 py-1.5">
              {busy ? 'Conectando…' : 'Conectar cuenta DJI'}
            </Button>
            {editing && <Button type="button" variant="ghost" className="text-xs px-3 py-1.5" onClick={() => { setEditing(false); setError(''); }}>Cancelar</Button>}
          </div>
        </form>
      )}
    </div>
  );
}
