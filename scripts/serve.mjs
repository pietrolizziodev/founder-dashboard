// A small static server for the web folder: npm start. No dependencies.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WEB = fileURLToPath(new URL('../web', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

export function serve({ root = WEB, port = 4180, host = '127.0.0.1' } = {}) {
  const server = createServer(async (request, response) => {
    try {
      let path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
      if (path.endsWith('/')) path += 'index.html';
      const file = normalize(join(root, path));
      if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) throw new Error('missing');
      response.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      response.end(await readFile(file));
    } catch { response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); }
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => resolve({ server, url: `http://${host}:${server.address().port}/`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) })); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) serve({ port: Number(process.env.PORT) || 4180 }).then(({ url }) => console.log(`Founder Dashboard (demo): ${url}`));
