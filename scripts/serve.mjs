import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('dist');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.png': 'image/png' };
const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    // The subpath deliberately exercises GitHub Pages project-site URLs.
    const relative = urlPath.replace(/^\/train-puzzles(?=\/|$)/, '').replace(/^\/+/, '');
    let file = path.resolve(root, relative || 'index.html');
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(body);
  } catch {
    const body = await readFile(path.join(root, '404.html')).catch(() => null);
    res.writeHead(404, { 'Content-Type': body ? types['.html'] : 'text/plain', 'Cache-Control': 'no-store' });
    res.end(body || 'Not found');
  }
});
const port = Number(process.env.TRAIN_PUZZLES_PORT ?? 4173);
server.listen(port, '127.0.0.1', () => console.log(`Les Aiguilleurs : http://127.0.0.1:${port}/train-puzzles/`));
process.on('SIGINT', () => server.close(() => process.exit()));
