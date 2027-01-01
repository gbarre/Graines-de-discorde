// Minimal static server: ES modules do not load from file:// URLs.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = normalize(fileURLToPath(new URL('..', import.meta.url)));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

export function serve(port = 8080) {
  const server = createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url, 'http://localhost');
      const name = pathname === '/' ? 'index.html' : decodeURIComponent(pathname);
      const path = join(ROOT, name);
      if (!path.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
        throw new Error('Outside of the project');
      }
      const body = await readFile(path);
      response.writeHead(200, {
        'Content-Type': TYPES[extname(path)] || 'application/octet-stream',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await serve();
  console.log('http://localhost:8080');
}
