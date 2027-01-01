// Checks the lobby test page.  node tools/ui/lobby/check.mjs <outDir> [ui|screens|blink|chest|calm|walk|guide|phone|plain|old|drop|booth|front|practice|match|rank|reload|lost]   (default: the first thirteen)
// Needs local.mjs on 3112 and the page on URL (default http://localhost:5181). match, rank, reload and lost also need a game server on 7777;
// lost stops it with the command in STOP.
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
const { chromium } = createRequire(join(homedir(), '.claude/skills/cap-director/package.json'))('playwright-core');
const URL_ = process.env.URL ?? 'http://localhost:5181', out = resolve(process.argv[2]), want = process.argv.slice(3); mkdirSync(out, { recursive: true });
const parts = want.length ? want : ['ui', 'screens', 'blink', 'chest', 'calm', 'walk', 'guide', 'phone', 'plain', 'old', 'drop', 'booth', 'front'], GPU = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];
const exe = { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true };
let bad = 0; const fail = (m) => { bad++; console.log('FAIL', m); }, is = (ok, m) => { if (!ok) fail(m); };
const b = await chromium.launch({ ...exe, args: GPU });
const API = process.env.API_URL ?? 'http://127.0.0.1:3112', dev = (q) => fetch(API + q).then((r) => r.json());
const open = async (ctx, { path = '/lobby', game = false, walked = true } = {}) => {
  if (walked) await ctx.addInitScript(() => localStorage.setItem('fr.lobby.walked', '1'));
  const p = await ctx.newPage(), seen = []; p.setDefaultTimeout(20000); p.seen = seen;
  p.on('pageerror', (e) => fail('script: ' + e.message.slice(0, 160))); p.on('request', (r) => seen.push(r.url()));
  await p.route(/magicblock|solana\.com/, (r) => r.abort()); if (!game) await p.route('**/unity/**', (r) => r.fulfill({ status: 404, body: '' }));
  await p.goto(URL_ + path, { waitUntil: 'domcontentloaded' }); if (path.startsWith('/lobby')) await p.waitForFunction(() => window.__fr?.marks.shown != null); return p;
};
const look = async (p, n) => { await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(250); await p.screenshot({ path: join(out, n + '.png') });
  for (const m of await p.evaluate(() => { const o = [], W = innerWidth, H = innerHeight, vis = (e) => e.checkVisibility({ visibilityProperty: true });
    const k = document.querySelector('#l-ui').getBoundingClientRect().width / document.querySelector('#l-ui').offsetWidth;
    for (const e of document.querySelectorAll('#l-ui *')) { if (!vis(e) || e.closest('svg')) continue; const r = e.getBoundingClientRect(), own = [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()), t = e.textContent.trim().slice(0, 26); if (!r.width) continue;
      if (own && !e.closest('#l-panel,.l-rows,.l-small .l-scr') && (r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || r.top < -1)) o.push('off screen: ' + t);
      if (own && e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== 'inline') o.push('text too wide: ' + t);
      if (e.matches('button,a') && r.height / k < 39.5 ) o.push('small button: ' + t); }
    const box = [...document.querySelectorAll('.l-tl,.l-colours,.l-cards,.l-play,.l-nav,.l-note,.l-point,.l-res1,.l-ring,.l-sum,.l-prog,.l-end,.l-who,.l-pane,.l-wear,.l-cap,.l-mute,.l-mk')].filter(vis).map((e) => [e.className.split(' ')[0], e.getBoundingClientRect()]);
    for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) { const [a, x] = box[i], [c, y] = box[j]; if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) o.push(`${a} covers ${c}`); }
    return o; })) fail(n + ': ' + m); };
