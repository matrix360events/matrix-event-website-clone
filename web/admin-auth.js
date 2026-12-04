// Supabase sign-in for the lead inbox (admin.html). Loaded before admin.js, which it leaves unchanged.
// On Vercel/Render the server exposes /api/auth-config; this script then shows an email sign-in link form and
// adds the signed-in user's token to admin.js's /api/admin requests. Where /api/auth-config does not exist
// (the original ChatGPT Sites host), it does nothing and the host's own sign-in applies.
(() => {
  const STORE = 'matrix-events-admin-session';
  const realFetch = window.fetch.bind(window);
  let config = null;
  let hashError = '';

  const readSession = () => { try { return JSON.parse(sessionStorage.getItem(STORE)); } catch { return null; } };
  const saveSession = s => { try { s ? sessionStorage.setItem(STORE, JSON.stringify(s)) : sessionStorage.removeItem(STORE); } catch {} };
  const now = () => Math.floor(Date.now() / 1000);
  const emailOf = token => { try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch { return ''; } };

  // A sign-in link returns here with the session in the URL fragment.
  const params = new URLSearchParams(location.hash.slice(1));
  if (params.get('access_token')) {
    saveSession({ access_token: params.get('access_token'), refresh_token: params.get('refresh_token'), expires_at: now() + Number(params.get('expires_in') || 3600) });
  }
  if (params.get('error_description')) hashError = params.get('error_description');
  if (params.get('access_token') || params.get('error')) history.replaceState(null, '', location.pathname + location.search);

  async function auth(path, body) {
    const r = await realFetch(config.supabaseUrl.replace(/\/+$/, '') + '/auth/v1' + path, {
      method: 'POST',
      headers: { apikey: config.publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(data.msg || data.error_description || data.message || 'Sign-in service unavailable.');
    return data;
  }

  function panel(session) {
    const actions = document.querySelector('.actions');
    if (!actions) return;
    const box = document.createElement('div');
    box.id = 'admin-auth';
    box.style = 'margin:24px 0;padding:20px 0;border-top:1px solid #ccd9df;border-bottom:1px solid #ccd9df';
    if (session) {
      const who = document.createElement('p');
      who.textContent = 'Signed in as ' + (emailOf(session.access_token) || 'administrator') + '. ';
      const out = document.createElement('button');
      out.className = 'text-link dark-link';
      out.textContent = 'Sign out';
      out.onclick = async () => {
        try { await realFetch(config.supabaseUrl.replace(/\/+$/, '') + '/auth/v1/logout', { method: 'POST', headers: { apikey: config.publishableKey, Authorization: 'Bearer ' + session.access_token } }); } catch {}
        saveSession(null);
        location.reload();
      };
      who.append(out);
      box.append(who);
    } else {
      const form = document.createElement('form');
      form.noValidate = true;
      const label = document.createElement('label');
      label.textContent = 'Administrator email';
      label.style = 'display:block;margin-bottom:8px';
      const input = document.createElement('input');
      input.type = 'email'; input.name = 'email'; input.required = true; input.autocomplete = 'email';
      input.style = 'font:inherit;padding:10px 12px;min-width:min(320px,100%);margin-right:12px;border:1px solid #9fb3bc';
      label.append(document.createElement('br'), input);
      const send = document.createElement('button');
      send.className = 'button'; send.type = 'submit'; send.textContent = 'Email me a sign-in link';
      const note = document.createElement('p');
      note.setAttribute('role', 'status');
      note.textContent = hashError ? 'That sign-in link did not work: ' + hashError + ' Request a new one.' : 'Sign in to view enquiries.';
      form.append(label, send, note);
      form.onsubmit = async e => {
        e.preventDefault();
        send.disabled = true;
        note.textContent = 'Sending…';
        try {
          const redirect = encodeURIComponent(location.origin + location.pathname);
          const r = await realFetch(config.supabaseUrl.replace(/\/+$/, '') + '/auth/v1/otp?redirect_to=' + redirect, {
            method: 'POST',
            headers: { apikey: config.publishableKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: input.value.trim(), create_user: false })
          });
          // The same message either way, so the form does not reveal which emails have accounts.
          note.textContent = r.status === 429
            ? 'Too many sign-in emails. Please wait a few minutes and try again.'
            : 'If that is the administrator email, a sign-in link is on its way. Open it on this device.';
        } catch {
          note.textContent = 'The sign-in service could not be reached. Please try again.';
        } finally {
          send.disabled = false;
        }
      };
      box.append(form);
    }
    actions.before(box);
  }

  const ready = (async () => {
    try {
      const r = await realFetch('/api/auth-config', { headers: { Accept: 'application/json' } });
      if (r.ok) { const c = await r.json(); if (c.enabled) config = c; }
    } catch {}
    if (!config) return null;
    let session = readSession();
    if (session && session.expires_at - 60 < now()) {
      session = session.refresh_token
        ? await auth('/token?grant_type=refresh_token', { refresh_token: session.refresh_token })
            .then(d => ({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: now() + Number(d.expires_in || 3600) }))
            .catch(() => null)
        : null;
      saveSession(session);
    }
    const show = () => panel(session);
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', show) : show();
    return session;
  })();

  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
    if (/^(https?:\/\/[^/]+)?\/api\/admin\//.test(url)) {
      const session = await ready;
      if (session && session.access_token) {
        const headers = new Headers(init.headers || {});
        headers.set('Authorization', 'Bearer ' + session.access_token);
        init = { ...init, headers };
      }
    }
    return realFetch(input, init);
  };
})();
