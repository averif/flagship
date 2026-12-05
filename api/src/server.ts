import { readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import app from './app.js';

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
