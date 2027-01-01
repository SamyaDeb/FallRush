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

// A rank-up post on X links to /rank/<rank>-<rushling>/: X shows that page's picture (public/rank, made by tools/ui/lobby/rankcards.mjs)
// under the post, people go on to the lobby. X's reader runs no scripts, so it stays and reads the picture.
function rankPages(): { file: string; html: string }[] {
  const dir = join(__dirname, 'public/rank'); if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.jpg')).map((f) => {
    const id = f.slice(0, -4), p = id.split('-').slice(0, -1), name = [p[0][0].toUpperCase() + p[0].slice(1), ...p.slice(1).map((x) => x.toUpperCase())].join(' '), v = createHash('sha256').update(readFileSync(join(dir, f))).digest('hex').slice(0, 8), img = `https://fallrush.fun/rank/${f}?v=${v}`, title = `${name} in Fall Rush`, text = '12 Rushlings, 4 rounds, 1 Crown. Free to play in your browser.';
    return { file: `rank/${id}/index.html`, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><meta name="description" content="${text}"><meta name="robots" content="noindex">
<meta property="og:type" content="website"><meta property="og:site_name" content="Fall Rush"><meta property="og:url" content="https://fallrush.fun/rank/${id}/"><meta property="og:title" content="${title}"><meta property="og:description" content="${text}"><meta property="og:image" content="${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${text}"><meta name="twitter:image" content="${img}"><meta name="twitter:image:alt" content="Fall Rush: ranked up to ${name}">
<script>location.replace('/')</script></head><body style="margin:0;background:#1d0f3a;text-align:center"><a href="/"><img src="/rank/${f}" alt="${title}. Play Fall Rush." style="max-width:100%"></a></body></html>` };
  });
}

// Static multi-route app: nginx serves index.html for every route (try_files), /api → the indexer.
const LOBBY = process.env.LOBBY === '1'; // the lobby test page (docs/24)
export default defineConfig({
  // the other pages' Google fonts must not hold back the lobby (it has its own): load them without blocking
  plugins: LOBBY ? [{ name: 'rank-pages', generateBundle() { for (const p of rankPages()) this.emitFile({ type: 'asset', fileName: p.file, source: p.html }); } }, { name: 'lobby-fonts', transformIndexHtml: (h: string) => h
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
