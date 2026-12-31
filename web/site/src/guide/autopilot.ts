/**
 * "Show me": plays a lesson with the same inputs a player has. It looks ahead by running the real physics on a copy of the
 * body, so it waits for gaps instead of cheating. scripts/guide-check.ts uses it to prove every lesson can be finished.
 */
import { DT, step, type Body, type Ev, type Input } from './sim.ts';
import type { LevelId } from './levels.ts';
import type { Run } from './run.ts';

interface Wp {
  x: number; z: number;
  /** Press this when reaching the point. 'leap' = jump, then dive on the way down. */
  act?: 'jump' | 'dive' | 'leap';
  /** Stop here until the way to the next stop is clear. */
  stop?: boolean;
  r?: number;
}

const s = (x: number, z: number, act?: Wp['act']): Wp => ({ x, z, act, stop: true });
const w = (x: number, z: number, act?: Wp['act'], r?: number): Wp => ({ x, z, act, r });

const PATHS: Partial<Record<LevelId, Wp[]>> = {
  move: [w(2.8, -3), w(2.8, -5.6), w(-2.8, -8.1), w(-2.8, -10.6), w(2.8, -13), w(0, -17.4)],
  jump: [w(0, -2.8, 'jump'), w(0, -5.4), w(0, -7.3, 'jump'), w(0, -10.6), w(0, -12.3, 'jump'), s(0, -16.4), w(0, -17.5, 'jump'), w(0, -21), w(0, -22.6, 'jump'), w(0, -25.4), w(0, -30.4)],
  dive: [w(0, -1, 'dive'), s(0, -5), w(0, -9.8, 'leap'), w(0, -17.3)],
};
interface Follow { i: number; leap: boolean }

export class Autopilot {
  private f: Follow = { i: 0, leap: false };
  private path: Wp[];
  private n = 0;

  private run: Run;

  constructor(run: Run) {
    this.run = run;
    this.path = PATHS[run.level.id] ?? [];
  }

  input(yaw: number): Input {
    const r = this.run;
    this.n++;
    if (r.wait > 0) {
      this.f = { i: -1, leap: false };
      return { mx: 0, mz: 0, jump: false, dive: false, yaw };
    }
    if (this.f.i < 0) this.f.i = this.nearest();
    return { ...this.follow(), yaw };
  }

  /** After a respawn: carry on from the stop we were put back on. */
  private nearest() {
    let best = 0, d = Infinity;
    this.path.forEach((p, i) => {
      const q = Math.hypot(p.x - this.run.b.x, p.z - this.run.b.z);
      if (q < d - 0.2) (d = q), (best = i);
    });
    return best;
  }

  private steer(b: Body, f: Follow): Input {
    const p = this.path[Math.min(f.i, this.path.length - 1)];
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz);
    const out: Input = { mx: 0, mz: 0, jump: false, dive: false, yaw: 0 };
    if (f.leap && b.on < 0 && b.vy < -0.4) (out.dive = true), (f.leap = false);
    if (d > 0.1) {
      const k = p.stop ? Math.min(1, d / 0.45) : 1;
      out.mx = (dx / d) * k;
      out.mz = (dz / d) * k;
    }
    if (f.i < this.path.length && !p.stop && d < (p.r ?? 0.32) && (b.on >= 0 || !p.act)) {
      if (p.act === 'jump' || p.act === 'leap') out.jump = true;
      if (p.act === 'leap') f.leap = true;
      if (p.act === 'dive') out.dive = true;
      f.i++;
    }
    return out;
  }

  private follow(): Input {
    const b = this.run.b, p = this.path[this.f.i];
    if (p?.stop && b.on >= 0 && Math.hypot(p.x - b.x, p.z - b.z) < 0.3 && this.n % 5 === 0 && this.f.i < this.path.length - 1 && this.clear()) this.f.i++;
    return this.steer(b, this.f);
  }

  /** Runs the physics ahead to the next stop. */
  private clear() {
    const b = { ...this.run.b }, f: Follow = { i: this.f.i + 1, leap: false };
    let t = this.run.t;
    const ev: Ev[] = [];
    for (let k = 0; k < 7 / DT; k++) {
      t += DT;
      step(this.run.level.world, b, this.steer(b, f), t, ev);
      if (ev.includes('hit') || ev.includes('fall')) return false;
      const p = this.path[Math.min(f.i, this.path.length - 1)];
      if ((p.stop || f.i >= this.path.length) && b.on >= 0 && Math.hypot(p.x - b.x, p.z - b.z) < 0.3) {
        // and it is a fair place to stand for a moment
        for (let q = 0; q < 24; q++) {
          t += DT;
          step(this.run.level.world, b, this.steer(b, f), t, ev);
        }
        return !ev.includes('hit') && !ev.includes('fall');
      }
    }
    return false;
  }
}
