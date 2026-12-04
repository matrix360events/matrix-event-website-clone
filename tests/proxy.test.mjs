// The Node server behind a TLS-terminating reverse proxy (Traefik on the Hostinger VPS).
// Uses raw HTTP requests so the Host and forwarding headers are exactly what the proxy would send.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { createServer } from '../server/node-server.mjs';

const HOST = 'events.srv000000.hstgr.cloud';
const config = { supabaseUrl: 'https://demo.supabase.co', secretKey: 'sb_secret_test', publishableKey: 'sb_publishable_test' }; // pragma: allowlist secret (dummy test value)

// In-memory stand-in for the Supabase REST table.
function fakeSupabase() {
  const rows = new Map();
  return async (input, init = {}) => {
    const url = new URL(input);
    if ((init.method || 'GET') === 'POST') { const b = JSON.parse(init.body); rows.set(b.key, b.value); return new Response(null, { status: 201 }); }
    const key = url.searchParams.get('key')?.replace(/^eq\./, '');
    return Response.json(rows.has(key) ? [{ value: rows.get(key) }] : []);
  };
}

async function withServer(env, fn, options = {}) {
  const saved = { TRUST_PROXY: process.env.TRUST_PROXY, PUBLIC_ORIGIN: process.env.PUBLIC_ORIGIN };
  delete process.env.TRUST_PROXY; delete process.env.PUBLIC_ORIGIN;
  Object.assign(process.env, env);
  const server = createServer(options).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await fn(server.address().port); } finally {
    server.close();
    for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
}

function post(port, headers) {
  const body = JSON.stringify({ id: crypto.randomUUID(), kind: 'event', values: { name: 'QA', email: 'qa@example.com', consent: 'on' } });
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: '/api/leads', method: 'POST',
      headers: { Host: HOST, Origin: 'https://' + HOST, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), ...headers } },
      res => { let d = ''; res.on('data', c => (d += c)); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject);
    req.end(body);
  });
}

test('without TRUST_PROXY, an https page posting through a proxy is refused (the reason the flag exists)', async () => {
  await withServer({}, async port => assert.equal(await post(port, { 'X-Forwarded-Proto': 'https' }), 403), { config, fetch: fakeSupabase() });
});

test('with TRUST_PROXY=1, forms submitted from the https site are accepted', async () => {
  await withServer({ TRUST_PROXY: '1' }, async port => assert.equal(await post(port, { 'X-Forwarded-Proto': 'https', 'X-Real-Ip': '203.0.113.5' }), 201), { config, fetch: fakeSupabase() });
});

test('with TRUST_PROXY=1, a different origin is still refused', async () => {
  await withServer({ TRUST_PROXY: '1' }, async port => assert.equal(await post(port, { 'X-Forwarded-Proto': 'https', Origin: 'https://evil.example' }), 403), { config, fetch: fakeSupabase() });
});

test('with TRUST_PROXY=1, the hourly limit follows the proxy-reported visitor address', async () => {
  await withServer({ TRUST_PROXY: '1' }, async port => {
    for (let i = 0; i < 20; i++) assert.equal(await post(port, { 'X-Forwarded-Proto': 'https', 'X-Real-Ip': '198.51.100.7', 'X-Forwarded-For': '10.0.0.' + i }), 201);
    assert.equal(await post(port, { 'X-Forwarded-Proto': 'https', 'X-Real-Ip': '198.51.100.7', 'X-Forwarded-For': '10.9.9.9' }), 429);
    assert.equal(await post(port, { 'X-Forwarded-Proto': 'https', 'X-Real-Ip': '198.51.100.8' }), 201);
  }, { config, fetch: fakeSupabase() });
});
