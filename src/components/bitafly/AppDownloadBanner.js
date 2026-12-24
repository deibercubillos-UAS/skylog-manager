'use client';

// Aviso inteligente "Descarga la app" para visitantes en navegador MÓVIL.
// Se muestra solo cuando:
//   - NO está dentro de la app nativa (UA sin BitaFlyPlay/BitaFlyiOS),
//   - es un teléfono (iOS o Android; en escritorio no aparece — ahí está el footer),
//   - no está en una ruta de la app autenticada ni fue descartado antes.
// Enlaza a la tienda correcta según la plataforma. Descartable (localStorage).

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { isPlayApp, isIosApp } from '@/lib/v2/playApp';

const APP_STORE_URL = 'https://apps.apple.com/app/id6840444980';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.bitafly.app';
const DISMISS_KEY = 'bitafly_app_banner_dismissed';

// Rutas donde NO tiene sentido el aviso (app autenticada y flujos de sesión).
const HIDDEN_PREFIXES = [
  '/inicio', '/flota', '/operacion', '/organizacion', '/emergencias', '/perfil', '/polizas', '/proveedores',
  '/reportes', '/sms', '/suscripcion', '/aerocivil', '/capacitacion', '/manuales',
  '/listas-de-chequeo', '/admin', '/verificacion', '/solicitud-pendiente', '/cotizaciones',
  '/bienvenida', '/login', '/registro', '/reset-password', '/update-password',
];

export default function AppDownloadBanner() {
  const pathname = usePathname();
  const [platform, setPlatform] = useState(null); // 'ios' | 'android' | null
  // Controles DJI (RC Plus, RC Pro) y otros Android sin Google Play: instalación directa del APK vigente.
  const [apkUrl, setApkUrl] = useState(null);

  useEffect(() => {
    try {
      if (isPlayApp() || isIosApp()) return; // dentro de la app: nunca
      if (sessionStorage.getItem(DISMISS_KEY) || localStorage.getItem(DISMISS_KEY)) return;
      const ua = navigator.userAgent || '';
      if (/iPhone|iPad|iPod/i.test(ua)) setPlatform('ios');
      else if (/Android/i.test(ua)) setPlatform('android');
      // escritorio: se queda en null (no se muestra)
    } catch { /* sin storage/navigator: no mostrar */ }
  }, []);

  useEffect(() => {
    if (platform !== 'android') return undefined;
    let vivo = true;
    fetch('/api/app/version', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => { if (vivo && v?.apk_url) setApkUrl(v.apk_url); })
      .catch(() => { /* sin versión publicada: solo se ofrece Google Play */ });
    return () => { vivo = false; };
  }, [platform]);

  if (!platform) return null;
  if (HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))) return null;

  const href = platform === 'ios' ? APP_STORE_URL : PLAY_STORE_URL;
  const tienda = platform === 'ios' ? 'App Store' : 'Google Play';

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* noop */ }
    setPlatform(null);
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-[200] border-t border-navy-100 bg-white/95 backdrop-blur px-4 pt-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]"
      style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
      role="complementary"
      aria-label="Descargar la app de BitaFly"
    >
      <div className="mx-auto flex max-w-xl items-center gap-3">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Cerrar"
          className="shrink-0 text-navy-300 hover:text-navy-500 text-xl leading-none px-1"
        >
          ×
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-navy leading-tight">BitaFly — Operación de drones</p>
          <p className="text-[11px] text-navy-400 leading-tight">Gratis en {tienda} · bitácora RAC 100</p>
        </div>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white shadow-sm active:scale-95 transition-transform"
        >
          Descargar
        </a>
      </div>
      {platform === 'android' && apkUrl && (
        <p className="mx-auto mt-2 max-w-xl text-center text-[11px] text-navy-400">
          ¿Control DJI RC Plus / RC Pro o sin Google Play?{' '}
          <a href={apkUrl} className="font-bold text-primary underline">Descargar el APK directo</a>
          {' '}(luego ábrelo desde Descargas y permite «instalar apps desconocidas»).
        </p>
      )}
    </div>
  );
}
