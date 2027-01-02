// Phones and tablets: turn the phone, go full screen, play with thumbs (docs/29). Like a video: the page suggests turning,
// one tap fills the screen. Android and iPad do that from a page; an iPhone only from its Home Screen, so there the page
// says how. When the browser does not turn with the phone, the page turns itself (turn.ts). Nothing here runs on a computer.
import './phone.css';
import { held, lay, size, steer, turned, upright as tall, type Side } from './turn';
import manifest from './manifest.json?url&no-inline';

const ua = navigator.userAgent;
export const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // an iPad says it is a Mac
export const iphone = /iPhone|iPod/.test(ua);
export const phone = iphone || ipad || /Android/i.test(ua);

type Root = HTMLElement & { webkitRequestFullscreen?: () => void };
type Doc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
const el = document.documentElement as Root, doc = document as Doc;

/** Can this browser fill the screen from a page? (not on an iPhone, nor in most browsers inside other apps) */
export const canFull = phone && !!(el.requestFullscreen || el.webkitRequestFullscreen) && ((doc as any).fullscreenEnabled ?? (doc as any).webkitFullscreenEnabled) !== false;
/** Opened from the Home Screen: there are no browser bars. */
export const fromHome = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as any).standalone === true;
const full = () => !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
/** Does the player see an upright page? */
export const upright = () => tall() && !turned();
/** The page as the player sees it, and the edges that the notch and the round corners take. */
export const view = () => { const b = size(); return { ...b, l: edge.l, r: edge.r }; };
const edge = { l: 0, r: 0 };

