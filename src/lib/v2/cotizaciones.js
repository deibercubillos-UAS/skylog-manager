// Skylog V2.0 — Cotizaciones: numeración.
// La numeración arranca en COTIZACION_INICIO (la organización venía de otro
// sistema y sigue desde ahí). Si ya hay un consecutivo mayor, continúa desde
// ese; el piso solo aplica mientras el máximo esté por debajo del inicio.
export const COTIZACION_INICIO = 150;

export function siguienteConsecutivo(maxConsecutivo) {
  return Math.max(Number(maxConsecutivo) || 0, COTIZACION_INICIO - 1) + 1;
}

export function numeroCotizacion(anio, consecutivo) {
  return `COT-${anio}-${String(consecutivo).padStart(3, '0')}`;
}
