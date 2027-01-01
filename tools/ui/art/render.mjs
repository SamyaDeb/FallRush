// Renders emblems and Rushlings to transparent PNGs.  SITE=<web/site with node_modules> node render.mjs <outDir> [emblems|rushlings|scenes|fallers|all] [one scene name]
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
const SITE = resolve(process.env.SITE), out = resolve(process.argv[2]), what = process.argv[3] || 'all', here = import.meta.dirname;
const req = createRequire(join(SITE, 'package.json')), esbuild = createRequire(req.resolve('vite'))('esbuild');
const { chromium } = createRequire(join(homedir(), '.claude/skills/cap-director/package.json'))('playwright-core');
mkdirSync(out, { recursive: true });
const b = await esbuild.build({ entryPoints: [join(here, 'main.ts')], bundle: true, write: false, format: 'iife', jsx: 'automatic', nodePaths: [join(SITE, 'node_modules')], alias: { '@site': join(SITE, 'src'), three: join(SITE, 'node_modules/three') }, define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' }, logLevel: 'error' });
const br = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--force-color-profile=srgb'] });
const p = await br.newPage(); p.on('pageerror', (e) => { console.log('pageerror', e.message); process.exitCode = 1; });
await p.setContent('<canvas></canvas>'); await p.addScriptTag({ content: b.outputFiles[0].text }); await p.waitForFunction('window.ready===true', null, { timeout: 20000 });
const save = (n, u) => writeFileSync(join(out, n + '.png'), Buffer.from(u.split(',')[1], 'base64'));
if (what === 'emblems' || what === 'all') for (const k of ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'ace', 'unfallen']) save('rank-' + k, await p.evaluate((k) => window.emblem(k, 1024), k));
if (what === 'scenes' || what === 'all') for (const k of process.argv[4] ? [process.argv[4]] : ['drop', 'machine', 'night']) save('lobby-' + k, await p.evaluate(([k, w]) => window.scene(k, w, (w * 9) / 16), [k, +(process.env.W || 1920)]));
if (what === 'fallers' || what === 'all') for (const [i, f, yaw] of [[1, 15, -0.5], [2, 18, 0.5], [3, 15, 0.2], [4, 18, -0.3], [5, 15, 0.6], [6, 18, -0.6]]) save('fall-' + i, await p.evaluate(([i, f, yaw]) => window.rushling({ i, yaw, pose: 'jump', frames: f, w: 500, h: 600, dist: 6.6, cy: 0.95 }), [i, f, yaw]));
if (what === 'rushlings' || what === 'all') {
  const names = ['bolt', 'splash', 'sunny', 'minty', 'grape', 'peach', 'lagoon'];
  for (let i = 0; i < 7; i++) save('r-' + names[i], await p.evaluate((i) => window.rushling({ i, yaw: -0.32 }), i));
  save('r-bolt-cheer', await p.evaluate(() => window.rushling({ i: 0, yaw: -0.15, pose: 'celebrate', frames: 70, cy: 0.66, dist: 4.8 })));
  save('r-bolt-run', await p.evaluate(() => window.rushling({ i: 0, yaw: 0.95, pose: 'run', frames: 66 })));
  save('r-bolt-hit', await p.evaluate(() => window.rushling({ i: 0, yaw: -0.5, pose: 'hit', frames: 24, dist: 5.2 })));
}
await br.close(); console.log('done', out);
