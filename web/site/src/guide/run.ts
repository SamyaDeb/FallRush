/** One attempt at a lesson: the body, goals and checkpoints. View-independent. */
import { DT, body, knock, step, type Body, type Ev, type Hazard, type Input } from './sim.ts';
import type { Level } from './levels.ts';

export type RunEv = Ev | 'goal' | 'done' | 'flag' | 'respawn' | 'lookstar' | 'cheer' | 'oops' | 'boom' | 'rush' | 'flip';

/** The four Chaos Drops, tried out on the hub floor. Same order and warnings as rush-core/drops.rs, on a smaller stage. */
export type DropKind = 'lids' | 'bumpers' | 'wind' | 'sweeper';
/** Seconds of warning before a drop does anything. */
export const TELE = 0.77;
export const DROP_SECS: Record<DropKind, number> = { lids: 4, bumpers: 5.2, wind: TELE + 2, sweeper: TELE + 4.4 };
export const LID_R = 0.92;
/** Two flips, the second 1.5 s after the first; each lid is yellow for 1 s, then open for 1 s. */
export const LID_SETS: [number, number][][] = [
  [[0, 1.6], [-2.1, 0.2], [2.1, 0.2], [0, -1.5]],
  [[-1.9, 2.6], [1.9, 2.6], [0, 0], [-3.7, -1.4], [3.2, -2]],
];
export const lidPhase = (set: number, age: number): 'off' | 'lit' | 'open' => {
  const a = age - set * 1.5;
  return a < 0 || a > 2 ? 'off' : a < 1 ? 'lit' : 'open';
};
export const BUMPER_SPOTS: [number, number][] = [[-1.6, 2.5], [1.9, 1], [-0.7, -1.2]];

export class Run {
  b: Body;
  t = 0;
  progress: number[];
  zones: boolean[];
  looked: boolean[];
  done = false;
  falls = 0;
  /** Seconds left of the respawn wait (0 = playing). */
  wait = 0;
  /** Seconds since the player's first move, until the lesson is done. */
  clock = 0;
  private moved = false;
  /** Chaos drops on now: when each one was bought (run time). */
  drops = new Map<DropKind, number>();
  /** Fell through a lid (the view lets the Rushling sink). */
  sunk = false;
  private fxHazards: Hazard[] = [];
  private at: { x: number; y: number; z: number; yaw: number };
  /** Things the page did (cursor goals), handled with the next frame. */
  pending: RunEv[] = [];
  /** Set when the camera should jump behind the player. */
  snapYaw: number | null;

  readonly level: Level;

  constructor(level: Level) {
    this.level = level;
    const s = level.spawn;
    this.at = { ...s };
    this.b = body(s.x, s.y, s.z, s.yaw);
    if (s.faceCam) this.b.face = s.yaw;
    this.progress = level.goals.map(() => 0);
    this.zones = level.zones.map(() => false);
    this.looked = (level.look ?? []).map(() => false);
    this.snapYaw = s.yaw;
  }

  bump(goal: number, ev: RunEv[], by = 1) {
    const g = this.level.goals[goal];
    if (!g || this.done) return;
    const was = this.progress[goal];
    this.progress[goal] = Math.max(0, Math.min(g.need, was + by));
    if (this.progress[goal] >= g.need && was < g.need) ev.push('goal');
    if (this.level.goals.every((q, i) => this.progress[i] >= q.need)) {
      this.done = true;
      ev.push('done');
    }
  }
  bumpBy(by: string, ev: RunEv[]) {
    this.level.goals.forEach((g, i) => g.by === by && this.bump(i, ev));
  }

  /** Buys a chaos drop. False while the same one is still going. */
  drop(kind: DropKind) {
    if (this.drops.has(kind)) return false;
    // it happens around the middle: bring a player who wandered off back there
    if (this.wait <= 0 && Math.hypot(this.b.x, this.b.z) > 2.4) this.place(this.pending);
    this.drops.set(kind, this.t);
    return true;
  }

