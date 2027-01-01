// The rank-up (docs/24 §7.3). Not a chest: the old emblem breaks, the lobby shoots up into the new rank's colours, and the new
// emblem puts itself together. Every rank does that in its own way. This file moves the emblems; scene.ts moves the lobby.
import * as THREE from 'three';
import { buildEmblem, RANKS, studio, type RankKey } from './emblems';
import { sound } from './sound';
import { COATS, type Theme } from './coats';

const mixed = new THREE.Color(), other = new THREE.Color();
export const blend = (x: Theme, y: Theme, k: number): Theme => Object.fromEntries((Object.keys(x) as (keyof Theme)[]).map((n) => [n, '#' + mixed.set(x[n]).lerp(other.set(y[n]), k).getHexString()])) as unknown as Theme;

const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2, out = (k: number) => 1 - (1 - k) ** 3, fast = (k: number) => k ** 3;
const bounce = (k: number) => { const n = 7.5625, d = 2.75; return k < 1 / d ? n * k * k : k < 2 / d ? n * (k -= 1.5 / d) * k + 0.75 : k < 2.5 / d ? n * (k -= 2.25 / d) * k + 0.9375 : n * (k -= 2.625 / d) * k + 0.984375; };
/** How a piece arrives: when, how long, and where it comes from (added to its own place; s = its size at the start). */
type Move = { at: number; len: number; x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number; ease?: (k: number) => number; land?: 'clang' | 'pop' | 'tick' | 'boom' | 'crown'; seen?: boolean; swing?: boolean };
type Piece = { o: THREE.Object3D; n: string; i: number; p: THREE.Vector3; r: THREE.Euler; s: THREE.Vector3; m: Move; on: boolean; v: THREE.Vector3; w: THREE.Vector3 };

const MOVES: Record<RankKey, (n: string, i: number) => Move> = {
  bronze: (_, i) => ({ at: i * 0.05, len: 0.4, s: 0, ease: back, land: i ? undefined : 'pop' }),
  // stamped: each plate slams in from the front
  silver: (n) => ({ plate: { at: 0, len: 0.24, z: 4.6, ease: fast, land: 'clang' }, enamel: { at: 0.32, len: 0.22, z: 4.6, ease: fast, land: 'clang' }, frame: { at: 0.62, len: 0.22, z: 4.6, ease: fast, land: 'clang' }, capsule: { at: 0.9, len: 0.5, y: 3, ease: bounce, land: 'pop' }, star: { at: 1.3, len: 0.5, y: 1.2, ry: 15, s: 0.3, ease: back, land: 'tick' } } as Record<string, Move>)[n],
  // smashed: two mallets hit each other and the shield bursts out of the blow
  gold: (n) => ({ mallets: { at: 0, len: 0.95, s: 0.3, swing: true }, plate: { at: 0.44, len: 0.4, s: 0, rz: 1.2, ease: back }, enamel: { at: 0.5, len: 0.4, s: 0, ease: back }, frame: { at: 0.54, len: 0.42, s: 0, rz: -1.2, ease: back }, capsule: { at: 0.66, len: 0.45, s: 0, z: 2, ease: back, land: 'pop' }, star: { at: 0.5, len: 0.95, y: 2.4, ry: 22, s: 0.5, ease: bounce, land: 'tick' } } as Record<string, Move>)[n],
  // blooms: the plates turn open like a flower, then the laurel grows from the bottom to the top
  platinum: (n, i) => ({ burst: { at: 0, len: 0.8, s: 0, rz: 5, ease: out, land: 'pop' }, plate: { at: 0.14, len: 0.75, s: 0, rz: -5, ease: out }, enamel: { at: 0.26, len: 0.7, s: 0, rz: 3, ease: out }, frame: { at: 0.34, len: 0.7, s: 0, rz: -3, ease: out }, capsule: { at: 0.75, len: 0.5, y: -0.4, s: 0, ry: 6, ease: back, land: 'pop' }, laurel: { at: 0.85 + i * 0.055, len: 0.32, s: 0, rz: 1.1, ease: back, land: i % 2 === 0 ? 'tick' : undefined }, gems: { at: 1.6 + i * 0.09, len: 0.3, s: 0, ry: 6, ease: back, land: 'tick' } } as Record<string, Move>)[n],
  // crystals: every piece hangs in the air, turning, and then all of them snap together
  diamond: (n, i) => { const a = ({ burst: 0.5, plate: 2.1, enamel: 3.6, frame: 5.1, capsule: 1.3, gems: 4.3 + i * 1.6 } as Record<string, number>)[n] ?? 0; return n === 'wings' ? { at: 1.28 + i * 0.12, len: 0.5, rz: -1.9, s: 0.1, ease: back, land: 'tick' } : { at: 0, len: 1.15, x: Math.cos(a) * 1.9, y: Math.sin(a) * 1.25, z: 0.9, rx: 5 + a, ry: 6, rz: a, s: 0.34, ease: (k) => (k < 0.72 ? 0.1 * (k / 0.72) : 0.1 + 0.9 * ((k - 0.72) / 0.28) ** 3), seen: true, land: n === 'plate' ? 'boom' : undefined }; },
  // a comet: whole from the sky (see `fly`), and the blow throws the wings and the ribbon open
  ace: (n, i) => (n === 'wings' ? { at: 0.58 + i * 0.08, len: 0.6, rz: -2.1, s: 0.2, ease: back } : n === 'ribbon' ? { at: 0.85 + i * 0.05, len: 0.45, s: 0, ease: back, land: i === 0 ? 'pop' : undefined } : n === 'star' ? { at: 1.15, len: 0.5, y: 1.6, ry: 15, s: 0.3, ease: bounce, land: 'tick' } : n === 'burst' || n === 'burst2' ? { at: 0.55, len: 0.6, s: 0.5, rz: n === 'burst' ? 2.4 : -2.4, ease: back } : { at: 0, len: 0.01, seen: true }),
  // it rises through the open hatch, spreads out, and the crown comes last
  unfallen: (n, i) => (n === 'wings' ? { at: 1 + i * 0.1, len: 0.65, rz: -2, s: 0.15, ease: back, land: 'tick' } : n === 'laurel' ? { at: 0.95 + i * 0.04, len: 0.3, s: 0, ease: back } : n === 'burst' || n === 'burst2' ? { at: 0.75, len: 0.8, s: 0.4, rz: n === 'burst' ? 3 : -3, ease: out, land: n === 'burst' ? 'pop' : undefined } : n === 'ribbon' ? { at: 1.45 + i * 0.05, len: 0.4, s: 0, ease: back } : n === 'crown' ? { at: 1.95, len: 0.7, y: 3.2, rz: 0.5, ease: bounce, land: 'crown' } : { at: 0, len: 0.01, seen: true }),
};
/** When the whole emblem stands, counted from the first piece. */
const LAST: Record<RankKey, number> = { bronze: 0.7, silver: 1.8, gold: 1.5, platinum: 2.1, diamond: 2.1, ace: 1.75, unfallen: 2.75 };
const SIZE = 0.46, BREAK = 0.95, BUILD = 1.5;

