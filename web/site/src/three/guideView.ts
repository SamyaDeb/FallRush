/** Builds the meshes of one guide lesson and moves them to match the simulation (guide/sim.ts, guide/run.ts). */
import * as THREE from 'three';
import { BAR_R, BAR_Y, barAngle, type Hazard, type Surf } from '../guide/sim';
import { BUMPER_SPOTS, DROP_SECS, LID_R, LID_SETS, TELE, lidPhase, type Run } from '../guide/run';
import type { LevelId } from '../guide/levels';
import { C, Merge, hash, makeSky, paint, paintSplit, rbox, softMaterial } from './story/kit';
import { cloudMaterial, disposeTree, makeCloud } from './common';
import { propMaterial, type PropName } from './props';
import { checkerTexture } from './textures';
import { QUALITY } from './quality';

export const GUIDE_PROPS: PropName[] = ['spinner_hub', 'spinner_cap', 'spring_pad', 'prize_star', 'start_arch', 'pennant', 'capsule_machine', 'pillow_bumper'];
export type Props = Record<PropName, THREE.BufferGeometry>;

/** Pastel top for a rim colour (the game's soft-toy look). */
const pastel = (rim: string, k = 0.42) => new THREE.Color('#FFFFFF').lerp(new THREE.Color(rim), k);
const SH = QUALITY.shadows;
const PILLAR = '#8F6FD6';

/** Where the other Rushlings watch from: [x, top, z]. Out of jumping reach. */
export const STANDS: Record<LevelId, [number, number, number][]> = {
  hub: [[-6.4, 1.7, -7], [6.6, 1.7, -6.6], [-9.4, 1.5, -2.6], [9.6, 1.5, -1.8]],
  look: [[-4.6, 1.5, -6], [4.8, 1.5, -5.6]],
  move: [[-6.4, 1.4, -19], [6.4, 1.4, -18.6]],
  jump: [[-5.6, 1.5, -31.5], [5.6, 1.5, -31]],
  dive: [[-5.4, 1.5, -19], [5.4, 1.5, -18.6]],
};

/** Rounded disc, top at y = 0. */
function discGeo(r: number, h: number) {
  const b = Math.min(0.16, h * 0.3), pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - b + Math.sin(a) * b, -b + Math.cos(a) * b));
  }
  pts.push(new THREE.Vector2(r, -h + b), new THREE.Vector2(r - b, -h), new THREE.Vector2(0, -h));
  // LatheGeometry wants the profile bottom-up for outward normals
  return new THREE.LatheGeometry(pts.reverse(), 56);
}

export interface View {
  group: THREE.Group;
  /** `yaw` = camera yaw; `dt` for eased parts. */
  update: (run: Run, dt: number) => void;
  bump: (x: number, z: number) => void;
  dispose: () => void;
}

/** The capsule machine with its glass and gumballs (the prop is only the cabinet). */
function machine(P: Props, k: number) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(P.capsule_machine, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }));
  body.scale.setScalar(k * 0.8);
  g.add(body);
  const top = 1.94 * k * 0.8, r = 0.95 * k;
  const glass = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), new THREE.MeshStandardMaterial({ color: '#DDF2FF', transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.1, depthWrite: false }));
  glass.position.y = top + r * 0.82;
  glass.renderOrder = 2;
  g.add(glass);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.55, 0.16 * k, 28), new THREE.MeshStandardMaterial({ color: C.sun, roughness: 0.35 }));
  cap.position.y = top + r * 1.78;
  g.add(cap);
  [C.magenta, C.soda, C.lemon, C.mint, C.grape].forEach((c, j) => {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 });
    for (let i = 0; i < 4; i++) {
      const n = j * 4 + i, a = n * 2.4, d = Math.sqrt((n % 9) / 9) * r * 0.62;
      const b = new THREE.Mesh(BALL, m);
      b.scale.setScalar(r * 0.2);
      b.position.set(Math.sin(a) * d, top + r * (0.3 + 0.3 * Math.floor(n / 9) + hash(n) * 0.1), Math.cos(a) * d);
      g.add(b);
    }
  });
  g.children.forEach((o) => (o.castShadow = SH && o !== glass));
  return g;
}
const BALL = new THREE.SphereGeometry(1, 16, 12);

