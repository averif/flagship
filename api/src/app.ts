import { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';
import type { AuthEnvironment } from './auth.js';
import { createApp } from './routes.js';
import { KeyStore } from './key-store.js';
import { SqliteFlags } from './sqlite-flags.js';

const adminToken = process.env.ADMIN_TOKEN;
if (!adminToken || adminToken.length < 16 || /\s/.test(adminToken)) {
  throw new Error('Set ADMIN_TOKEN to a secret with at least 16 characters and no whitespace.');
}

const db = new DatabaseSync(process.env.FLAGSHIP_DB ?? 'flagship.sqlite', { timeout: 5000 });
db.exec('PRAGMA journal_mode = WAL');
const app = new Hono<AuthEnvironment>({ strict: false });
createApp(new SqliteFlags(db), { adminToken, keys: new KeyStore({ db }) }, app);

export default app;
