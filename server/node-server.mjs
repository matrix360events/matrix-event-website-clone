// Standalone Node server for Render (or any Node host): serves web/ and the /api routes.
// Vercel does not use this file. Start with: node server/node-server.mjs   (PORT defaults to 10000, Render's default)
//
// Environment: SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_PUBLISHABLE_KEY, and optionally
// TRUST_PROXY=1 behind a TLS-terminating reverse proxy you control (Traefik on the Hostinger VPS), or
// PUBLIC_ORIGIN (e.g. https://www.example.com) when this server sits behind another domain's proxy.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApiRequest, readConfig } from '../platform/gateway.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.vtt': 'text/vtt; charset=utf-8', '.mp4': 'video/mp4', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.woff2': 'font/woff2' };
const baseHeaders = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };

function serveStatic(req, res, pathname) {
  let target;
  try { target = path.resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname)); } catch { target = ''; }
  if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
    res.writeHead(404, { ...baseHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, baseHeaders);
    return res.end('Method not allowed');
  }
  const type = types[path.extname(target)] || 'application/octet-stream';
  const size = fs.statSync(target).size;
  const headers = { ...baseHeaders, 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=300' };
  if (/\/(admin|subscription)\.html$/.test(target)) headers['X-Robots-Tag'] = 'noindex, nofollow';

  // Byte ranges, so videos can seek and play in Safari.
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    start = Math.max(0, start);
    if (start > end || start >= size) {
      res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + size });
      return res.end();
    }
    res.writeHead(206, { ...headers, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${size}` });
    return req.method === 'HEAD' ? res.end() : fs.createReadStream(target, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': size });
  return req.method === 'HEAD' ? res.end() : fs.createReadStream(target).pipe(res);
}

async function serveApi(req, res, url, options) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
    if (chunks.reduce((n, c) => n + c.length, 0) > 64 * 1024) { res.writeHead(413); return res.end(); }
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  const request = new Request(url, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
  // With TRUST_PROXY=1 the proxy's X-Real-Ip is used (Traefik sets it and drops client-supplied forwarding headers).
  const clientIp = (trustProxy() && String(req.headers['x-real-ip'] || '').trim())
    || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
  const response = await handleApiRequest(request, {
    config: options.config || readConfig(process.env), clientIp, publicOrigin: process.env.PUBLIC_ORIGIN || undefined, fetch: options.fetch
  });
  res.writeHead(response.status, { ...baseHeaders, ...Object.fromEntries(response.headers) });
  res.end(Buffer.from(await response.arrayBuffer()));
}

const trustProxy = () => process.env.TRUST_PROXY === '1';

// options.config / options.fetch are for tests; normally both come from the environment.
export function createServer(options = {}) {
  return http.createServer(async (req, res) => {
    try {
      // Behind a TLS-terminating proxy the request arrives over plain HTTP. With TRUST_PROXY=1, take the scheme
      // from X-Forwarded-Proto so the API's same-origin check sees https:// as the browser does.
      const forwarded = trustProxy() ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() : '';
      const scheme = forwarded === 'https' || forwarded === 'http' ? forwarded : 'http';
      const url = new URL(req.url, scheme + '://' + (req.headers.host || 'localhost'));
      if (url.pathname.startsWith('/api/')) return await serveApi(req, res, url, options);
      return serveStatic(req, res, url.pathname);
    } catch (error) {
      console.error('[server]', error && error.message);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Server error');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 10000);
  createServer().listen(port, '0.0.0.0', () => console.log('Matrix Events website listening on port ' + port));
}
