// Static file server for the project root (local testing only, 127.0.0.1).
// deno run --allow-net --allow-read tools/serve.js [port=8765]
const root = new URL('../', import.meta.url);
const port = Number(Deno.args[0] ?? 8765);
const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8', webmanifest: 'application/manifest+json; charset=utf-8',
  png: 'image/png', svg: 'image/svg+xml', ico: 'image/x-icon', jpg: 'image/jpeg', webp: 'image/webp',
  mp3: 'audio/mpeg', wav: 'audio/wav', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8',
};
const reply = (status, text) => new Response(text, { status, headers: { 'content-type': TYPES.txt, 'cache-control': 'no-store' } });

Deno.serve({ port, hostname: '127.0.0.1' }, async (request) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'method not allowed');
  let path;
  try { path = decodeURIComponent(new URL(request.url).pathname); } catch { return reply(400, 'bad path'); }
  if (path.endsWith('/')) path += 'index.html';
  // Also refuses hidden files and any "..", including percent-encoded ones.
  if (path.split(/[\\/]/).some((part) => part.startsWith('.'))) return reply(404, 'not found');
  try {
    const body = await Deno.readFile(new URL('.' + path.split('/').map(encodeURIComponent).join('/'), root));
    const type = TYPES[path.split('.').pop().toLowerCase()] ?? 'application/octet-stream';
    return new Response(request.method === 'HEAD' ? null : body, { headers: { 'content-type': type, 'cache-control': 'no-store' } });
  } catch {
    return reply(404, 'not found: ' + path);
  }
});
