// Tilt to look (docs/29): turning the phone in your hands turns the camera, on top of the drag with the right thumb. Off until the
// player switches it on. An iPhone asks for its motion sensor, and only inside a tap; so the page asks, and the game only reads.
import { turned } from './turn';

const KEY = 'fr.phone.tilt', D = Math.PI / 180;
type M = number[]; // 3 x 3, rows; the phone's axes in the world
/** The W3C angles (Z, X, Y) as a matrix: no jumps where the angles themselves flip over. */
const matrix = (a: number, b: number, g: number): M => {
  const ca = Math.cos(a * D), sa = Math.sin(a * D), cb = Math.cos(b * D), sb = Math.sin(b * D), cg = Math.cos(g * D), sg = Math.sin(g * D);
  return [ca * cg - sa * sb * sg, -cb * sa, cg * sa * sb + ca * sg, cg * sa + ca * sb * sg, ca * cb, sa * sg - ca * cg * sb, -cb * sg, sb, cb * cg];
};
/** How far the phone turned between two readings, in degrees as the player sees it: [to the right, upwards]. `angle`: 90 = its top points left. */
export function turnedBy(p: [number, number, number], q: [number, number, number], angle: number): [number, number] {
  const A = matrix(...p), B = matrix(...q), r = (i: number, j: number) => A[i] * B[j] + A[3 + i] * B[3 + j] + A[6 + i] * B[6 + j];
  const x = (r(2, 1) - r(1, 2)) / 2 / D, y = (r(0, 2) - r(2, 0)) / 2 / D, s = Math.sin(angle * D), c = Math.cos(angle * D); // around the phone's own short and long side
  return [-(x * s + y * c), x * c - y * s];
}

type Ask = { requestPermission?: () => Promise<string> };
const sensor = () => (window as any).DeviceOrientationEvent as Ask | undefined;
let on = false, x = 0, y = 0, last: [number, number, number] | null = null, at = 0, heard = false, allowed = false, tell: (() => void)[] = [];
export const tilting = () => on;
/** The turn since the last call, in degrees. */
export const takeTilt = (): [number, number] => { const r: [number, number] = [x, y]; x = y = 0; return r; };
const say = () => { for (const f of tell) f(); };
export const onTilt = (f: () => void) => { tell.push(f); return () => { tell = tell.filter((g) => g !== f); }; };

const read = (e: DeviceOrientationEvent) => {
  if (e.alpha == null || e.beta == null || e.gamma == null) return; heard = true;
  const now: [number, number, number] = [e.alpha, e.beta, e.gamma], t = performance.now(), dt = t - at, was = last; last = now; at = t;
  if (!was || dt > 300 || dt <= 0) return;
  const a = turned() || (screen.orientation?.angle ?? (window as any).orientation ?? 0), [dx, dy] = turnedBy(was, now, a), v = Math.hypot(dx, dy) / (dt / 1000);
  if (Math.hypot(dx, dy) > 30) return; // the sensor found north again
  const k = Math.max(0, Math.min(1, (v - 1) / 3)); // a hand is never quite still
  x = Math.max(-60, Math.min(60, x + dx * k)); y = Math.max(-60, Math.min(60, y + dy * k));
};
const listen = () => { allowed = true; heard = false; last = null; removeEventListener('deviceorientation', read); addEventListener('deviceorientation', read); setTimeout(() => { if (on && !heard) { stop(); say(); } }, 2500); }; // no sensor here
const stop = () => { on = false; x = y = 0; removeEventListener('deviceorientation', read); };
const save = () => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* none */ } };

/** An iPhone asks the player here. Outside a tap it refuses; then the next tap anywhere asks. */
async function ask(again = true): Promise<void> {
  const q = sensor()?.requestPermission; if (!sensor()) { stop(); return say(); }
  if (!q || allowed) return listen();
  try { const r = await q.call(sensor()); if (!on) return; if (r === 'granted') listen(); else { stop(); save(); } }
  catch { if (again && on) addEventListener('touchend', () => { if (on) void ask(false); }, { once: true, capture: true }); else stop(); }
  say();
}
export function setTilt(v: boolean): void { if (v === on) return; if (v) { on = true; void ask(); } else stop(); save(); say(); }
/** Call it in the tap on START: what the player chose last time starts again. */
export function wakeTilt(): void { let was = false; try { was = localStorage.getItem(KEY) === '1'; } catch { /* none */ } if (was && !on) { on = true; void ask(); } }

// FallRushTouch.jslib reads these
(window as any).__frTilt = { on: () => on, set: setTilt, take: (axis: number) => { if (axis) { const r = y; y = 0; return r; } const r = x; x = 0; return r; } };
