import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { createApp } from '../src/routes.js';
import { KeyStore } from '../src/key-store.js';
import { SqliteFlags } from '../src/sqlite-flags.js';

const adminToken = 'integration-admin-token';
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

it('keeps flags, snapshot versions and keys across restarts and enforces revocation', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'flagship-test-'));
  const path = join(directory, 'test.sqlite');
  let db = new DatabaseSync(path);
  const appFor = (db: DatabaseSync) => createApp(new SqliteFlags(db), { adminToken, keys: new KeyStore({ db }) });
  try {
    let app = appFor(db);
    for (const route of ['/flags', '/keys', '/snapshot', '/events']) {
      expect((await app.request(route)).status).toBe(401);
    }
    expect((await app.request('/snapshot', { headers: bearer(adminToken) })).status).toBe(401);

    const admin = { ...bearer(adminToken), 'Content-Type': 'application/json' };
    const created = await app.request('/keys', { method: 'POST', headers: admin, body: JSON.stringify({ name: 'test' }) });
    expect(created.status).toBe(201);
    const { key, secret } = await created.json();
    expect((await app.request('/flags', {
      method: 'POST', headers: admin, body: JSON.stringify({
        key: 'checkout', enabled: true, rules: [], offValue: false, fallthrough: { value: true },
      }),
    })).status).toBe(201);
    expect((await app.request('/flags', { headers: bearer(secret) })).status).toBe(401);

    const beforeRestart = await app.request('/snapshot', { headers: bearer(secret) });
    const etag = beforeRestart.headers.get('ETag')!;
    db.close();
    db = new DatabaseSync(path);
    app = appFor(db);

    const snapshot = await app.request('/snapshot', { headers: bearer(secret) });
    expect(snapshot.headers.get('ETag')).toBe(etag);
    expect(await snapshot.json()).toMatchObject({ version: 1, flags: { checkout: { enabled: true } } });
    const conditional = { ...bearer(secret), 'If-None-Match': etag };
    expect((await app.request('/snapshot', { headers: conditional })).status).toBe(304);

    const events = await app.request('/events', { headers: bearer(secret) });
    const reader = events.body!.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toContain('data: 1');
    expect((await app.request(`/keys/${key.id}`, { method: 'DELETE', headers: admin })).status).toBe(204);
    expect((await reader.read()).done).toBe(true);
    expect((await app.request('/snapshot', { headers: conditional })).status).toBe(401);
  } finally {
    db.close();
    rmSync(directory, { recursive: true });
  }
});
