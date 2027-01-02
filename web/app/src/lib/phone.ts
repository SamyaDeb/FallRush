// Phones and tablets: turn the phone, go full screen, play with thumbs (docs/29). Like a video: the page suggests turning,
// one tap fills the screen. Android and iPad do that from a page; an iPhone only from its Home Screen, so there the page
// says how. Nothing here runs on a computer.
import './phone.css';
import manifest from './manifest.json?url&no-inline';

const ua = navigator.userAgent;
export const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // an iPad says it is a Mac
export const iphone = /iPhone|iPod/.test(ua);
export const phone = iphone || ipad || /Android/i.test(ua);

type Root = HTMLElement & { webkitRequestFullscreen?: () => void };
type Doc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
const el = document.documentElement as Root, doc = document as Doc;

/** Can this browser fill the screen from a page? (not on an iPhone) */
export const canFull = phone && !iphone && !!(el.requestFullscreen || el.webkitRequestFullscreen);
/** Opened from the Home Screen: there are no browser bars. */
export const fromHome = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as any).standalone === true;
const full = () => !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
export const upright = () => innerHeight > innerWidth;

/** Fills the screen and turns it. Call it inside a tap: browsers allow it only there. */
export async function goFull(): Promise<void> {
  if (!canFull) return;
  try {
    if (!full()) { if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' }); else el.webkitRequestFullscreen!(); }
    await (screen.orientation as any)?.lock?.('landscape'); // Android turns by itself; iPad refuses, the picture with the turning phone stays
  } catch { /* the browser said no: the game still plays with its bars */ }
}
const leaveFull = () => { try { if (doc.exitFullscreen) void doc.exitFullscreen().catch(() => {}); else doc.webkitExitFullscreen?.(); } catch { /* none */ } };

/** Start options for Unity: a phone's screen has 3 pixels per point, which costs the frame rate and shows little. */
export const pixels = () => (phone ? { devicePixelRatio: Math.min(devicePixelRatio || 1, 1.75) } : {});

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
const SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>';

/**
 * Puts the "turn your phone" picture and the full screen button over the page.
 * `playing` = the game is on screen: then the picture stays until the phone is turned, because the thumbs need the width.
 * `dock` is where the full screen button sits while that place exists.
 * `tapped` runs on the first tap on the button (the lobby starts the download there).
 */
export function phoneScreen(host: HTMLElement, o: { playing: () => boolean; tapped?: () => void; dock?: () => HTMLElement | null }): { update: () => void; free: () => void } {
  if (!phone) return { update() {}, free() {} };
  (window as any).__frTouch = true; // FallRushTouch.jslib
  if (!document.querySelector('link[rel=manifest]')) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = manifest; document.head.append(l); }
  const turn = document.createElement('div'), key = document.createElement('button'), how = document.createElement('div');
  let later = false, awake: any = null;
  turn.className = 'ph-turn'; turn.setAttribute('role', 'dialog'); turn.setAttribute('aria-label', 'Turn your phone');
  turn.innerHTML = `<div class="ph-dev" aria-hidden="true"><i></i></div><b class="ph-big">Turn your phone</b><span class="ph-say">Fall Rush plays sideways, like a video.</span>
    ${canFull ? `<button class="ph-go" data-ph="full">${ICON}PLAY FULL SCREEN</button>` : ''}<button class="ph-later" data-ph="later">Not now</button>`;
  key.className = 'ph-full'; key.dataset.ph = canFull ? 'full' : 'how'; key.setAttribute('aria-label', 'Full screen'); key.innerHTML = ICON;
  how.className = 'ph-how'; how.hidden = true; how.setAttribute('role', 'dialog'); how.setAttribute('aria-label', 'Full screen on iPhone');
  how.innerHTML = `<b class="ph-big">Full screen on iPhone</b><ol><li>Tap Share ${SHARE} in your browser</li><li>Choose <b>Add to Home Screen</b></li><li>Open Fall Rush from there</li></ol>
    <span class="ph-say">It starts as a new guest. To keep your points, first copy your key: Profile, then Save your key.</span><button class="ph-go" data-ph="ok">OK</button>`;
  host.append(turn, how);
  const update = () => {
    const play = o.playing();
    turn.hidden = !upright() || (later && !play);
    (turn.querySelector('.ph-later') as HTMLElement).hidden = play;
    const at = o.dock?.() ?? host; if (key.parentElement !== at) at.append(key);
    key.hidden = fromHome || full() || !turn.hidden || !how.hidden;
    host.classList.toggle('ph-play', play);
    if (play && !awake && !document.hidden) { awake = true; (navigator as any).wakeLock?.request('screen').then((w: any) => { awake = w; w.addEventListener('release', () => { awake = null; }); }, () => {}); } // the screen stays on while you watch
  };
  const click = (e: Event) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-ph]')?.dataset.ph; if (!k) return; e.stopPropagation();
    if (k === 'full') { void goFull().then(update); o.tapped?.(); } else if (k === 'later') later = true; else how.hidden = k !== 'how';
    update();
  };
  for (const x of [turn, key, how]) x.addEventListener('click', click);
  const on = ['resize', 'orientationchange', 'fullscreenchange', 'webkitfullscreenchange'] as const; for (const n of on) { addEventListener(n, update); }
  document.addEventListener('visibilitychange', update); update();
  return { update, free() { for (const n of on) removeEventListener(n, update); document.removeEventListener('visibilitychange', update); awake?.release?.(); for (const x of [turn, key, how]) x.remove(); if (full()) leaveFull(); } };
}
