/**
 * Plays every guide lesson headlessly with the "Show me" autopilot, from several starting moments.
 *   node scripts/guide-check.ts            every lesson and the motor (Node ≥ 23.6 runs TypeScript directly)
 *   node scripts/guide-check.ts jump dive   just these
 * Fails if a lesson can't be finished, takes too long, or can be finished by standing still.
 */
import { LEVELS, type LevelId } from '../src/guide/levels.ts';
import { Run, type RunEv } from '../src/guide/run.ts';
import { Autopilot } from '../src/guide/autopilot.ts';
import { DT, M, body, step, type Ev, type Input } from '../src/guide/sim.ts';

const MAX: Partial<Record<LevelId, number>> = { move: 14, jump: 24, dive: 14 };
const STARTS = 12;
const args = process.argv.slice(2);
const ids = (args.length ? args.filter((a) => a in MAX) : Object.keys(MAX)) as LevelId[];
let bad = 0;
const say = (ok: boolean, msg: string) => {
  if (!ok) bad++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + msg);
};

for (const id of ids) {
  const times: number[] = [];
  let falls = 0, fails = 0;
  for (let k = 0; k < STARTS; k++) {
    const run = new Run(LEVELS[id]());
    run.t = k * 0.61;
    const bot = new Autopilot(run);
    const ev: RunEv[] = [];
    let n = 0;
    while (!run.done && n * DT < 100) (run.tick(bot.input(0), ev), (ev.length = 0), n++);
    if (!run.done) {
      fails++;
      console.log(`      ${id} start ${k}: stuck at ${run.b.x.toFixed(1)}, ${run.b.y.toFixed(1)}, ${run.b.z.toFixed(1)} progress ${run.progress}`);
    }
    falls += run.falls;
    times.push(n * DT);
  }
  times.sort((a, b) => a - b);
  const med = times[STARTS >> 1];
  say(fails === 0 && med <= MAX[id]!, `${id.padEnd(6)} finished ${STARTS - fails}/${STARTS} · median ${med.toFixed(1)} s · worst ${times.at(-1)!.toFixed(1)} s · falls ${falls}`);

  // standing still never finishes a lesson
  const still = new Run(LEVELS[id]());
  for (let n = 0; n < 60 / DT; n++) still.tick({ mx: 0, mz: 0, jump: false, dive: false, yaw: 0 }, []);
  say(!still.done, `${id.padEnd(6)} not finished by standing still`);
}

// the motor against the game's numbers
if (!args.length || args.includes('motor')) {
  const w = { surfs: [{ kind: 'box' as const, x: 0, z: 0, w: 200, d: 200, y: 0, h: 1 }], hazards: [], springs: [], killY: -9 };
  const go = (f: (n: number, air: number) => Partial<Input>, n: number) => {
    const b = body(), ev: Ev[] = [];
    let top = 0, air = 0, from = 0, far = 0;
    for (let i = 0; i < n; i++) {
      const was = b.on, z = b.z;
      step(w, b, { mx: 0, mz: 0, jump: false, dive: false, yaw: 0, ...f(i, air) }, i * DT, ev);
      top = Math.max(top, b.y);
      air = b.on < 0 ? air + 1 : 0;
      if (was >= 0 && b.on < 0) from = z;
      if (was < 0 && b.on >= 0) far = from - b.z;
    }
    return { b, top, far };
  };
  const run = go(() => ({ mz: -1 }), 60);
  say(Math.abs(-run.b.vz - M.speed) < 0.01, `run speed ${(-run.b.vz).toFixed(2)} m/s (game 5)`);
  const j = go((i) => ({ mz: -1, jump: i === 40 }), 120);
  say(Math.abs(j.top - 1.2) < 0.04, `jump height ${j.top.toFixed(2)} m (game 1.2), carries ${j.far.toFixed(2)} m`);
  const leap = go((i, air) => ({ mz: -1, jump: i === 40, dive: air === 24 }), 160);
  say(j.far + 0.75 < 4.1 && leap.far > 4.9, `wide gap 4.1 m: a jump carries ${j.far.toFixed(2)} m, jump + dive ${leap.far.toFixed(2)} m`);
}

console.log(bad ? `\n${bad} check(s) failed` : '\nall guide checks passed');
process.exit(bad ? 1 : 0);
