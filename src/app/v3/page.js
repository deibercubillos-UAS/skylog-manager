import Image from 'next/image';
import PublicFooter from '@/components/bitafly/PublicFooter';

// ── Prueba de dirección visual (NO reemplaza el home real `/`). ────────────────
// Ruta aparte, noindex, para evaluar un rediseño "menos IA" manteniendo el ADN de
// BitaFly (naranja #ec5b13, navy, Exo 2 italic en el wordmark, Lexend display,
// Public Sans cuerpo). Todo el contenido es REAL, tomado del home vigente y de
// las capturas reales del SaaS en /public/screenshots (regla V1: nada inventado).
// Sin motion decorativo ni GSAP: layout estático, rápido y accesible.

export const metadata = {
  title: 'BitaFly — Prueba visual v3',
  robots: { index: false, follow: false },
};

// Compuertas reales del despacho (serviceGates / dominio RAC 100): es el elemento
// memorable del hero — un "tablero de alistamiento" con semáforo (color + icono + texto).
const GATES = [
  { label: 'CIPU del piloto', estado: 'Vigente', tono: 'ok' },
  { label: 'Certificado médico', estado: 'Por vencer', tono: 'warn' },
  { label: 'Póliza RCE', estado: 'Vigente', tono: 'ok' },
  { label: 'Mantenimiento del dron', estado: 'Vigente', tono: 'ok' },
  { label: 'Análisis SORA / TRE', estado: 'Pendiente', tono: 'block' },
];

const TONO = {
  ok:    { dot: 'bg-emerald-500', text: 'text-emerald-700', ring: 'ring-emerald-200', glyph: 'M4 8.5l2.5 2.5L12 5' },
  warn:  { dot: 'bg-amber-500',   text: 'text-amber-700',   ring: 'ring-amber-200',   glyph: 'M8 3v6M8 11.5v.5' },
  block: { dot: 'bg-red-500',     text: 'text-red-700',     ring: 'ring-red-200',     glyph: 'M4 4l8 8M12 4l-8 8' },
};

// Tres momentos reales de la operación — es una secuencia verdadera, por eso lleva orden.
const MOMENTOS = [
  {
    k: 'Antes del vuelo',
    titulo: 'Alistamiento y despacho',
    desc: 'Verifica vencimientos, clima y riesgos. El despacho se bloquea si falta un requisito.',
    modulos: ['Clima y meteorología UAV', 'Despacho con evaluación de riesgos', 'Plan de vuelo (KMZ/PDF)'],
  },
  {
    k: 'En campo',
    titulo: 'Registro desde el controlador',
    desc: 'Registra cada vuelo con los campos que exige la AeroCivil; las horas se suman solas.',
    modulos: ['Bitácora digital RAC 100', 'App Android (DJI RC Plus)', 'Baterías LiPo por ciclos'],
  },
  {
    k: 'Después',
    titulo: 'Evidencia lista para auditoría',
    desc: 'Replay GPS del vuelo y más de 20 formatos en PDF/Excel listos para presentar.',
    modulos: ['Replay GPS de vuelo', 'Reportes RAC 100', 'SMS: indicadores y acciones'],
  },
];

const GRUPOS = [
  { area: 'Operación', items: ['Bitácora digital RAC 100', 'Despacho con riesgos', 'Replay GPS', 'Clima UAV', 'Análisis AeroCivil'] },
  { area: 'Flota y equipo', items: ['Gestión de flota', 'Mantenimiento programado', 'Baterías LiPo', 'Plan de vuelo'] },
  { area: 'Documentación', items: ['SMS aeronáutico', 'Capacitación con examen', 'Reportes RAC 100', 'Expediente de pilotos'] },
  { area: 'Plataforma', items: ['Roles y multi-usuario', '100% en la nube', 'Recursos adicionales', 'App Android nativa'] },
];

const PRUEBAS = [
  { src: '/screenshots/dashboard-home.jpg', titulo: 'Un tablero: qué requiere atención hoy', desc: 'Vencimientos, alertas y estado de la operación en una sola vista.' },
  { src: '/screenshots/bitacora.jpg', titulo: 'Bitácora con los campos de la AeroCivil', desc: 'Cada vuelo queda trazable; las horas se acumulan automáticamente.' },
  { src: '/screenshots/reportes.jpg', titulo: 'Reportes listos para radicar', desc: 'Formatos F-OPS-002, F-MNT-003 y F-HUM-005, personalizables por organización.' },
];

