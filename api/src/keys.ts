import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { ValidationIssue } from './types.js';

export const KEY_PREFIX = 'fs_';

export function generateKey(bytes: Uint8Array = randomBytes(24)): string {
  if (bytes.length !== 24) throw new RangeError('Expected exactly 24 bytes.');
  return KEY_PREFIX + Buffer.from(bytes).toString('hex');
}

export function looksLikeKey(value: string): boolean {
  return value.length === 51 && /^fs_[0-9a-f]{48}$/.test(value);
}

export function keyPrefix(key: string): string {
  return key.slice(0, 8);
}

export function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(hashKey(a), 'hex'), Buffer.from(hashKey(b), 'hex'));
}

export function extractBearer(header: string | undefined): string | undefined {
  return header?.trim().match(/^Bearer[ \t]+(\S+)$/i)?.[1];
}

export function validateKeyName(input: unknown):
  { ok: true; name: string } | { ok: false; issues: ValidationIssue[] } {
  const name = typeof input === 'string' ? input.trim() : '';
  if (name.length >= 1 && name.length <= 64) return { ok: true, name };
  return { ok: false, issues: [{ path: 'name', message: 'Must contain 1 to 64 characters.' }] };
}
