// Skylog V2.0 — bóveda de credenciales de terceros (p. ej. la cuenta de DJI Fly del
// operador). Cifrado AES-256-GCM en reposo con una llave dedicada del servidor
// (`DJI_CREDENTIALS_KEY`). A diferencia del respaldo, aquí NUNCA hay texto plano de
// respaldo: sin la llave, cifrar/descifrar falla a propósito, para no guardar jamás
// una contraseña de un tercero sin cifrar.
//
// Formato del blob (base64): 'DJIV1' + iv(12) + etiqueta(16) + datos cifrados.
import crypto from 'crypto';

const MAGIC = Buffer.from('DJIV1');

function keyOrThrow() {
  const secret = process.env.DJI_CREDENTIALS_KEY;
  if (!secret) {
    const err = new Error('Falta DJI_CREDENTIALS_KEY: no se pueden guardar credenciales cifradas.');
    err.code = 'NO_VAULT_KEY';
    throw err;
  }
  return crypto.createHash('sha256').update(secret).digest();
}

/** Cifra una cadena (la contraseña) → blob base64. Lanza si falta la llave. */
export function encryptSecret(plaintext) {
  const key = keyOrThrow();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(Buffer.from(String(plaintext), 'utf8')), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), data]).toString('base64');
}

/** Descifra un blob base64 → cadena. Lanza si falta la llave o el blob es inválido. */
export function decryptSecret(blobBase64) {
  const key = keyOrThrow();
  const buf = Buffer.from(String(blobBase64), 'base64');
  if (buf.length < MAGIC.length + 12 + 16 || !buf.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Blob de credenciales inválido.');
  }
  const iv = buf.subarray(MAGIC.length, MAGIC.length + 12);
  const tag = buf.subarray(MAGIC.length + 12, MAGIC.length + 28);
  const data = buf.subarray(MAGIC.length + 28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

/** ¿Está configurada la bóveda (hay llave)? Para avisar en la UI sin intentar cifrar. */
export function vaultConfigured() {
  return !!process.env.DJI_CREDENTIALS_KEY;
}

/** Enmascara una cuenta/correo para mostrarla sin revelarla del todo: a***@dominio. */
export function maskAccount(account) {
  const s = String(account || '');
  const at = s.indexOf('@');
  if (at > 0) {
    const user = s.slice(0, at);
    const dom = s.slice(at);
    return `${user.slice(0, 1)}${'*'.repeat(Math.max(user.length - 1, 1))}${dom}`;
  }
  if (s.length <= 2) return '*'.repeat(s.length);
  return `${s.slice(0, 1)}${'*'.repeat(s.length - 2)}${s.slice(-1)}`;
}
