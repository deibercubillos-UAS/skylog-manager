'use client';

// Skylog V2.0 — Cotizaciones (herramienta comercial).
// La creación usa una interfaz limpia tipo software contable (Siigo): sin
// encabezado de marca, solo el formulario. "Descargar PDF" genera la
// propuesta comercial con el diseño aprobado (ese PDF sí lleva el membrete
// de BitaFly). La herramienta es autónoma (HTML + jsPDF, todo del lado del
// cliente, sin backend) servida desde /public/herramientas/cotizador para que
// el PDF salga idéntico; aquí solo se embebe a pantalla completa en el shell.

export default function CotizacionesPage() {
  return (
    <iframe
      src="/herramientas/cotizador/index.html"
      title="Cotizador"
      className="w-full block border-0 bg-white rounded-xl"
      style={{ height: 'calc(100vh - 120px)', minHeight: 680 }}
    />
  );
}
