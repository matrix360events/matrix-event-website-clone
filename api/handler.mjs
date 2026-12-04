// Vercel Function for every /api/* route. vercel.json rewrites /api/<path> to /api/handler?__path=<path>.
// All logic lives in platform/gateway.mjs and the original worker/handler.mjs.
import { handleApiRequest, readConfig } from '../platform/gateway.mjs';

async function handle(request) {
  const url = new URL(request.url);
  const rewritten = url.searchParams.get('__path');
  if (rewritten !== null) {
    url.searchParams.delete('__path');
    // Vercel also passes the captured segment as `path`; the API does not use it.
    if (url.searchParams.get('path') === rewritten) url.searchParams.delete('path');
    url.pathname = '/api/' + rewritten.replace(/^\/+/, '');
  } else if (url.pathname === '/api/handler') {
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  }
  // Vercel sets x-real-ip / x-forwarded-for itself and overwrites client-supplied values.
  const clientIp = request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  return handleApiRequest(request, { config: readConfig(process.env), clientIp, url });
}

export const GET = handle;
export const HEAD = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