export function buildView(run: Run, P: Props, sky: ReturnType<typeof makeSky>): View {
  const L = run.level, W = L.world;
  const group = new THREE.Group();
  const mat = softMaterial();
  const still = new Merge();
  const ups: ((run: Run, dt: number) => void)[] = [];
  const shadow = <T extends THREE.Mesh>(m: T, cast = true) => ((m.castShadow = SH && cast), (m.receiveShadow = SH), m);
  const prop = (n: PropName, s = 1, x = 0, y = 0, z = 0, ry = 0) => {
    const m = shadow(new THREE.Mesh(P[n], propMaterial));
    m.position.set(x, y, z);
    m.scale.setScalar(s);
    m.rotation.y = ry;
    return m;
  };
  group.add(sky.mesh);

  // ---------------------------------------------------------------------------------------------- ground
  let stillN = 0;
  const pillar = (s: Surf) => {
    if ((s.w ?? 9) < 1) return;
    const r = Math.min(1.1, (s.r ?? Math.min(s.w!, s.d!) / 2) * 0.42);
    still.add(paint(new THREE.CylinderGeometry(r, r * 0.62, 16, 14), PILLAR), [s.x, s.y - s.h - 7.9, s.z]);
  };
  const boxGeo = (s: Surf) => {
    const bev = Math.min(0.16, s.h * 0.4);
    return paintSplit(rbox(s.w!, s.h, s.d!, bev), s.top ?? pastel(s.rim ?? C.soda), s.rim ?? C.soda, s.h / 2 - bev * 0.75);
  };
  W.surfs.forEach((s) => {
    if (s.skin === 'none') return;
    if (s.kind === 'disc') {
      still.add(paintSplit(discGeo(s.r!, s.h), pastel(s.rim!), s.rim!, -0.13), [s.x, s.y, s.z]);
      stillN++;
      pillar(s);
      return;
    }
    still.add(boxGeo(s), [s.x, s.y - s.h / 2, s.z]);
    stillN++;
    pillar(s);
    if (s.skin === 'finish') {
      const chk = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w! - 0.5, s.d! - 0.5),
        new THREE.MeshStandardMaterial({ map: checkerTexture(Math.round(s.w! / 1.3), Math.round(s.d! / 1.3)), roughness: 0.5 }),
      );
      chk.rotation.x = -Math.PI / 2;
      chk.position.set(s.x, s.y + 0.012, s.z);
      chk.receiveShadow = SH;
      group.add(chk);
    }
  });

  // ---------------------------------------------------------------------------------------------- hazards
  const bumpers: { m: THREE.Mesh; x: number; z: number; s: number; k: number }[] = [];
  W.hazards.forEach((h: Hazard) => {
    if (h.kind === 'bar') {
      const g = new THREE.Group();
      g.position.set(h.x, h.y, h.z);
      g.add(prop('spinner_hub', 1.25, 0, 0.3, 0));
      const spin = new THREE.Group();
      spin.position.y = BAR_Y;
      const n = Math.max(3, Math.round(h.arm * 2)), seg = (h.arm * 2) / n;
      const bar = new Merge();
      for (let i = 0; i < n; i++) bar.add(paint(new THREE.CylinderGeometry(BAR_R, BAR_R, seg, 16), i % 2 ? C.sun : C.magenta), [-h.arm + seg * (i + 0.5), 0, 0], [0, 0, Math.PI / 2]);
      spin.add(bar.build(mat, SH));
      for (const s of [-1, 1]) spin.add(prop('spinner_cap', 1.15, s * h.arm, 0, 0));
      g.add(spin);
      group.add(g);
      ups.push((r) => (spin.rotation.y = barAngle(h, r.t)));
    } else {
      const m = prop('pillow_bumper', h.r, h.x, h.y, h.z);
      group.add(m);
      bumpers.push({ m, x: h.x, z: h.z, s: h.r, k: 0 });
    }
  });
  if (bumpers.length)
    ups.push((_r, dt) => {
      for (const b of bumpers) {
        b.k = Math.max(0, b.k - dt * 3);
        const w = Math.sin(b.k * 18) * b.k * 0.35;
        b.m.scale.set(b.s * (1 + w), b.s * (1 - w), b.s * (1 + w));
      }
    });
  const springs = W.springs.map((s) => {
    const m = prop('spring_pad', s.r / 0.46, s.x, s.y + 0.1, s.z);
    group.add(m);
    return { m, s, k: 0 };
  });
  if (springs.length)
    ups.push((_r, dt) => {
      for (const q of springs) {
        q.k = Math.max(0, q.k - dt * 2.5);
        q.m.position.y = q.s.y + 0.1 + Math.sin(q.k * 14) * q.k * 0.25;
      }
    });

  // the take-off line before the wide gap
  if (L.id === 'dive') {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 0.8), new THREE.MeshStandardMaterial({ map: checkerTexture(9, 1.5, C.sun, '#FFFFFF'), roughness: 0.5 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, 0.012, -9.45);
    m.receiveShadow = SH;
    group.add(m);
  }
  if (L.id === 'hub') {
    const m = machine(P, 1.15);
    m.position.z = -4.4;
    group.add(m);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.5, 60), new THREE.MeshStandardMaterial({ color: C.lemon, roughness: 0.5 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    ring.receiveShadow = SH;
    group.add(ring);
  }
  // ---------------------------------------------------------------------------------------------- rings, flags, finish
  const ringGeo = new THREE.TorusGeometry(1, 0.07, 10, 44), discFlat = new THREE.CircleGeometry(1, 40);
  L.zones.forEach((z, i) => {
    const g = new THREE.Group();
    g.position.set(z.x, z.y, z.z);
    const base = z.kind === 'finish' ? C.sun : z.kind === 'flag' ? C.sun : C.magenta;
    const rm = new THREE.MeshStandardMaterial({ color: base, emissive: base, emissiveIntensity: 0.35, roughness: 0.4 });
    const dm = new THREE.MeshBasicMaterial({ color: base, transparent: true, opacity: 0.3, depthWrite: false });
    const show = z.kind === 'ring' ? z.r : z.kind === 'flag' ? Math.min(0.8, z.r * 0.6) : Math.min(1.1, z.r * 0.6);
    const ring = new THREE.Mesh(ringGeo, rm);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    const fill = new THREE.Mesh(discFlat, dm);
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.03;
    g.add(ring, fill);
    if (z.kind === 'ring') {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(z.r, z.r, 1.3, 36, 1, true), new THREE.MeshBasicMaterial({ color: '#FF6FB9', transparent: true, opacity: 0.24, fog: false, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.y = 0.68;
      g.add(beam);
      ups.push((r) => (beam.visible = !r.zones[i]));
    }
    if (z.kind === 'finish' && z.r > 1.5) g.add(prop('start_arch', 0.27, 0, 0.74, 0.9));
    else if (z.kind === 'flag') g.add(prop('pennant', 0.42, -show - 0.12, 0, -show * 0.5));
    group.add(g);
    let k = 0;
    const from = new THREE.Color(base), to = new THREE.Color(C.mint);
    ups.push((r, dt) => {
      k += ((r.zones[i] ? 1 : 0) - k) * Math.min(1, dt * 8);
      const s = show * (1 + (r.zones[i] ? 0 : Math.sin(r.t * 4) * 0.05));
      ring.scale.set(s, s, 1);
      fill.scale.set(s, s, 1);
      rm.color.lerpColors(from, to, k);
      rm.emissive.copy(rm.color);
      dm.color.copy(rm.color);
    });
  });

  // ---------------------------------------------------------------------------------------------- stars to look at
  const gold = new THREE.MeshStandardMaterial({ color: '#FFC21A', emissive: '#FF9D00', emissiveIntensity: 0.55, roughness: 0.22, metalness: 0.1 });
  if (L.look) {
    const ms = L.look.map((p) => {
      const m = shadow(new THREE.Mesh(P.prize_star, gold), false);
      m.position.set(p[0], p[1], p[2]);
      group.add(m);
      return { m, k: 1 };
    });
    ups.push((r, dt) =>
      ms.forEach((q, i) => {
        q.k += ((r.looked[i] ? 0 : 1) - q.k) * Math.min(1, dt * 9);
        q.m.visible = q.k > 0.02;
        q.m.rotation.y = Math.atan2(-q.m.position.x, -q.m.position.z) + Math.sin(r.t * 1.8 + i) * 0.5;
        q.m.scale.setScalar(2.5 * q.k * (1 + Math.sin(r.t * 3 + i) * 0.05));
      }),
    );
  }

  STANDS[L.id].forEach(([x, y, z], i) => {
    const rim = [C.lemon, C.mint, C.soda, C.tangerine][i % 4];
    still.add(paintSplit(discGeo(0.95, 0.7), '#FFFFFF', rim, -0.12), [x, y, z]);
    still.add(paint(new THREE.CylinderGeometry(0.42, 0.3, 14, 14), PILLAR), [x, y - 7.6, z]);
    stillN++;
  });
  if (L.id === 'hub') hubDressing(group, ups);
  if (L.id === 'hub') dropsView(group, ups, prop, mat);

  if (stillN) group.add(still.build(mat, SH));

  // ---------------------------------------------------------------------------------------------- far islands and balloons
  const isles = new Merge(), deep = L.id === 'jump' ? 62 : 46;
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1, r = 1.8 + hash(i + 70) * 2.4, rim = [C.soda, C.bubblegum, C.apple, C.lemon, C.grape, C.tangerine][i % 6];
    const at: [number, number, number] = [side * (15 + hash(i + 71) * 17), -6 + hash(i + 72) * 7, -4 - (i / 9) * deep];
    isles.add(paintSplit(discGeo(r, 1.1), pastel(rim), rim, -0.13), at);
    isles.add(paint(new THREE.CylinderGeometry(r * 0.72, r * 0.16, r * 1.7, 18), PILLAR), [at[0], at[1] - 1.1 - r * 0.85, at[2]]);
    if (i % 3 === 0) isles.add(paint(new THREE.TorusGeometry(r * 0.55, 0.2, 10, 24, Math.PI), i % 2 ? C.sun : C.magenta), [at[0], at[1], at[2]]);
    else isles.add(paint(new THREE.ConeGeometry(r * 0.32, r * 1.05, 18), i % 2 ? C.magenta : C.sun), [at[0], at[1] + r * 0.52, at[2]]);
  }
  group.add(isles.build(mat));
  for (let i = 0; i < 8; i++) {
    const m = new Merge();
    m.add(paint(new THREE.SphereGeometry(0.62, 20, 16), [C.magenta, C.sun, C.soda, C.mint, C.grape, C.tangerine][i % 6]), [0, 0, 0], [0, 0, 0], [1, 1.18, 1]);
    m.add(paint(new THREE.ConeGeometry(0.12, 0.16, 8), C.ink), [0, -0.76, 0]);
    m.add(paint(new THREE.CylinderGeometry(0.018, 0.018, 1.8, 5), '#FFFFFF'), [0, -1.7, 0]);
    const g = m.build(mat);
    const side = i % 2 ? 1 : -1, x = side * (8.6 + hash(i + 80) * 6), y = 1.6 + hash(i + 81) * 4.6, z = -3 - hash(i + 82) * (deep * 0.6);
    group.add(g);
    ups.push((r) => {
      g.position.set(x + Math.sin(r.t * 0.5 + i) * 0.4, y + Math.sin(r.t * 0.8 + i * 2) * 0.35, z);
      g.rotation.z = Math.sin(r.t * 0.7 + i) * 0.12;
    });
  }

  // ---------------------------------------------------------------------------------------------- clouds
  const cm = cloudMaterial(), far = L.id === 'jump' ? 34 : 18;
  const nC = QUALITY.tier === 'high' ? 16 : 9;
  for (let i = 0; i < nC; i++) {
    const cl = makeCloud(cm, 1.5 + hash(i + 40) * 1.8);
    const side = i % 2 ? 1 : -1, high = i % 4 === 0;
    cl.position.set(side * ((high ? 26 : 13) + hash(i) * 22), high ? 5 + hash(i + 9) * 6 : -9 - hash(i + 5) * 5, 14 - hash(i + 2) * (far + 34));
    group.add(cl);
    const y = cl.position.y;
    ups.push((r) => (cl.position.y = y + Math.sin(r.t * 0.35 + i) * 0.4));
  }

  return {
    group,
    update: (r, dt) => ups.forEach((f) => f(r, dt)),
    bump: (x, z) => {
      for (const b of bumpers) if (Math.hypot(b.x - x, b.z - z) < b.s + 0.6) b.k = 1;
      for (const q of springs) if (Math.hypot(q.s.x - x, q.s.z - z) < q.s.r + 0.5) q.k = 1;
    },
    dispose: () => {
      group.remove(sky.mesh);
      group.removeFromParent();
      const keep = new Set<unknown>([propMaterial, BALL, ...Object.values(P)]);
      disposeTree(group, keep);
    },
  };
}

type Ups = ((run: Run, dt: number) => void)[];

/** Pinwheel floor and a ring of twinkling bulbs. */
function hubDressing(group: THREE.Group, ups: Ups) {
  const seg = [new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: '#FF9CCB', roughness: 0.5 })];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const w = new THREE.Mesh(new THREE.RingGeometry(3.62, 6.5, 8, 1, (i / n) * Math.PI * 2, (Math.PI * 2) / n), seg[i % 2]);
    w.rotation.x = -Math.PI / 2;
    w.position.y = 0.01;
    w.receiveShadow = SH;
    group.add(w);
  }
  const N = 36, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshBasicMaterial(), N);
  const o = new THREE.Object3D(), on = new THREE.Color('#FFE45C'), off = new THREE.Color('#FF7FBD'), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    o.position.set(Math.sin(a) * 6.82, 0.1, Math.cos(a) * 6.82);
    o.updateMatrix();
    bulbs.setMatrixAt(i, o.matrix);
    bulbs.setColorAt(i, on);
  }
  group.add(bulbs);
  let was = -1;
  ups.push((r) => {
    const k = Math.floor(r.t * 2.5);
    if (k === was) return;
    was = k;
    for (let i = 0; i < N; i++) bulbs.setColorAt(i, c.copy((i + k) % 3 ? on : off));
    bulbs.instanceColor!.needsUpdate = true;
  });
}

