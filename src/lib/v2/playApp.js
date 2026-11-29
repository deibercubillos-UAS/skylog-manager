// Skylog V2.0 — la app de Google Play (variante `play` de android/) agrega este texto al user-agent de su WebView.
// Google Play exige su propio sistema de facturación para vender suscripciones digitales dentro de la app, así que en
// esa variante no se muestra ni se acepta ningún pago (el cobro sigue funcionando en la web y en la app `direct`).
export const PLAY_APP_UA = 'BitaFlyPlay';

// La app de iOS (App Store) agrega "BitaFlyPlay BitaFlyiOS" a su user-agent (ver
// capacitor.config.ts → ios.appendUserAgent). Reutiliza el token "BitaFlyPlay" a
// propósito: Apple, igual que Google Play, exige su propio cobro in-app, así que la
// app de tienda tampoco muestra ni acepta pagos (los pagos siguen siendo solo web).
// El token "BitaFlyiOS" permite distinguir la plataforma cuando haga falta.
export const IOS_APP_UA = 'BitaFlyiOS';

/** En el navegador: ¿corre dentro de una app de tienda (Google Play o App Store)? */
export function isPlayApp() {
  return typeof navigator !== 'undefined' && navigator.userAgent.includes(PLAY_APP_UA);
}

/** En el servidor: ¿la petición viene de una app de tienda (Google Play o App Store)? */
export function isPlayAppRequest(request) {
  return (request.headers.get('user-agent') || '').includes(PLAY_APP_UA);
}

/** En el navegador: ¿corre específicamente dentro de la app de iOS (App Store)? */
export function isIosApp() {
  return typeof navigator !== 'undefined' && navigator.userAgent.includes(IOS_APP_UA);
}
