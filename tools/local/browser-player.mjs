// A new player in a real browser (fresh profile = Rookie): presses START, runs and jumps, stays until it is killed.
//   URL=http://127.0.0.1:5197 node tools/local/browser-player.mjs <shots dir>
import { createRequire } from 'node:module'; import { homedir } from 'node:os'; import { join, resolve } from 'node:path'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(join(homedir(), '.claude/skills/cap-director/package.json'))('playwright-core');
const out = resolve(process.argv[2]); mkdirSync(out, { recursive: true });
const c = await chromium.launchPersistentContext(join(out, 'profile'), { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], viewport: { width: 1280, height: 720 } });
process.on('SIGTERM', () => c.close().finally(() => process.exit(0)));
const p = await c.newPage(), t = Date.now(), say = (m) => console.log(`${((Date.now() - t) / 1000).toFixed(1)} s  ${m}`);
p.on('pageerror', (e) => say('PAGE ERROR ' + e.message.slice(0, 200)));
p.on('console', (m) => (m.type() === 'error' || /onchain|inputs applied|mapHash|version|prediction/i.test(m.text())) && say(`${m.type()}: ${m.text().slice(0, 260)}`));
await c.addInitScript(() => localStorage.setItem('fr.lobby.walked', '1'));
await p.goto(process.env.URL + '/', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#l-start'); await p.click('#l-start');
await p.waitForFunction(() => window.__fr?.marks?.playing, null, { timeout: 120000 }); say('in the lobby of the match');
await p.mouse.click(640, 300); await p.keyboard.down('w');
for (let i = 0; i < 300; i++) { await p.waitForTimeout(1300); await p.keyboard.press('Space'); if (i % 6 === 0) await p.screenshot({ path: join(out, `s${String(Math.round((Date.now() - t) / 1000)).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 70 }); }
say('done'); await c.close();
