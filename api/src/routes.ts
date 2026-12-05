import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { requireAdmin, requireSdkKey, type AuthEnvironment } from './auth.js';
import type { KeyStore } from './key-store.js';
import { validateKeyName } from './keys.js';
import type { FlagStore } from './store.js';
import { validateFlag } from './validate.js';

export function createApp(
  store: Pick<FlagStore, keyof FlagStore>,
  auth?: { adminToken: string; keys: KeyStore },
): Hono<AuthEnvironment> {
  const app = new Hono<AuthEnvironment>({ strict: false });

  app.get('/health', (c) => c.json({ status: 'ok' }));

  if (auth) {
    const admin = requireAdmin(auth.adminToken);
    const sdk = requireSdkKey(auth.keys);
    app.use('/flags/*', admin);
    app.use('/keys/*', admin);
    app.use('/snapshot', sdk);
    app.use('/events', sdk);

    app.post('/keys', async (c) => {
      let body: { name?: unknown } | null;
      try {
        body = await c.req.json();
      } catch {
        return c.json({ error: 'invalid_json' }, 400);
      }
      const result = validateKeyName(body?.name);
      if (!result.ok) return c.json({ error: 'validation_failed', issues: result.issues }, 400);
      c.header('Cache-Control', 'no-store');
      return c.json(auth.keys.create(result.name), 201);
    });

    app.get('/keys', (c) => c.json(auth.keys.list()));
    app.delete('/keys/:id', (c) => auth.keys.revoke(c.req.param('id'))
      ? c.body(null, 204)
      : c.json({ error: 'not_found' }, 404));

    app.get('/events', (c) => {
      const keyId = c.get('sdkKeyId');
      c.header('Cache-Control', 'no-cache, no-transform');
      c.header('X-Accel-Buffering', 'no');
      return streamSSE(c, async (stream) => {
        let lastVersion = -1;
        let lastWrite = 0;
        while (!stream.aborted && auth.keys.isActive(keyId)) {
          const version = store.version;
          if (version !== lastVersion || Date.now() - lastWrite >= 15_000) {
            await stream.writeSSE({ event: 'version', data: String(version) });
            lastVersion = version;
            lastWrite = Date.now();
          }
          await stream.sleep(500);
        }
      });
    });
  }

  app.post('/flags', async (c) => {
    let body: unknown;

    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'invalid_json' }, 400);
    }

    const result = validateFlag(body);

    if (!result.ok) {
      return c.json(
        { error: 'validation_failed', issues: result.issues },
        400
      );
    }

    const flag = result.flag;

    if (!store.create(flag)) {
      return c.json({ error: 'already_exists' }, 409);
    }

    return c.json(flag, 201);
  });

  app.get('/flags', (c) => {
    return c.json(store.list());
  });

  app.get('/flags/:key', (c) => {
    const key = c.req.param('key');
    const flag = store.get(key);

    if (!flag) {
      return c.json({ error: 'not_found' }, 404);
    }

    return c.json(flag);
  });

  app.put('/flags/:key', async (c) => {
    const key = c.req.param('key');

    let body: unknown;

    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'invalid_json' }, 400);
    }

    const result = validateFlag(body);

    if (!result.ok) {
      return c.json(
        { error: 'validation_failed', issues: result.issues },
        400
      );
    }

    if (result.flag.key !== key) {
      return c.json(
        {
          error: 'validation_failed',
          issues: [
            {
              path: 'key',
              message: 'Flag key must match the URL key.',
            },
          ],
        },
        400
      );
    }

    if (!store.update(key, result.flag)) {
      return c.json({ error: 'not_found' }, 404);
    }

    return c.json(result.flag);
  });

  app.delete('/flags/:key', (c) => {
    const key = c.req.param('key');

    if (!store.delete(key)) {
      return c.json({ error: 'not_found' }, 404);
    }

    return c.body(null, 204);
  });

  app.get('/snapshot', (c) => {
    const snapshot = store.snapshot();
    const etag = `"${snapshot.version}"`;

    c.header('ETag', etag);
    c.header('Cache-Control', 'private, no-cache');

    if (c.req.header('If-None-Match') === etag) {
      return c.body(null, 304);
    }

    return c.json(snapshot);
  });

  app.notFound((c) => {
    return c.json({ error: 'not_found' }, 404);
  });

  app.onError((err, c) => {
    console.error(err);

    return c.json({ error: 'internal_error' }, 500);
  });

  return app;
}
