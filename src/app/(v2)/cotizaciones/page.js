'use client';

// Skylog V2.0 — Cotizaciones (herramienta comercial), a pantalla completa y sin
// el shell del app (el layout de (v2) lo omite para esta ruta): se ve como una
// herramienta aparte, estilo Siigo. "Descargar PDF" genera la propuesta comercial
// con el diseño aprobado (ese PDF sí lleva el membrete de BitaFly). La herramienta
// es autónoma (HTML + jsPDF, del lado del cliente) servida desde
// /public/herramientas/cotizador para que el PDF salga idéntico; aquí solo se embebe.

export default function CotizacionesPage() {
  return (
    <iframe
      src="/herramientas/cotizador/index.html"
      title="Cotizador"
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', border: 0, background: '#fff', zIndex: 40 }}
    />
  );
}
