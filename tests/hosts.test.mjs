// Smoke tests for the two host entry points: the Vercel Function and the Render/Node server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { GET, POST } from '../api/handler.mjs';
import { createServer } from '../server/node-server.mjs';

for (const k of ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'PUBLIC_ORIGIN']) delete process.env[k];

test('Vercel function maps rewritten paths back to the original API routes', async () => {
  const health = await GET(new Request('https://preview.example/api/handler?__path=health'));
  assert.deepEqual(await health.json(), { ready: false });
  const cfg = await GET(new Request('https://preview.example/api/handler?__path=auth-config'));
  assert.equal((await cfg.json()).enabled, false);
  // Query strings used by the admin inbox survive the rewrite.
  const admin = await GET(new Request('https://preview.example/api/handler?__path=admin/leads&path=admin/leads&cursor=abc'));
  assert.equal(admin.status, 403);
  assert.equal((await GET(new Request('https://preview.example/api/handler'))).status, 404);
  const lead = await POST(new Request('https://preview.example/api/handler?__path=leads', {
    method: 'POST', headers: { Origin: 'https://preview.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: crypto.randomUUID(), kind: 'event', values: { name: 'QA', email: 'qa@example.com', consent: 'on' } })
  }));
  assert.equal(lead.status, 503, 'without Supabase settings the form reports storage unavailable');
});

test('Node server serves pages, videos with byte ranges, and the API', async () => {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    let r = await fetch(base + '/');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.match(await r.text(), /Matrix/);

    r = await fetch(base + '/admin.html');
    assert.match(await r.text(), /admin-auth\.js/);
    assert.equal(r.headers.get('x-robots-tag'), 'noindex, nofollow');

    r = await fetch(base + '/assets/reel.mp4', { headers: { Range: 'bytes=0-1023' } });
    assert.equal(r.status, 206);
    assert.equal((await r.arrayBuffer()).byteLength, 1024);
    assert.match(r.headers.get('content-range'), /^bytes 0-1023\/\d+$/);

    assert.equal((await fetch(base + '/../package.json')).status, 404);
    assert.equal((await fetch(base + '/%2e%2e/package.json')).status, 404);
    assert.equal((await fetch(base + '/missing.html')).status, 404);

    r = await fetch(base + '/api/health');
    assert.deepEqual(await r.json(), { ready: false });
  } finally {
    server.close();
  }
});
