// The page turned by itself (docs/29): with rotation lock on, and in the browsers inside X and Telegram, a phone held sideways
// keeps an upright page. Then the game's box is laid on its side with CSS, and everything that reads a finger's place asks here.

/** 0 = the browser's own way up; 90 = the top of the phone points left; -90 = it points right. */
export type Side = 0 | 90 | -90;
let side: Side = 0;
export const turned = () => side;
const app = /iPhone|iPod/.test(navigator.userAgent) && (navigator as any).standalone === true;
/** The browser's page. Opened from the Home Screen, an iPhone takes its status bar off the page's size although the page runs under it
 *  (59 points, a dark strip at the bottom): there the phone's own size counts, which it always gives for an upright phone. */
export function page(iw = innerWidth, ih = innerHeight, home = app, sw = screen.width, sh = screen.height): { w: number; h: number } {
  if (!home) return { w: iw, h: ih }; const a = Math.min(sw, sh), b = Math.max(sw, sh); return ih > iw ? { w: a, h: b } : { w: b, h: a };
}
export const upright = () => innerHeight > innerWidth;
/** The size of the box the page is laid out in, as the player sees it. */
export const size = () => { const p = page(); return side ? { w: p.h, h: p.w } : p; };

/** A place on the browser's page → the same place in the turned box. */
export const place = (x: number, y: number, s: Side = side, w = page().w, h = page().h): [number, number] => (s === 90 ? [y, w - x] : s === -90 ? [h - y, x] : [x, y]);
/** Where in `el` the pointer is, 0 to 1. In a turned page `el` has to fill the box, as the 3D canvases do. */
export function inside(e: { clientX: number; clientY: number }, el: HTMLElement): [number, number] {
  if (side) { const [x, y] = place(e.clientX, e.clientY), b = size(); return [x / b.w, y / b.h]; }
  const b = el.getBoundingClientRect(); return [(e.clientX - b.left) / (b.width || 1), (e.clientY - b.top) / (b.height || 1)];
}

/** How the phone is held, from its motion sensor: 90 or -90 on its side, 0 upright, null in between or flat on a table. */
export function held(beta: number, gamma: number): Side | null {
  const r = Math.PI / 180, x = -Math.cos(beta * r) * Math.sin(gamma * r), y = Math.sin(beta * r); // the sky, seen from the phone
  if (Math.abs(x) > 0.6 && Math.abs(y) < 0.45) return x > 0 ? 90 : -90;
  return y > 0.6 && Math.abs(x) < 0.45 ? 0 : null;
}

/** Lays `host` on its side, or puts it back. True when something changed. */
export function lay(host: HTMLElement, s: Side): boolean {
  const p = page(), css = s ? { left: '0', top: '0', right: 'auto', bottom: 'auto', width: p.h + 'px', height: p.w + 'px', transformOrigin: '0 0', transform: s === 90 ? `translate(${p.w}px,0) rotate(90deg)` : `translate(0,${p.h}px) rotate(-90deg)` }
    : app ? { left: '0', top: '0', right: 'auto', bottom: 'auto', width: p.w + 'px', height: p.h + 'px', transformOrigin: '', transform: '' }
    : { left: '', top: '', right: '', bottom: '', width: '', height: '', transformOrigin: '', transform: '' };
  const now0 = () => [host.style.transform, host.style.width, host.style.height].join(), was = now0(); Object.assign(host.style, css); const now = side !== s || was !== now0(); side = s; return now;
}

/**
 * Unity reads fingers from the browser's page and knows nothing of the turn: it gets every touch again with the turned place,
 * and the box it asks for is the turned one. Returns how to stop.
 */
export function steer(canvas: HTMLCanvasElement): () => void {
  const real = canvas.getBoundingClientRect, mine = new WeakSet<Event>();
  canvas.getBoundingClientRect = () => { if (!side) return real.call(canvas); const b = size(); return new DOMRect(0, 0, b.w, b.h); };
  const again = (e: TouchEvent) => {
    if (!side || e.target !== canvas || mine.has(e)) return;
    e.stopImmediatePropagation();
    const list = (l: TouchList) => Array.from(l, (t) => { const [x, y] = place(t.clientX, t.clientY); return { identifier: t.identifier, target: t.target, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, force: t.force }; });
    const f = Object.assign(new Event(e.type, { bubbles: true, cancelable: true }), { touches: list(e.touches), changedTouches: list(e.changedTouches), targetTouches: list(e.targetTouches), ctrlKey: false, shiftKey: false, altKey: false, metaKey: false });
    mine.add(f); canvas.dispatchEvent(f); if (f.defaultPrevented && e.cancelable) e.preventDefault();
  };
  const hush = (e: Event) => { if (side && e.target === canvas) e.stopImmediatePropagation(); }; // the mouse a browser makes up after a tap would land in the wrong place
  const T = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const, M = ['mousedown', 'mousemove', 'mouseup'];
  for (const k of T) addEventListener(k, again, { capture: true, passive: false }); for (const k of M) addEventListener(k, hush, true);
  return () => { for (const k of T) removeEventListener(k, again, true); for (const k of M) removeEventListener(k, hush, true); };
}
