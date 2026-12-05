import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { KeyStore } from './key-store.js';
import { SqliteFlags } from './sqlite-flags.js';

const adminToken = process.env.ADMIN_TOKEN;
if (!adminToken || adminToken.length < 16 || /\s/.test(adminToken)) {
  throw new Error('Set ADMIN_TOKEN to a secret with at least 16 characters and no whitespace.');
}

const db = new DatabaseSync(process.env.FLAGSHIP_DB ?? 'flagship.sqlite', { timeout: 5000 });
db.exec('PRAGMA journal_mode = WAL');
const app = createApp(new SqliteFlags(db), { adminToken, keys: new KeyStore({ db }) });
const dashboard = readFileSync(new URL('../../react-node/index.html', import.meta.url), 'utf8');
const dashboardScript = readFileSync(new URL('../../react-node/dashboard.js', import.meta.url), 'utf8');

app.get('/', (c) => c.html(dashboard));
app.get('/dashboard.js', (c) => c.body(dashboardScript, 200, {
  'Content-Type': 'text/javascript; charset=utf-8',
}));
const port = Number(process.env.PORT ?? 3000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Flagship API listening on http://localhost:${info.port}`);
});
