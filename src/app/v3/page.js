import Image from 'next/image';
import PublicFooter from '@/components/bitafly/PublicFooter';
import HeroShot from './HeroShot';

// ── Prueba de dirección visual (NO reemplaza el home real `/`). ────────────────
// Ruta aparte, noindex. Rediseño "menos IA" con el ADN de BitaFly (naranja #ec5b13,
// navy, Exo 2 italic en el wordmark, Lexend display, Public Sans cuerpo).
// Iteración 2 (feedback): fuera el panel/mock inventado; se usan CAPTURAS REALES del
// SaaS enmarcadas como navegador, y hay interacción con el mouse (tilt del hero +
// hovers). Todo el contenido es real (regla V1). Motion solo responde a la acción.

export const metadata = {
  title: 'BitaFly — Prueba visual v3',
  robots: { index: false, follow: false },
};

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
  { src: '/screenshots/dashboard-home.jpg', url: 'app.bitafly.com/inicio', titulo: 'Un tablero: qué requiere atención hoy', desc: 'Vencimientos, alertas y estado de la operación en una sola vista.' },
  { src: '/screenshots/bitacora.jpg', url: 'app.bitafly.com/operacion', titulo: 'Bitácora con los campos de la AeroCivil', desc: 'Cada vuelo queda trazable; las horas se acumulan automáticamente.' },
  { src: '/screenshots/reportes.jpg', url: 'app.bitafly.com/reportes', titulo: 'Reportes listos para radicar', desc: 'Formatos F-OPS-002, F-MNT-003 y F-HUM-005, personalizables por organización.' },
];

// Captura real enmarcada como navegador, con lift al pasar el mouse (CSS).
function Shot({ src, alt, url }) {
  return (
    <div className="group rounded-xl overflow-hidden ring-1 ring-navy-200 bg-white shadow-lg shadow-navy-900/10 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:ring-primary-300">
      <div className="flex items-center gap-2 px-3 py-2 bg-navy-50 border-b border-navy-100">
        <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
        <span className="ml-2 flex-1 truncate rounded-md bg-white px-2.5 py-1 text-[11px] text-navy-400 ring-1 ring-navy-100">{url}</span>
      </div>
      <Image src={src} alt={alt} width={1568} height={718} sizes="(max-width:1024px) 100vw, 50vw" className="w-full h-auto" />
    </div>
  );
}

export default function V3Page() {
  return (
    <div className="bg-white text-navy font-sans">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur border-b border-navy-100" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        <div className="max-w-6xl mx-auto flex items-center justify-between h-16 px-6">
          <a href="/v3" className="flex items-center gap-2">
            <Image src="/logo.png" alt="" width={32} height={28} className="h-7 w-auto" style={{ objectFit: 'contain' }} />
            <span className="font-brand italic font-black text-navy text-xl tracking-tight">BitaFly</span>
          </a>
          <nav className="flex items-center gap-5">
            <a href="/login" className="text-sm font-semibold text-navy-500 hover:text-navy transition-colors">Iniciar sesión</a>
            <a href="/registro" className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-primary-600 hover:-translate-y-0.5 transition-all">
              Comenzar gratis
            </a>
          </nav>
        </div>
      </header>

      {/* ── Hero: copy a la izquierda, captura REAL interactiva a la derecha ─ */}
      <section className="max-w-6xl mx-auto px-6 pt-14 pb-16 md:pt-20 md:pb-24 grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-5">
          <p className="text-sm font-semibold text-primary-600">Para operadores UAS en Colombia · RAC 100</p>
          <h1 className="font-lexend font-black text-navy text-[2.1rem] leading-[1.08] md:text-5xl md:leading-[1.05] tracking-tight mt-3 text-balance">
            Bitácora de vuelo y gestión de flota de drones, bajo control
          </h1>
          <p className="text-navy-500 text-base md:text-lg leading-relaxed mt-5 max-w-xl">
            Bitácora digital, SMS, mantenimiento de baterías y replay GPS en una sola
            plataforma. Cumple con la RAC 100 desde el primer vuelo.
          </p>
          <div className="flex flex-wrap items-center gap-4 mt-8">
            <a href="/registro" className="rounded-xl bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-md shadow-primary-500/25 hover:bg-primary-600 hover:-translate-y-0.5 transition-all">
              Crear cuenta de piloto
            </a>
            <a href="/precios" className="text-sm font-semibold text-navy-600 hover:text-navy underline underline-offset-4">
              Ver planes
            </a>
          </div>
          <p className="text-xs text-navy-400 mt-4">Sin tarjeta de crédito · Configuración en 5 minutos · Soporte en español</p>
        </div>

        <div className="lg:col-span-7">
          <HeroShot src="/screenshots/dashboard-home.jpg" alt="Panel de control de BitaFly con horas de vuelo, aeronaves y alertas" url="app.bitafly.com/inicio" />
          <p className="text-[11px] text-navy-400 mt-2 text-center">Panel de control real · organización de prueba.</p>
        </div>
      </section>

      {/* ── Barra de confianza (sobria) ──────────────────────────────────── */}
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
            <div key={m.k} className="bg-white p-6 transition-colors duration-200 hover:bg-navy-50">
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

      {/* ── Prueba con capturas reales (enmarcadas como navegador) ───────── */}
      <section className="bg-navy-50 border-y border-navy-100">
        <div className="max-w-6xl mx-auto px-6 py-16 md:py-24 space-y-16">
          {PRUEBAS.map((p, i) => (
            <div key={p.src} className={`grid lg:grid-cols-2 gap-8 lg:gap-12 items-center ${i % 2 ? 'lg:[&>*:first-child]:order-2' : ''}`}>
              <div>
                <h3 className="font-lexend font-bold text-navy text-xl md:text-2xl tracking-tight text-balance">{p.titulo}</h3>
                <p className="text-navy-500 mt-3 max-w-md leading-relaxed">{p.desc}</p>
              </div>
              <Shot src={p.src} alt={p.titulo} url={p.url} />
            </div>
          ))}
        </div>
      </section>

      {/* ── Módulos por área ─────────────────────────────────────────────── */}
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
            <a href="/registro" className="rounded-xl bg-primary px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-primary-500/30 hover:bg-primary-600 hover:-translate-y-0.5 transition-all">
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
