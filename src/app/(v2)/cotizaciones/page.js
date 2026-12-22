'use client';

import { useEffect, useState } from 'react';
import { fetchDutyContext, pickOrganizationId, getSelectedOrganizationId } from '@/lib/v2/dutyContextClient';

// Skylog V2.0 — Cotizaciones (herramienta comercial), a pantalla completa y sin
// el shell del app (el layout de (v2) lo omite para esta ruta): se ve como una
// herramienta aparte, estilo Siigo. "Descargar PDF" genera la propuesta comercial
// con el diseño aprobado (ese PDF sí lleva el membrete de BitaFly). La herramienta
// es autónoma (HTML + jsPDF, del lado del cliente) servida desde
// /public/herramientas/cotizador para que el PDF salga idéntico; aquí solo se embebe.
//
// La organización se resuelve EN EL PADRE y se le pasa al iframe por la URL
// (?org=…). El iframe antes dependía de su propio fetch a /api/duty/context al
// cargar; en algunos WebView (p. ej. Android) ese primer request no resolvía y el
// cotizador caía a numeración local, ocultando número automático, clientes e
// historial. El padre comparte el contexto de sesión ya cacheado del shell, así que
// es la fuente fiable del org en cualquier plataforma.

export default function CotizacionesPage() {
  // `null` = aún resolviendo; '' = sin organización (numeración local). Arrancamos
  // con lo que haya en sessionStorage (síncrono, sin red) para evitar parpadeo.
  const [org, setOrg] = useState(null);

  useEffect(() => {
    let cancel = false;
    const sync = getSelectedOrganizationId();
    if (sync) setOrg(sync);
    fetchDutyContext()
      .then((r) => (r.ok ? r.json() : null))
      .then((ctx) => { if (!cancel) setOrg(pickOrganizationId(ctx) || ''); })
      .catch(() => { if (!cancel) setOrg((prev) => prev ?? ''); });
    return () => { cancel = true; };
  }, []);

  // `v` cambia cuando se actualiza el cotizador (rompe cachés viejos del iframe en navegador y WebView).
  const src = '/herramientas/cotizador/index.html?v=20261222b' + (org ? `&org=${encodeURIComponent(org)}` : '');

  // Mientras se resuelve el org (primer render, antes del efecto) mostramos un
  // lienzo blanco para no cargar el iframe con una URL que luego cambia.
  if (org === null) {
    return <div style={{ position: 'fixed', inset: 0, background: '#fff', zIndex: 40 }} />;
  }

  return (
    <iframe
      src={src}
      title="Cotizador"
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', border: 0, background: '#fff', zIndex: 40 }}
    />
  );
}
