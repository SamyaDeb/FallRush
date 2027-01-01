#!/usr/bin/env node
// You Claim on this Mac (docs/22): the WebGL build + the real indexer code with a throwaway archive, and a button to fake
// finished matches. Nothing here touches the live archive; every other /api GET is read from the public site, POSTs are refused.
//   node tools/local/claim-local.mjs [--port 8124]
//   curl 'http://127.0.0.1:8124/dev/match?wallet=<guest>&rounds=1&crown=0&n=3'   (then the page counts them within ~10 s)
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(opt('port', '8124')), API = PORT + 1, ROOT = new URL('../..', import.meta.url).pathname, DIST = join(ROOT, 'client-unity/Builds/WebGL');
const dir = mkdtempSync(join(tmpdir(), 'fr-claim-')), archive = join(dir, 'archive');
mkdirSync(archive); mkdirSync(join(dir, 'tools'));
cpSync(join(ROOT, 'tools/indexer'), join(dir, 'tools/indexer'), { recursive: true });
symlinkSync(join(ROOT, 'packages/chain/node_modules'), join(dir, 'node_modules'));
writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
const idx = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', 'tools/indexer/server.ts'], { cwd: dir, env: { PATH: process.env.PATH, PORT: String(API), ARCHIVE: archive }, stdio: 'inherit' });
process.on('exit', () => idx.kill()); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(0));
let n = 0;
function fake(wallet, rounds, crown) {
  // rounds survived 0..4; the same receipt shape the keeper writes (tools/indexer/missions.test.ts)
  const id = `fake${String(++n).padStart(4, '0')}`, wallets = Array.from({ length: 12 }, (_, i) => `bot${i}`);
  wallets[0] = wallet; wallets[1] = 'friend';
  const r = crown ? 4 : rounds, win = (k) => (r >= k ? 1 : 0) | 0xF00;
  mkdirSync(join(archive, id));
  writeFileSync(join(archive, id, 'summary.json'), JSON.stringify({ match: id, matchHex: id, doneAt: Date.now(), receipt: { status: 5, trust: 7, humanMask: 3, champion: crown ? 0 : 9, wallets, placements: crown ? [0, 9, 8] : r >= 3 ? [9, 0, 8] : [9, 8, 10], markets: [{ winners: 0, status: 3 }, { winners: 0, status: 3 }, ...[1, 2, 3].map((k) => ({ winners: win(k), status: 3 }))] } }));
  return id;
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.css': 'text/css' };
createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const json = (c, b) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (u.pathname === '/dev/match') {
    const q = u.searchParams, ids = [];
    for (let i = 0; i < Number(q.get('n') ?? 1); i++) ids.push(fake(q.get('wallet'), Number(q.get('rounds') ?? 0), q.get('crown') === '1'));
    return json(200, { ok: true, ids });
  }
  if (u.pathname.startsWith('/api/')) {
    const mine = /^\/api\/(missions|features|health)/.test(u.pathname);
    if (!mine && req.method !== 'GET') return json(503, { ok: false, error: 'local test: only missions' });
    try {
      const c = []; if (req.method === 'POST') for await (const d of req) c.push(d);
      const r = await fetch((mine ? `http://127.0.0.1:${API}` : 'https://fallrush.fun') + u.pathname + u.search, { method: req.method, headers: { 'content-type': 'application/json' }, body: c.length ? Buffer.concat(c) : undefined });
      res.writeHead(r.status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) { return json(502, { ok: false, error: String(e) }); }
  }
  let p = normalize(join(DIST, decodeURIComponent(u.pathname)));
  if (p.endsWith('/')) p += 'index.html';
  if (!p.startsWith(normalize(DIST)) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  const h = { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-cache', 'content-length': statSync(p).size };
  res.writeHead(200, h); createReadStream(p).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`[claim-local] http://127.0.0.1:${PORT}  (indexer ${API}, archive ${archive})`));
