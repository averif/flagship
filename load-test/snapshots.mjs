import { performance } from 'node:perf_hooks';

const base = new URL(process.env.FLAGSHIP_URL ?? 'http://127.0.0.1:3000');
const secret = process.env.FLAGSHIP_SDK_KEY;
const total = Number(process.env.FLAGSHIP_REQUESTS ?? 300);
const workers = Number(process.env.FLAGSHIP_CONCURRENCY ?? 10);
if (!secret || !Number.isSafeInteger(total) || total <= 0 ||
    !Number.isSafeInteger(workers) || workers <= 0) {
  throw new Error('Set FLAGSHIP_SDK_KEY and use positive whole numbers for requests and concurrency.');
}

const url = new URL('/snapshot', base);
const headers = { Authorization: `Bearer ${secret}` };
const first = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
if (!first.ok) throw new Error(`Initial snapshot failed with HTTP ${first.status}`);
headers['If-None-Match'] = first.headers.get('ETag') ?? '';
await first.arrayBuffer();

let next = 0;
let failures = 0;
let unchanged = 0;
const durations = [];
const start = performance.now();
await Promise.all(Array.from({ length: Math.min(workers, total) }, async () => {
  while (next++ < total) {
    const sentAt = performance.now();
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
      await response.arrayBuffer();
      if (response.status === 304) unchanged++;
      else if (!response.ok) failures++;
    } catch {
      failures++;
    }
    durations.push(performance.now() - sentAt);
  }
}));
durations.sort((a, b) => a - b);
console.log(JSON.stringify({
  requests: total,
  unchanged,
  failures,
  requestsPerSecond: Math.round(total / ((performance.now() - start) / 1000)),
  p95Ms: Number(durations[Math.ceil(total * 0.95) - 1].toFixed(1)),
}, null, 2));
process.exitCode = failures ? 1 : 0;
