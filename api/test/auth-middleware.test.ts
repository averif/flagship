import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { requireAdmin, requireSdkKey } from '../src/auth.js';
import { KeyStore } from '../src/key-store.js';

const ADMIN = 'admin-token-0123456789';

function appWith(middleware: ReturnType<typeof requireAdmin>): Hono {
  const app = new Hono();
  app.use('*', middleware);
  app.get('/x', (c) => c.text('through'));
  return app;
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('step 3a: requireAdmin', () => {
  const app = appWith(requireAdmin(ADMIN));

  it('lets the right token through', async () => {
    const res = await app.request('/x', { headers: bearer(ADMIN) });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('through');
  });

  it('accepts a lowercase "bearer" scheme', async () => {
    const res = await app.request('/x', { headers: { Authorization: `bearer ${ADMIN}` } });
    expect(res.status).toBe(200);
  });

  it('answers 401 with no header at all', async () => {
    const res = await app.request('/x');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
    expect(res.headers.get('WWW-Authenticate')).toBe('Bearer');
  });

  it.each([
    ['wrong token', bearer('nope-nope-nope-nope')],
    ['token that is a prefix of the real one', bearer(ADMIN.slice(0, -1))],
    ['token with extra characters', bearer(ADMIN + 'x')],
    ['empty token', { Authorization: 'Bearer ' }],
    ['wrong scheme', { Authorization: `Basic ${ADMIN}` }],
    ['token without a scheme', { Authorization: ADMIN }],
  ])('answers 401 for: %s', async (_name, headers) => {
    const res = await app.request('/x', { headers });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
  });

  it('never echoes the token it was sent', async () => {
    const res = await app.request('/x', { headers: bearer('my-secret-guess-123') });
    expect(await res.text()).not.toContain('my-secret-guess-123');
  });

  it('does not run the route when it says 401', async () => {
    let ran = false;
    const guarded = new Hono();
    guarded.use('*', requireAdmin(ADMIN));
    guarded.get('/x', (c) => {
      ran = true;
      return c.text('through');
    });
    await guarded.request('/x');
    expect(ran).toBe(false);
  });
});

describe('step 3b: requireSdkKey', () => {
  let keys: KeyStore;
  let app: Hono;
  let secret: string;

  beforeEach(() => {
    keys = new KeyStore({ now: () => 1234 });
    secret = keys.create('backend').secret;
    app = appWith(requireSdkKey(keys));
  });

  it('lets an active key through and records that it was used', async () => {
    const res = await app.request('/x', { headers: bearer(secret) });
    expect(res.status).toBe(200);
    expect(keys.list()[0]?.lastUsedAt).toBe(1234);
  });

  it('answers 401 with no header', async () => {
    const res = await app.request('/x');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
    expect(res.headers.get('WWW-Authenticate')).toBe('Bearer');
  });

  it('answers 401 for a key nobody made', async () => {
    const res = await app.request('/x', { headers: bearer('fs_' + '0'.repeat(48)) });
    expect(res.status).toBe(401);
  });

  it('answers 401 for something that is not even shaped like a key', async () => {
    const res = await app.request('/x', { headers: bearer('hello') });
    expect(res.status).toBe(401);
  });

  it('answers 401 for a revoked key, with the SAME body as any other failure', async () => {
    keys.revoke('key_1');
    const revoked = await app.request('/x', { headers: bearer(secret) });
    const missing = await app.request('/x');
    expect(revoked.status).toBe(401);
    expect(await revoked.json()).toEqual(await missing.json());
  });

  it('does not accept the admin token', async () => {
    const res = await app.request('/x', { headers: bearer(ADMIN) });
    expect(res.status).toBe(401);
  });
});
