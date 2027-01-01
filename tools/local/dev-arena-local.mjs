// Local check of a WebGL build on a LOCAL game server (dev arena 7), before a release: /unity/* from a local build,
// matchmaking (/api/mm) always answers with GS (ws://127.0.0.1:7777), everything else (pages, /chain bundle, guest gas)
// from https://fallrush.fun. Copy of smooth-local.mjs, which joins the production servers instead. No dependencies.
//   node tools/local/dev-arena-local.mjs [port] [buildDir]   then: URL=http://127.0.0.1:<port> node tools/ui/lobby/live.mjs <out> loop
import http from 'node:http';
import https from 'node:https';
import { createReadStream, readFileSync, existsSync, statSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const port = Number(process.argv[2] ?? process.env.PORT ?? 5197);
const build = process.argv[3] ?? join(root, 'client-unity/Builds/WebGL');
const UP = 'fallrush.fun';
const GS = process.env.GS ?? 'ws://127.0.0.1:7777';
// the release build has chain settings for the live arenas only: dev arena 7's are made here from arena 3's
const ARENA7 = '3uJwGdZSpdXN49uBPVKRgHfDLhZgc8Kv4bBUUiRnCin3', WORLD7 = '5e6BG7aod9wft3R36yR72gWJSKjHgdgpLv1YJbDzBDPf';

// build.json like tools/p5/build-json.py (names + parallel + version)
const bd = join(build, 'Build');
const fs = readdirSync(bd).filter((f) => f !== 'build.json');
const pick = (s) => fs.find((f) => f.endsWith(s));
const h = createHash('sha1');
for (const f of [...fs].sort()) { const st = statSync(join(bd, f)); h.update(`${f}:${st.size}:${Math.floor(st.mtimeMs / 1000)}`); }
const bj = { loader: pick('.loader.js'), data: pick('.data.unityweb'), framework: pick('.framework.js.unityweb'), code: pick('.wasm.unityweb'), parallel: true, v: 'local-' + h.digest('hex').slice(0, 8) };
writeFileSync(join(bd, 'build.json'), JSON.stringify(bj));

const types = { '.js': 'application/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.unityweb': 'application/octet-stream', '.bytes': 'application/octet-stream' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === `/unity/StreamingAssets/chain/devnet-${ARENA7}.json`) {
    const t = readFileSync(join(build, 'StreamingAssets/chain/devnet-E9XE7vtQgrWnXLcGMn5FYXAFLb6GmBjrKcZq5wgPcEbG.json'), 'utf8');
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(t.replaceAll('E9XE7vtQgrWnXLcGMn5FYXAFLb6GmBjrKcZq5wgPcEbG', ARENA7).replaceAll('9Q5KBadvfx3Yoen1uqLUgbU1x6tXn4GmkEkjGqfPuRWn', WORLD7).replace(/"arenaId":\s*3/, '"arenaId": 7'));
    return;
  }
  if (url.pathname.startsWith('/unity/')) {
    const p = normalize(join(build, url.pathname.slice('/unity/'.length)));
    if (!p.startsWith(build) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    const ext = p.slice(p.lastIndexOf('.'));
    res.writeHead(200, { 'Content-Type': types[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(p).pipe(res);
    return;
  }
  // the page itself from web/app/dist (cd web/app && LOBBY=1 npm run build), if it was built
  const own = join(root, 'web/app/dist', normalize(url.pathname === '/' || url.pathname === '/play' ? '/index.html' : url.pathname));
  if (!url.pathname.startsWith('/api/') && existsSync(own) && statSync(own).isFile()) {
    res.writeHead(200, { 'Content-Type': { ...types, '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[own.slice(own.lastIndexOf('.'))] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(own).pipe(res);
    return;
  }
  if (url.pathname === '/api/mm') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, url: GS, gs: 'local', reason: 'new lobby', humans: 0, size: 12, phase: 'lobby' }));
    return;
  }
  const headers = { ...req.headers, host: UP };
  delete headers['accept-encoding']; // plain bytes back (no recompression here)
  delete headers.origin;
  delete headers.referer;
  const up = https.request({ host: UP, port: 443, method: req.method, path: req.url, headers }, (r) => {
    const out = { ...r.headers };
    delete out['content-security-policy'];
    delete out['strict-transport-security'];
    res.writeHead(r.statusCode ?? 502, out);
    r.pipe(res);
  });
  up.on('error', (e) => { res.writeHead(502); res.end(String(e)); });
  req.pipe(up);
}).listen(port, '127.0.0.1', () => console.log(`dev-arena-local: http://localhost:${port}/play  (unity ${bj.v} from ${build}; matches on ${GS}, rest from https://${UP})`));
