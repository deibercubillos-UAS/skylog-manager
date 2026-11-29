'use client';

// Skylog V2.0 — Cotizaciones (herramienta comercial).
// La creación usa una interfaz tipo Siigo (formulario limpio) y la descarga
// genera un PDF con el formato "Propuesta comercial" de BitaFly. El cotizador
// es una herramienta autónoma (HTML + jsPDF, todo del lado del cliente, sin
// backend) servida desde /public/herramientas/cotizador para que el PDF salga
// idéntico al diseño aprobado; aquí solo se embebe dentro del shell del app.

import { SectionHero } from '../_components/SectionHero';

export default function CotizacionesPage() {
  return (
    <div className="space-y-5">
      <SectionHero
        eyebrow="Comercial"
        title="Cotizaciones"
        description="Crea una cotización al estilo de un software contable y descárgala en PDF con el formato de propuesta comercial de BitaFly."
      />
      <div className="rounded-2xl border border-navy-100 overflow-hidden bg-white shadow-sm">
        <iframe
          src="/herramientas/cotizador/index.html"
          title="Cotizador BitaFly"
          className="w-full block"
          style={{ height: 'calc(100vh - 240px)', minHeight: 640, border: 0 }}
        />
      </div>
    </div>
  );
}
