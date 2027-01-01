import './style.css';
import { home } from './pages/home';
import { play } from './pages/play';
import { live } from './pages/live';
import { replay } from './pages/replay';
import { receipt } from './pages/receipt';
import { me } from './pages/me';
import { season } from './pages/season';

export type Page = (root: HTMLElement, params: string[]) => (() => void) | void;
const routes: [RegExp, Page][] = [
  // `/arenas` = the old home (arenas + recent matches + the season strip); `/` is the landing (web/site)
  [/^\/arenas\/?$/, home], [/^\/play\/?$/, play], [/^\/live\/?(\d+)?\/?$/, live],
  [/^\/replay\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/, replay], [/^\/receipt\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/, receipt], [/^\/me\/?$/, me], [/^\/season\/?(\d+)?\/?$/, season],
];
// docs/24: the lobby is the front page. Only a build or dev server started with LOBBY=1 has it.
if (__LOBBY__) routes.push([/^\/(lobby\/?)?$/, (root) => {
  let gone = false, off: (() => void) | void;
  const shown = () => document.getElementById('first')?.remove(); // index.html hides the header on this address until the lobby is there
  import('./pages/lobby').then((m) => { if (gone) return; off = m.lobby(root); shown(); }, () => { if (gone) return; shown(); root.innerHTML = '<div class="card enter"><h2>The lobby did not load</h2><p>Check your connection, then <a href="/">try again</a>.</p></div>'; });
  return () => { gone = true; shown(); off?.(); };
}]);
let cleanup: (() => void) | void;
export function go(path: string) { history.pushState({}, '', path); render(); }
function render() {
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = undefined; }
  // each page gets its own element: an answer that arrives after the page was left then draws into the old, removed one
  const root = document.createElement('div');
  document.getElementById('app')!.replaceChildren(root);
  if (__LOBBY__ && /^\/play\/?$/.test(location.pathname) && !location.search) history.replaceState({}, '', '/'); // the lobby starts the game now; links with options (?judge=1, ?room=) keep their page
  const p = location.pathname;
  // P7: the active header link
  document.querySelectorAll<HTMLAnchorElement>('#nav a').forEach((a) => a.classList.toggle('on', a.pathname !== '/play' && p.startsWith(a.pathname)));
  window.scrollTo(0, 0);
  for (const [re, page] of routes) {
    const m = p.match(re);
    if (m) { cleanup = page(root, m.slice(1)); return; }
  }
  root.innerHTML = '<div class="card enter"><h2>Not found</h2><p>That page does not exist. <a href="/arenas" data-link>Arenas</a> · <a href="https://fallrush.fun/">fallrush.fun</a></p></div>';
}
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('a[data-link]') as HTMLAnchorElement | null;
  if (a && a.origin === location.origin && !e.metaKey && !e.ctrlKey) { e.preventDefault(); go(a.pathname + a.search); }
});
window.addEventListener('popstate', render);
render();
