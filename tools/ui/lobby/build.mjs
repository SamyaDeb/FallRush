// Builds docs/media/ui/lobby.js.  SITE=<web/site with node_modules> node tools/ui/lobby/build.mjs
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
const here = import.meta.dirname, SITE = resolve(process.env.SITE), req = createRequire(join(SITE, 'package.json')), esbuild = createRequire(req.resolve('vite'))('esbuild'), stub = resolve(here, '../../../web/app/src/lobby/react-stub.js');
const r = await esbuild.build({ entryPoints: [join(here, 'lobby.ts')], outfile: resolve(here, '../../../docs/media/ui/lobby.js'), bundle: true, minify: true, format: 'iife', jsx: 'automatic', nodePaths: [join(SITE, 'node_modules')], alias: { three: join(SITE, 'node_modules/three'), '@site': join(SITE, 'src'), react: stub, 'react/jsx-runtime': stub, '@react-three/fiber': stub }, define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' }, legalComments: 'inline', metafile: true, logLevel: 'error' });
console.log('lobby.js', Math.round(Object.values(r.metafile.outputs)[0].bytes / 1024), 'KB');
