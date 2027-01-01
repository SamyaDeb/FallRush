// Everything on this computer with one command:   cd web/app && npm run lobby:all    → http://localhost:5180/lobby
// The lobby, the live site's matches, ranks counted here from real recordings, and the game build of this branch when there
// is one (client-unity/Builds/WebGL, made with Build.WebGL + tools/p5/build-json.py); without it, the live game.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '../../..'), game = join(root, 'client-unity/Builds/WebGL'), api = process.env.API_PORT ?? '3114';
const own = existsSync(join(game, 'Build/build.json')), kids = [], stop = () => { for (const k of kids) k.kill(); process.exit(); };
const run = (cmd, args, env, cwd = root) => { const k = spawn(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } }); k.on('exit', stop); kids.push(k); };
console.log('game:', own ? game : 'the live one');
run('node', ['--experimental-strip-types', '--no-warnings', '--network-family-autoselection-attempt-timeout=5000', 'tools/ui/lobby/local.mjs', api], { LIVE: '1', ...(own ? { GAME: game } : {}) });
run('npm', ['run', 'lobby'], { API: `http://127.0.0.1:${api}`, UNITY: `http://127.0.0.1:${api}` }, join(root, 'web/app'));
process.on('SIGINT', stop); process.on('SIGTERM', stop);