let c2;
/** A player whose first match is over: two prizes wait. */
const ready = async (ctx, res) => { const p = await open(ctx); await p.waitForFunction(() => !document.querySelector('.l-wait')); await p.addScriptTag({ url: '/chain/fallrush-claim.js' }); const w = await p.evaluate(() => { localStorage.setItem('fr.lobby.name', 'Zed'); return window.FallRushClaim.guest(); }); await dev(`/dev/match?wallet=${w}&name=Zed&out=${res}`); await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('#l-mission[data-chest]', { state: 'attached' }); await p.waitForFunction(() => !document.querySelector('.l-wait')); await p.waitForTimeout(900); return p; };
const openBox = async (p, wait = true) => { for (let i = 1; i < 4; i++) { await p.click('[data-press="1"]'); await p.waitForTimeout(300); } if (wait) await p.waitForSelector('.l-out').catch(() => fail('the chest does not open')); };
const T = {
  async ui() {
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await open(c);
    await p.waitForFunction(() => window.__fr.scene); await p.waitForSelector('#l-season:not([hidden])'); await p.waitForTimeout(1600);
    is(!(await p.evaluate(() => Object.keys(localStorage).some((k) => !k.startsWith('fr.lobby')))) && !(await p.evaluate(() => !!window.FallRushChain)), 'a wallet was made before START');
    is(!p.seen.some((u) => /\/api\/(gas|mm|room|faucet)/.test(u)), 'the lobby asked for gas or a server before START');
    for (const k of ['violet', 'ocean', 'sunset']) { await p.click(`[data-colour=${k}]:not(.lb)`); is(await p.evaluate((k) => window.__fr.scene.theme === k && document.querySelector('.lb').dataset.colour === k, k), k + ' was not painted'); await look(p, 'colour-' + k); }
    await p.click('#l-n-rushlings'); await look(p, 'rushlings'); await p.click('[data-sel="3"]'); is(await p.evaluate(() => window.__fr.scene.worn === 3), 'the Rushling did not change'); await p.click('[data-wear]'); is(await p.isDisabled('.l-wear'), 'WEAR does not say WORN'); await p.keyboard.press('Escape'); is(await p.isHidden('#l-screen') && await p.isVisible('.l-nav'), 'Escape does not go back to the lobby');
    await p.click('#l-gear'); await look(p, 'settings'); await p.fill('#l-ni', '  <b>Zed  '); await p.click('#l-nf button'); is((await p.textContent('#l-name')) === 'bZed', 'name not saved clean: ' + (await p.textContent('#l-name')));
    await p.click('[data-way=create]'); await p.fill('#l-ci', 'x'); await p.click('#l-cf button'); is((await p.textContent('#l-ce')).includes('4 to 8'), 'short code accepted');
    await p.fill('#l-ci', 'nope'); await p.click('#l-cf button'); await p.waitForFunction(() => document.querySelector('#l-ce').textContent.includes('no room')); await look(p, 'friends');
    await p.fill('#l-ci', 'good22'); await p.click('#l-cf button'); await p.waitForFunction(() => document.querySelector('.l-win').textContent.includes('Room GOOD22')); await p.click('.l-back'); is((await p.textContent('#l-mt')) === 'ROOM GOOD22', 'the room is not picked');
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__fr?.scene); is(await p.evaluate(() => window.__fr.scene.theme === 'sunset' && window.__fr.scene.worn === 3 && document.querySelector('#l-name').textContent === 'bZed'), 'choices lost after a reload');
    await p.click('#l-start'); await p.waitForSelector('.l-bad'); is((await p.getAttribute('.lb', 'data-state')) === 'idle', 'stuck after a failed download'); await look(p, 'failed');
    for (const [w, h] of [[1920, 1080], [1440, 900], [1024, 768], [2560, 1080], [800, 600], [640, 900]]) { await p.setViewportSize({ width: w, height: h }); await look(p, `size-${w}x${h}`); }
    const q = await open(c, { path: '/lobby?room=abcd22' }); is((await q.textContent('#l-mt')) === 'ROOM ABCD22', 'an invite link does not pick the room');
    await q.click('.l-nav a[href="/live"]'); await q.waitForTimeout(300); is(!(await q.$('.lb')) && await q.isVisible('#top'), 'leaving the lobby leaves it on the page'); await c.close();
  },
  async screens() { // every screen with a real history behind it, then what comes after a match
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await open(c); await p.waitForFunction(() => window.__fr.scene); await p.waitForSelector('.l-me .l-bar'); await look(p, 'new');
    is((await p.textContent('.l-me')).includes('Bronze IV'), 'a new player is not Bronze IV'); await p.click('#l-n-board'); await p.waitForSelector('.l-none'); await p.click('[data-tab=near]'); await p.waitForSelector('.l-empty'); await look(p, 'new-near'); await p.keyboard.press('Escape'); await p.click('#l-n-missions'); await look(p, 'new-missions');
    await p.addScriptTag({ url: '/chain/fallrush-claim.js' }); const w = await p.evaluate(() => window.FallRushClaim.guest()), me = `wallet=${w}&name=Player%2027`, after = () => p.evaluate((m) => localStorage.setItem('fr.lobby.played', JSON.stringify({ t: Date.now(), m })), last); let last = '';
    await dev(`/dev/match?${me}&out=r3`); last = (await dev('/rank?wallet=' + w)).log[0].m; await dev(`/dev/points?${me}&pts=380`); await after();
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => /points come/.test(document.querySelector('#l-nt')?.textContent)).catch(() => fail('no note while the match runs')); await look(p, 'waiting');
    await dev(`/dev/match?${me}&out=second`); await p.waitForSelector('.l-result'); await p.waitForTimeout(2000); await look(p, 'result'); const r = await dev('/rank?wallet=' + w), t = await p.textContent('.l-ring');
    is(t.includes(r.pts.toLocaleString('en-US')) && t.includes(r.rank), 'the result does not show the server\'s points: ' + t); is((await p.textContent('.l-big1')) === '2nd', 'wrong place'); await p.click('.l-end [data-go=lobby]'); await p.waitForSelector('.l-chest'); is((await p.textContent('.l-kind')) === 'You ranked up', 'the new rank is not in the chest'); await p.waitForTimeout(900); await openBox(p); await p.waitForTimeout(1500); await look(p, 'rankup'); is((await p.textContent('.l-slam')) === r.rank + ' ' + r.step, 'the chest shows another rank'); await p.click('.l-chest .l-b1'); await p.waitForSelector('.l-rank'); await look(p, 'rank');
    is((await p.$$('.l-last')).length === 2 && await p.evaluate((t) => document.querySelector('.l-tier.l-on .l-h3').textContent === t, r.rank), 'the rank screen does not match the server'); await p.keyboard.press('Escape'); await p.waitForSelector('.l-at-rank'); await look(p, 'pointer'); await p.click('[data-seen=rank]');
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('.l-me .l-bar'); await p.waitForTimeout(700); is(!(await p.$('.l-result')) && !(await p.$('.l-point')), 'the result or a pointer comes twice');
    await p.click('#l-n-board'); await p.waitForSelector('.l-own'); await look(p, 'board'); for (const k of ['week', 'near']) { await p.click(`[data-tab=${k}]`); await p.waitForSelector('.l-tb.l-sel'); await look(p, 'board-' + k); } await p.keyboard.press('Escape');
    await p.click('#l-n-missions'); const n = (await p.$$('.l-mis [data-chest]')).length; is(n > 0 && (await p.textContent('.l-pill')) === String(n), 'the number on Missions is wrong'); await look(p, 'missions'); await p.click('[data-chest="round1"]'); await p.waitForSelector('.l-chest'); await p.waitForTimeout(900); await openBox(p); await p.waitForTimeout(1500); is((await p.textContent('.l-slam')) === 'Mint Cloud', 'the chest does not show the prize that was picked'); await look(p, 'claimed'); await p.keyboard.press('Escape'); is(await p.evaluate((n) => Number(document.querySelector('.l-pill')?.textContent ?? 0) === n - 1, n), 'the number on Missions does not go down');
    await p.click('#l-n-rushlings'); await p.click('[data-kind=puff]'); await p.click('[data-sel="0"]'); await p.click('[data-wear]'); await look(p, 'puffs'); is(await p.evaluate(() => JSON.parse(localStorage.getItem('fr.lobby.wear')).puff === 'puff.mint'), 'the cloud is not put on');
    await p.click('[data-kind=rushling]'); await p.click('[data-sel="5"]'); is((await p.textContent('.l-wear')) === 'SEE MISSIONS', 'Tumble can be worn without owning him'); await p.waitForTimeout(500); await look(p, 'tumble');
    await p.keyboard.press('Escape'); await p.click('#l-mode'); await look(p, 'pick'); await p.click('[data-mode=practice]'); await p.click('[data-map="2"]'); await look(p, 'pick-practice'); await p.click('[data-mode=quick]');
    for (const [w, h] of [[1920, 1080], [1024, 768], [640, 900]]) { await p.setViewportSize({ width: w, height: h }); await p.keyboard.press('Escape'); await look(p, `s-lobby-${w}`); for (const k of ['rank', 'board', 'rushlings', 'missions']) { await p.evaluate((k) => document.querySelector('#l-n-' + k).click(), k); await p.waitForTimeout(500); await look(p, `s-${k}-${w}`); await p.keyboard.press('Escape'); } }
    await c.close();
  },
  async blink() { // a change of screen never shows the empty lobby, two screens at once, or a second fade
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await open(c); await p.waitForFunction(() => window.__fr.scene); await p.waitForSelector('.l-me .l-bar'); await p.waitForTimeout(1500);
    const watch = (sel) => p.evaluate(async (sel) => { const bad = new Set(), $ = (s) => document.querySelector(s), o = (e) => +getComputedStyle(e).opacity; $(sel).click();
      for (let i = 0; i < 24; i++) { await new Promise((r) => requestAnimationFrame(r)); const home = !$('#l-home').hidden, scr = !$('#l-screen').hidden, s = $('.l-scr'), v = $('#l-gl canvas'); if (home === scr) bad.add(home ? 'two screens at once' : 'no screen'); if (!v || o(v) < 1) bad.add('the 3D is gone or fades'); if (s && !s.matches('.l-rush,.l-chest') && (o(s) < 1 || getComputedStyle(s).backgroundColor === 'rgba(0, 0, 0, 0)')) bad.add('the lobby shines through'); }
      return [...bad]; }, sel);
    for (const k of ['rank', 'board', 'rushlings', 'missions', 'rank']) for (const s of ['#l-n-' + k, '.l-back']) { for (const m of await watch(s)) fail(`${k} ${s === '.l-back' ? 'back' : 'open'}: ${m}`); await p.waitForTimeout(150); }
    await p.click('#l-n-rushlings'); await p.waitForTimeout(500); const again = await p.evaluate(async () => { document.querySelector('[data-sel="2"]').click(); let low = 1; for (let i = 0; i < 8; i++) { await new Promise((r) => requestAnimationFrame(r)); low = Math.min(low, +getComputedStyle(document.querySelector('.l-rush')).opacity); } return low; }); is(again === 1, 'a click inside a screen fades the whole screen'); await c.close();
  },
  async booth() { // the poster booth: every choice changes the picture, bad words stop it, the shared file is the whole poster
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await open(c); await p.waitForFunction(() => window.__fr.scene); await p.waitForSelector('.l-me .l-bar'); await p.waitForTimeout(1200);
    const sum = () => p.evaluate(() => { const c = document.querySelector('#l-pv'), d = c.getContext('2d').getImageData(0, 0, 1080, 1350).data; let h = 0; for (let i = 0; i < d.length; i += 997) h = (h * 31 + d[i]) | 0; return h; }), changes = async (what, f) => { const a = await sum(); await f(); await p.waitForTimeout(700); is((await sum()) !== a, `the poster does not change: ${what}`); };
    await p.click('#l-poster'); await p.waitForTimeout(900); await look(p, 'booth'); is(await p.isDisabled('[data-face="5"]'), 'Tumble is free in the booth');
    for (const s of ['[data-place="4"]', '[data-face="2"]', '[data-pose="4"]', '[data-line="2"]', '[data-mix]']) await changes(s, () => p.click(s));
    await changes('typing', () => p.fill('#l-pl', 'My own words')); for (const w of ['sh1t', 'f.u.c.k this', 'kill']) { await p.fill('#l-pl', w); is(await p.isDisabled('[data-poster]'), 'these words pass: ' + w); } for (const w of ['Grape got me', 'Class act', '']) { await p.fill('#l-pl', w); is(!(await p.isDisabled('[data-poster]')), 'these words are stopped: ' + w); }
    await p.fill('#l-pl', 'WWWWWWWWWWWWWWWWWWWWWWWWWWWW'); is((await p.inputValue('#l-pl')).length === 24, 'the words have no limit'); await p.waitForTimeout(300); await look(p, 'booth-wide'); await p.fill('#l-pl', 'I fell first'); const posts = p.seen.length;
    await p.click('[data-poster]'); await p.waitForSelector('.l-share'); await look(p, 'booth-share'); const size = await p.evaluate(() => { const i = document.querySelector('.l-share img'); return [i.naturalWidth, i.naturalHeight, document.querySelector('.l-share a').download].join(); }); is(size === '1080,1350,fall-rush-poster.png', 'the shared picture is ' + size);
    await c.grantPermissions(['clipboard-read', 'clipboard-write']); await c.route('https://x.com/**', (r) => r.fulfill({ status: 200, body: '' })); const [w] = await Promise.all([c.waitForEvent('page'), p.click('[data-post]')]); const u = decodeURIComponent(w.url().replace(/\+/g, ' ')); is(u.includes('#FallRushPoster') && u.includes('fallrush.fun'), 'the post: ' + u); await w.close();
    is(!p.seen.slice(posts).some((x) => /\/api\//.test(x) && !/rank|missions|features/.test(x)), 'the poster goes to a server'); await p.keyboard.press('Escape'); is(await p.isHidden('#l-share'), 'Escape does not close the share window'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await look(p, 'booth-after');
    await p.click('#l-n-rushlings'); await p.waitForTimeout(500); await p.click('[data-sel="3"]'); await p.waitForTimeout(300); await look(p, 'rushlings-poster'); await p.click('.l-mk'); await p.waitForTimeout(600); is((await p.getAttribute('[data-face="3"]', 'aria-pressed')) === 'true', 'the booth does not take the Rushling you looked at'); await c.close();
  },
  async front() { // the lobby is the front page; old links find it; pages with options keep theirs
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
    for (const u of ['/', '/?utm_source=x', '/play', '/play/']) { const p = await open(c, { path: u }); await p.waitForSelector('#l-start').catch(() => fail('no lobby at ' + u)); is(new URL(p.url()).pathname === '/', `${u} ends at ${p.url()}`); is(await p.isHidden('#top'), 'the old header shows at ' + u); await p.close(); }
    for (const [u, sel] of [['/live', '#top'], ['/arenas', '#top']]) { const p = await open(c, { path: u }); await p.waitForTimeout(500); is(await p.isVisible(sel), 'no header at ' + u); is(!(await p.$('#lb')), 'the lobby shows at ' + u); if (u === '/arenas') { await p.click('#nav a.play'); await p.waitForSelector('#l-start').catch(() => fail('Play in the header does not open the lobby')); await p.goBack(); await p.waitForTimeout(300); is(await p.isVisible('#top'), 'the header stays hidden after going back'); } await p.close(); }
    { const p = await open(c, { path: '/arenas' }); for (let i = 0; i < 4; i++) { await p.click('#nav a[href="/live"]'); await p.waitForTimeout(150); await p.goBack(); await p.waitForTimeout(80 + i * 60); } await p.close(); } // leaving a page while it still loads
    { const p = await open(c, { path: '/' }); await p.waitForSelector('#l-start'); await p.click('.l-nav a[href="/live"]'); await p.waitForTimeout(600); is(await p.isVisible('#top'), 'no header after WATCH'); await p.close(); }
    const p = await open(c, { path: '/play?room=ABCDEF' }); await p.waitForTimeout(400); is(!(await p.$('#lb')) && p.url().includes('room=ABCDEF'), 'a room link lost its page'); await c.close();
  },
  async chest() { // every prize comes out of the chest, only when the server says so, and can be shared
    const c = await b.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await ready(c, 'r2'), sent = []; p.on('request', (r) => { if (r.url().includes('/api/missions') && r.method() === 'POST') sent.push(JSON.parse(r.postData())); });
    const text = (s) => p.textContent(s), owned = () => p.evaluate(() => fetch('/api/missions?wallet=' + window.FallRushClaim.guest()).then((r) => r.json()).then((m) => [m.chest.length, m.owned.length])); await p.addScriptTag({ url: '/chain/fallrush-claim.js' });
    is((await text('#l-mission')).includes('Your chest is ready'), 'the lobby does not say that a chest waits'); await look(p, 'chest-lobby'); await p.click('#l-mission'); await p.waitForTimeout(1000); await look(p, 'chest-1');
    await p.click('.l-hit'); is((await p.$$('.l-dots .l-full')).length === 1, 'a press on the chest itself does not count'); await p.waitForTimeout(500); is((await owned())[1] === 0 && !(await p.$('.l-out')), 'open before the third press'); await p.keyboard.press('Escape'); await p.waitForSelector('#l-home:not([hidden])'); is((await owned())[0] === 1, 'a chest left alone loses its prize');
    await p.click('#l-mission'); await p.waitForTimeout(1000); await p.route('**/api/missions', (r) => r.fulfill({ status: 500, body: '{"ok":false,"error":"test"}' })); await openBox(p, false); await p.waitForFunction(() => /did not open/.test(document.querySelector('.l-cap').textContent)).catch(() => fail('a server error says nothing')); is(!(await p.$('.l-out')), 'a prize shows that the server did not give'); await look(p, 'chest-no'); await p.unroute('**/api/missions');
    const first = (await owned())[0]; await openBox(p); is((await owned())[1] === 1 && first === 1, 'the server did not get the opening'); await p.waitForTimeout(2200); await look(p, 'chest-out'); const got = await text('.l-slam');
    await p.click('[data-share]'); await p.waitForSelector('.l-share'); const size = await p.evaluate(async () => { const i = document.querySelector('.l-share img'); await i.decode(); return [i.naturalWidth, i.naturalHeight]; }); is(size.join() === '1200,675', 'the picture has the wrong size: ' + size); await look(p, 'chest-share'); is((await text('.l-share p')).includes(got) , 'the words name another prize');
    await p.evaluate(() => { window.open = (u) => { window.__x = u; return {}; }; }); await p.click('[data-post]'); await p.waitForFunction(() => window.__x); const u = new URL(await p.evaluate(() => window.__x)); is(u.host === 'x.com' && u.searchParams.get('text').includes('@FallRushdotfun') && u.searchParams.get('url') === 'https://fallrush.fun', 'the post is wrong: ' + u); await p.waitForFunction(() => /copied/.test(document.querySelector('#l-sn').textContent)).catch(() => fail('the picture is not copied')); is(await p.evaluate(async () => (await navigator.clipboard.read())[0].types.includes('image/png')), 'no picture on the clipboard');
    await p.keyboard.press('Escape'); is(!(await p.$('.l-share')) && !!(await p.$('.l-out')), 'Escape does not close only the share window'); await p.click('[data-next]'); await p.waitForFunction(() => /2 of 2/.test(document.querySelector('.l-kind').textContent)); await p.waitForTimeout(1000);
    for (let i = 0; i < 3; i++) { await p.keyboard.press('Enter'); await p.waitForTimeout(350); } await p.waitForSelector('.l-out').catch(() => fail('the keyboard does not open the chest')); await p.waitForTimeout(2400); await look(p, 'chest-two'); const both = [got, await text('.l-slam')]; is(both.includes('Tumble') && both.includes('Mint Cloud'), 'wrong prizes: ' + both);
    if (both[1] === 'Tumble') await p.click('[data-puton]'); else await p.click('[data-next]'); await p.waitForSelector('#l-home:not([hidden])'); if (both[1] === 'Tumble') await p.waitForFunction(() => window.__fr.scene.worn === 5 && typeof window.__fr.scene.rig.tumble === 'function').catch(() => fail('Tumble does not stand in the lobby')); await p.waitForTimeout(1500); await look(p, 'chest-worn'); is(!(await text('#l-mission')).includes('chest'), 'the lobby still says a chest waits'); is(!sent.some((s) => JSON.stringify(s).includes('undefined')), 'a broken message was sent');
    const t = await ready(c2 = await b.newContext({ viewport: { width: 1280, height: 720 } }), 'r2'); await t.click('#l-mission'); await t.click('[data-skipbox]'); await t.waitForSelector('.l-out', { timeout: 4000 }).catch(() => fail('Skip does not skip')); await c2.close(); await c.close();
  },
  async calm() { // the chest with reduced motion, in small windows, on a phone, and without any 3D
    const go = async (n, o, br = b) => { const c = await br.newContext(o), p = await ready(c, 'r2'); await p.evaluate(() => document.querySelector('#l-mission').click()); await p.waitForTimeout(1100); await look(p, n + '-1'); await openBox(p); await p.waitForTimeout(2300); await look(p, n + '-2'); await p.click('[data-share]'); await p.waitForSelector('.l-share'); await look(p, n + '-3'); await p.keyboard.press('Escape'); await p.click('[data-next]'); await p.waitForTimeout(1100); await openBox(p); await p.waitForTimeout(2600); await look(p, n + '-4'); await p.click('[data-next]'); is(await p.isVisible('#l-home'), n + ' does not come back'); await c.close(); };
    const x = await chromium.launch({ ...exe, args: ['--disable-gpu', '--disable-3d-apis'] }), phone = { isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' };
    await Promise.all([go('calm', { viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' }), go('box-640', { viewport: { width: 640, height: 900 } }), go('box-flat', { viewport: { width: 1280, height: 720 } }, x)]); await Promise.all([go('box-phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ...phone }), go('box-1920', { viewport: { width: 1920, height: 1080 } }), go('box-wide', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, ...phone })]); await x.close();
  },
  async guide() { // how to play is always in the lobby, and says so to somebody new
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await open(c, { walked: false }); await p.waitForFunction(() => window.__fr.scene); await p.waitForSelector('.l-me .l-bar');
    is(await p.isVisible('#l-how') && await p.isVisible('#l-new'), 'a new player does not see the guide'); await p.click('#l-how'); await p.waitForSelector('.l-guide .l-pay'); await look(p, 'guide');
    for (const [w, h] of [[1920, 1080], [1024, 768], [640, 900]]) { await p.setViewportSize({ width: w, height: h }); await look(p, `guide-${w}`); } await p.setViewportSize({ width: 1280, height: 720 });
    await p.click('#l-try'); await p.waitForSelector('.l-walk .l-key'); await p.click('[data-skip]'); await p.waitForFunction(() => !document.querySelector('.l-walk') && document.querySelector('.lb').dataset.state === 'idle');
    is(await p.isVisible('#l-how') && await p.isHidden('#l-new') && await p.evaluate(() => !!window.__fr.scene), 'the guide is gone after the first time'); await look(p, 'guide-after'); await c.close();
  },
  async walk() { // the first START: the four steps with the real keys, then into the match
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await open(c, { walked: false }); await p.waitForFunction(() => window.__fr.scene); await p.waitForSelector('.l-at-start', { state: 'attached' }); await look(p, 'first-visit'); await p.click('#l-start'); await p.waitForFunction(() => window.__fr.walk);
    const at = (f, ...a) => p.waitForFunction(f, a, { timeout: 15000, polling: 'raf' }), z = (v) => at(([v]) => window.__fr.walk.p.z < v, v), shot = (n) => p.screenshot({ path: join(out, n + '.png') }); await p.waitForTimeout(900); await shot('walk-1');
    await p.keyboard.down('w'); await z(-5.1); is(await p.evaluate(() => window.__fr.walk.step === 1), 'the gate does not count'); await z(-8.3); await p.keyboard.press('Space'); await p.waitForTimeout(250); await shot('walk-2'); await at(() => window.__fr.walk.step === 2).catch(() => fail('the jump does not reach'));
    await z(-18.3); await p.keyboard.press('Space'); await p.waitForTimeout(330); await p.keyboard.press('Shift'); await p.waitForTimeout(120); await shot('walk-3'); await at(() => window.__fr.walk.step === 3).catch(() => fail('the dive does not reach'));
    await at(() => window.__fr.walk.stun > 0.9).catch(() => fail('the ball misses')); await p.waitForTimeout(250); await shot('walk-4'); await p.keyboard.up('w'); await at(() => window.__fr.walk.done).catch(() => fail('the walkthrough does not end')); await p.waitForTimeout(500); await shot('walk-done');
    await p.click('.l-walk .l-b1'); await p.waitForSelector('.l-bad'); is(!(await p.$('.l-walk')), 'the walkthrough stays'); await p.click('#l-start'); await p.waitForTimeout(300); is(!(await p.$('.l-walk')), 'the walkthrough comes twice');
    const q = await open(await b.newContext({ viewport: { width: 1280, height: 720 } }), { walked: false }); await q.click('#l-start'); await q.waitForSelector('.l-walk [data-skip]'); await q.click('.l-walk [data-skip]'); await q.waitForSelector('.l-bad'); is(!(await q.$('.l-walk')), 'Skip does not skip'); await c.close();
  },
  async drop() { // two failed answers in a row must not end the download
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); let n = 0; p.on('pageerror', (e) => fail('script: ' + e.message.slice(0, 160)));
    await p.route('**/unity/Build/build.json', (r) => (n++ < 2 ? r.fulfill({ status: 502, body: '' }) : r.continue())); await p.goto(URL_ + '/lobby', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__fr?.marks.download, null, { timeout: 40000 }).catch(() => fail('a short network drop ends the download')); is(!(await p.$('.l-bad:not([hidden])')), 'an error is shown for a short drop'); await c.close();
  },
  async phone() {
    for (const [n, w, h] of [['phone', 390, 844], ['phone-small', 360, 640], ['phone-wide', 844, 390]]) {
      const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' }), p = await open(c, { game: true });
      await p.waitForFunction(() => window.__fr.scene); await p.waitForTimeout(1500); await look(p, n); is(!p.seen.some((u) => u.includes('/unity/')), n + ' downloads the game'); is(!(await p.$('#l-start')) && await p.isVisible('#l-watch'), n + ' has no WATCH LIVE');
      await p.tap('#l-copy'); await p.waitForFunction(() => /computer/.test(document.querySelector('#l-nt').textContent)); await look(p, n + '-copied'); await c.close();
    }
  },
  async plain() { // no WebGL at all
    const x = await chromium.launch({ ...exe, args: ['--disable-gpu', '--disable-3d-apis'] }), p = await open(await x.newContext({ viewport: { width: 1280, height: 720 } }), { game: true });
    await p.waitForFunction(() => !document.querySelector('.l-wait')); await p.click('#l-start'); await look(p, 'no-webgl'); is((await p.textContent('#l-nt')).includes('WebGL'), 'START does not say why'); is(await p.isVisible('#l-hero'), 'no picture of the Rushling'); is(!p.seen.some((u) => u.includes('/unity/')), 'downloads a game it cannot run'); await x.close();
  },
  async old() { // the links that exist today still open the same pages
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await Promise.all([['/play?room=ABCD', '#unity-load'], ['/play?quickplay=1', '#unity-load'], ['/live', '#app > *'], ['/season', '#app > *'], ['/me', '#app > *'], ['/arenas', '#app > *']].map(async ([u, s]) => { const p = await open(c, { path: u }); await p.waitForSelector(s).catch(() => fail(u + ' does not open')); is(!(await p.$('.lb')), u + ' opens the lobby'); if (u.includes('quick')) await p.waitForFunction(() => location.search.includes('server=')).catch(() => fail('quickplay finds no server')); }));
    await c.close();
  },
  async practice() { // a practice arena opens without any server
    const c = await chromium.launchPersistentContext(join(out, '../profile'), { ...exe, args: GPU, viewport: { width: 1280, height: 720 } }), p = await open(c, { game: true }); await p.waitForFunction(() => window.__fr.scene); await p.click('[data-way=practice]'); await p.click('[data-map="1"]'); await p.click('#l-go'); await p.waitForFunction(() => window.__fr.marks.playing, null, { timeout: 90000 }); await p.waitForTimeout(3000); await p.screenshot({ path: join(out, 'practice.png') });
    is(!p.seen.some((u) => /\/api\/(mm|gas|room)/.test(u)), 'practice asks for a server'); await p.click('.l-leave'); await p.click('.l-leave'); await p.waitForFunction(() => window.__fr?.scene && !window.__fr.unity, null, { timeout: 15000 }).catch(() => fail('practice does not come back to the lobby')); await c.close();
  },
  async match() { await play(async (p) => {
    await p.screenshot({ path: join(out, 'match.png') }); await p.click('.l-leave'); await p.waitForTimeout(300); is(!!(await p.$('.l-leave')), 'one press leaves'); await p.screenshot({ path: join(out, 'leave.png') }); await p.click('.l-leave');
  }); },
  async rank() { await play(async (p) => { // your rank in the waiting room, then the points when you are out after round 1 (about 4 minutes: a real round)
    await p.waitForTimeout(3000); await p.screenshot({ path: join(out, 'rank-wait.png') }); await p.mouse.click(400, 400);
    await p.waitForTimeout(45000); await p.keyboard.down('s'); await p.screenshot({ path: join(out, 'rank-play.png') });
    for (let i = 0; i < 48; i++) { await p.waitForTimeout(4000); await p.screenshot({ path: join(out, `rank-${String(i).padStart(2, '0')}.png`) }); }
    await p.keyboard.up('s'); await p.click('.l-leave'); await p.click('.l-leave');
  }, '/lobby?bars=1'); },
  async reload() { await play(async (p) => { // a reload in the middle goes straight back into the match
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__fr?.marks.playing, null, { timeout: 40000 }).catch(() => fail('a reload does not go back into the match')); await p.waitForTimeout(1500); await p.screenshot({ path: join(out, 'reload.png') }); await p.click('.l-leave'); await p.click('.l-leave');
  }); },
  async lost() { await play(async (p) => { // the server goes away: the game says so, and its own Back to Menu brings this lobby back
    await p.waitForTimeout(4500); execSync(process.env.STOP); await p.waitForTimeout(26000); await p.screenshot({ path: join(out, 'lost.png') }); await p.mouse.click(640, Number(process.env.BACKY ?? 440));
  }); },
};
async function play(then, path = '/lobby') {
  const c = await chromium.launchPersistentContext(join(out, '../profile'), { ...exe, args: GPU, viewport: { width: 1280, height: 720 } }), p = await open(c, { game: true, path }), t = Date.now();
  await p.waitForFunction(() => window.__fr.scene); await p.click('#l-start'); await p.waitForFunction(() => window.__fr.marks.playing, null, { timeout: 90000 });
  console.log('START to match', Date.now() - t, 'ms', JSON.stringify(await p.evaluate(() => window.__fr.marks))); await p.waitForTimeout(1500); await then(p);
  await p.waitForFunction(() => location.search === '' && window.__fr?.scene && !window.__fr.unity, null, { timeout: 15000 }).catch(() => fail('not back in the lobby')); await p.waitForTimeout(1500); await p.screenshot({ path: join(out, 'back.png') }); await c.close();
}
await Promise.all(parts.map((k) => T[k]().catch((e) => fail(k + ': ' + String(e.message).slice(0, 300))))); await b.close(); console.log(parts.join(' '), bad ? bad + ' problems' : 'all good'); process.exit(bad ? 1 : 0);
