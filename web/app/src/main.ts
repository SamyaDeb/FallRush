import { phone } from './lib/phone';
import './style.css';
import { home } from './pages/home';
import { play } from './pages/play';
import { replay } from './pages/replay';
import { receipt } from './pages/receipt';

export type Page = (root: HTMLElement, params: string[]) => (() => void) | void;
/** A page with its own full-screen look: loaded when it is opened. index.html hides the old header on its address until it is there. */
const later = (get: () => Promise<Page>): Page => (root, params) => {
  let gone = false, off: (() => void) | void;
  const shown = () => document.getElementById('first')?.remove();
  get().then((page) => { if (gone) return; off = page(root, params); shown(); }, () => { if (gone) return; shown(); root.innerHTML = `<div class="card enter"><h2>The page did not load</h2><p>Check your connection, then <a href="${location.pathname}">try again</a>.</p></div>`; });
  return () => { gone = true; shown(); off?.(); };
};
const routes: [RegExp, Page][] = [
  // `/arenas` = the old home (arenas + recent matches + the season strip); `/` is the landing (web/site)
  [/^\/arenas\/?$/, home], [/^\/play\/?$/, play], [/^\/live\/?(\d+)?\/?$/, later(() => import('./pages/live').then((m) => m.live))],
  [/^\/replay\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/, replay], [/^\/receipt\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/, receipt],
];
// docs/24: the lobby is the front page. Only a build or dev server started with LOBBY=1 has it.
if (__LOBBY__) routes.push([/^\/(lobby\/?)?$/, later(() => import('./pages/lobby').then((m) => m.lobby))]);

let cleanup: (() => void) | void;
export function go(path: string) { history.pushState({}, '', path); render(); }
function render() {
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = undefined; }
  // each page gets its own element: an answer that arrives after the page was left then draws into the old, removed one
  const root = document.createElement('div');
  document.getElementById('app')!.replaceChildren(root);
  if (__LOBBY__ && /^\/play\/?$/.test(location.pathname) && !location.search) history.replaceState({}, '', '/'); // the lobby starts the game now; links with options (?judge=1, ?room=) keep their page
  // the old /me is the player's profile in the lobby, and the old /season its leaderboard. The game and old links still use these addresses.
  const was = location.pathname.match(/^\/(me|season)(\/|$)/)?.[1];
  if (__LOBBY__ && was) history.replaceState({}, '', `/?open=${was === 'season' ? 'board' : new URLSearchParams(location.search).get('backup') === '1' ? 'key' : 'profile'}`);
  // a friend's room link on a phone: the lobby turns the phone and has the room picked
  if (__LOBBY__ && phone && /^\/play\/?$/.test(location.pathname) && /^\?room=[a-z0-9]{4,8}$/i.test(location.search)) history.replaceState({}, '', '/' + location.search);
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
