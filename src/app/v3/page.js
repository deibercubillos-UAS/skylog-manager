import Image from 'next/image';
import PublicFooter from '@/components/bitafly/PublicFooter';
import CinematicHero from './CinematicHero';
import HeroShot from './HeroShot';

// ── Prueba de dirección visual (NO reemplaza el home real `/`). Ruta noindex. ──
// Iteración 3 (feedback): hero cinematográfico estilo votix.com (foto real a sangre,
// titular corto, parallax con mouse) + sección de Novedades editable. ADN BitaFly
// (naranja #ec5b13, navy, Exo 2 italic, Lexend/Public Sans). Contenido real (V1).

export const metadata = {
  title: 'BitaFly — Prueba visual v3',
  robots: { index: false, follow: false },
};

// ── NOVEDADES — editable: agrega un objeto arriba para publicar una novedad. ──
// Solo hechos reales (regla V1): lanzamientos, módulos nuevos, mejoras ya hechas.
const NOVEDADES = [
  { fecha: 'Diciembre 2026', tag: 'Lanzamiento', titulo: 'BitaFly ya está en App Store y Google Play', desc: 'Descarga la app para iPhone y Android y registra tus vuelos desde el campo.' },
  { fecha: 'Noviembre 2026', tag: 'Nuevo módulo', titulo: 'Cotizador comercial con historial', desc: 'Genera cotizaciones en PDF con numeración automática consecutiva y guarda el historial por organización.' },
  { fecha: 'Noviembre 2026', tag: 'App', titulo: 'Bitácora desde el DJI RC Plus', desc: 'App nativa compatible con el controlador: registra la operación sin salir del campo.' },
];

