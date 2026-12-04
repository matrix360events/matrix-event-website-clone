// Supabase-backed replacement for the Cloudflare R2 `BUCKET` binding used by worker/handler.mjs.
// It implements only the three calls the handler makes: get(key), put(key, value) and list({prefix, limit, cursor}).
// Records live in the `public.site_records` table (see supabase/migrations). Row Level Security is on with no
// policies, so only the server-side secret key can read or write; the browser never talks to this table.
//
// No third-party dependencies: it calls Supabase's REST API (PostgREST) with fetch.

const TABLE = 'site_records';

function authHeaders(key) {
  // New-style secret keys (sb_secret_...) go in the apikey header only.
  // Legacy service_role JWTs are also accepted as a Bearer token.
  return key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: 'Bearer ' + key };
}

// The handler only lists fixed prefixes such as 'leads/'. Refuse anything that would act as a wildcard.
const likePrefix = prefix => {
  if (/[\\%_*,()"]/.test(prefix)) throw new Error('Unsupported list prefix');
  return prefix + '*';
};

export function createSupabaseBucket({ url, secretKey, fetch: fetchImpl = globalThis.fetch }) {
  if (!url || !secretKey) return null;
  const base = url.replace(/\/+$/, '') + '/rest/v1/' + TABLE;
  const headers = authHeaders(secretKey);
  // Values fetched by list() are kept for the life of this bucket (one request), so the admin
  // inbox does one query per page instead of one per record.
  const cache = new Map();

  async function call(path, init = {}) {
    const res = await fetchImpl(base + path, { ...init, headers: { ...headers, ...(init.headers || {}) } });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error('Supabase storage error ' + res.status + (detail ? ': ' + detail.slice(0, 200) : ''));
    }
    return res;
  }

  const wrap = value => (value == null ? null : { text: async () => value });

  return {
    async get(key) {
      if (cache.has(key)) return wrap(cache.get(key));
      const res = await call('?select=value&key=eq.' + encodeURIComponent(key) + '&limit=1', { headers: { Accept: 'application/json' } });
      const rows = await res.json();
      return wrap(rows[0]?.value ?? null);
    },

    async put(key, value, _options) {
      cache.delete(key);
      await call('?on_conflict=key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ key, value: String(value), updated_at: new Date().toISOString() })
      });
    },

    async list({ prefix = '', limit = 1000, cursor } = {}) {
      const size = Math.max(1, Math.min(Number(limit) || 1000, 1000));
      let query = '?select=key,value&order=key.asc&limit=' + (size + 1) + '&key=like.' + encodeURIComponent(likePrefix(prefix));
      if (cursor) query += '&key=gt.' + encodeURIComponent(String(cursor));
      const res = await call(query, { headers: { Accept: 'application/json' } });
      const rows = await res.json();
      const page = rows.slice(0, size);
      for (const row of page) cache.set(row.key, row.value);
      const truncated = rows.length > size;
      return { objects: page.map(row => ({ key: row.key })), truncated, cursor: truncated ? page[page.length - 1].key : undefined };
    }
  };
}
