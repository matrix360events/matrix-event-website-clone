// Tests for the Vercel/Render/Supabase layer. Supabase is simulated in memory, so no network or keys are needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApiRequest } from '../platform/gateway.mjs';
import { createSupabaseBucket } from '../platform/supabase-bucket.mjs';
import { toRecords, parseCsv } from '../scripts/import-leads-csv.mjs';

const SUPABASE = 'https://demo.supabase.co';
const config = { supabaseUrl: SUPABASE, secretKey: 'sb_secret_test', publishableKey: 'sb_publishable_test' }; // pragma: allowlist secret (dummy test value)
const ORIGIN = 'https://site.example';
const OWNER = 'matrix360consulting@gmail.com';

// Minimal stand-in for Supabase REST (PostgREST) + Auth.
function fakeSupabase() {
  const rows = new Map();
  const tokens = { 'owner-token': { email: OWNER, email_confirmed_at: '2026-12-01T00:00:00Z' }, 'staff-token': { email: 'someone@matrixdirect.in', email_confirmed_at: '2026-12-01T00:00:00Z' } };
  const calls = [];
  async function fetch(input, init = {}) {
    const url = new URL(input);
    const headers = new Headers(init.headers);
    calls.push({ url, method: init.method || 'GET', headers });
    if (url.pathname === '/auth/v1/user') {
      const user = tokens[(headers.get('authorization') || '').replace('Bearer ', '')];
      return user ? Response.json(user) : Response.json({ msg: 'invalid JWT' }, { status: 401 });
    }
    if (url.pathname !== '/rest/v1/site_records') return new Response('not found', { status: 404 });
    if (headers.get('apikey') !== config.secretKey) return Response.json({ message: 'permission denied' }, { status: 401 });
    if ((init.method || 'GET') === 'POST') {
      const body = JSON.parse(init.body);
      const old = rows.get(body.key);
      rows.set(body.key, { key: body.key, value: body.value, created_at: old?.created_at || 'now' });
      return new Response(null, { status: 201 });
    }
    const filters = url.searchParams.getAll('key');
    let list = [...rows.values()].sort((a, b) => a.key.localeCompare(b.key));
    for (const f of filters) {
      const [op, ...rest] = f.split('.'); const v = rest.join('.');
      if (op === 'eq') list = list.filter(r => r.key === v);
      if (op === 'like') list = list.filter(r => r.key.startsWith(v.replace(/\*$/, '')));
      if (op === 'gt') list = list.filter(r => r.key > v);
    }
    list = list.slice(0, Number(url.searchParams.get('limit') || 1000));
    const select = (url.searchParams.get('select') || 'key,value').split(',');
    return Response.json(list.map(r => Object.fromEntries(select.map(c => [c, r[c]]))));
  }
  return { fetch, rows, calls };
}

function request(path, { method, body, headers = {} } = {}) {
  return new Request(ORIGIN + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined
  });
}

const brief = () => ({ id: crypto.randomUUID(), kind: 'event', values: { name: 'QA test', email: 'QA@Example.com', consent: 'on', brief: 'Test only' } });

test('enquiry is stored in Supabase, idempotent, with the original reference format', async () => {
  const sb = fakeSupabase();
  const body = brief();
  let r = await handleApiRequest(request('/api/leads', { body }), { config, fetch: sb.fetch, clientIp: '203.0.113.9' });
  assert.equal(r.status, 201);
  const first = await r.json();
  assert.match(first.reference, /^ME-[0-9A-F]{8}$/);
  r = await handleApiRequest(request('/api/leads', { body }), { config, fetch: sb.fetch, clientIp: '203.0.113.9' });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).reference, first.reference);
  const saved = JSON.parse(sb.rows.get('leads/' + body.id).value);
  assert.equal(saved.values.email, 'qa@example.com');
  assert.equal(saved.kind, 'event');
});

test('secret key is only sent to the REST API, never to auth, and only server-side', async () => {
  const sb = fakeSupabase();
  await handleApiRequest(request('/api/leads', { body: brief() }), { config, fetch: sb.fetch, clientIp: '1.1.1.1' });
  await handleApiRequest(request('/api/admin/leads', { headers: { Authorization: 'Bearer owner-token' } }), { config, fetch: sb.fetch });
  for (const call of sb.calls) {
    if (call.url.pathname.startsWith('/auth/')) assert.equal(call.headers.get('apikey'), config.publishableKey);
    else assert.equal(call.headers.get('apikey'), config.secretKey);
  }
});

test('auth-config exposes only the public settings', async () => {
  const r = await handleApiRequest(request('/api/auth-config'), { config });
  const body = await r.json();
  assert.deepEqual(body, { enabled: true, supabaseUrl: SUPABASE, publishableKey: config.publishableKey });
  assert.ok(!JSON.stringify(body).includes(config.secretKey));
  assert.equal((await handleApiRequest(request('/api/auth-config'), { config: { ...config, publishableKey: '' } }).then(x => x.json())).enabled, false);
});

test('admin inbox needs a verified Supabase sign-in for the owner email', async () => {
  const sb = fakeSupabase();
  await handleApiRequest(request('/api/leads', { body: brief() }), { config, fetch: sb.fetch });
  const admin = headers => handleApiRequest(request('/api/admin/leads', { headers }), { config, fetch: sb.fetch });
  assert.equal((await admin({})).status, 403);
  assert.equal((await admin({ Authorization: 'Bearer forged' })).status, 403);
  assert.equal((await admin({ Authorization: 'Bearer staff-token' })).status, 403);
  // The old host's identity header must not be accepted from the internet.
  assert.equal((await admin({ 'oai-authenticated-user-email': OWNER })).status, 403);
  const ok = await admin({ Authorization: 'Bearer owner-token' });
  assert.equal(ok.status, 200);
  const data = await ok.json();
  assert.equal(data.records.length, 1);
  assert.equal(data.cursor, null);
});

