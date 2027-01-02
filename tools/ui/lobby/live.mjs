// Looks at the live site after a release.  node tools/ui/lobby/live.mjs <outDir> [pages|rank|match|again|out|loop]
// pages = every address, script errors, failed requests. rank = every link of a rank-up post has its page and its picture, as X's reader gets them. match = one real match (uses a little test gas), then leaves it properly.
// out (one real round 1, about 4 minutes, not in the default run) = runs until the out screen comes, watches, goes back to the lobby.
// loop (about 10 minutes, not in the default run) = the same, then waits for the points and opens the chest.
// A match that is not recorded on Solana gives no points: on a local server use START='/?bars=1' to see them on the out screen.
// The game tells the page where the player is (wait, in, out, watch): its own buttons are on the canvas, so they are pressed by position (1280 x 720).
import { createRequire } from 'node:module'; import { homedir } from 'node:os'; import { join, resolve } from 'node:path'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(join(homedir(), '.claude/skills/cap-director/package.json'))('playwright-core');
const URL_ = process.env.URL ?? 'https://fallrush.fun', out = resolve(process.argv[2]), want = process.argv.slice(3); mkdirSync(out, { recursive: true });
const exe = { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] };
let bad = 0; const fail = (m) => { bad++; console.log('FAIL', m); };
const is = (ok, m) => ok || fail(m), watch = (p, n) => { p.on('pageerror', (e) => fail(`${n}: script: ${e.message.slice(0, 160)}`)); p.on('response', (r) => r.status() >= 400 && r.url().startsWith(URL_) && fail(`${n}: ${r.status()} ${r.url()}`)); p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && console.log(`  note ${n}: ${m.text().slice(0, 200)}`)); };
const stages = (c) => c.addInitScript(() => { window.__st = []; addEventListener('fallrush', (e) => window.__st.push(e.detail)); });
const stage = (p, k, ms) => p.waitForFunction((k) => window.__st?.includes(k), k, { timeout: ms });
const home = (p, n) => p.waitForSelector('#l-start', { timeout: 15000 }).catch(() => fail(n + ' does not come back to the lobby'));
/** The waiting room's Leave button: full width of the card, its place depends on how many players are in. */
const leaveRoom = async (p) => { if (await p.isVisible('.l-leave')) fail('two Leave buttons in the waiting room'); for (const y of [291, 322, 353, 384, 260, 415]) { await p.mouse.click(1052, y).catch(() => {}); await p.waitForTimeout(900); if (await p.$('#l-start')) return; } fail('Leave in the waiting room does nothing'); };
/** Runs and jumps until this player is out. */
const untilOut = async (p, shot) => { await stage(p, 'in', 150000); await p.mouse.click(640, 300); await p.keyboard.down('w'); let i = 0; while (i < 110 && !(await p.evaluate(() => window.__st.includes('out')))) { await p.waitForTimeout(2500); await p.keyboard.press('Space'); if (i++ % 12 === 0) await shot('play' + String(i).padStart(3, '0')); } await p.keyboard.up('w'); if (!(await p.evaluate(() => window.__st.includes('out')))) fail('the out screen never comes'); if (await p.isVisible('.l-leave')) fail('the page shows LEAVE over the out screen'); };
const T = {
  async pages() {
    const b = await chromium.launch(exe);
    const one = async ([u, sel, phone]) => { const n = (phone ? 'phone ' : '') + u, c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' } : { viewport: { width: 1280, height: 720 } }), p = await c.newPage(); watch(p, n); const t = Date.now();
      if (!/play/.test(u)) await p.route('**/unity/Build/*.unityweb*', (r) => r.abort()); // the game files are for the match test
      await p.goto(URL_ + u, { waitUntil: 'domcontentloaded' }); await p.waitForSelector(sel, { timeout: 15000 }).catch(() => fail(`${n}: no ${sel}`)); const ms = Date.now() - t; await p.waitForTimeout(2500); await p.screenshot({ path: join(out, n.replace(/\W+/g, '_') + '.png') }); console.log(`${n}  ${ms} ms  → ${new URL(p.url()).pathname}`); await c.close(); };
    const all = [['/', '#l-start'], ['/', '#l-start', true], ['/lobby', '#l-start'], ['/play', '#l-start'], ['/about', '#root *'], ['/guide', '.guide'], ['/join', '#root *'], ['/privacy', '#root *'], ['/live', '.lv #cv'], ['/live', '.lv #cv', true], ['/arenas', '#app > div > *'], ['/season', '.l-board'], ['/me', '.l-profile']];
    for (let i = 0; i < all.length; i += 4) await Promise.all(all.slice(i, i + 4).map(one)); await b.close();
  },
  async rank() {
    const ids = [...['silver', 'gold', 'platinum', 'diamond'].flatMap((t) => ['iv', 'iii', 'ii', 'i'].map((x) => `${t}-${x}`)), 'ace', 'unfallen'].flatMap((x) => ['bolt', 'splash', 'sunny', 'minty', 'grape', 'tumble'].map((w) => `${x}-${w}`)), ua = { headers: { 'user-agent': 'Twitterbot/1.0' }, redirect: 'manual' }; let good = 0;
    const one = async (id) => { const r = await fetch(`${URL_}/rank/${id}/`, ua), h = await r.text(), meta = (n) => h.match(new RegExp(`<meta (?:name|property)="${n}" content="([^"]*)"`))?.[1] ?? '', img = meta('twitter:image'); if (r.status !== 200 || meta('twitter:card') !== 'summary_large_image' || !meta('twitter:title').toLowerCase().startsWith(id.split('-').slice(0, -1).join(' ') + ' in') || !img.startsWith(`https://fallrush.fun/rank/${id}.jpg?v=`)) return fail(`rank page ${id}: ${r.status} ${meta('twitter:title')} ${img}`);
      const q = await fetch(img.replace('https://fallrush.fun', URL_), ua), d = Buffer.from(await q.arrayBuffer()); if (q.status !== 200 || !/image\/jpeg/.test(q.headers.get('content-type')) || d.readUInt16BE(0) !== 0xffd8 || d.length < 20000) return fail(`rank picture ${id}: ${q.status} ${q.headers.get('content-type')} ${d.length}`); good++; };
    for (let i = 0; i < ids.length; i += 12) await Promise.all(ids.slice(i, i + 12).map(one)); console.log(`rank links: ${good} of ${ids.length}`);
    const b = await chromium.launch(exe), p = await b.newPage(); await p.goto(`${URL_}/rank/gold-iv-bolt/`).catch(() => {}); await p.waitForURL(URL_ + '/', { timeout: 15000 }).catch(() => fail('a rank link does not lead people to the lobby: ' + p.url())); await b.close();
  },
  async match(again = false) {
    const c = await chromium.launchPersistentContext(join(out, 'profile'), { ...exe, viewport: { width: 1280, height: 720 } }), p = await c.newPage(); watch(p, 'match'); await stages(c); await c.addInitScript(() => localStorage.setItem('fr.lobby.walked', '1'));
    const big = []; p.on('request', (r) => /unityweb/.test(r.url()) && r.headers().range && big.push(r.url())); await p.goto(URL_ + '/', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#l-start'); await p.waitForFunction(() => window.__fr?.scene, null, { timeout: 20000 }); await p.screenshot({ path: join(out, 'match-lobby.png') });
    const t = Date.now(); await p.click('#l-start'); await p.waitForFunction(() => window.__fr.marks.playing, null, { timeout: 120000 }).catch(() => fail('START does not reach the match: see match-stuck.png')); console.log('START to match', Date.now() - t, 'ms', JSON.stringify(await p.evaluate(() => window.__fr.marks)), 'download requests', big.length); if (again && big.length) fail('the game downloads again on the second visit');
    await p.waitForTimeout(4000); await p.screenshot({ path: join(out, 'match.png') }); console.log('address', p.url().replace(/wss?%3A%2F%2F[^&]*/, '<server>'));
    await leaveRoom(p); await home(p, 'Leave'); await p.waitForTimeout(1500); if (await p.evaluate(() => /points/.test(document.querySelector('#l-nt')?.textContent))) fail('the lobby waits for points of a match that never began'); await p.screenshot({ path: join(out, 'match-back.png') }); await c.close();
  },
  again() { return T.match(true); },
  out() { return T.loop(false); },
  async loop(wait = true) {
    const c = await chromium.launchPersistentContext(join(out, 'profile-loop'), { ...exe, viewport: { width: 1280, height: 720 } }), p = await c.newPage(), t = Date.now(), say = (m) => console.log(`${Math.round((Date.now() - t) / 1000)} s  ${m}`), shot = (n) => p.screenshot({ path: join(out, `loop-${n}.png`) }); watch(p, 'loop'); await stages(c); await c.addInitScript(() => localStorage.setItem('fr.lobby.walked', '1'));
    await p.goto(URL_ + (process.env.START ?? '/'), { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#l-start'); await p.click('#l-start'); await p.waitForFunction(() => window.__fr.marks.playing, null, { timeout: 120000 }); say('in the match');
    await untilOut(p, shot); say('out'); for (const n of [1, 2, 4]) { await p.waitForTimeout(n * 700); await shot('out' + n); }
    if (!wait) { await p.mouse.click(520, 642); await stage(p, 'watch', 5000).catch(() => fail('WATCH THE MATCH does nothing')); await p.waitForTimeout(1500); await shot('watch'); is((await p.textContent('.l-leave')) === 'BACK TO LOBBY' && await p.isVisible('.l-leave'), 'no way back while watching'); await p.click('.l-leave'); } else await p.mouse.click(230, 642);
    await home(p, 'BACK TO LOBBY'); await p.waitForFunction(() => /points come/.test(document.querySelector('#l-nt')?.textContent), null, { timeout: 15000 }).catch(() => fail('no note about the points')); say('back in the lobby: ' + await p.textContent('#l-nt')); await shot('back'); if (!wait) return c.close();
    await p.waitForSelector('.l-result', { timeout: 720000 }); await p.waitForTimeout(2500); await shot('result'); say('points: ' + (await p.innerText('.l-result')).replace(/\s+/g, ' ').slice(0, 260));
    await p.click('.l-result [data-chest]'); await p.waitForTimeout(2500); for (let i = 0; i < 3; i++) { await p.click('[data-press="1"]'); await p.waitForTimeout(350); } await p.waitForSelector('.l-out', { timeout: 20000 }).catch(() => fail('the chest does not open')); await p.waitForTimeout(2500); await shot('chest'); say('chest: ' + (await p.innerText('.l-cap')).replace(/\s+/g, ' ')); await c.close();
  },
};
for (const k of want.length ? want : ['pages', 'rank', 'match', 'again']) await T[k]().catch((e) => fail(`${k}: ${e.message.slice(0, 200)}`));
console.log(bad ? `${bad} problems` : 'all good'); process.exit(bad ? 1 : 0);