const TAG_COLOR = {
  'Lanzamiento': 'bg-primary/10 text-primary-700 ring-primary-200',
  'Nuevo módulo': 'bg-ocean-50 text-ocean-700 ring-ocean-200',
  'App': 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

const MOMENTOS = [
  { k: 'Antes del vuelo', titulo: 'Alistamiento y despacho', desc: 'Verifica vencimientos, clima y riesgos. El despacho se bloquea si falta un requisito.', modulos: ['Clima y meteorología UAV', 'Despacho con evaluación de riesgos', 'Plan de vuelo (KMZ/PDF)'] },
  { k: 'En campo', titulo: 'Registro desde el controlador', desc: 'Registra cada vuelo con los campos que exige la AeroCivil; las horas se suman solas.', modulos: ['Bitácora digital RAC 100', 'App Android (DJI RC Plus)', 'Baterías LiPo por ciclos'] },
  { k: 'Después', titulo: 'Evidencia lista para auditoría', desc: 'Replay GPS del vuelo y más de 20 formatos en PDF/Excel listos para presentar.', modulos: ['Replay GPS de vuelo', 'Reportes RAC 100', 'SMS: indicadores y acciones'] },
];

const GRUPOS = [
  { area: 'Operación', items: ['Bitácora digital RAC 100', 'Despacho con riesgos', 'Replay GPS', 'Clima UAV', 'Análisis AeroCivil'] },
  { area: 'Flota y equipo', items: ['Gestión de flota', 'Mantenimiento programado', 'Baterías LiPo', 'Plan de vuelo'] },
  { area: 'Documentación', items: ['SMS aeronáutico', 'Capacitación con examen', 'Reportes RAC 100', 'Expediente de pilotos'] },
  { area: 'Plataforma', items: ['Roles y multi-usuario', '100% en la nube', 'Recursos adicionales', 'App Android nativa'] },
];

const PRUEBAS = [
  { src: '/screenshots/bitacora.jpg', url: 'app.bitafly.com/operacion', titulo: 'Bitácora con los campos de la AeroCivil', desc: 'Cada vuelo queda trazable; las horas se acumulan automáticamente.' },
  { src: '/screenshots/reportes.jpg', url: 'app.bitafly.com/reportes', titulo: 'Reportes listos para radicar', desc: 'Formatos F-OPS-002, F-MNT-003 y F-HUM-005, personalizables por organización.' },
];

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
      <CinematicHero />

      {/* ── Novedades (editable) ─────────────────────────────────────────── */}
      <section id="novedades" className="max-w-6xl mx-auto px-6 py-16 md:py-20 scroll-mt-20">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h2 className="font-lexend font-black text-navy text-2xl md:text-3xl tracking-tight">Novedades</h2>
            <p className="text-navy-500 mt-2">Lo último que lanzamos y mejoramos en BitaFly.</p>
          </div>
        </div>
        <div className="grid md:grid-cols-3 gap-5 mt-8">
          {NOVEDADES.map((n) => (
            <article key={n.titulo} className="group rounded-2xl border border-navy-100 bg-white p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-primary-200">
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${TAG_COLOR[n.tag] || 'bg-navy-50 text-navy-600 ring-navy-200'}`}>{n.tag}</span>
                <span className="text-xs text-navy-400">{n.fecha}</span>
              </div>
              <h3 className="font-lexend font-bold text-navy text-lg mt-3 leading-snug">{n.titulo}</h3>
              <p className="text-sm text-navy-500 leading-relaxed mt-2">{n.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ── Producto: captura real interactiva ───────────────────────────── */}
      <section id="producto" className="bg-navy-50 border-y border-navy-100 scroll-mt-16">
        <div className="max-w-6xl mx-auto px-6 py-16 md:py-24 grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
          <div>
            <h2 className="font-lexend font-black text-navy text-2xl md:text-3xl tracking-tight text-balance">Todo lo que requiere atención, en un tablero</h2>
            <p className="text-navy-500 mt-4 max-w-md leading-relaxed">Horas de vuelo, aeronaves operativas, vencimientos y alertas — la operación completa de un vistazo, en la nube.</p>
          </div>
          <HeroShot src="/screenshots/dashboard-home.jpg" alt="Panel de control de BitaFly con horas de vuelo, aeronaves y alertas" url="app.bitafly.com/inicio" />
        </div>
      </section>

      {/* ── Tres momentos (secuencia real) ───────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-6 py-16 md:py-24">
        <h2 className="font-lexend font-black text-navy text-2xl md:text-3xl tracking-tight text-balance max-w-2xl">Cada operación, de principio a fin</h2>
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
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-primary shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8.5l2.5 2.5L12 5" /></svg>
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ── Más capturas reales ──────────────────────────────────────────── */}
      <section className="bg-navy-50 border-y border-navy-100">
        <div className="max-w-6xl mx-auto px-6 py-16 md:py-24 space-y-16">
          {PRUEBAS.map((p, idx) => (
            <div key={p.src} className={`grid lg:grid-cols-2 gap-8 lg:gap-12 items-center ${idx % 2 ? 'lg:[&>*:first-child]:order-2' : ''}`}>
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
                {g.items.map((x) => (<li key={x} className="text-sm text-navy-600 leading-snug">{x}</li>))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ── CTA final ────────────────────────────────────────────────────── */}
      <section className="bg-navy">
        <div className="max-w-4xl mx-auto px-6 py-16 md:py-20 text-center">
          <h2 className="font-lexend font-black text-white text-2xl md:text-4xl tracking-tight text-balance">Tu próxima auditoría empieza con el primer vuelo que registres</h2>
          <p className="text-navy-200 mt-4 max-w-xl mx-auto">Configúralo en 5 minutos. Sin tarjeta de crédito.</p>
          <div className="flex flex-wrap items-center justify-center gap-4 mt-8">
            <a href="/registro" className="rounded-xl bg-primary px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-primary-500/30 hover:bg-primary-600 hover:-translate-y-0.5 transition-all">Crear cuenta de piloto</a>
            <a href="/login" className="text-sm font-semibold text-white/90 hover:text-white underline underline-offset-4">Iniciar sesión</a>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