/** The four chaos drops, driven by run.drops. */
function dropsView(group: THREE.Group, ups: Ups, prop: (n: PropName, s?: number, x?: number, y?: number, z?: number) => THREE.Mesh, mat: THREE.Material) {
  // bumpers that fall in, stay a moment and shrink away
  const drums = BUMPER_SPOTS.map(([x, z]) => {
    const m = prop('pillow_bumper', 0.62, x, 0, z);
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 32), new THREE.MeshBasicMaterial({ color: '#FF3EA5', transparent: true, opacity: 0.85, depthWrite: false }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(x, 0.03, z);
    group.add(m, mark);
    return { m, mark };
  });
  ups.push((r) => {
    const at = r.drops.get('bumpers'), age = at === undefined ? -1 : r.t - at;
    for (const { m, mark } of drums) {
      m.visible = age > 0;
      mark.visible = age > 0 && age < TELE;
      if (age < 0) continue;
      const u = Math.min(1, age / TELE), left = DROP_SECS.bumpers - age, land = Math.max(0, 1 - (age - TELE) * 3);
      m.position.y = 9 * (1 - u * u);
      const sq = age > TELE ? Math.sin((age - TELE) * 22) * land * 0.25 : 0, k = 0.62 * Math.min(1, Math.max(0.001, left / 0.35));
      m.scale.set(k * (1 + sq), k * (1 - sq), k * (1 + sq));
      mark.scale.setScalar(1.6 - 0.6 * u);
    }
  });

  // the sweeper
  const arm = 3.5, g = new THREE.Group(), spin = new THREE.Group(), bar = new Merge(), n = 7, seg = (arm * 2) / n;
  g.add(prop('spinner_hub', 1.25, 0, 0.3, 0));
  for (let i = 0; i < n; i++) bar.add(paint(new THREE.CylinderGeometry(BAR_R, BAR_R, seg, 16), i % 2 ? C.sun : C.magenta), [-arm + seg * (i + 0.5), 0, 0], [0, 0, Math.PI / 2]);
  spin.position.y = BAR_Y;
  spin.add(bar.build(mat, SH), prop('spinner_cap', 1.15, -arm, 0, 0), prop('spinner_cap', 1.15, arm, 0, 0));
  g.add(spin);
  group.add(g);
  let lift = 9;
  ups.push((r, dt) => {
    const at = r.drops.get('sweeper'), age = at === undefined ? 99 : r.t - at, h = r.bar;
    if (age < TELE) lift = 9 * (1 - (age / TELE) ** 2);
    else if (h) lift = 0;
    else lift = Math.min(9, lift + dt * 14);
    g.visible = lift < 8.9;
    g.position.y = lift;
    if (h?.kind === 'bar') spin.rotation.y = barAngle(h, r.t);
  });

  // lids: a yellow warning, then a hole
  const lidGeo = new THREE.CylinderGeometry(LID_R, LID_R, 0.09, 36).translate(0, 0, LID_R), hole = new THREE.CircleGeometry(LID_R, 36), dark = new THREE.MeshBasicMaterial({ color: '#3B1A78' });
  LID_SETS.forEach((set, k) => {
    const lm = new THREE.MeshStandardMaterial({ color: '#FFE620', emissive: '#FFB800', emissiveIntensity: 0.25, roughness: 0.4 });
    const ls = set.map(([x, z]) => {
      const hinge = new THREE.Group();
      hinge.position.set(x, 0.05, z - LID_R);
      const m = new THREE.Mesh(lidGeo, lm);
      m.castShadow = SH;
      hinge.add(m);
      const pit = new THREE.Mesh(hole, dark);
      pit.rotation.x = -Math.PI / 2;
      pit.position.set(x, 0.035, z);
      group.add(hinge, pit);
      return { hinge, pit };
    });
    ups.push((r) => {
      const at = r.drops.get('lids'), age = at === undefined ? 99 : r.t - at, st = lidPhase(k, age), a = age - k * 1.5;
      for (const { hinge, pit } of ls) {
        hinge.visible = st !== 'off';
        pit.visible = st === 'open';
        if (st === 'off') continue;
        const open = st === 'open' ? Math.min(1, (a - 1) / 0.15) * Math.min(1, Math.max(0, (2 - a) / 0.2)) : 0;
        hinge.rotation.x = -open * 1.8;
        hinge.scale.setScalar(Math.min(1, a / 0.12));
        hinge.position.y = 0.05 + (st === 'lit' && a > 0.5 ? Math.abs(Math.sin(a * 40)) * 0.03 : 0);
      }
    });
  });

  // wind streaks
  const wm = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0, depthWrite: false, fog: false });
  const W = 26, wind = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.035, 0.035), wm, W), o = new THREE.Object3D();
  wind.frustumCulled = false;
  group.add(wind);
  ups.push((r) => {
    const at = r.drops.get('wind'), age = at === undefined ? -1 : r.t - at;
    wind.visible = age > 0;
    if (age < 0) return;
    const full = age > TELE;
    wm.opacity = (full ? 0.85 : 0.35) * Math.min(1, Math.max(0, (DROP_SECS.wind - age) / 0.3));
    for (let i = 0; i < W; i++) {
      const v = (full ? 13 : 6) * (0.7 + hash(i) * 0.6);
      o.position.set((((hash(i + 3) * 18 + r.t * v) % 18) + 18) % 18 - 9, 0.25 + hash(i + 5) * 2.6, 6 - hash(i + 9) * 11);
      o.scale.x = (full ? 2.2 : 0.9) * (0.6 + hash(i + 1));
      o.updateMatrix();
      wind.setMatrixAt(i, o.matrix);
    }
    wind.instanceMatrix.needsUpdate = true;
  });
}
