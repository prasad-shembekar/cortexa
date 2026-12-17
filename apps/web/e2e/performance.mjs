import { performance } from 'node:perf_hooks';
import { setTimeout } from 'node:timers/promises';

const base = new URL(process.env.WEB_BASE_URL ?? 'http://127.0.0.1:3000');
if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) {
  throw new Error('Provide the origin of an authorized test environment.');
}
const mode = process.argv[2] ?? 'load';
const duration = Number(process.env.CORTEXA_SOAK_SECONDS ?? 60);
const budget = Number(process.env.CORTEXA_P95_MILLISECONDS ?? 2_000);
if (!['load', 'soak'].includes(mode) || !Number.isInteger(duration) || duration < 20 ||
    duration > 3600 || !Number.isFinite(budget) || budget < 100) {
  throw new Error('Use load or soak with a valid duration and latency budget.');
}
const routes = process.env.CORTEXA_CHECK_API === '1' ? ['/', '/login', '/health/live'] : ['/', '/login'];

async function visit(path) {
  const start = performance.now();
  const result = await fetch(new URL(path, base), { redirect: 'error', signal: AbortSignal.timeout(10_000) });
  const bytes = await result.arrayBuffer();
  if (result.status !== 200 || bytes.byteLength === 0) throw new Error(`Unexpected response for ${path}: ${result.status}`);
  return performance.now() - start;
}

for (const path of routes) await visit(path);
const samples = [];
if (mode === 'load') {
  for (let offset = 0; offset < 80; offset += 8) {
    samples.push(...await Promise.all(Array.from({ length: 8 }, (_, i) => visit(routes[(offset + i) % routes.length]))));
    await setTimeout(100);
  }
} else {
  const deadline = performance.now() + duration * 1000;
  while (performance.now() < deadline) {
    samples.push(...await Promise.all(routes.map(visit)));
    await setTimeout(2_000);
  }
}
samples.sort((a, b) => a - b);
const p95Milliseconds = Math.round(samples[Math.ceil(samples.length * 0.95) - 1]);
console.log(JSON.stringify({ mode, requests: samples.length, p95Milliseconds, budget }));
if (p95Milliseconds > budget) throw new Error('The p95 latency budget was exceeded.');
