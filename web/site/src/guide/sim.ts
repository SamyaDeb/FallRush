/**
 * The guide's training physics: a small, deterministic 60 Hz port of the game's motor (packages/shared/config/movement_v4.json,
 * KinematicMotor.cs) on simple shapes. Same run speed, jump height, coyote time, jump buffer, dive and belly slide as the
 * real game, so what a first-timer learns here carries over. No three.js and no DOM: scripts/guide-check.ts plays every
 * lesson headlessly with the same autopilot the "Show me" button uses.
 *
 * Forward is −Z. Camera yaw 0 looks along −Z; forward = (−sin yaw, −cos yaw), right = (cos yaw, −sin yaw).
 */
export const DT = 1 / 60;

/** movement_v4.json, in metres and seconds. */
export const M = {
  radius: 0.31, height: 1, speed: 5, accel: 28, decel: 30, airAccel: 28 * 0.3,
  gravity: 20, fallMul: 1.35, jump: Math.sqrt(2 * 20 * 1.2), coyote: 0.1, buffer: 0.12,
  diveH: 7, diveV: 2.5, diveCooldown: 1, slide: 0.45, slideDecel: 12, cancel: 0.15,
  step: 0.25, snap: 0.25, respawn: 1,
};

export type V3 = [number, number, number];

/** A walkable shape. `y` is the top. */
export interface Surf {
  kind: 'box' | 'disc';
  x: number; z: number; y: number; h: number;
  w?: number; d?: number; r?: number;
  /** View only: rim and top colours; `skin` picks a special look. */
  rim?: string; top?: string; skin?: 'finish' | 'none';
}

export type Hazard =
  | { kind: 'bar'; x: number; z: number; y: number; arm: number; speed: number; phase: number }
  | { kind: 'bumper'; x: number; y: number; z: number; r: number };

export interface Spring { x: number; y: number; z: number; r: number; v: V3 }

export interface World {
  surfs: Surf[];
  hazards: Hazard[];
  springs: Spring[];
  killY: number;
}

export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** Facing (radians, 0 = +Z like the Rushling mesh). */
  face: number;
  on: number; // surface index, −1 in the air
  coyote: number; buffer: number;
  diving: boolean; diveCd: number; slide: number; sinceSlide: number;
  stun: number; immune: number;
}

export interface Input { mx: number; mz: number; jump: boolean; dive: boolean; yaw: number }
export const IDLE: Input = { mx: 0, mz: 0, jump: false, dive: false, yaw: 0 };

export type Ev = 'jump' | 'dive' | 'land' | 'hit' | 'spring' | 'fall';

export const body = (x = 0, y = 0, z = 0, yaw = 0): Body => ({
  x, y, z, vx: 0, vy: 0, vz: 0, face: yaw + Math.PI, on: -1, coyote: 0, buffer: 0, diving: false, diveCd: 0, slide: 0, sinceSlide: 9, stun: 0, immune: 0,
});

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** Cheap reject. */
const far = (s: Surf, b: Body) => Math.abs(b.x - s.x) > (s.r ?? s.w! / 2) + 0.5 || Math.abs(b.z - s.z) > (s.r ?? s.d! / 2) + 0.5;

function inside(s: Surf, x: number, z: number, pad: number) {
  const dx = x - s.x, dz = z - s.z;
  if (s.kind === 'disc') return dx * dx + dz * dz <= (s.r! + pad) ** 2;
  return Math.abs(dx) <= s.w! / 2 + pad && Math.abs(dz) <= s.d! / 2 + pad;
}

/** The highest surface under a point (view shadows). null = void. */
export function groundUnder(w: World, x: number, y: number, z: number): number | null {
  let best: number | null = null;
  for (const s of w.surfs) {
    if (inside(s, x, z, 0.1) && s.y <= y + 0.3 && (best === null || s.y > best)) best = s.y;
  }
  return best;
}

/** Bar rotation at time t. */
export const barAngle = (h: Extract<Hazard, { kind: 'bar' }>, t: number) => h.phase + h.speed * t;
export const BAR_Y = 0.35;
export const BAR_R = 0.17;

