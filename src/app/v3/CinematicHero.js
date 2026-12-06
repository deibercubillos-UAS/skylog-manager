'use client';

// Hero cinematográfico (inspirado en el estilo de votix.com, sin copiarlo):
// foto REAL de operación a sangre, degradado navy para legibilidad, titular corto
// y potente, y movimiento que conecta — crossfade lento de fotos reales + parallax
// sutil con el mouse. Respeta prefers-reduced-motion (queda la primera foto fija) y
// solo hace parallax en desktop con puntero fino.

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';

// Fotos reales de /public/screenshots/marketing (regla V1: nada generado por IA).
const SHOTS = [
  { src: '/screenshots/marketing/hero-pilot.jpg', alt: 'Piloto operando un dron con el controlador en campo' },
  { src: '/screenshots/marketing/hero-flota-lineup.jpg', alt: 'Flota de drones lista para la operación' },
  { src: '/screenshots/marketing/hero-clima-cielo.jpg', alt: 'Dron en vuelo al atardecer' },
];

export default function CinematicHero() {
  const [i, setI] = useState(0);
  const bgRef = useRef(null);

  // Crossfade lento (solo si el usuario no pidió menos movimiento).
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setI((p) => (p + 1) % SHOTS.length), 6000);
    return () => clearInterval(id);
  }, []);

  function onMove(e) {
    const el = bgRef.current;
    if (!el) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const px = e.clientX / window.innerWidth - 0.5;
    const py = e.clientY / window.innerHeight - 0.5;
    el.style.transform = `scale(1.08) translate(${(-px * 14).toFixed(1)}px, ${(-py * 14).toFixed(1)}px)`;
  }

  return (
    <section
      onMouseMove={onMove}
      className="relative isolate min-h-[88vh] flex flex-col overflow-hidden bg-navy"
    >
      {/* Fondo: fotos reales con crossfade + parallax */}
      <div ref={bgRef} className="absolute inset-0 -z-10 scale-105 transition-transform duration-300 ease-out will-change-transform">
        {SHOTS.map((s, idx) => (
          <Image
            key={s.src}
            src={s.src}
            alt={idx === 0 ? s.alt : ''}
            fill
            sizes="100vw"
            priority={idx === 0}
            aria-hidden={idx !== 0}
            className={`object-cover transition-opacity duration-[1500ms] ease-in-out ${idx === i ? 'opacity-100' : 'opacity-0'}`}
          />
        ))}
      </div>
      {/* Degradado para legibilidad (oscuro a la izquierda/abajo) */}
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-navy/95 via-navy/70 to-navy/30" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-navy to-transparent" />

      {/* Header sobre el hero */}
      <header className="relative z-10" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        <div className="max-w-6xl mx-auto flex items-center justify-between h-16 px-6">
          <a href="/v3" className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="h-7 w-auto object-contain brightness-0 invert" />
            <span className="font-brand italic font-black text-white text-xl tracking-tight">BitaFly</span>
          </a>
          <nav className="flex items-center gap-5">
            <a href="/login" className="text-sm font-semibold text-white/80 hover:text-white transition-colors">Iniciar sesión</a>
            <a href="/registro" className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white shadow-lg shadow-primary-900/30 hover:bg-primary-600 hover:-translate-y-0.5 transition-all">
              Comenzar gratis
            </a>
          </nav>
        </div>
      </header>

      {/* Contenido */}
      <div className="relative z-10 flex-1 flex items-center">
        <div className="max-w-6xl mx-auto px-6 w-full py-16">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-primary-200">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              Plataforma de operación de drones · Colombia
            </p>
            <h1 className="font-lexend font-black text-white text-[2.6rem] leading-[1.03] md:text-6xl md:leading-[1.02] tracking-tight mt-4 text-balance">
              Tu operación de drones,<br className="hidden sm:block" /> bajo control.
            </h1>
            <p className="text-navy-100 text-base md:text-lg leading-relaxed mt-5 max-w-xl">
              Bitácora digital, SMS, mantenimiento de baterías y replay GPS en una sola
              plataforma. Lista para presentar ante la AeroCivil, desde el primer vuelo.
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-8">
              <a href="/registro" className="rounded-xl bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-xl shadow-primary-900/30 hover:bg-primary-600 hover:-translate-y-0.5 transition-all">
                Crear cuenta de piloto
              </a>
              <a href="#producto" className="rounded-xl bg-white/10 backdrop-blur px-6 py-3.5 text-sm font-semibold text-white ring-1 ring-white/20 hover:bg-white/20 transition-colors">
                Ver cómo funciona
              </a>
            </div>
            <p className="text-xs text-white/70 mt-4">Sin tarjeta de crédito · Configuración en 5 minutos · Soporte en español</p>
          </div>
        </div>
      </div>

      {/* Scroll cue */}
      <a href="#novedades" className="relative z-10 mx-auto mb-8 flex flex-col items-center gap-1 text-white/60 hover:text-white transition-colors">
        <span className="text-[11px] tracking-wide">Desliza para explorar</span>
        <svg viewBox="0 0 24 24" className="h-5 w-5 animate-bounce" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </a>
    </section>
  );
}
