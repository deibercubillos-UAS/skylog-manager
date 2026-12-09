// Skylog V2.0 — logo para incrustar en los Excel (ExcelJS solo dibuja PNG/JPEG/
// GIF; SVG/WEBP se omiten sin romper). Se usa en el export de indicadores y en
// la plantilla de carga. Server-side: lee el logo de BitaFly del filesystem y
// descarga el de la organización por su URL pública (R2).
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const EXT_BY_TYPE = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/jpg': 'jpeg', 'image/gif': 'gif' };

function extFromUrl(url) {
  const m = /\.(png|jpe?g|gif)(?:\?|#|$)/i.exec(url || '');
  if (!m) return null;
  return m[1].toLowerCase() === 'jpg' ? 'jpeg' : m[1].toLowerCase();
}

let bitaflyCache;
export async function bitaflyExcelLogo() {
  if (bitaflyCache !== undefined) return bitaflyCache;
  try {
    const buffer = await readFile(path.join(process.cwd(), 'public', 'logo.png'));
    bitaflyCache = { buffer, extension: 'png' };
  } catch {
    bitaflyCache = null;
  }
  return bitaflyCache;
}

// Logo de la organización por URL; null si no hay o no es un formato que ExcelJS dibuje.
export async function orgExcelLogo(logoUrl) {
  if (!logoUrl || !/^https?:\/\//i.test(logoUrl)) return null;
  try {
    const res = await fetch(logoUrl, { cache: 'no-store' });
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const extension = EXT_BY_TYPE[type] || extFromUrl(logoUrl);
    if (!extension) return null; // svg/webp u otro — no se incrusta
    const buffer = Buffer.from(await res.arrayBuffer());
    return { buffer, extension };
  } catch {
    return null;
  }
}

// El de la organización si se puede incrustar; si no, el de BitaFly.
export async function excelLogoFor(logoUrl) {
  return (await orgExcelLogo(logoUrl)) || (await bitaflyExcelLogo());
}