export function knock(b: Body, dx: number, dz: number, force: number, up: number, stun: number) {
  const l = Math.hypot(dx, dz) || 1;
  b.vx = (dx / l) * force;
  b.vz = (dz / l) * force;
  b.vy = up;
  b.on = -1;
  b.coyote = b.buffer = 0;
  b.diving = false;
  b.slide = 0;
  b.stun = stun;
  b.immune = stun + 0.7;
}

/** One 60 Hz step. Mutates the body; pushes what happened into `ev`. */
export function step(w: World, b: Body, inp: Input, t: number, ev: Ev[]) {
  const dt = DT;
  let mx = inp.mx, mz = inp.mz;
  const ml = Math.hypot(mx, mz);
  if (ml > 1) (mx /= ml), (mz /= ml);
  let move = ml > 0.01, jump = inp.jump, dive = inp.dive;

  b.diveCd = Math.max(0, b.diveCd - dt);
  b.immune = Math.max(0, b.immune - dt);
  b.sinceSlide += dt;
  if (b.stun > 0) {
    b.stun = Math.max(0, b.stun - dt);
    mx = mz = 0;
    move = jump = dive = false;
  }

  // belly slide after a dive (a jump in the first 0.15 s cancels it)
  let cancel = false;
  let sliding = b.slide > 0;
  if (sliding && b.on < 0) (b.slide = 0), (sliding = false);
  if (sliding) {
    if (jump && b.sinceSlide < M.cancel) (cancel = true), (sliding = false), (b.slide = 0);
    else {
      b.slide = Math.max(0, b.slide - dt);
      mx = mz = 0;
      move = jump = dive = false;
    }
  }

  if (move && !b.diving) b.face = Math.atan2(mx, mz);

  if (jump) b.buffer = M.buffer;
  let left = false;
  if (cancel || (!b.diving && !sliding && b.stun <= 0 && b.buffer > 0 && (b.on >= 0 || b.coyote > 0))) {
    b.vy = M.jump;
    b.buffer = b.coyote = 0;
    left = true;
    ev.push('jump');
  } else if (dive && !b.diving && !sliding && b.stun <= 0 && b.diveCd <= 0) {
    if (!move) b.face = inp.yaw + Math.PI;
    const dx = Math.sin(b.face), dz = Math.cos(b.face);
    const v = Math.max(M.diveH, b.vx * dx + b.vz * dz);
    b.vx = dx * v;
    b.vz = dz * v;
    b.vy = M.diveV;
    b.diving = true;
    b.diveCd = M.diveCooldown;
    b.buffer = b.coyote = 0;
    left = true;
    ev.push('dive');
  }
  const grounded = b.on >= 0 && !left;

  // horizontal speed
  const toward = (tx: number, tz: number, max: number) => {
    const dx = tx - b.vx, dz = tz - b.vz, l = Math.hypot(dx, dz);
    if (l <= max) (b.vx = tx), (b.vz = tz);
    else (b.vx += (dx / l) * max), (b.vz += (dz / l) * max);
  };
  if (!b.diving) {
    if (grounded) {
      if (sliding) toward(0, 0, M.slideDecel * dt);
      else if (!move) toward(0, 0, M.decel * dt);
      else toward(mx * M.speed, mz * M.speed, M.accel * dt);
    } else if (move) {
      const top = Math.max(M.speed, Math.hypot(b.vx, b.vz));
      toward(mx * top, mz * top, M.airAccel * dt);
    }
  }

  // vertical
  const y0 = b.y;
  if (grounded) b.vy = 0;
  else {
    const gr = M.gravity * (b.vy <= 0 ? M.fallMul : 1);
    b.y += b.vy * dt - 0.5 * gr * dt * dt;
    b.vy = Math.max(-30, b.vy - gr * dt);
  }
  b.x += b.vx * dt;
  b.z += b.vz * dt;

  // walls: push the capsule out of anything too tall to step onto
  for (const s of w.surfs) {
    if (far(s, b)) continue;
    let nx = 0, nz = 0, pen = 0;
    if (s.kind === 'disc') {
      const dx = b.x - s.x, dz = b.z - s.z, l = Math.hypot(dx, dz) || 1e-6;
      pen = s.r! + M.radius - l;
      if (pen <= 0) continue;
      nx = dx / l;
      nz = dz / l;
    } else {
      const hw = s.w! / 2, hd = s.d! / 2;
      const dx = b.x - s.x, dz = b.z - s.z;
      const qx = clamp(dx, -hw, hw), qz = clamp(dz, -hd, hd);
      const ex = dx - qx, ez = dz - qz, l = Math.hypot(ex, ez);
      if (l >= M.radius) continue;
      if (l > 1e-6) (nx = ex / l), (nz = ez / l), (pen = M.radius - l);
      else {
        const ax = hw - Math.abs(dx), az = hd - Math.abs(dz);
        if (ax < az) (nx = Math.sign(dx) || 1), (pen = ax + M.radius);
        else (nz = Math.sign(dz) || 1), (pen = az + M.radius);
      }
    }
    const top = s.y;
    const feet = Math.max(b.y, grounded ? b.y : Math.min(y0, b.y));
    if (top <= feet + (grounded ? M.step : 0.06)) continue; // stand on it / step up
    if (top - s.h >= b.y + M.height) continue; // overhead
    if (!grounded && y0 >= top - 0.02) continue; // landing on it this step
    b.x += nx * pen;
    b.z += nz * pen;
    const into = b.vx * nx + b.vz * nz;
    if (into < 0) (b.vx -= into * nx), (b.vz -= into * nz);
    if (b.diving && into < -3) b.diving = false;
  }

  // ground
  let on = -1, best = -Infinity;
  if (b.vy <= 0) {
    for (let i = 0; i < w.surfs.length; i++) {
      const s = w.surfs[i];
      if (far(s, b) || !inside(s, b.x, b.z, 0.12)) continue;
      const top = s.y;
      const ok = grounded ? top <= b.y + M.step + 0.02 && top >= b.y - M.snap : top <= y0 + 0.08 && top >= b.y;
      if (ok && top > best) (best = top), (on = i);
    }
  }
  if (on >= 0) {
    if (b.on < 0 || left) {
      if (b.diving) (b.slide = M.slide), (b.sinceSlide = 0), (b.buffer = 0);
      if (b.vy < -2.5) ev.push('land');
      b.diving = false;
    }
    b.y = best;
    b.vy = 0;
    b.coyote = M.coyote;
  } else if (!grounded) b.coyote = Math.max(0, b.coyote - dt);
  b.on = on;
  if (!jump) b.buffer = Math.max(0, b.buffer - dt);

  // springs
  if (on >= 0)
    for (const s of w.springs)
      if (Math.abs(b.y - s.y) < 0.2 && Math.hypot(b.x - s.x, b.z - s.z) < s.r) {
        b.vx = s.v[0];
        b.vy = s.v[1];
        b.vz = s.v[2];
        b.on = -1;
        b.coyote = b.slide = 0;
        ev.push('spring');
        break;
      }

  // hazards
  if (b.immune <= 0)
    for (const h of w.hazards) {
      if (h.kind === 'bar') {
        const a = barAngle(h, t), c = Math.cos(a), s = Math.sin(a);
        const dx = b.x - h.x, dz = b.z - h.z;
        const along = dx * c - dz * s, perp = dx * s + dz * c;
        const y = h.y + BAR_Y;
        if (Math.abs(along) > h.arm + 0.15 || Math.abs(perp) > BAR_R + 0.26 || b.y > y + BAR_R - 0.05 || b.y + M.height < y - BAR_R) continue;
        // the bar's own motion at this point: rotation about +Y
        knock(b, h.speed * dz, -h.speed * dx, 6, 4, 0.7);
      } else {
        const dx = b.x - h.x, dz = b.z - h.z;
        if (Math.hypot(dx, dz) > h.r + M.radius || b.y > h.y + 1 || b.y < h.y - 0.6) continue;
        knock(b, dx, dz, 6.5, 3.2, 0.3);
        b.immune = 0.35;
      }
      ev.push('hit');
      break;
    }

  if (b.y < w.killY) ev.push('fall');
}