/** Fills the screen and turns it. Call it inside a tap: browsers allow it only there. */
export async function goFull(): Promise<void> {
  if (!canFull) return;
  try {
    if (!full()) { if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' }); else el.webkitRequestFullscreen!(); }
    await (screen.orientation as any)?.lock?.('landscape'); // Android turns by itself; iPad refuses, the picture with the turning phone stays
  } catch { /* the browser said no: the game still plays with its bars */ }
}
const leaveFull = () => { try { if (doc.exitFullscreen) void doc.exitFullscreen().catch(() => {}); else doc.webkitExitFullscreen?.(); } catch { /* none */ } };

/** What this phone can draw, looked at once, before anything loads. `dots` = pixels per point, `scale` = where the 3D picture starts (the game lowers it when it must). */
export type Power = { power: 'strong' | 'middle' | 'light'; dots: number; scale: number };
export function judge(gpu: string, memory: number | undefined, cores: number | undefined, dpr: number, long: number, apple: boolean): Power {
  const old = /Adreno \(TM\) ([345]\d\d|6[01]\d)\b|Mali-(T\d|G3\d|G5[0-7]\b)|PowerVR/i, fast = /Adreno \(TM\) (7[3-9]\d|8\d\d)|Mali-G(7[1-9]\d|[6-9][1-9]5|925)|Immortalis|Xclipse/i;
  const power = (memory ?? 8) <= 3 || old.test(gpu) ? 'light' : apple || (fast.test(gpu) && (memory ?? 8) >= 6) ? 'strong' : (cores ?? 8) <= 4 ? 'light' : 'middle';
  const [most, wide, scale] = { strong: [2.5, 2200, 1], middle: [2, 1900, 0.9], light: [1.5, 1400, 0.8] }[power]; // wide: a tablet has more points, not a stronger chip
  return { power, dots: Math.max(1, Math.min(dpr || 1, most, wide / Math.max(1, long))), scale };
}
let mine: Power | null = null;
export function power(): Power {
  if (mine) return mine; let gpu = '';
  try { const g = document.createElement('canvas').getContext('webgl')!, x = g.getExtension('WEBGL_debug_renderer_info'); gpu = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* not told: a middle phone */ }
  return (mine = judge(gpu, (navigator as any).deviceMemory, navigator.hardwareConcurrency, devicePixelRatio, Math.max(innerWidth, innerHeight), iphone || ipad));
}
/** Start options for Unity. */
export const pixels = () => (phone ? { devicePixelRatio: power().dots } : {});

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
const SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>';

/** Measures the notch on every side of the page; an iPhone names it on both sides, but only one of them has it. */
function edges(): void {
  const i = document.createElement('i'); i.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(i); const c = getComputedStyle(i), n = (k: string) => parseFloat(c.getPropertyValue('padding-' + k)) || 0, s = turned();
  let l = n(s === 90 ? 'top' : s === -90 ? 'bottom' : 'left'), r = n(s === 90 ? 'bottom' : s === -90 ? 'top' : 'right'); i.remove();
  if (!s && iphone && l === r && l > 30) { const a = screen.orientation?.angle ?? (window as any).orientation; if (a === 90) r = 20; else if (a === 270 || a === -90) l = 20; }
  edge.l = l; edge.r = r; const b = size(), st = el.style; (window as any).__frSafe = [l / b.w, r / b.w]; // FallRushTouch.jslib: the game's buttons stay off the notch, its picture goes under it
  st.setProperty('--ph-l', l + 'px'); st.setProperty('--ph-r', r + 'px');
  st.setProperty('--ph-u', b.h / Math.max(560, Math.min(720, (1280 * b.h) / b.w)) + 'px'); // one unit of the game's own canvas (TouchDevice.Design)
}

export type Phone = { update: () => void; side: () => Promise<void>; free: () => void };

/**
 * Puts the "turn your phone" picture and the full screen button over the page.
 * `playing` = the game is on screen: then an upright page is always turned, because the thumbs need the width.
 * `dock` is where the full screen button sits while that place exists.
 * `tapped` runs on the first tap on PLAY (the lobby starts the download there).
 * `side()` makes the page wide, by the browser if it can, else by itself. Call it inside a tap.
 */
export function phoneScreen(host: HTMLElement, o: { playing: () => boolean; tapped?: () => void; dock?: () => HTMLElement | null }): Phone {
  if (!phone) return { update() {}, side: async () => {}, free() {} };
  (window as any).__frTouch = true; (window as any).__frPhone = power(); // FallRushTouch.jslib
  if (!document.querySelector('link[rel=manifest]')) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = manifest; document.head.append(l); }
  // an edge the browser keeps for itself gets the colour of what is beside it: the lobby's purple, dark in a match
  const paint = (c: string) => { if (el.dataset.ph === c) return; el.dataset.ph = c; document.querySelector('meta[name=theme-color]')?.setAttribute('content', c); el.style.background = document.body.style.background = c; };
  // never smaller than the screen (an iPhone may shrink a page after a turn), never zoomed in by two thumbs
  const meta = document.querySelector('meta[name=viewport]'), zoom = meta?.getAttribute('content') ?? ''; meta?.setAttribute('content', 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
  const turn = document.createElement('div'), key = document.createElement('button'), how = document.createElement('div');
  let later = false, awake: any = null, asked = false, hold: Side | null = null, tilted = false, since = 0, next: Side | null = null, gone = false;
  turn.className = 'ph-turn'; turn.setAttribute('role', 'dialog'); turn.setAttribute('aria-label', 'Turn your phone');
  turn.innerHTML = `<div class="ph-dev" aria-hidden="true"><i></i></div><b class="ph-big">Turn your phone</b><span class="ph-say">Fall Rush plays sideways, like a video.</span>
    <button class="ph-go" data-ph="full">${ICON}${canFull ? 'PLAY FULL SCREEN' : 'PLAY SIDEWAYS'}</button><button class="ph-later" data-ph="later">Not now</button>`;
  key.className = 'ph-full'; key.setAttribute('aria-label', 'Full screen'); key.innerHTML = ICON;
  how.className = 'ph-how'; how.hidden = true; how.setAttribute('role', 'dialog'); how.setAttribute('aria-label', 'Full screen on iPhone');
  how.innerHTML = `<b class="ph-big">Full screen on iPhone</b><ol><li>Tap Share ${SHARE} in your browser</li><li>Choose <b>Add to Home Screen</b></li><li>Open Fall Rush from there</li></ol>
    <span class="ph-say">It starts as a new guest. To keep your points, first copy your key: Profile, then Save your key.</span><button class="ph-go" data-ph="ok">OK</button>`;
  host.append(turn, how);
  const canvas = host.querySelector<HTMLCanvasElement>('#unity-canvas'), loose = canvas ? steer(canvas) : () => {};
  const update = () => {
    if (gone) return; const play = o.playing(); paint(play ? '#150a2b' : '#5522dd');
    // turned by the page only while the browser stays upright; which way: as the phone is held, else with its top to the left
    const moved = lay(host, tall() && (asked || tilted || play) ? (hold || turned() || 90) : 0); edges();
    turn.hidden = !upright() || later;
    const at = o.dock?.() ?? host; if (key.parentElement !== at) at.append(key);
    key.dataset.ph = canFull ? 'full' : upright() ? 'side' : 'how';
    key.hidden = full() || (fromHome && !upright()) || !turn.hidden || !how.hidden || (!canFull && !iphone && !upright());
    host.classList.toggle('ph-play', play);
    if (play && !awake && !document.hidden) { awake = true; (navigator as any).wakeLock?.request('screen').then((w: any) => { awake = w; w.addEventListener('release', () => { awake = null; }); }, () => {}); } // the screen stays on while you watch
    if (moved) dispatchEvent(new Event('resize')); // everything else on the page sizes itself on this
  };
  const side = async () => {
    await Promise.race([goFull(), new Promise((ok) => setTimeout(ok, 1000))]); // a browser may leave the question to turn open
    for (let i = 0; canFull && tall() && i < 12; i++) await new Promise((ok) => setTimeout(ok, 50)); // the browser may be turning
    if (gone) return; if (tall()) asked = true; update();
  };
  const click = (e: Event) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-ph]')?.dataset.ph; if (!k) return; e.stopPropagation();
    if (k === 'full' || k === 'side') { void side(); o.tapped?.(); } else if (k === 'later') later = true; else how.hidden = k !== 'how';
    update();
  };
  // the motion sensor (Android gives it freely; an iPhone only after a question, which is not asked: there PLAY turns the page)
  const tilt = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return; const s = held(e.beta, e.gamma), now = performance.now();
    if (s !== next) { next = s; since = now; return; }
    if (s === null || now - since < (s ? 900 : 1500)) return; // a phone that turns by itself has done so by now
    const was = tilted, old = hold; tilted = !!s; if (s) hold = s; if (was !== tilted || old !== hold) update();
  };
  for (const x of [turn, key, how]) x.addEventListener('click', click);
  // an iPhone may give the old size right after a turn and say nothing when it has the new one
  const late: number[] = []; let seen = ''; const look = () => { const b = size(), k = `${b.w} ${b.h} ${innerWidth} ${innerHeight}`; if (k !== seen) { seen = k; dispatchEvent(new Event('resize')); } };
  const again = () => { const b = size(); seen = `${b.w} ${b.h} ${innerWidth} ${innerHeight}`; while (late.length) clearTimeout(late.pop()); for (const ms of [120, 400, 1000]) late.push(window.setTimeout(look, ms)); };
  addEventListener('orientationchange', again); addEventListener('pageshow', again); again();
  const on = ['resize', 'orientationchange', 'fullscreenchange', 'webkitfullscreenchange'] as const; for (const n of on) { addEventListener(n, update); } visualViewport?.addEventListener('resize', look);
  addEventListener('deviceorientation', tilt); document.addEventListener('visibilitychange', update); update();
  return { update, side, free() { gone = true; loose(); while (late.length) clearTimeout(late.pop()); removeEventListener('orientationchange', again); removeEventListener('pageshow', again); for (const n of on) removeEventListener(n, update); visualViewport?.removeEventListener('resize', look); removeEventListener('deviceorientation', tilt); document.removeEventListener('visibilitychange', update); awake?.release?.(); for (const x of [turn, key, how]) x.remove(); lay(host, 0); host.style.cssText = ''; el.style.background = document.body.style.background = ''; delete el.dataset.ph; if (zoom) meta?.setAttribute('content', zoom); if (full()) leaveFull(); } };
}
