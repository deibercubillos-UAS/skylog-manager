// Botones "Descargar la app" (App Store + Google Play). Server component, sin
// interactividad, reutilizable en el footer y en cualquier landing.
// URLs reales verificadas (regla V1): la app está publicada en ambas tiendas.
//   App Store:  BitaFly - Operación de Drones (id 6840444980)
//   Google Play: com.bitafly.app
// Glifos en blanco sobre negro (estilo de los badges oficiales), dibujados inline
// para no depender de imágenes externas.

const APP_STORE_URL = 'https://apps.apple.com/app/id6840444980';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.bitafly.app';

function StoreButton({ href, aria, glyph, small, big }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={aria}
      className="inline-flex items-center gap-2.5 rounded-xl bg-black px-3.5 py-2 ring-1 ring-white/15 hover:ring-white/40 transition-colors"
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="currentColor" aria-hidden="true">
        {glyph}
      </svg>
      <span className="flex flex-col leading-none text-left text-white">
        <span className="text-[9px] tracking-wide opacity-80">{small}</span>
        <span className="text-sm font-semibold -mt-0.5">{big}</span>
      </span>
    </a>
  );
}

export default function AppStoreBadges({ className = '' }) {
  return (
    <div className={`flex flex-wrap gap-2.5 ${className}`}>
      <StoreButton
        href={APP_STORE_URL}
        aria="Descargar BitaFly en el App Store"
        small="Descárgala en el"
        big="App Store"
        glyph={
          <path d="M16.365 1.43c0 1.14-.42 2.2-1.12 2.98-.78.86-2.05 1.52-3.11 1.44-.14-1.09.46-2.26 1.1-2.98.73-.82 2.05-1.44 3.13-1.44zM20.99 17.1c-.55 1.27-.82 1.84-1.53 2.96-.99 1.57-2.38 3.52-4.11 3.53-1.53.01-1.93-.99-4.01-.98-2.08.01-2.52.99-4.05.97-1.73-.01-3.05-1.78-4.04-3.35-2.78-4.4-3.07-9.55-1.35-12.29 1.22-1.94 3.15-3.08 4.96-3.08 1.85 0 3.01 1.01 4.54 1.01 1.48 0 2.38-1.01 4.52-1.01 1.62 0 3.33.88 4.55 2.4-4 2.19-3.35 7.9.57 9.3z" />
        }
      />
      <StoreButton
        href={PLAY_STORE_URL}
        aria="Descargar BitaFly en Google Play"
        small="Disponible en"
        big="Google Play"
        glyph={
          <path d="M4.5 2.3 19 11.1c.7.4.7 1.4 0 1.8L4.5 21.7A1 1 0 0 1 3 20.8V3.2a1 1 0 0 1 1.5-.9z" />
        }
      />
    </div>
  );
}