  private runDrops(ev: RunEv[]) {
    const b = this.b, W = this.level.world, before = (at: number, s: number) => this.t - at >= s && this.t - at - DT < s;
    const add = (h: Hazard) => (this.fxHazards.push(h), W.hazards.push(h));
    const remove = (test: (h: Hazard) => boolean) => {
      this.fxHazards = this.fxHazards.filter((h) => !test(h) || (W.hazards.splice(W.hazards.indexOf(h), 1), false));
    };
    for (const [kind, at] of this.drops) {
      const age = this.t - at;
      if (kind === 'wind') {
        if (before(at, TELE)) ev.push('rush');
        if (age > TELE && age < TELE + 2 && this.wait <= 0) b.x += 2.7 * DT;
      } else if (kind === 'bumpers') {
        if (before(at, TELE)) {
          BUMPER_SPOTS.forEach(([x, z]) => add({ kind: 'bumper', x, y: 0, z, r: 0.62 }));
          ev.push('boom');
          // the landing pushes everyone near it outward
          const near = BUMPER_SPOTS.map(([x, z]) => ({ x: b.x - x, z: b.z - z })).sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z))[0];
          if (this.wait <= 0 && b.immune <= 0 && b.y < 1 && Math.hypot(near.x, near.z) < 2.3) (knock(b, near.x, near.z, 6.5, 4, 0.5), ev.push('hit'));
        }
      } else if (kind === 'sweeper') {
        if (before(at, TELE)) add({ kind: 'bar', x: 0, y: 0, z: 0, arm: 3.5, speed: 1.3, phase: -1.3 * this.t });
        if (before(at, TELE + 1.2)) {
          const h = this.fxHazards.find((q) => q.kind === 'bar');
          if (h?.kind === 'bar') (h.phase += (h.speed - 1.95) * this.t), (h.speed = 1.95);
          ev.push('rush');
        }
      } else {
        for (const k of [0, 1]) {
          if (before(at, k * 1.5 + 1)) ev.push('flip');
          if (lidPhase(k, age) !== 'open' || b.on < 0 || this.wait > 0) continue;
          if (LID_SETS[k].some(([x, z]) => Math.hypot(b.x - x, b.z - z) < LID_R - 0.12)) {
            this.sunk = true;
            this.falls++;
            this.wait = 1;
            ev.push('fall');
          }
        }
      }
      if (age > DROP_SECS[kind]) {
        this.drops.delete(kind);
        if (kind === 'bumpers') remove((h) => h.kind === 'bumper');
        if (kind === 'sweeper') remove((h) => h.kind === 'bar');
      }
    }
  }
  /** The hub's sweeper while it is down (view). */
  get bar() {
    return this.fxHazards.find((h) => h.kind === 'bar');
  }

  tick(inp: Input, ev: RunEv[]) {
    this.t += DT;
    if (inp.mx || inp.mz || inp.jump || inp.dive) this.moved = true;
    if (this.moved && !this.done) this.clock += DT;
    if (this.drops.size) this.runDrops(ev);
    if (this.wait > 0) {
      this.wait -= DT;
      if (this.wait <= 0) this.place(ev);
      return;
    }
    const L = this.level, b = this.b;
    const own: Ev[] = [];
    step(L.world, b, inp, this.t, own);
    ev.push(...own);

    if (own.includes('dive')) this.bumpBy('dive', ev);

    // rings, flags, the finish
    L.zones.forEach((z, i) => {
      if (this.zones[i] || b.on < 0 || Math.abs(b.y - z.y) > 0.6 || Math.hypot(b.x - z.x, b.z - z.z) > z.r) return;
      this.zones[i] = true;
      if (z.kind === 'flag') {
        this.at = { x: z.x, y: z.y, z: z.z, yaw: 0 };
        ev.push('flag');
      }
      this.bump(z.goal, ev);
    });

    if (own.includes('fall')) {
      this.falls++;
      this.wait = 1;
    }
  }

  /** Back to the last checkpoint. */
  private place(ev: RunEv[]) {
    this.wait = 0;
    this.sunk = false;
    this.b = body(this.at.x, this.at.y, this.at.z, this.at.yaw);
    this.b.immune = 1;
    this.snapYaw = this.at.yaw;
    ev.push('respawn');
  }
}