test('admin inbox pages through more than one page of records', async () => {
  const sb = fakeSupabase();
  for (let i = 0; i < 5; i++) sb.rows.set('leads/' + i, { key: 'leads/' + i, value: JSON.stringify({ id: String(i), createdAt: '2026-12-0' + (i + 1) }) });
  const bucket = createSupabaseBucket({ url: SUPABASE, secretKey: config.secretKey, fetch: sb.fetch });
  const page1 = await bucket.list({ prefix: 'leads/', limit: 2 });
  assert.deepEqual(page1.objects.map(o => o.key), ['leads/0', 'leads/1']);
  assert.equal(page1.truncated, true);
  const page3 = await bucket.list({ prefix: 'leads/', limit: 2, cursor: 'leads/3' });
  assert.deepEqual(page3.objects.map(o => o.key), ['leads/4']);
  assert.equal(page3.truncated, false);
  const callsBefore = sb.calls.length;
  assert.equal(JSON.parse(await (await bucket.get('leads/4')).text()).id, '4');
  assert.equal(sb.calls.length, callsBefore, 'values from list() are served from the per-request cache');
  await assert.rejects(bucket.list({ prefix: 'leads%' }));
});

test('client IP header cannot be spoofed; rate limit still applies per visitor', async () => {
  const sb = fakeSupabase();
  const send = spoof => handleApiRequest(request('/api/leads', { body: brief(), headers: { 'CF-Connecting-IP': spoof } }), { config, fetch: sb.fetch, clientIp: '198.51.100.7' });
  for (let i = 0; i < 20; i++) assert.equal((await send('10.0.0.' + i)).status, 201);
  assert.equal((await send('10.0.0.99')).status, 429);
});

test('newsletter withdrawal works through Supabase', async () => {
  const sb = fakeSupabase();
  const id = crypto.randomUUID();
  const r = await handleApiRequest(request('/api/leads', { body: { id, kind: 'newsletter', values: { email: 'news@example.com', consent: 'on' } } }), { config, fetch: sb.fetch });
  const { manageUrl } = await r.json();
  const token = manageUrl.split('/').pop();
  assert.equal((await handleApiRequest(request('/api/unsubscribe', { body: { id, token } }), { config, fetch: sb.fetch })).status, 200);
  assert.equal(JSON.parse(sb.rows.get('leads/' + id).value).status, 'unsubscribed');
});

test('cross-origin writes are still refused, including behind a proxy with PUBLIC_ORIGIN', async () => {
  const sb = fakeSupabase();
  const bad = new Request('https://render.example/api/leads', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: JSON.stringify(brief()) });
  assert.equal((await handleApiRequest(bad, { config, fetch: sb.fetch })).status, 403);
  const proxied = new Request('https://render.example/api/leads', { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify(brief()) });
  assert.equal((await handleApiRequest(proxied, { config, fetch: sb.fetch, publicOrigin: ORIGIN })).status, 201);
});

test('missing Supabase settings give the recoverable 503, not a crash', async () => {
  const r = await handleApiRequest(request('/api/leads', { body: brief() }), { config: { supabaseUrl: '', secretKey: '', publishableKey: '' } });
  assert.equal(r.status, 503);
  const health = await handleApiRequest(request('/api/health'), { config: { supabaseUrl: '', secretKey: '', publishableKey: '' } });
  assert.deepEqual(await health.json(), { ready: false });
});

test('storage failures return the original friendly error', async () => {
  const failing = async () => new Response('boom', { status: 500 });
  const r = await handleApiRequest(request('/api/leads', { body: brief() }), { config, fetch: failing });
  assert.equal(r.status, 500);
  assert.match((await r.json()).error, /could not save your request/);
});

test('CSV import keeps references, fields and dates, and is repeatable', () => {
  const csv = '﻿Reference,Type,Status,Date,Name,Email,Phone,Details\r\n' +
    '"ME-1A2B3C4D","event","new","2026-11-28T10:00:00.000Z","Asha, Rao","asha@example.com","\'+91 98300 00000","{""name"":""Asha, Rao"",""email"":""asha@example.com"",""brief"":""Line one\\nLine two""}"\r\n' +
    '"ME-0F0F0F0F","newsletter","subscribed","2026-11-29T10:00:00.000Z","","news@example.com","","{""email"":""news@example.com""}"\r\n';
  assert.equal(parseCsv(csv.slice(1)).length, 3);
  const [a, b] = toRecords(csv);
  assert.equal(a.reference, 'ME-1A2B3C4D');
  assert.ok(a.id.startsWith('1a2b3c4d-'));
  assert.equal(a.values.brief, 'Line one\nLine two');
  assert.equal(a.values.phone, '+91 98300 00000');
  assert.equal(a.createdAt, '2026-11-28T10:00:00.000Z');
  assert.equal(b.kind, 'newsletter');
  assert.ok(b.token);
  assert.equal(toRecords(csv)[0].id, a.id, 'same input gives the same id, so re-runs do not duplicate');
  assert.throws(() => toRecords('Name,Email\nx,y'), /lead inbox CSV/);
});
