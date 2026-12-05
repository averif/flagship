import type { MiddlewareHandler } from 'hono';
import type { KeyStore } from './key-store.js';
import { extractBearer, looksLikeKey, safeEqual } from './keys.js';

export type AuthEnvironment = { Variables: { sdkKeyId: string } };
const challenge = { 'WWW-Authenticate': 'Bearer' };

export function requireAdmin(adminToken: string): MiddlewareHandler<AuthEnvironment> {
  return async (c, next) => {
    const token = extractBearer(c.req.header('Authorization'));
    if (!token || !safeEqual(token, adminToken)) {
      return c.json({ error: 'unauthorized' }, 401, challenge);
    }
    await next();
  };
}

export function requireSdkKey(keys: KeyStore): MiddlewareHandler<AuthEnvironment> {
  return async (c, next) => {
    const token = extractBearer(c.req.header('Authorization'));
    const key = token && looksLikeKey(token) ? keys.verify(token) : undefined;
    if (!key) return c.json({ error: 'unauthorized' }, 401, challenge);
    c.set('sdkKeyId', key.id);
    await next();
  };
}
