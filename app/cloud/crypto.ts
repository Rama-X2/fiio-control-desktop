import { randomBytes, publicEncrypt, constants, createCipheriv, createDecipheriv } from 'node:crypto';
export function requestKey(): string { return randomBytes(16).toString('hex'); }
function keyBytes(key: string): Buffer { if (!/^[a-f0-9]{32}$/.test(key)) throw new Error('invalid-key'); return Buffer.from(key, 'utf8'); }
export function cipherSign(publicKey: string, key: string): string { return publicEncrypt({ key: publicKey, padding: constants.RSA_PKCS1_PADDING }, keyBytes(key)).toString('base64'); }
export function encrypt(key: string, value: unknown): string { const cipher = createCipheriv('aes-256-ecb', keyBytes(key), null); return Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]).toString('base64'); }
export function decrypt(key: string, text: unknown): unknown {
  if (typeof text !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length > 16000000) throw new Error('invalid-ciphertext');
  try { const decipher = createDecipheriv('aes-256-ecb', keyBytes(key), null); return JSON.parse(Buffer.concat([decipher.update(Buffer.from(text, 'base64')), decipher.final()]).toString('utf8')); } catch { throw new Error('decrypt-failed'); }
}
