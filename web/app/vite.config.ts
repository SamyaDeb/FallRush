import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// harden #8: a content hash of public/chain (the chain bundle, its configs, rush_core.wasm; scripts/assets.mjs copies
// them before `vite build`) versions every /chain/ URL (?v=…), so a bundle / wasm / config fix reaches returning
// players at once instead of after the CDN's cache (measured 4 h). Unity's jslib reuses the bundle /play preloads.
function chainVersion(): string {
  const dir = join(__dirname, 'public/chain');
  if (!existsSync(dir)) return 'dev';
  const h = createHash('sha256');
  for (const f of readdirSync(dir).filter((f) => /\.(js|json|wasm)$/.test(f)).sort()) { h.update(f); h.update(readFileSync(join(dir, f))); }
  return h.digest('hex').slice(0, 12);
}

// Static multi-route app: nginx serves index.html for every route (try_files), /api → the indexer.
const LOBBY = process.env.LOBBY === '1'; // the lobby test page (docs/24)
export default defineConfig({
  // the other pages' Google fonts must not hold back the lobby (it has its own): load them without blocking
  plugins: LOBBY ? [{ name: 'lobby-fonts', transformIndexHtml: (h: string) => h
    // on the lobby's addresses the other pages' header must not show for a moment while the script loads
    .replace('</head>', `  <script>if (/^\\/((lobby|me|live|season)(\\/.*)?)?$/.test(location.pathname) || (/^\\/play\\/?$/.test(location.pathname) && !location.search)) document.head.insertAdjacentHTML('beforeend', '<style id="first">html,body{background:#5522dd}#top,#foot{display:none}</style>')</script>\n</head>`).replace(/(<link href="https:\/\/fonts[^>]*rel="stylesheet")/, '$1 media="print" onload="this.media=\'all\'"') }] : [],
  build: { target: 'es2020', outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 600 },
  define: { __CHAIN_V__: JSON.stringify(chainVersion()), __LOBBY__: JSON.stringify(LOBBY) },
  // the lobby draws the landing's Rushling model (web/site); its React wrappers are not used, so React is a stub
  resolve: { dedupe: ['three'], alias: [
    { find: '@site', replacement: join(__dirname, '../site/src') },
    { find: /^(react|react\/jsx-runtime|react\/jsx-dev-runtime|@react-three\/fiber)$/, replacement: join(__dirname, 'src/lobby/react-stub.js') },
  ] },
  server: { fs: { allow: [join(__dirname, '..')] }, proxy: {
    '/api': { target: process.env.API ?? 'http://127.0.0.1:3112', changeOrigin: true },
    ...(process.env.UNITY ? { '/unity': { target: process.env.UNITY, changeOrigin: true } } : {}),
  } },
});