/** The pieces of an emblem that move on their own: a wing is four blades, a laurel sixteen pairs of leaves. */
function pieces(g: THREE.Group, k: RankKey): Piece[] {
  const list: Piece[] = [];
  for (const c of g.children) { const many = c.name === 'wings' ? c.children.map((x) => x.children[0]) : ['laurel', 'mallets', 'gems', 'ribbon', 'rivets'].includes(c.name) ? c.children : [c];
    many.forEach((o, n) => { const half = many.length / 2, i = c.name === 'wings' ? n % half : c.name === 'laurel' ? Math.floor((n % half) / 2) * 2 + (n < half ? 0 : 1) : n; list.push({ o, n: c.name, i, p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone(), m: MOVES[k](c.name, i) ?? { at: 0, len: 0.01 }, on: false, v: new THREE.Vector3(), w: new THREE.Vector3() }); }); }
  return list;
}

/** What the lobby should do with itself right now. */
export type Beat = { bump: number; flash: number; cheer: boolean; done: boolean; burst: boolean };
export class RankUp {
  group = new THREE.Group(); private hall = new THREE.Group(); private was: THREE.Group; now: THREE.Group; private a: Piece[]; private b: Piece[]; private t = 0; private key: RankKey; private env: THREE.Texture;
  private wave: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; private waveT = 9; private glow: THREE.Sprite; private shine = 0; private sq = 0; private sqV = 0; private broke = false; private hit = false; private ended = false; private shards: THREE.InstancedMesh | null = null; private d = new THREE.Object3D();
  constructor(public from: number, public to: number, r: THREE.WebGLRenderer) {
    this.key = RANKS[to]; this.env = studio(r, '#8E87A6'); /* a lighter room than for the pictures: the pieces turn, and must not go black */ const dress = (k: RankKey) => { const g = buildEmblem(k); g.scale.setScalar(SIZE); g.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined; if (!m) return; o.castShadow = o.receiveShadow = false; m.fog = false; if ('envMap' in m && m.isMeshStandardMaterial) { m.envMap = this.env; m.envMapIntensity = 1; } }); return g; };
    this.was = dress(RANKS[from]); this.now = dress(this.key); this.a = pieces(this.was, RANKS[from]); this.b = pieces(this.now, this.key); const c = COATS[to];
    for (const q of this.a) { const far = q.p.lengthSq() > 0.01 ? Math.atan2(q.p.y, q.p.x) : Math.random() * 6.28, f = 1.6 + Math.random() * 2.2; q.v.set(Math.cos(far) * f, Math.sin(far) * f + 2.4, 1 + Math.random() * 2.5); q.w.set(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6); }
    const g = document.createElement('canvas').getContext('2d')!; g.canvas.width = g.canvas.height = 128; const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#ffffff90'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(g.canvas), color: c.ring, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false })); this.glow.scale.setScalar(2.6); this.glow.position.z = -0.35;
    this.wave = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 96), new THREE.MeshBasicMaterial({ color: c.ring, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide })); this.wave.position.z = -0.3;
    if (this.key === 'diamond') { this.shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshPhysicalMaterial({ color: '#B9C4FF', roughness: 0.05, metalness: 0.1, clearcoat: 1, emissive: '#7E8CFF', emissiveIntensity: 0.5, flatShading: true, fog: false }), 26); this.shards.frustumCulled = false; this.hall.add(this.shards); }
    this.hall.add(this.wave, this.now); this.group.add(this.glow, this.hall, this.was); this.now.visible = false; this.place();
  }
  /** The new emblem whole and at rest, for the poster. Gives back a way to undo it. */
  show(): () => void { const g = this.now, home = g.parent!, v = g.visible; for (const q of this.b) { q.o.visible = true; q.o.position.copy(q.p); q.o.rotation.copy(q.r); q.o.scale.copy(q.s); } g.visible = true; g.removeFromParent(); return () => { home.add(g); g.visible = v; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.scale.setScalar(SIZE); this.place(); }; }
  get size() { return SIZE; }
  get building() { return this.t - BUILD; }
  /** 0 = the old rank's colours, 1 = the new one's. */
  get coat() { return THREE.MathUtils.smoothstep(this.t, BREAK, BUILD + 0.1); }
  get rushing() { return this.t > BREAK - 0.1 && this.t < BUILD + 0.15; }
  private place() { const t = this.t - BUILD; for (const q of this.b) this.put(q, t); }
  private put(q: Piece, t: number) {
    const m = q.m, k = Math.max(0, Math.min(1, (t - m.at) / m.len)), e = (m.ease ?? out)(k), f = 1 - e; q.o.visible = k > 0 || !!m.seen; let rz = q.r.z + (m.rz ?? 0) * f;
    if (m.swing) { const h = 0.42; rz = q.r.z * (k < h ? 2.2 - 1.85 * (k / h) ** 3 : 0.35 + 0.65 * back((k - h) / (1 - h))); } // out, into the other one, and back to its place
    q.o.position.set(q.p.x + (m.x ?? 0) * f, q.p.y + (m.y ?? 0) * f, q.p.z + (m.z ?? 0) * f); q.o.rotation.set(q.r.x + (m.rx ?? 0) * f, q.r.y + (m.ry ?? 0) * f, rz); const s = m.s == null ? 1 : Math.max(0.001, m.s + (1 - m.s) * e); q.o.scale.copy(q.s).multiplyScalar(s);
  }
  private blow(power: number, beat: Beat) { this.waveT = 0; this.shine = Math.max(this.shine, power); this.sqV = -3 * power; beat.bump = Math.max(beat.bump, power); beat.flash = Math.max(beat.flash, power); }

  update(dt: number, quiet = false): Beat {
    const beat: Beat = { bump: 0, flash: 0, cheer: false, done: false, burst: false }, say = (k: Parameters<typeof sound>[0], n = 0) => { if (!quiet) sound(k, n); }, was = this.t; this.t += dt; const t = this.t, K = this.key;
    // 1. the old rank: hangs there, shakes, breaks
    if (!was) say('rise'); if (t < BREAK) { const k = Math.max(0, (t - 0.35) / (BREAK - 0.35)); this.was.position.set(Math.sin(t * 70) * 0.03 * k, Math.sin(t * 2.4) * 0.03 + Math.cos(t * 83) * 0.02 * k, 0); this.was.rotation.set(0, Math.sin(t * 1.7) * 0.3 * (1 - k), Math.sin(t * 61) * 0.05 * k); this.was.scale.setScalar(SIZE * back(Math.min(1, t / 0.35)) * (1 + 0.12 * k)); this.shine = 0.3 + k * 0.5; }
    else if (!this.broke) { this.broke = true; say('crack'); this.blow(0.7, beat); }
    if (this.broke && this.was.visible) { for (const q of this.a) { q.v.y -= 9 * dt; q.o.position.addScaledVector(q.v, dt); q.o.rotation.x += q.w.x * dt; q.o.rotation.y += q.w.y * dt; q.o.rotation.z += q.w.z * dt; } this.was.position.y -= dt * 5 * (t - BREAK); if (t > BREAK + 1.1) this.was.visible = false; }
    // 2. the new rank puts itself together
    const u = t - BUILD; if (u >= 0) {
      this.now.visible = true; for (const q of this.b) { this.put(q, u); if (!q.on && u >= q.m.at + q.m.len * (q.m.ease === bounce ? 0.37 : 1)) { q.on = true; const l = q.m.land; if (l === 'clang') { say('clang', q.n === 'plate' ? 0 : q.n === 'enamel' ? 1 : 2); this.blow(0.75, beat); } else if (l === 'boom') { say('clang', 3); this.blow(1, beat); beat.burst = true; } else if (l === 'crown') { say('crown'); this.blow(1, beat); } else if (l) { say(l === 'tick' ? 'tick' : 'pop', q.i); this.sqV -= l === 'pop' ? 1.2 : 0.3; } } }
      if (K === 'gold' && !this.hit && u > 0.4) { this.hit = true; say('clang', 1); this.blow(1, beat); beat.burst = true; }
      if (K === 'ace') { const k = Math.min(1, u / 0.55), f = 1 - k ** 2; this.now.position.set(1.9 * f, 3.4 * f, 0.4 * f); this.now.rotation.set(0, f * 14, f * -0.7); if (!this.hit && k >= 1) { this.hit = true; say('clang', 0); this.blow(1.15, beat); beat.burst = true; } }
      if (K === 'unfallen') { const k = out(Math.min(1, u / 0.95)); this.now.position.set(0, -2.6 * (1 - k), 0); this.now.rotation.y = (1 - k) * 9; }
      if (this.shards) { const k = Math.min(1, u / 1.15), e = k < 0.72 ? 0 : ((k - 0.72) / 0.28) ** 2, o = this.d; for (let i = 0; i < 26; i++) { const a = i * 2.4 + u * 0.9, r = (0.55 + (i % 5) * 0.2) * (1 - e) * back(Math.min(1, u / 0.4)); o.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.85, 0.2 + (i % 3) * 0.12); o.rotation.set(u * 3 + i, u * 2, i); o.scale.setScalar(k >= 1 ? 0 : 0.6 + (i % 4) * 0.3); o.updateMatrix(); this.shards.setMatrixAt(i, o.matrix); } this.shards.instanceMatrix.needsUpdate = true; }
      if (!this.ended && u >= LAST[K]) { this.ended = beat.cheer = beat.done = beat.burst = true; say('fanfare', this.to); this.blow(0.6, beat); }
      if (this.ended) { const w = u - LAST[K], k = Math.min(1, w); this.now.rotation.set(0, Math.sin(w * 1.15) * 0.16 * k, 0); this.now.position.set(0, Math.sin(w * 1.6) * 0.025 * k, 0); }
    }
    // it is built large, in front of everything, and takes its place above you when it is whole
    const seat = u < 0 ? 1 : this.ended ? back(Math.min(1, (u - LAST[K]) / 0.5)) : 0, near = 1 - seat; this.hall.position.set(0, -0.42 * near, 1.5 * near); this.hall.scale.setScalar(1 + 0.22 * near); this.glow.position.y = -0.3 * near;
    // the light behind it, the ring of a blow, and the metal giving way for a moment
    this.sqV += (-this.sq * 240 - this.sqV * 13) * dt; this.sq += this.sqV * dt; if (u >= 0) this.now.scale.setScalar(SIZE * Math.max(0.7, 1 + this.sq * 0.9));
    this.shine += ((this.ended ? 0.55 : u < 0 ? this.shine : 0.25) - this.shine) * (1 - Math.exp(-3 * dt)); this.glow.material.opacity = this.shine * 0.8; this.glow.scale.setScalar(2.2 + this.shine * 0.9);
    this.waveT += dt; const w = Math.min(1, this.waveT / 0.55); this.wave.visible = w < 1; this.wave.scale.setScalar(0.3 + out(w) * 1.6); this.wave.material.opacity = (1 - w) * 0.7; return beat;
  }
  dispose() { this.env.dispose(); this.glow.material.map?.dispose(); this.group.traverse((o) => { const m = o as THREE.Mesh; if (o !== this.glow) m.geometry?.dispose(); for (const x of [m.material].flat()) x?.dispose(); }); this.shards?.dispose(); this.group.removeFromParent(); }
}
