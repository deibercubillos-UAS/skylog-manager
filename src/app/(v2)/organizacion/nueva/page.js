'use client';

import { useState } from 'react';
import { setSelectedOrganizationId, invalidateDutyContext } from '@/lib/v2/dutyContextClient';

// Crear otra organización desde la cuenta actual (quedas como Gerente General de la nueva, con la prueba gratuita).
export default function NuevaOrganizacionPage() {
  const [companyName, setCompanyName] = useState('');
  const [nit, setNit] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/organizacion/nueva', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyName, nit }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo crear la organización.');
      invalidateDutyContext();
      setSelectedOrganizationId(data.organizationId);
      window.location.href = '/inicio';
    } catch (err) {
      setError(err.message || 'No se pudo crear la organización.');
      setBusy(false);
    }
  }

  const input = 'mt-1 w-full rounded-xl border border-navy-200 px-3 py-2.5 text-sm';
  return (
    <div className="mx-auto max-w-lg p-4 md:p-8">
      <h1 className="text-xl font-black text-navy">Crear otra organización</h1>
      <p className="mt-1 text-sm text-navy-400">
        Se crea con tu cuenta actual: quedas como Gerente General y empieza con la prueba gratuita del plan piloto.
        Podrás cambiar entre tus organizaciones desde el menú de tu cuenta.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-4 rounded-2xl border border-navy-100 bg-white p-5">
        <label className="block text-xs font-bold text-navy-400">
          Nombre de la organización
          <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} required maxLength={150} className={input} />
        </label>
        <label className="block text-xs font-bold text-navy-400">
          NIT o documento (sin dígito de verificación ni puntos)
          <input value={nit} onChange={(e) => setNit(e.target.value)} required inputMode="text" className={input} />
        </label>
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="w-full min-h-[48px] rounded-xl bg-primary text-white text-sm font-black uppercase tracking-wide disabled:opacity-50">
          {busy ? 'Creando…' : 'Crear organización'}
        </button>
      </form>
    </div>
  );
}
