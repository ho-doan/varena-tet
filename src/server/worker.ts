import { serveArena, type Database } from './sites.ts';

declare const SITE_FILES: Record<string, [string, string]>;

export default {
  async fetch(request: Request, env: { DB: Database }) {
    const path = new URL(request.url).pathname;
    if (path === '/api/arena') return serveArena(request, env.DB);
    if (path === '/api/health') {
      await env.DB.prepare('SELECT revision FROM arena WHERE id = 1').first();
      return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const file = SITE_FILES[path === '/' ? '/index.html' : path];
    if (!file || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 });
    const [type, encoded] = file;
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(encoded), c => c.charCodeAt(0)), {
      headers: { 'Content-Type': type, 'Cache-Control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=3600' },
    });
  },
};
