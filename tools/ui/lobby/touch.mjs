// One match on a phone-sized screen, played with real (multi-finger) touches.   node tools/ui/lobby/touch.mjs <outDir> [android|iphone|se|practice]
// URL = the lobby (default the local one). Look at the pictures: the script only knows what the page tells it.
import { createRequire } from 'node:module'; import { homedir } from 'node:os'; import { join, resolve } from 'node:path'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(join(homedir(), '.claude/skills/cap-director/package.json'))('playwright-core');
const URL_ = process.env.URL ?? 'http://localhost:5182/lobby', out = resolve(process.argv[2]), kind = process.argv[3] ?? 'android', SECS = Number(process.env.SECS ?? 60); mkdirSync(out, { recursive: true });
const A = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', I = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const [w, h, ua] = { android: [915, 412, A], practice: [915, 412, A], iphone: [844, 390, I], se: [667, 331, I] }[kind];
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: ua }), p = await c.newPage(), cdp = await c.newCDPSession(p);
let bad = 0; const fail = (m) => { bad++; console.log('FAIL', m); }, t0 = Date.now(), say = (m) => console.log(Math.round((Date.now() - t0) / 1000) + ' s ', m);
p.on('pageerror', (e) => fail('script: ' + e.message.slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) console.log('console:', m.text().slice(0, 200)); });
let n = 0; const shot = async (name) => p.screenshot({ path: join(out, `${kind}-${String(n++).padStart(2, '0')}-${name}.png`) });
const fingers = new Map(), send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers].map(([id, [x, y]]) => ({ id, x, y })) });
const down = (id, x, y) => { fingers.set(id, [x, y]); return send('touchStart'); }, move = (id, x, y) => { fingers.set(id, [x, y]); return send('touchMove'); }, up = (id) => { const [x, y] = fingers.get(id); fingers.delete(id); return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, x, y }] }); }; // touchEnd names only the lifted finger
const k = w / 1280, at = (fromRight, fromBottom) => [w - fromRight * k, h - fromBottom * k], JUMP = at(124, 122), DIVE = at(278, 86), GEAR = [w - 50 * k, 46 * k]; // TouchControls.cs
const slide = async (id, x0, y0, x1, y1, ms) => { const s = Math.max(2, Math.round(ms / 30)); for (let i = 1; i <= s; i++) { await move(id, x0 + (x1 - x0) * i / s, y0 + (y1 - y0) * i / s); await p.waitForTimeout(30); } };

await p.goto(URL_, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#l-start'); await p.waitForFunction(() => window.__fr?.scene, null, { timeout: 40000 }); await shot('lobby');
await p.tap(kind === 'practice' ? '#l-prac' : '#l-start'); await p.waitForFunction(() => window.__fr.marks.playing, null, { timeout: 180000 }).catch(() => fail('the match does not start')); say('in the match'); await p.waitForTimeout(2500); await shot('waiting');
console.log('full screen:', await p.evaluate(() => !!document.fullscreenElement), 'canvas:', JSON.stringify(await p.evaluate(() => { const q = document.querySelector('canvas#unity-canvas, canvas'); return [q.width, q.height]; })));

await p.evaluate(() => { window.__t = []; addEventListener('fallrush', (e) => { window['__' + e.detail] = true; }); for (const k of ['touchstart', 'touchend', 'touchcancel']) addEventListener(k, (e) => window.__t.push(k + ' ' + [...e.changedTouches].map((x) => x.identifier) + ' of ' + e.touches.length), true); });
await down(1, w * 0.18, h * 0.66); await slide(1, w * 0.18, h * 0.66, w * 0.18, h * 0.66 - 60, 200); await p.waitForTimeout(700); await shot('stick-forward');
await down(2, w * 0.62, h * 0.4); await slide(2, w * 0.62, h * 0.4, w * 0.74, h * 0.4, 400); await shot('stick-and-look'); await up(2);
await down(3, ...JUMP); await p.waitForTimeout(180); await shot('jump'); await up(3); await p.waitForTimeout(700);
await down(3, ...DIVE); await p.waitForTimeout(180); await shot('dive'); await up(3); await up(1); await p.waitForTimeout(1200); await shot('standing');
if (kind !== 'practice') { await down(4, ...GEAR); await p.waitForTimeout(60); await up(4); await p.waitForTimeout(900); await shot('settings'); await down(4, ...GEAR); await p.waitForTimeout(60); await up(4); await p.waitForTimeout(700); await shot('settings-closed'); }
if (kind !== 'practice') { await p.waitForFunction(() => window.__in, null, { timeout: 60000 }).catch(() => fail('the round does not start')); say('dealing'); await p.waitForTimeout(Number(process.env.GO ?? 7000)); }
await down(1, w * 0.18, h * 0.66); await slide(1, w * 0.18, h * 0.66, w * 0.18, h * 0.66 - 60, 200); await shot('pressed'); // during 3-2-1, then held: run on, a jump every 2.5 s
for (let i = 0, end = Date.now() + SECS * 1000; Date.now() < end; i++) { await p.waitForTimeout(2200); await down(3, ...JUMP); await p.waitForTimeout(150); await up(3); await shot('run'); }
await shot('end'); await up(1); console.log('touches:', (await p.evaluate(() => window.__t)).slice(0, 14).join(' | '));
if (process.env.OUT) { await p.waitForFunction(() => window.__out, null, { timeout: 200000 }).catch(() => fail('no out screen')); await p.waitForTimeout(7000); await shot('out'); } say('done'); await b.close(); console.log(kind, bad ? bad + ' problems' : 'no script problems'); process.exit(bad ? 1 : 0);