export default function V3Page() {
  return (
    <div className="bg-white text-navy font-sans">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur border-b border-navy-100"
              style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        <div className="max-w-6xl mx-auto flex items-center justify-between h-16 px-6">
          <a href="/v3" className="flex items-center gap-2">
            <Image src="/logo.png" alt="" width={32} height={28} className="h-7 w-auto" style={{ objectFit: 'contain' }} />
            <span className="font-brand italic font-black text-navy text-xl tracking-tight">BitaFly</span>
          </a>
          <nav className="flex items-center gap-5">
            <a href="/login" className="text-sm font-semibold text-navy-500 hover:text-navy">Iniciar sesión</a>
            <a href="/registro" className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-primary-600 transition-colors">
              Comenzar gratis
            </a>
          </nav>
        </div>
      </header>

      {/* ── Hero: copy a la izquierda, tablero de alistamiento a la derecha ─ */}
      <section className="max-w-6xl mx-auto px-6 pt-14 pb-16 md:pt-20 md:pb-24 grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6">
          <p className="text-sm font-semibold text-primary-600">Para operadores UAS en Colombia · RAC 100</p>
          <h1 className="font-lexend font-black text-navy text-[2.1rem] leading-[1.08] md:text-5xl md:leading-[1.05] tracking-tight mt-3 text-balance">
            Bitácora de vuelo y gestión de flota de drones, bajo control
          </h1>
          <p className="text-navy-500 text-base md:text-lg leading-relaxed mt-5 max-w-xl">
            Bitácora digital, SMS, mantenimiento de baterías y replay GPS en una sola
            plataforma. Cumple con la RAC 100 desde el primer vuelo.
          </p>
          <div className="flex flex-wrap items-center gap-4 mt-8">
            <a href="/registro" className="rounded-xl bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-md shadow-primary-500/25 hover:bg-primary-600 transition-colors">
              Crear cuenta de piloto
            </a>
            <a href="/precios" className="text-sm font-semibold text-navy-600 hover:text-navy underline underline-offset-4">
              Ver planes
            </a>
          </div>
          <p className="text-xs text-navy-400 mt-4">Sin tarjeta de crédito · Configuración en 5 minutos · Soporte en español</p>
        </div>

        {/* Tablero de alistamiento (el único elemento elevado — oscuro, tipo instrumento) */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl bg-navy text-white p-5 md:p-6 shadow-xl shadow-navy-900/20">
            <div className="flex items-center justify-between">
              <p className="font-lexend font-bold text-sm">Alistamiento de la misión</p>
              <span className="text-[11px] text-navy-200">MIS-0428 · hoy</span>
            </div>
            <ul className="mt-4 divide-y divide-white/10">
              {GATES.map((g) => {
                const t = TONO[g.tono];
                return (
                  <li key={g.label} className="flex items-center justify-between py-2.5">
                    <span className="text-sm text-navy-100">{g.label}</span>
                    <span className={`inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-semibold ring-1 ${t.ring} ${t.text}`}>
                      <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d={t.glyph} />
                      </svg>
                      {g.estado}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-500/15 px-3 py-2.5 text-sm text-red-200 ring-1 ring-red-400/30">
              <span className="h-2 w-2 rounded-full bg-red-400" />
              Despacho bloqueado hasta resolver 1 requisito
            </div>
          </div>
          <p className="text-[11px] text-navy-400 mt-2 text-center">Ejemplo del tablero de despacho — datos de muestra.</p>
        </div>
      </section>

      {/* ── Barra de confianza (sobria, no 4 tarjetas iguales) ───────────── */}
      <section className="border-y border-navy-100 bg-navy-50">
        <div className="max-w-5xl mx-auto px-6 py-6 grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            ['11 módulos', 'Cumplimiento RAC 100'],
            ['5 roles', 'Gerente, Jefe de Pilotos, SMS, Piloto'],
            ['Nube', 'Sin instalación, respaldos automáticos'],
            ['Android', 'Compatible con DJI RC Plus'],
          ].map(([a, b]) => (
            <div key={a}>
              <p className="font-lexend font-black text-navy text-lg tabular-nums">{a}</p>
              <p className="text-xs text-navy-400 leading-snug mt-0.5">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Tres momentos (secuencia real → lleva orden) ─────────────────── */}
      <section className="max-w-6xl mx-auto px-6 py-16 md:py-24">
        <h2 className="font-lexend font-black text-navy text-2xl md:text-3xl tracking-tight text-balance max-w-2xl">
          Cada operación, de principio a fin
        </h2>
        <p className="text-navy-500 mt-3 max-w-xl">Antes, durante y después del vuelo — con la evidencia que la AeroCivil puede pedir.</p>
        <div className="grid md:grid-cols-3 gap-px bg-navy-100 mt-10 rounded-2xl overflow-hidden ring-1 ring-navy-100">
          {MOMENTOS.map((m, i) => (
            <div key={m.k} className="bg-white p-6">
              <div className="flex items-baseline gap-2">
                <span className="font-lexend font-black text-primary text-2xl tabular-nums">{i + 1}</span>
                <span className="text-xs font-semibold uppercase tracking-wide text-navy-400">{m.k}</span>
              </div>
              <h3 className="font-lexend font-bold text-navy text-lg mt-3">{m.titulo}</h3>
              <p className="text-sm text-navy-500 leading-relaxed mt-2">{m.desc}</p>
              <ul className="mt-4 space-y-1.5">
                {m.modulos.map((x) => (
                  <li key={x} className="flex items-center gap-2 text-sm text-navy-700">
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-primary shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 8.5l2.5 2.5L12 5" />
                    </svg>
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ── Prueba con capturas reales ───────────────────────────────────── */}
      <section className="bg-navy-50 border-y border-navy-100">
        <div className="max-w-6xl mx-auto px-6 py-16 md:py-24 space-y-16">
          {PRUEBAS.map((p, i) => (
            <div key={p.src} className={`grid lg:grid-cols-2 gap-8 lg:gap-12 items-center ${i % 2 ? 'lg:[&>*:first-child]:order-2' : ''}`}>
              <div>
                <h3 className="font-lexend font-bold text-navy text-xl md:text-2xl tracking-tight text-balance">{p.titulo}</h3>
                <p className="text-navy-500 mt-3 max-w-md leading-relaxed">{p.desc}</p>
              </div>
              <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden ring-1 ring-navy-200 shadow-lg shadow-navy-900/10 bg-white">
                <Image src={p.src} alt={p.titulo} fill sizes="(max-width:1024px) 100vw, 50vw" className="object-cover object-top" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Módulos por área (lista, no tarjetas con emoji) ──────────────── */}
      <section className="max-w-6xl mx-auto px-6 py-16 md:py-24">
        <h2 className="font-lexend font-black text-navy text-2xl md:text-3xl tracking-tight">Todo lo que exige la operación</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 mt-10">
          {GRUPOS.map((g) => (
            <div key={g.area}>
              <p className="font-lexend font-bold text-navy border-b border-navy-200 pb-2">{g.area}</p>
              <ul className="mt-3 space-y-2">
                {g.items.map((x) => (
                  <li key={x} className="text-sm text-navy-600 leading-snug">{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ── CTA final ────────────────────────────────────────────────────── */}
      <section className="bg-navy">
        <div className="max-w-4xl mx-auto px-6 py-16 md:py-20 text-center">
          <h2 className="font-lexend font-black text-white text-2xl md:text-4xl tracking-tight text-balance">
            Tu próxima auditoría empieza con el primer vuelo que registres
          </h2>
          <p className="text-navy-200 mt-4 max-w-xl mx-auto">Configúralo en 5 minutos. Sin tarjeta de crédito.</p>
          <div className="flex flex-wrap items-center justify-center gap-4 mt-8">
            <a href="/registro" className="rounded-xl bg-primary px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-primary-500/30 hover:bg-primary-600 transition-colors">
              Crear cuenta de piloto
            </a>
            <a href="/login" className="text-sm font-semibold text-white/90 hover:text-white underline underline-offset-4">Iniciar sesión</a>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
