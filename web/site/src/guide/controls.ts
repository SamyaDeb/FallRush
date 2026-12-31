/**
 * The guide's input: the game's keys, its cursor toggle (tap Cmd on a Mac, Ctrl elsewhere; a click on the scene also hides
 * the cursor, Esc frees it), and thumbs on a phone. One mutable object read by the scene every frame.
 */
const nav = typeof navigator === 'undefined' ? null : (navigator as Navigator & { userAgentData?: { platform?: string } });
export const IS_MAC = !!nav && /mac/i.test(nav.userAgentData?.platform || nav.platform || nav.userAgent);
export const IS_TOUCH = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
/** What the toggle key is called on this computer. */
export const CURSOR_KEY = IS_MAC ? 'Cmd ⌘' : 'Ctrl';

export type Key = 'w' | 'a' | 's' | 'd' | 'space' | 'shift' | 'cursor';
const CODES: Record<string, Key> = {
  KeyW: 'w', ArrowUp: 'w', KeyA: 'a', ArrowLeft: 'a', KeyS: 's', ArrowDown: 's', KeyD: 'd', ArrowRight: 'd',
  Space: 'space', ShiftLeft: 'shift', ShiftRight: 'shift',
  ...(IS_MAC ? { MetaLeft: 'cursor' as Key, MetaRight: 'cursor' as Key } : { ControlLeft: 'cursor' as Key, ControlRight: 'cursor' as Key }),
};

/** Radians per pixel (the game's default mouse speed). */
const SENS = 0.12 * (Math.PI / 180);

export class Controls {
  down = new Set<Key>();
  stick = { x: 0, y: 0 };
  lookX = 0;
  lookY = 0;
  /** performance.now() of the last camera input. */
  lookedAt = -1e9;
  jump = false;
  dive = false;
  hidden = false;
  /** −1 / 1 while an invisible but unlocked pointer is stuck at the left / right edge of the window. */
  edge = 0;
  /** Off while a dialog is open or the step has nothing to play. */
  enabled = true;
  onKeys: () => void = () => {};
  onHidden: (hidden: boolean) => void = () => {};
  /** Any movement by the player (stops "Show me"). */
  onTakeOver: () => void = () => {};
  private host: HTMLElement;
  private tap = 0;
  private wasLocked = false;

  constructor(host: HTMLElement) {
    this.host = host;
  }

  setHost(host: HTMLElement) {
    this.host = host;
  }

  private set(k: Key, on: boolean) {
    if (this.down.has(k) === on) return;
    if (on) this.down.add(k);
    else this.down.delete(k);
    this.onKeys();
  }

  release() {
    this.down.clear();
    this.stick.x = this.stick.y = 0;
    this.jump = this.dive = false;
    this.onKeys();
  }

  hide(on: boolean) {
    if (this.hidden !== on) {
      this.hidden = on;
      document.documentElement.classList.toggle('g-hide-cursor', on);
      this.onHidden(on);
    }
    this.edge = 0;
    if (on) this.lock();
    else if (document.pointerLockElement === this.host) document.exitPointerLock();
  }

  /** The browser may refuse until the next click or key; the cursor stays invisible and the camera still turns meanwhile. */
  private lock() {
    if (!this.host.requestPointerLock || document.pointerLockElement === this.host) return;
    try {
      const r = this.host.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch?.(() => undefined);
    } catch {
      /* not available: see above */
    }
  }

  look(dx: number, dy: number, k = 1) {
    this.lookX += dx * SENS * k;
    this.lookY += dy * SENS * k;
    if (dx || dy) this.lookedAt = performance.now();
  }

  attach() {
    const typing = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.('input, textarea, select, dialog');
    const keydown = (e: KeyboardEvent) => {
      const k = CODES[e.code];
      if (k === 'cursor') {
        if (!e.repeat) this.tap = performance.now();
        if (this.enabled) this.set('cursor', true);
        return;
      }
      this.tap = 0; // Cmd+C and friends are not a tap
      if (!this.enabled || typing(e) || !k || e.metaKey || e.ctrlKey || e.altKey) return;
      // a button reached with Tab keeps its own Space
      if (k === 'space' && (document.activeElement as HTMLElement | null)?.matches?.('button:focus-visible, a:focus-visible')) return;
      // Space on a button reached with Tab presses that button
      if (k === 'space' && (e.target as HTMLElement | null)?.closest?.('button, a')) return;
      if (k !== 'shift') e.preventDefault();
      if (e.repeat) return;
      this.set(k, true);
      this.onTakeOver();
      if (k === 'space') this.jump = true;
      if (k === 'shift') this.dive = true;
      if (this.hidden) this.lock();
    };
    const keyup = (e: KeyboardEvent) => {
      const k = CODES[e.code];
      if (k) this.set(k, false);
      // macOS sends no keyup for keys released while Cmd is down
      if (k === 'cursor' && IS_MAC) this.release();
      if (k === 'cursor' && this.tap && performance.now() - this.tap < 600 && this.enabled) this.hide(!this.hidden);
      if (k === 'cursor') this.tap = 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !this.enabled) return;
      if (this.hidden || (e.buttons & 1 && e.target instanceof HTMLCanvasElement) || e.buttons & 2) this.look(e.movementX, e.movementY);
      const free = this.hidden && document.pointerLockElement !== this.host;
      this.edge = !free ? 0 : e.clientX <= 2 ? -1 : e.clientX >= window.innerWidth - 3 ? 1 : 0;
    };
    let downAt: { x: number; y: number } | null = null;
    const pdown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !this.enabled || !this.host.contains(e.target as Node)) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (e.button !== 0) return;
      if (this.hidden) {
        this.dive = true;
        this.onTakeOver();
        this.lock();
      } else downAt = { x: e.clientX, y: e.clientY };
    };
    const pup = (e: PointerEvent) => {
      // a click (not a drag) on the scene hides the cursor, like in the game
      if (downAt && this.enabled && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 6) this.hide(true);
      downAt = null;
    };
    const lockchange = () => {
      const locked = document.pointerLockElement === this.host;
      if (this.wasLocked && !locked && this.hidden) this.hide(false); // Esc
      this.wasLocked = locked;
    };
    const blur = () => this.release();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && this.hidden && this.hide(false);
    window.addEventListener('keydown', keydown);
    window.addEventListener('keydown', esc);
    window.addEventListener('keyup', keyup);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', pdown);
    window.addEventListener('pointerup', pup);
    window.addEventListener('blur', blur);
    document.addEventListener('pointerlockchange', lockchange);
    return () => {
      this.hide(false);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keydown', esc);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', pdown);
      window.removeEventListener('pointerup', pup);
      window.removeEventListener('blur', blur);
      document.removeEventListener('pointerlockchange', lockchange);
    };
  }

  /** Movement in the world for a camera yaw. */
  move(yaw: number) {
    const d = this.down;
    let r = (d.has('d') ? 1 : 0) - (d.has('a') ? 1 : 0) + this.stick.x;
    let f = (d.has('w') ? 1 : 0) - (d.has('s') ? 1 : 0) + this.stick.y;
    const l = Math.hypot(r, f);
    if (l > 1) (r /= l), (f /= l);
    const s = Math.sin(yaw), c = Math.cos(yaw);
    return { mx: r * c - f * s, mz: -r * s - f * c };
  }
}
