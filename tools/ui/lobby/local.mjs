// The lobby on this computer.   node --experimental-strip-types tools/ui/lobby/local.mjs [port]
//   default     a stand-in for the site's API: matches run on a game server here (GS=ws://127.0.0.1:7777), no live server is
//               touched. Ranks and missions are the real server code (tools/indexer) with made-up test players.
//   LIVE=1      everything is the live site's API, except the ranks, which the live server does not have yet: they are counted
//               here, by the same code, from the public recordings of real matches (DATA/ranks.json keeps them).
// Then: cd web/app && API=http://127.0.0.1:3112 UNITY=http://127.0.0.1:3112 npm run lobby
// It also serves /unity: the game files of fallrush.fun, fetched once into CACHE, or a local build (GAME=<folder>).
// Test hooks (stand-in only): /dev/match?wallet=&out=r1|r2|r3|third|second|crown|left&n=  and  /dev/points?wallet=&pts=
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize } from 'node:path';
import { Ranks, tierOf } from '../../indexer/ranks.ts';
import { Missions, resultsOf } from '../../indexer/missions.ts';
import { noInputs, readStream } from '../../indexer/played.ts';
const LIVE = process.env.LIVE === '1', CACHE = process.env.CACHE ?? join(tmpdir(), 'fallrush-unity'), SITE = process.env.SITE ?? 'https://fallrush.fun', busy = {};
const DATA = process.env.DATA ?? (LIVE ? join(tmpdir(), 'fallrush-ranks') : mkdtempSync(join(tmpdir(), 'fr-lobby-'))); mkdirSync(DATA, { recursive: true });
const S1 = Date.parse((process.env.RANKS_SEASON1 ?? '2027-01-11') + 'T00:00:00Z'), ranks = new Ranks(join(DATA, 'ranks.json'), S1), missions = new Missions(join(DATA, 'missions.json'));
const get = (p) => busy[p] ??= (async () => { const own = process.env.GAME && join(process.env.GAME, p.replace(/^\/unity/, '')); if (own) return existsSync(own) ? readFileSync(own) : Promise.reject(new Error('404')); const f = join(CACHE, p); if (!existsSync(f)) { const r = await fetch(SITE + p); if (!r.ok) throw new Error(r.status); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, Buffer.from(await r.arrayBuffer())); } return readFileSync(f); })().catch((e) => { delete busy[p]; throw e; });
const file = async (req, res, p) => {
  const b = await get(p), m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? ''), a = m ? +m[1] : 0, z = m && m[2] ? +m[2] : b.length - 1;
  const type = p.endsWith('.js') ? 'text/javascript' : p.endsWith('.json') ? 'application/json' : p.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
  res.writeHead(m ? 206 : 200, { 'content-type': type, 'content-length': z - a + 1, 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${z}/${b.length}` } : {}) }); res.end(req.method === 'HEAD' ? undefined : b.subarray(a, z + 1));
};
const GS = process.env.GS ?? 'ws://127.0.0.1:7777', port = Number(process.argv[2] ?? 3112), log = [];

// ---- test matches: the receipt and the recording of a finished match, as the keeper writes them
let n = 0;
function fake(people, at = Date.now()) { // people: [wallet, name, out][]
  const wallets = Array.from({ length: 12 }, (_, i) => `bot${i}`), q = [0xf00, 0xf00, 0xf00], pl = [11, 10, 9], x = noInputs(), roster = wallets.map((_, i) => ({ slot: i, name: 'Bot' })); let humanMask = 0, champion = 11;
  for (let r = 1; r < 5; r++) x.ticks[r] = 1800;
  people.forEach(([w, name, out], i) => { wallets[i] = w; roster[i].name = name; humanMask |= 1 << i; const r = { left: 0, r1: 0, r2: 1, r3: 2 }[out] ?? 3; for (let k = 0; k < r; k++) q[k] |= 1 << i; if (out === 'crown') champion = pl[0] = i; if (out === 'second') pl[1] = i; if (out === 'third') pl[2] = i; if (out !== 'left') for (let k = 1; k < 5; k++) x.moved[k][i] = 900; });
  const id = 'test' + String(++n).padStart(5, '0'), s = { match: id, matchHex: id, doneAt: at, receipt: { status: 5, trust: 6, humanMask, champion, wallets, placements: [...pl, ...Array(9).fill(255)], markets: [{}, {}, ...q.map((winners) => ({ winners, status: 3 }))] } };
  ranks.ingest(id, s, x, { roster }); missions.ingest([id], () => s); return id;
}
if (!LIVE) [['Test ZippyZed', 2214, 6], ['Test mochi', 2087, 5], ['Test Kettle', 1935, 5], ['Test noodlearms', 1790, 3], ['Test Brrt', 1492, 2], ['Test Fizzwick', 1310, 2], ['Test Sock', 905, 1], ['Test Plonk', 640, 0], ['Test Waffle', 415, 0], ['Test Bean', 180, 0], ['Test Dot', 60, 0]].forEach(([name, pts, crowns], i) => { const w = `TestWa11et${'abcdefghijk'[i]}`.padEnd(40, 'x') + (1000 + i * 37); fake([[w, name, 'r2']], Date.now() - 6e5); Object.assign(ranks.data.players[w], { pts, best: tierOf(pts), crowns, gain: 300 - i * 23 }); });

const answer = (p, q) => {
  const w = q.get('wallet') ?? '';
  if (p === '/features') return { ok: true, rooms: true, mm: true, judge: false, missions: true, ranks: process.env.RANKS_ON !== '0' };
  if (p === '/rank') return { ok: true, ...ranks.view(w) };
  if (p === '/ranks') return { ok: true, ...ranks.board(q.get('board') ?? 'season', w) };
  if (p === '/missions') return { ok: true, ...missions.view(w) };
  if (p === '/season') return { ok: true, id: 1, paused: false, onChain: { id: 1, status: 0, startsAt: 0, endsAt: Math.floor(Date.now() / 1000) + 3 * 86400 + 600, nMatches: 0, nPlayers: 0, champions: [], predictors: [], dropMvps: [] }, rebuild: { matches: 0, champions: [], predictors: [], dropMvps: [] }, matches: true, check: {} };
  if (p === '/seasons') return { ok: true, current: 1, seasons: [] };
  if (p === '/matches') return { ok: true, counts: { total: 0, finalOnChain: 0, allOnChain: 0 }, matches: [] };
  if (p === '/mm') return { ok: true, url: GS, gs: 'local', reason: 'new lobby', humans: 0, size: 12, phase: 'lobby' };
  if (p === '/status') return { ok: true, t: Date.now(), servers: [{ id: 'local', url: GS, up: true, humans: 0, size: 12, inMatch: false, phase: 'lobby' }] };
  if (p === '/room') return { ok: true, code: 'GOOD22', url: GS, gs: 'local', phase: 'lobby' };
  if (p === '/room/GOOD22') return { ok: true, code: 'GOOD22', url: GS, gs: 'local', phase: 'lobby', humans: 1 };
  if (p.startsWith('/room')) return { ok: false, error: 'no room with that code (it may have ended)' };
  if (p === '/dev/match') { const ids = []; for (let i = 0; i < Number(q.get('n') ?? 1); i++) ids.push(fake([[w, q.get('name') ?? 'Me', q.get('out') ?? 'r1']])); return { ok: true, ids }; }
  if (p === '/dev/points') { ranks.data.players[w] ?? fake([[w, 'Me', 'left']]); Object.assign(ranks.data.players[w], { pts: Number(q.get('pts')), best: tierOf(Number(q.get('pts'))), matches: 1 }); return { ok: true }; }
  if (p === '/log') return log;
  return { ok: false, error: 'not on the local server' };
};
// ---- LIVE: real matches, counted here (the newest 12 with a real player at the start, then every new one)
async function count() {
  const list = (await (await fetch(SITE + '/api/matches?limit=200')).json()).matches.filter((m) => m.humanMask && m.status === 5 && !ranks.seen(m.match)).sort((a, b) => a.doneAt - b.doneAt);
  for (const m of count.ran ? list : list.slice(-12)) {
    const s = (await (await fetch(`${SITE}/api/match/${m.match}`)).json()).summary, r = (f) => fetch(`${SITE}/api/replay/${m.match}/${f}`);
    if (!resultsOf(s)) continue;
    const head = await (await r('classic.jsonl')).text(), x = await readStream((await r('world2.bin')).body), k = ranks.ingest(m.match, s, x, JSON.parse(head.slice(0, head.indexOf('\n'))));
    console.log('[ranks]', m.match.slice(0, 8), k, 'player(s)');
  }
  count.ran = true;
}
if (LIVE) { const again = () => count().catch((e) => console.log('[ranks]', String(e).slice(0, 120))).finally(() => setTimeout(again, 15_000)); void again(); }

const bodyOf = async (req) => { const c = []; for await (const d of req) c.push(d); return Buffer.concat(c); };
createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), json = (c, b) => { res.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(typeof b === 'string' || Buffer.isBuffer(b) ? b : JSON.stringify(b)); };
  try {
    if (u.pathname.startsWith('/unity/')) return await file(req, res, normalize(u.pathname));
    const p = u.pathname.replace(/^\/api/, ''), body = await bodyOf(req); if (p !== '/log') log.push({ t: Date.now(), m: req.method, p });
    if (!LIVE) { if (p === '/missions' && req.method === 'POST') { const r = missions.act(JSON.parse(body)); return json(r.code, r.body); } return json(200, answer(p, u.searchParams)); }
    if (p === '/rank' || p === '/ranks') return json(200, answer(p, u.searchParams));
    const r = await fetch(SITE + '/api' + p + u.search, { method: req.method, headers: { 'content-type': 'application/json' }, body: req.method === 'POST' ? body : undefined });
    if (p === '/features') return json(200, { ...(await r.json()), ranks: true });
    res.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' }); res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { json(502, { ok: false, error: String(e).slice(0, 200) }); }
}).listen(port, '127.0.0.1', () => console.log(`local API on ${port}:`, LIVE ? `the live site's, with ranks counted in ${DATA}` : `test data, game server ${GS}`));
