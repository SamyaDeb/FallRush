// Checks the UI prototype: a shot of every screen, script errors, text that overflows its box, and sideways scroll at three widths.
// node tools/ui/shots.mjs <outDir> [screens|flow|first|start|widths|live|plain]   (no part = everything)
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
const { chromium } = createRequire(join(homedir(), '.claude/skills/cap-director/package.json'))('playwright-core');
const root = resolve(import.meta.dirname, '../../docs/media/ui'), out = resolve(process.argv[2]); mkdirSync(out, { recursive: true });
const T = { '.html': 'text/html', '.webp': 'image/webp', '.woff2': 'font/woff2', '.js': 'text/javascript' };
const srv = createServer((q, r) => { const f = join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[extname(f)] || 'text/plain' }); r.end(readFileSync(f)); }).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
const launch = (args) => chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args });
const b = await launch(['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']);
let bad = 0, total = 0; const fail = (m) => { bad++; console.log('FAIL', m); };
const open = async (on = b, reducedMotion = 'reduce') => {
  const p = await on.newPage({ viewport: { width: 1320, height: 900 }, reducedMotion }); p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => fail('script: ' + e.message)); p.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && fail(r.status() + ' ' + r.url()));
  await p.goto(url); await p.evaluate(() => document.fonts.ready); await p.waitForFunction(() => window.Lobby !== undefined); if (on === b && !(await p.evaluate(() => !!window.Lobby))) fail('the 3D lobby did not start'); return p;
};
const tab = (p, k) => p.evaluate((k) => document.querySelector(`#tabs [data-go="${k}"]`).click(), k);
const check = async (p, n) => { const stage = p.locator('#stage');
  await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await stage.screenshot({ path: join(out, n + '.png') });
  for (const m of await p.evaluate(() => {
    const s = document.querySelector('#stage').getBoundingClientRect(), k = s.width / 1280, o = [];
    for (const e of document.querySelectorAll('#stage *')) {
      if (e.closest('svg') || e.matches('.rays,.shade,.bg,.hole')) continue; const r = e.getBoundingClientRect(); if (!r.width) continue;
      const own = [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()), t = e.textContent.trim().slice(0, 30);
      if (own && (r.right > s.right + 1 || r.bottom > s.bottom + 1 || r.left < s.left - 1 || r.top < s.top - 1)) o.push('off stage: ' + t);
      if (own && e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== 'inline') o.push('text too wide: ' + t);
      if (own && parseFloat(getComputedStyle(e).fontSize) < 14) o.push('text under 14: ' + t);
      if (e.tagName === 'BUTTON' && r.height / k < 39.5) o.push('button under 40 high: ' + t);
    } return o; })) fail(n + ': ' + m);
};
// Independent parts run side by side in their own tabs.
const screens = async (i, n) => { const p = await open(), keys = await p.$$eval('#tabs button', (x) => x.map((b) => b.dataset.go)); total = keys.length; for (const k of keys.filter((_, j) => j % n === i)) { await tab(p, k); await check(p, k); } };
// A visitor can press START before the game has loaded, and still gets into a match. Every background is checked too.
const first = async () => {
  const p = await open(); if (new URL(p.url()).hash !== '#arrive') fail('the site does not open in the lobby');
  await p.click('[data-start]'); await p.waitForFunction(() => document.querySelector('#ms')?.textContent.includes('queue'), null, { timeout: 3000 }).catch(() => fail('early START is lost'));
  const t = Date.now(); await p.waitForFunction(() => location.hash === '#find', null, { timeout: 25000 }).then(() => console.log('early START to match', Date.now() - t, 'ms')).catch(() => fail('early START does not start a match'));
  for (const k of ['ocean', 'sunset', 'violet']) { await tab(p, 'lobby'); await p.click(`[data-bg=${k}]`); await check(p, 'bg-' + k); }
};
const flow = async () => {
  const p = await open(); await tab(p, 'learn'); for (let i = 1; i < 6; i++) { await p.click('[data-next]'); await check(p, 'learn-' + i); }
  await tab(p, 'rushlings'); await p.click('[data-c="5"]'); if (!(await p.textContent('#wear')).includes('MISSION')) fail('locked character can be worn');
};
// The wait is long only for a busy computer; the time it took is printed.
const start = async () => { const p = await open(); await tab(p, 'lobby'); await p.click('#stage .start'); const t = Date.now(); await p.waitForFunction(() => location.hash === '#intro', null, { timeout: 25000 }).then(() => console.log('START to round', Date.now() - t, 'ms')).catch(() => fail('START does not reach the round')); };
// With motion on: the lobby really moves, stops on other screens, wears the picked Rushling, and a full match falls into the round.
const live = async () => { const p = await open(b, 'no-preference'); await tab(p, 'lobby'); await p.waitForTimeout(1800);
  const look = () => p.evaluate(() => { Lobby.draw(); const g = Lobby.r.getContext(), o = new Uint8Array(4 * 64 * 64), c = Lobby.canvas; g.readPixels(c.width * 0.72, c.height * 0.35, 64, 64, g.RGBA, g.UNSIGNED_BYTE, o); return { px: [...o], flow: Lobby.flow, feet: Lobby.y }; });
  const x = await look(); await p.waitForTimeout(700); const y = await look(); if (!x.px.some((v, i) => Math.abs(v - y.px[i]) > 6)) fail('the lobby does not move'); if (x.feet !== 0) fail('the Rushling has not landed: ' + x.feet);
  await tab(p, 'rank'); const f = await p.evaluate(() => Lobby.flow); await p.waitForTimeout(400); if ((await p.evaluate(() => Lobby.flow)) !== f) fail('the lobby keeps running on other screens');
  await tab(p, 'rushlings'); await p.click('[data-c="3"]'); await p.click('#wear'); if ((await p.evaluate(() => Lobby.rig.preset.name)) !== 'Minty') fail('WEAR does not change the lobby Rushling');
  await p.click('#stage .start'); await p.waitForFunction(() => location.hash === '#intro', null, { timeout: 25000 }).catch(() => fail('moving START does not reach the round')); if ((await p.evaluate(() => Lobby.y)) > -1) fail('the Rushling did not fall through the hatch'); };
// Without WebGL the still picture and a drawn Rushling take over, and START still works.
const plain = async () => { const n = await launch(['--disable-3d-apis']), p = await open(n); await tab(p, 'lobby'); const q = await p.locator('#gl .hero img').boundingBox(), w = await p.locator('#stage').boundingBox(); if (!q || Math.abs(q.x + q.width / 2 - w.x - w.width / 2) > 20 || q.y + q.height > w.y + w.height) fail('no Rushling on the stage without WebGL'); await p.locator('#stage').screenshot({ path: join(out, 'no-webgl.png') }); await p.click('#stage .start'); await p.waitForFunction(() => location.hash === '#intro', null, { timeout: 25000 }).catch(() => fail('START fails without WebGL')); await n.close(); };
const widths = async () => { const p = await open(); for (const w of [1320, 720, 390]) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(150); const s = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (s > 0) fail(`sideways scroll ${s}px at ${w}`); await p.screenshot({ path: join(out, `page-${w}.png`), fullPage: true }); } };
const parts = { screens: () => Promise.all([screens(0, 2), screens(1, 2)]), flow, first, start, widths, live, plain }, only = process.argv[3];
await Promise.all((only ? [only] : Object.keys(parts)).map((k) => parts[k]()));
await b.close(); srv.close(); console.log(total, 'screens,', bad, 'problems'); process.exit(bad ? 1 : 0);
