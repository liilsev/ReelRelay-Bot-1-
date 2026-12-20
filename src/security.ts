import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { config } from './config';

function key(): Buffer {
  const value = Buffer.from(config.ENCRYPTION_KEY, 'base64');
  if (value.length !== 32) throw new Error('ENCRYPTION_KEY must be base64 for exactly 32 random bytes.');
  return value;
}
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv.toString('base64'), cipher.getAuthTag().toString('base64'), encrypted.toString('base64')].join('.');
}
export function decrypt(payload: string): string {
  const [iv, tag, body] = payload.split('.');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv,'base64'));
  decipher.setAuthTag(Buffer.from(tag,'base64'));
  return Buffer.concat([decipher.update(Buffer.from(body,'base64')),decipher.final()]).toString('utf8');
}
