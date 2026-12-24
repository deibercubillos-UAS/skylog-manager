'use client';

// Skylog V2.0 — directorio de emergencias de la organización: a quién llamar si ocurre un accidente, un incidente o una
// emergencia (123, bomberos, torre de control, aseguradora, gerente…). Lo carga el cliente, tal como lo necesite; lo ven
// todos los miembros (en una emergencia lo necesita el piloto en campo) y lo edita un gestor. Se puede descargar en PDF.
import { useCallback, useEffect, useState } from 'react';
import { Field, Button } from '@skylog/ui';

const EMPTY = { name: '', role: '', phone: '', email: '', notes: '' };

export default function EmergencyContacts({ organizationId, onDownload }) {
  const [data, setData] = useState({ contacts: [], canEdit: false });
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null); // null = agregando uno nuevo
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/organizacion/emergency-contacts?organizationId=${organizationId}`);
    const d = await res.json();
    if (res.ok) setData(d);
    else setError(d.error);
  }, [organizationId]);

  useEffect(() => {
    if (organizationId) load();
  }, [organizationId, load]);

  function startAdd() {
    setEditingId(null);
    setForm(EMPTY);
    setOpen(true);
  }
  function startEdit(c) {
    setEditingId(c.id);
    setForm({ name: c.name || '', role: c.role || '', phone: c.phone || '', email: c.email || '', notes: c.notes || '' });
    setOpen(true);
  }
  function cancel() {
    setOpen(false);
    setEditingId(null);
    setForm(EMPTY);
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch('/api/organizacion/emergency-contacts', {
      method: editingId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizationId, ...(editingId && { id: editingId }), ...form }),
    });
    const d = await res.json();
    setBusy(false);
    if (!res.ok) return setError(d.error);
    cancel();
    await load();
  }

  async function remove(id) {
    if (!confirm('¿Quitar este contacto?')) return;
    const res = await fetch(`/api/organizacion/emergency-contacts?id=${id}`, { method: 'DELETE' });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    await load();
  }

  return (
    <div className="bg-white rounded-2xl border border-navy-100 p-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-semibold text-navy">Números de emergencia</p>
          <p className="text-xs text-navy-400">A quién llamar en caso de accidente, incidente o emergencia: línea 123, bomberos, torre de control, aseguradora, gerente… los que necesite tu operación.</p>
        </div>
        <div className="flex items-center gap-3">
          {onDownload && (
            <button type="button" onClick={() => onDownload(data.contacts)} className="text-xs font-semibold text-primary-700 hover:underline min-h-[36px]">Descargar PDF</button>
          )}
          {data.canEdit && !open && (
            <button type="button" onClick={startAdd} className="text-xs font-semibold text-primary-700 hover:underline min-h-[36px]">Agregar número</button>
          )}
        </div>
      </div>
      {error && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-1.5 mt-2">{error}</p>}
      {data.contacts.length === 0 && !open && (
        <p className="text-xs text-amber-700 mt-3">Aún no hay números de emergencia.{data.canEdit ? ' Agrega el primero con «Agregar número».' : ' Un gestor de tu organización debe cargarlos.'}</p>
      )}
      <ul className="mt-3 divide-y divide-navy-50">
        {data.contacts.map((c) => (
          <li key={c.id} className="py-3 flex items-center justify-between gap-3 text-sm">
            <div className="min-w-0">
              <p className="font-semibold text-navy">{c.name}{c.role && <span className="text-navy-400 font-normal"> · {c.role}</span>}</p>
              {c.phone && <a href={`tel:${c.phone}`} className="inline-block text-lg font-black text-primary-700 mt-0.5">{c.phone}</a>}
              {c.email && <p className="text-xs text-navy-500">{c.email}</p>}
              {c.notes && <p className="text-xs text-navy-400 mt-0.5">{c.notes}</p>}
            </div>
            {data.canEdit && (
              <div className="flex gap-3 shrink-0">
                <button type="button" onClick={() => startEdit(c)} className="text-xs font-semibold text-primary-700 hover:underline min-h-[36px]">Editar</button>
                <button type="button" onClick={() => remove(c.id)} className="text-xs font-semibold text-red-600 hover:underline min-h-[36px]">Quitar</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {open && (
        <form onSubmit={save} className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <Field label="Servicio o entidad" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Línea única de emergencias, Bomberos, Torre de control…" required />
          <Field label="Detalle o persona de contacto (opcional)" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} placeholder="Estación central, frecuencia 118.1, gerente…" />
          <Field label="Teléfono" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="123" />
          <Field label="Correo (opcional)" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <div className="sm:col-span-2">
            <Field label="Notas (opcional)" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Cuándo llamar, qué informar, horario…" />
          </div>
          <div className="sm:col-span-2 flex gap-2">
            <Button type="submit" disabled={busy}>{busy ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Guardar número'}</Button>
            <button type="button" onClick={cancel} className="text-xs font-semibold text-navy-400 px-2 min-h-[44px]">Cancelar</button>
          </div>
        </form>
      )}
    </div>
  );
}
