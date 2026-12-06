'use client';

// Captura real del SaaS en un marco de navegador que responde al mouse (tilt 3D
// sutil). Movimiento que RESPONDE a la acción del usuario (no decorativo/autoplay):
// desactivado con prefers-reduced-motion y en dispositivos sin puntero fino.

import { useRef } from 'react';
import Image from 'next/image';

export default function HeroShot({ src, alt, url = 'app.bitafly.com/inicio' }) {
  const ref = useRef(null);

  const canTilt = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function onMove(e) {
    const el = ref.current;
    if (!el || !canTilt()) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1100px) rotateX(${(-py * 4.5).toFixed(2)}deg) rotateY(${(px * 6).toFixed(2)}deg) scale(1.01)`;
  }
  function onLeave() {
    const el = ref.current;
    if (el) el.style.transform = '';
  }

  return (
    <div className="[perspective:1200px]">
      <div
        ref={ref}
        onMouseMove={onMove}
        onMouseLeave={onLeave}
        className="group rounded-xl overflow-hidden ring-1 ring-navy-200 bg-white shadow-xl shadow-navy-900/15 transition-transform duration-200 ease-out will-change-transform"
      >
        {/* Chrome de navegador: deja claro que es el producto real, no un mock */}
        <div className="flex items-center gap-2 px-3 py-2 bg-navy-50 border-b border-navy-100">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span className="ml-2 flex-1 truncate rounded-md bg-white px-2.5 py-1 text-[11px] text-navy-400 ring-1 ring-navy-100">
            {url}
          </span>
        </div>
        <Image
          src={src}
          alt={alt}
          width={1568}
          height={718}
          priority
          className="w-full h-auto select-none"
        />
      </div>
    </div>
  );
}
