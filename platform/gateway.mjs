// Shared entry point for the website API on Vercel (api/handler.mjs) and Render (server/node-server.mjs).
//
// worker/handler.mjs is the ChatGPT-built Version 20 API, unchanged. On ChatGPT Sites it relied on three things
// the hosting platform supplied. This gateway supplies the same three things on any Node host:
//   1. Storage  - env.BUCKET, now backed by Supabase instead of Cloudflare R2.
//   2. Identity - the handler trusts `oai-authenticated-user-email` for the admin inbox. That header is stripped
//                 from every incoming request and is only set here after a Supabase Auth token has been verified.
//   3. Client IP - the handler rate-limits on `CF-Connecting-IP`. That header is stripped and replaced with the
//                 address reported by the host's own proxy.
import { api } from '../worker/handler.mjs';
import { createSupabaseBucket } from './supabase-bucket.mjs';

// Headers that only the hosting platform may set. Anything a browser sends under these names is discarded.
const PLATFORM_HEADERS = ['oai-authenticated-user-email', 'oai-authenticated-user-id', 'cf-connecting-ip'];

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});

export function readConfig(env = process.env) {
  return {
    supabaseUrl: (env.SUPABASE_URL || '').trim(),
    secretKey: (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
    publishableKey: (env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || '').trim()
  };
}

// Returns the confirmed email of the Supabase user who owns the bearer token, or null.
async function verifiedEmail(request, config, fetchImpl) {
  const match = /^Bearer\s+([A-Za-z0-9._~+/=-]+)$/.exec(request.headers.get('authorization') || '');
  const apikey = config.publishableKey || config.secretKey;
  if (!match || !config.supabaseUrl || !apikey) return null;
  const res = await fetchImpl(config.supabaseUrl.replace(/\/+$/, '') + '/auth/v1/user', {
    headers: { apikey, Authorization: 'Bearer ' + match[1] }
  });
  if (!res.ok) return null;
  const user = await res.json();
  if (!user || typeof user.email !== 'string' || !(user.email_confirmed_at || user.confirmed_at)) return null;
  return user.email.toLowerCase();
}

/**
 * @param {Request} request incoming request
 * @param {object} options
 * @param {object} options.config     result of readConfig()
 * @param {string} [options.clientIp] client address as reported by the host's proxy
 * @param {URL}    [options.url]      the public URL of the request, if it differs from request.url (rewrites)
 * @param {string} [options.publicOrigin] force the origin used for same-origin checks (Render behind a proxy)
 * @param {Function} [options.fetch]  fetch implementation (tests)
 */
export async function handleApiRequest(request, { config, clientIp, url, publicOrigin, fetch: fetchImpl = globalThis.fetch } = {}) {
  const target = new URL(url || request.url);
  if (publicOrigin) {
    const origin = new URL(publicOrigin);
    target.protocol = origin.protocol;
    target.host = origin.host;
  }

  const headers = new Headers(request.headers);
  for (const name of PLATFORM_HEADERS) headers.delete(name);
  if (clientIp) headers.set('CF-Connecting-IP', clientIp);

  // Public settings the admin page needs to start a Supabase sign-in. The publishable key is designed to be public.
  if (target.pathname === '/api/auth-config') {
    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
    const enabled = Boolean(config.supabaseUrl && config.publishableKey);
    return json({ enabled, supabaseUrl: enabled ? config.supabaseUrl : null, publishableKey: enabled ? config.publishableKey : null });
  }

  if (target.pathname.startsWith('/api/admin')) {
    const email = await verifiedEmail(request, config, fetchImpl).catch(() => null);
    if (email) headers.set('oai-authenticated-user-email', email);
  }
  headers.delete('authorization');

  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  const forwarded = new Request(target, { method: request.method, headers, body });
  const env = { BUCKET: createSupabaseBucket({ url: config.supabaseUrl, secretKey: config.secretKey, fetch: fetchImpl }) };

  try {
    return await api(forwarded, env);
  } catch (error) {
    console.error('[api]', target.pathname, error && error.message);
    // Same message the original Worker returned on an unexpected failure.
    return json({ error: 'We could not save your request. Please retry or contact Matrix directly.' }, 500);
  }
}
