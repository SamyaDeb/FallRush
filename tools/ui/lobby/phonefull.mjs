// The phone page with a notch, held upright and sideways, with rotation lock, and the quick guide played with real touches.
//   node tools/ui/lobby/phonefull.mjs <outDir> [guide] [game]      URL = the page (default http://localhost:5194)
// guide: every screen shape and the guide. game: a practice arena in a self-turned page (needs the game files). Look at the pictures too.
import { createRequire } from 'node:module'; import { homedir } from 'node:os'; import { join, resolve } from 'node:path'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(join(homedir(), '.claude/skills/cap-director/package.json'))('playwright-core');
const URL_ = process.env.URL ?? 'http://localhost:5194', out = resolve(process.argv[2]), parts = process.argv.slice(3); mkdirSync(out, { recursive: true });
const A = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', I = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0; const is = (ok, m) => { if (!ok) { bad++; console.log('FAIL', m); } };
/** lock: the browser never turns and has no full screen (rotation lock, or a browser inside another app). */
async function phone(w, h, ua, notch, lock) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: ua }), p = await c.newPage(), cdp = await c.newCDPSession(p);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: notch }); if (lock || ua === I) await p.addInitScript(() => { delete Element.prototype.requestFullscreen; delete Element.prototype.webkitRequestFullscreen; });
  p.on('pageerror', (e) => is(false, 'script: ' + e.message.slice(0, 200)));
  const on = new Map(), pts = () => [...on].map(([id, [x, y]]) => ({ id, x, y })), send = (type, touchPoints = pts()) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  // places are given as the player sees them; a turned page has them elsewhere on the glass
  const glass = async (x, y) => p.evaluate(([x, y]) => { const s = /rotate\((-?\d+)deg/.exec(document.querySelector('.lb').style.transform)?.[1]; return s === '90' ? [innerWidth - y, x] : s === '-90' ? [y, innerHeight - x] : [x, y]; }, [x, y]);
  const t = { down: async (id, x, y) => { on.set(id, await glass(x, y)); await send('touchStart'); }, move: async (id, x, y) => { on.set(id, await glass(x, y)); await send('touchMove'); }, up: async (id) => { const [x, y] = on.get(id); on.delete(id); await send('touchEnd', [{ id, x, y }]); } };
  await p.goto(URL_ + '/lobby', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__fr?.scene, null, { timeout: 40000 }); await p.waitForTimeout(900); return { c, p, cdp, t };
}
const fills = (p, sel) => p.evaluate((s) => { const r = Element.prototype.getBoundingClientRect.call(document.querySelector(s)); return Math.abs(r.left) < 1 && Math.abs(r.top) < 1 && Math.abs(r.width - innerWidth) < 1 && Math.abs(r.height - innerHeight) < 1; }, sel);
const shot = (p, n) => p.screenshot({ path: join(out, n + '.png') }), side = (p) => p.evaluate(() => document.querySelector('.lb').style.transform.match(/rotate\((.*)deg/)?.[1] ?? '0');
const WIDE = { left: 59, right: 59, bottom: 21, top: 0 }, TALL = { top: 59, bottom: 34, left: 0, right: 0 }, NONE = { top: 0, left: 0, right: 0, bottom: 0 };
const guide = async (n, o, w, h) => { // the whole quick guide, by thumb
  const { p, t } = o, u = h / Math.max(560, Math.min(720, 1280 * h / w)), e = await p.evaluate(() => window.__frSafe[1]), J = [w - e * w - 124 * u, h - 122 * u], D = [w - e * w - 278 * u, h - 86 * u], step = () => p.evaluate(() => window.__fr.walk?.step);
  await p.waitForSelector('.l-tj', { timeout: 15000 }).catch(() => is(false, n + ': no guide')); await p.waitForTimeout(700); await shot(p, n + '-guide-1'); is(await fills(p, '.l-walk'), n + ': the guide does not fill the screen');
  const spot = () => p.evaluate(() => { const e = document.querySelector('.l-stick'); return e.offsetLeft + ' ' + e.offsetTop; }), home = await spot();
  await t.down(1, w * 0.2, h * 0.7); await t.move(1, w * 0.2, h * 0.7 - 90 * u); await p.waitForTimeout(150); await shot(p, n + '-stick'); is((await spot()) === home, n + ': the stick left its place'); await p.waitForFunction(() => window.__fr.walk.step >= 1, null, { timeout: 6000 }).catch(() => is(false, n + ': the stick does not run'));
  const jump = async (z, dive) => { await p.waitForFunction((z) => window.__fr.walk.p.z < z, z, { timeout: 9000, polling: 16 }).catch(() => is(false, n + ': never reaches ' + z)); await t.down(2, ...J); await t.up(2); if (dive) { await p.waitForTimeout(260); await t.down(3, ...D); await t.up(3); } };
  for (let i = 0; i < 4 && (await step()) < 2; i++) { await jump(-8.2); await p.waitForTimeout(900); } is((await step()) >= 2, n + ': JUMP does not cross the gap'); await shot(p, n + '-guide-2');
  for (let i = 0; i < 5 && (await step()) < 3; i++) { await jump(-18.1, true); await p.waitForTimeout(1300); } is((await step()) >= 3, n + ': DIVE does not cross the gap');
  await t.down(4, w * 0.6, h * 0.5); await t.move(4, w * 0.7, h * 0.5); await p.waitForTimeout(120); is(await p.evaluate(() => window.__fr.walk.look > 0.1), n + ': the drag does not look around'); await shot(p, n + '-guide-3'); await t.up(4);
  await p.waitForFunction(() => window.__fr.walk.done, null, { timeout: 15000 }).catch(() => is(false, n + ': the guide never ends')); await t.up(1); await p.waitForTimeout(300); await shot(p, n + '-guide-4');
};
if (!parts.length || parts.includes('guide')) {
  await Promise.all([
    (async () => { const n = 'iphone-wide', o = await phone(844, 390, I, WIDE), { p } = o; await shot(p, n); is(await fills(p, '.l-gl'), n + ': bars beside the lobby'); await p.tap('#l-start'); await guide(n, o, 844, 390); await o.c.close(); })(),
    (async () => { const n = 'iphone-locked', o = await phone(390, 844, I, TALL, true), { p } = o; await shot(p, n + '-turn'); await p.tap('.ph-go'); await p.waitForTimeout(500); is((await side(p)) === '90', n + ': PLAY does not turn the page'); await shot(p, n); is(await fills(p, '.lb'), n + ': the turned lobby does not fill the screen'); await p.tap('#l-start'); await guide(n, o, 844, 390); await o.c.close(); })(),
  ]);
  const n = 'android-tilt', o = await phone(412, 915, A, NONE, true), { p, cdp, c } = o, tilt = (beta, gamma) => cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 0, beta, gamma });
  const hold = async (b1, g, ms) => { for (let t0 = Date.now(), i = 0; Date.now() - t0 < ms; i++) { await tilt(b1, g + (i % 2) * 0.5); await p.waitForTimeout(100); } };
  await hold(0, -80, 1500); is((await side(p)) === '90', n + ': held sideways, the page stays upright: ' + (await side(p))); await shot(p, n + '-left'); await hold(0, 80, 1500); is((await side(p)) === '-90', n + ': the other way round'); await shot(p, n + '-right'); await hold(75, 0, 2200); is((await side(p)) === '0', n + ': upright again');
  // tilt to look: switch it on in the settings, turn the phone to the right, and back
  await hold(0, -80, 1500); const rate = (alpha) => cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha, beta: 0, gamma: -80 }); await p.tap('#l-gear'); await p.tap('[data-tilt]'); is(await p.getAttribute('[data-tilt]', 'aria-checked') === 'true', n + ': tilt does not switch on'); await shot(p, n + '-switch');
  await rate(20); await p.waitForTimeout(80); await p.evaluate(() => { __frTilt.take(0); __frTilt.take(1); }); for (let i = 19; i >= 5; i--) { await rate(i); await p.waitForTimeout(30); } const [x, y] = await p.evaluate(() => [__frTilt.take(0), __frTilt.take(1)]); console.log('15 degrees to the right reads', x.toFixed(1), y.toFixed(1)); is(x > 9 && x < 16 && Math.abs(y) < 4, n + ': tilt is wrong'); await p.tap('[data-tilt]'); is(!(await p.evaluate(() => __frTilt.on())), n + ': tilt does not switch off'); await c.close();
}
if (parts.includes('game')) for (const [n, w, h, ua, notch, lock] of [['iphone-wide', 844, 390, I, WIDE], ['android-locked', 412, 915, A, { top: 40, bottom: 0, left: 0, right: 0 }, true]]) {
  const o = await phone(w, h, ua, notch, lock), { p, t } = o, W = Math.max(w, h), H = Math.min(w, h), u = H / Math.max(560, Math.min(720, 1280 * H / W)); p.on('console', (m) => { if (/\[gfx\]/.test(m.text())) console.log(n, m.text().slice(0, 160)); });
  if (h > w) { await p.tap('.ph-go'); await p.waitForTimeout(400); } await p.waitForSelector('#l-prac', { state: 'visible', timeout: 90000 }); await p.tap('#l-prac'); await p.tap('#l-go'); await p.waitForFunction(() => window.__fr.marks.playing, null, { timeout: 150000 }).catch(() => is(false, n + ': does not start')); await p.waitForTimeout(2500); await shot(p, n + '-game');
  is(await fills(p, '#unity-canvas'), n + ': bars beside the game'); console.log(n, 'canvas', await p.evaluate(() => { const c = document.querySelector('#unity-canvas'); return [c.width, c.height, JSON.stringify(window.__frPhone), JSON.stringify(window.__frSafe)].join(' '); }));
  await t.down(1, W * 0.2, H * 0.68); await t.move(1, W * 0.2, H * 0.68 - 70 * u); await p.waitForTimeout(900); await shot(p, n + '-game-run'); const e = await p.evaluate(() => window.__frSafe[1]); await t.down(2, W - e * W - 124 * u, H - 122 * u); await p.waitForTimeout(160); await shot(p, n + '-game-jump'); await t.up(2);
  await t.down(3, W * 0.6, H * 0.4); await t.move(3, W * 0.75, H * 0.4); await p.waitForTimeout(150); await shot(p, n + '-game-look'); await t.up(3); await t.up(1); await o.c.close();
}
await b.close(); console.log(bad ? bad + ' problems' : 'all good'); process.exit(bad ? 1 : 0);
