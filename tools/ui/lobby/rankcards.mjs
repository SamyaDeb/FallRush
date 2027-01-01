// The pictures X shows under a rank-up post (docs/24 §7.3): every rank name with every Rushling, 1200 × 630.
//   node tools/ui/lobby/rankcards.mjs [outDir] [rank,rank …]     with the lobby running (URL=http://localhost:5180)
// Default folder: web/app/public/rank. web/app/vite.config.ts makes the page for each picture when it builds.
import { createRequire } from 'node:module'; import { homedir } from 'node:os'; import { join, resolve } from 'node:path'; import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(join(homedir(), '.claude/skills/cap-director/package.json'))('playwright-core');
const out = resolve(process.argv[2] ?? 'web/app/public/rank'), only = process.argv[3]?.split(','); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => console.log('script:', e.message)); await p.route('**/unity/Build/*.unityweb*', (r) => r.abort());
await p.addInitScript(() => localStorage.setItem('fr.lobby.walked', '1')); await p.goto((process.env.URL ?? 'http://localhost:5180') + '/lobby', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__fr?.scene);
const names = [[1, 'Silver'], [2, 'Gold'], [3, 'Platinum'], [4, 'Diamond']].flatMap(([t, n]) => ['IV', 'III', 'II', 'I'].map((s) => [t, `${n} ${s}`])).concat([[5, 'Ace'], [6, 'Unfallen']]).filter(([t]) => !only || only.includes(String(t)));
let n = 0, size = 0;
for (const t of new Set(names.map(([t]) => t))) {
  const made = await p.evaluate(async ({ t, names }) => {
    const { POSE, linkOf } = await import('/src/lobby/rankcard.ts'), s = window.__fr.scene, W = 1200, H = 630, done = []; await Promise.all(['italic 700 90px BC', '700 30px BC', '600 30px BC'].map((f) => document.fonts.load(f)));
    for (let who = 0; who < 6; who++) {
      const shot = await s.hold(1840, H, who, POSE[t], s.forge(Math.min(t - 1, 5), t)); // wider than needed: the middle of it goes to the right
      for (const name of names) {
        const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H; g.drawImage(shot, 20, 0, W, H, 0, 0, W, H);
        const q = g.createLinearGradient(0, 0, 720, 0); q.addColorStop(0, '#150A2BE6'); q.addColorStop(0.6, '#150A2B99'); q.addColorStop(1, '#150A2B00'); g.fillStyle = q; g.fillRect(0, 0, W, H);
        const say = (x, X, y, font, fill, edge = 0) => { g.font = font; if (edge) { g.lineJoin = 'round'; g.strokeStyle = '#150A2B'; g.lineWidth = edge; g.strokeText(x, X, y); } g.fillStyle = fill; g.fillText(x, X, y); return g.measureText(x).width; };
        const big = (x, max) => { g.font = 'italic 700 100px BC'; return Math.min(max, 60000 / g.measureText(x).width); };
        const [rank, step] = name.toUpperCase().split(' '), z = big(rank, 200), y = step ? 348 : 400; say('RANKED UP', 62, y - z * 0.79 - 26, '700 46px BC', '#fff'); // X lays the title over the corner below: nothing is there
        say(rank, 58, y, `italic 700 ${z}px BC`, '#FFD21F', z * 0.13); if (step) say(step, 58, y + 166, 'italic 700 196px BC', '#FFD21F', 25);
        say('RUSH', 62 + say('FALL', 62, 82, 'italic 700 60px BC', '#fff') + 12, 82, 'italic 700 60px BC', '#FFD21F');
        done.push([linkOf({ name }, who).split('/').at(-2), c.toDataURL('image/jpeg', 0.8)]);
      }
    }
    s.ground(); return done;
  }, { t, names: names.filter((x) => x[0] === t).map((x) => x[1]) });
  for (const [f, d] of made) { const x = Buffer.from(d.split(',')[1], 'base64'); writeFileSync(join(out, f + '.jpg'), x); n++; size += x.length; }
}
await b.close(); console.log(`${n} pictures, ${(size / 1e6).toFixed(1)} MB, in ${out}`);
