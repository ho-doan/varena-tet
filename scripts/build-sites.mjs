import { build } from 'esbuild';
import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
import sharp from 'sharp';

// The Worker serves the same Astro build. Only its HTML opts into the
// same-origin HTTP transport, so npm start still uses native WebSockets.
const files = {};
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg',
};
for (const name of await readdir('dist', { recursive: true })) {
  const path = name.replaceAll('\\', '/');
  const type = types[extname(path)];
  if (!type || !/^(index\.html|(_astro|images|audio)\/)/.test(path)) continue;
  let bytes = await readFile('dist/' + path);
  if (path === 'index.html') {
    bytes = Buffer.from(bytes.toString().replace('<head>', '<head><meta name="arena-api" content="/api/arena">'));
  } else if (path.endsWith('.jpg')) {
    const size = path.startsWith('images/avatars/') ? 240 : 960;
    bytes = await sharp(bytes).resize(size, size, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  }
  files['/' + path] = [type, bytes.toString('base64')];
}
await build({
  entryPoints: ['src/server/worker.ts'], outfile: 'dist/server/index.js',
  target: 'es2022', format: 'esm', bundle: true, minify: true,
  define: { SITE_FILES: JSON.stringify(files) },
});
await mkdir('dist/.openai', { recursive: true });
await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json');
