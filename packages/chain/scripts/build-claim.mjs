// src/claim-entry.ts → client-unity/Assets/StreamingAssets/fallrush-claim.js (You Claim: guest wallet + signed claims)
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(pkg, '../../client-unity/Assets/StreamingAssets/fallrush-claim.js');
await build({ entryPoints: [resolve(pkg, 'src/claim-entry.ts')], outfile: out, bundle: true, format: 'iife', platform: 'browser', target: ['es2020'], minify: true, legalComments: 'none', logLevel: 'warning' });
const js = readFileSync(out);
console.log(`fallrush-claim.js: ${js.length} B raw, ${gzipSync(js, { level: 9 }).length} B gzip`);
