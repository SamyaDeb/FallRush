// The first-time walkthrough (docs/24 §7): four small things you do with the real keys, in the lobby's own 3D. It needs no
// game download, so it runs while the game loads. Same keys as the game: WASD or arrows, Space, Shift in the air.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RushlingRig } from '@site/three/Rushling';
import { PRESETS } from '@site/lib/presets';

export type Step = 0 | 1 | 2 | 3;
const SPEED = 5, G = 15, JUMP = 6.2, W = 2.1;
// the course runs away from you along −z: [from, to] of each platform; the gaps between them are 2 m and 5.2 m
const LAND: [number, number][] = [[3, -9], [-11, -19], [-24.2, -44]];
const SPAWN = [0, -5, -13, -26], KEYS: Record<string, string> = { w: 'w', arrowup: 'w', a: 'a', arrowleft: 'a', s: 's', arrowdown: 's', d: 'd', arrowright: 'd', ' ': ' ', shift: 'shift' };

export class Walk {
  step: Step = 0; done = false;
  p = new THREE.Vector3(0, 0, 0); // the player; the checks drive and read it
  private r: THREE.WebGLRenderer; private s = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 90); private rig: RushlingRig; private ball: THREE.Mesh; private gate: THREE.Group;
  private v = new THREE.Vector3(); private down = new Set<string>(); private ground = true; private dive = 0; private stun = 0; private yaw = Math.PI; private rolling = false; private sent = false; private after = 0; private raf = 0; private last = 0;
  private host: HTMLElement; private on: (s: Step, done: boolean) => void; private lit: (k: string, on: boolean) => void;

  constructor(host: HTMLElement, worn: number, on: (s: Step, done: boolean) => void, lit: (k: string, on: boolean) => void) {
    this.host = host; this.on = on; this.lit = lit;
    const r = this.r = new THREE.WebGLRenderer({ antialias: true }), s = this.s; r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    s.background = new THREE.Color('#8C62FF'); s.fog = new THREE.Fog('#8C62FF', 16, 46); s.add(new THREE.HemisphereLight('#fff', '#9A7BFF', 1.9));
    const sun = new THREE.DirectionalLight('#FFF3DC', 2.4); sun.position.set(-3, 8, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.02; const c = sun.shadow.camera; c.left = c.bottom = -7; c.right = c.top = 7; c.far = 22; s.add(sun, sun.target); this.sun = sun;
    const mat = (k: string, rough = 0.45) => new THREE.MeshStandardMaterial({ color: k, roughness: rough }), top = mat('#FBF6FF'), side = mat('#5A2BE0'), rim = mat('#FFD21F', 0.3), pink = mat('#FF5FAE', 0.3);
    for (const [a, b] of LAND) { const len = a - b, z = (a + b) / 2; const base = new THREE.Mesh(new RoundedBoxGeometry(W * 2 + 0.3, 0.9, len + 0.3, 4, 0.2), side); base.position.set(0, -0.56, z); const t = new THREE.Mesh(new RoundedBoxGeometry(W * 2, 0.24, len, 4, 0.1), top); t.position.set(0, -0.12, z); t.receiveShadow = true; s.add(base, t); }
    for (const z of [-8.7, -11.3, -18.7, -24.5]) { const m = new THREE.Mesh(new RoundedBoxGeometry(W * 2, 0.03, 0.34, 2, 0.01), rim); m.position.set(0, 0.006, z); m.receiveShadow = true; s.add(m); }
    const arch = (z: number, m: THREE.Material) => { const g = new THREE.Group(), o = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.15, 16, 48, Math.PI), m); o.position.y = 0.9; g.add(o); for (const k of [-1, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.9, 20), m); l.position.set(k * 1.5, 0.45, 0); g.add(l); } g.traverse((q) => { q.castShadow = true; }); g.position.z = z; s.add(g); return g; };
    this.gate = arch(-5, rim); arch(-34, pink);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 20), pink); this.ball.castShadow = true; this.ball.visible = false; s.add(this.ball);
    this.rig = new RushlingRig(PRESETS[worn] ?? PRESETS[0], { shadows: true }); s.add(this.rig.group);
    host.append(r.domElement); this.size(); addEventListener('keydown', this.key); addEventListener('keyup', this.key); addEventListener('blur', this.blur); addEventListener('resize', this.size);
    this.raf = requestAnimationFrame(this.loop);
  }
  private sun: THREE.DirectionalLight;
  private size = () => { const w = this.host.clientWidth, h = this.host.clientHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h || 1.6; this.cam.updateProjectionMatrix(); };
  private blur = () => { for (const k of this.down) this.lit(k, false); this.down.clear(); };
  private key = (e: KeyboardEvent) => {
    const k = KEYS[e.key.toLowerCase()]; if (!k || (e.target as HTMLElement).closest?.('input')) return;
    if ((e.target as HTMLElement).closest?.('button') && k === ' ') return; // Space on a button presses it
    e.preventDefault(); const on = e.type === 'keydown'; this.lit(k, on); if (!on) { this.down.delete(k); return; }
    if (this.down.has(k)) return; this.down.add(k); this.press(k);
  };
  press(k: string) {
    if (this.stun > 0) return;
    if (k === ' ' && this.ground) { this.v.y = JUMP; this.ground = false; this.rig.jump(0.3); }
    if (k === 'shift' && !this.ground && !this.dive) { this.dive = 1; this.v.y = 1.6; }
  }
  /** A thumb on the phone's stick: right and back, -1 to 1. */
  stick: [number, number] = [0, 0];
  /** A thumb turning the camera (phones): it comes back by itself when it lets go. */
  look = 0; looking = false;
  private back() { this.p.set(0, 0.6, SPAWN[this.step]); this.v.set(0, 0, 0); this.ground = false; this.dive = 0; }
  private next(s: Step) { if (this.step >= s || this.done) return; this.step = s; this.rig.cheer(0.8, false); this.on(s, false); }

  tick(dt: number) {
    const { p, v, down } = this, K = (k: string) => (down.has(k) ? 1 : 0);
    let mx = K('d') - K('a') + this.stick[0], mz = K('s') - K('w') + this.stick[1]; const l = Math.max(1, Math.hypot(mx, mz)); mx /= l; mz /= l;
    if (this.stun > 0) { this.stun -= dt; mx = mz = 0; v.x *= 1 - 3 * dt; v.z *= 1 - 3 * dt; if (this.stun <= 0) this.after = 0.7; }
    else if (this.dive) { v.x += (mx * 3 - v.x) * 2 * dt; v.z = -8.6; }
    else { const a = Math.min(1, (this.ground ? 14 : 7) * dt); v.x += (mx * SPEED - v.x) * a; v.z += (mz * SPEED - v.z) * a; }
    p.x = THREE.MathUtils.clamp(p.x + v.x * dt, -W + 0.3, W - 0.3); p.z = Math.min(2, p.z + v.z * dt);
    const was = p.y; v.y -= G * dt; p.y += v.y * dt; const land = LAND.some(([a, b]) => p.z < a + 0.15 && p.z > b - 0.15);
    if (p.y <= 0 && was >= -0.25 && land) { if (!this.ground && this.dive) this.rig.cheer(0.5, false); p.y = 0; v.y = 0; this.ground = true; this.dive = 0; } else this.ground = false;
    if (p.y < -5) this.back();
    if (this.step === 0 && p.z < -5) this.next(1);
    if (this.step === 1 && this.ground && p.z < -10.8) this.next(2);
    if (this.step === 2 && this.ground && p.z < -24) this.next(3);
    // the ball: it comes once, and it does not miss, so the first hit in a match is no surprise
    if (this.step === 3 && !this.sent && p.z < -26.5 && this.ground) { this.sent = this.rolling = true; this.ball.visible = true; this.ball.position.set(0, 0.62, p.z - 15); }
    if (this.rolling) { const b = this.ball.position; b.z += 9 * dt; b.x += (p.x - b.x) * Math.min(1, 3 * dt); this.ball.rotation.x += 14 * dt; if (!this.after && this.stun <= 0 && b.z > p.z - 0.8) { this.stun = 1.5; this.rig.hit(1.25); v.set(0, 3.4, 5.5); this.ground = false; this.dive = 0; } if (b.z > p.z + 9) { this.rolling = false; this.ball.visible = false; } }
    if (this.after > 0 && (this.after -= dt) <= 0) { this.after = 1e9; this.done = true; this.rig.cheer(1.4); this.on(3, true); }
    const sp = Math.hypot(v.x, v.z); if (sp > 0.5 && this.stun <= 0) { let d = Math.atan2(v.x, v.z) - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, 12 * dt); } else if (this.done) this.yaw += Math.atan2(Math.sin(-this.yaw), Math.cos(-this.yaw)) * Math.min(1, 5 * dt);
    const g = this.rig.group; g.position.copy(p); g.rotation.y = this.yaw; this.rig.update(dt, { run: this.ground && this.stun <= 0 ? Math.min(1, sp / SPEED) : 0, ext: this.ground || this.stun > 0 ? undefined : { air: true, vy: v.y, dive: this.dive } } as never);
    const gk = this.step === 0 ? 1 + Math.sin(performance.now() / 260) * 0.025 : Math.max(0, this.gate.scale.x - 5 * dt); this.gate.scale.setScalar(gk || 1e-4); this.gate.visible = gk > 0; // passed: it folds away before the camera reaches it
    const t = this.cam.position, k = Math.min(1, 7 * dt), q = Math.max(0, p.y); t.x += (p.x * 0.5 - 0.9 - t.x) * k; t.y += (2.3 + q * 0.4 - t.y) * k; t.z += (p.z + 5.2 - t.z) * k; if (!this.looking) this.look *= Math.max(0, 1 - 4 * dt); this.cam.lookAt(t.x + 0.1 + Math.sin(this.look) * 7, 0.75 + q * 0.3, t.z - Math.cos(this.look) * 7); this.sun.position.set(-3, 8, p.z + 4); this.sun.target.position.set(0, 0, p.z - 2);
  }
  private loop = (now: number) => { this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0.016); this.last = now; for (let d = dt; d > 0; d -= 1 / 60) this.tick(Math.min(d, 1 / 60)); this.r.render(this.s, this.cam); };
  free() { cancelAnimationFrame(this.raf); removeEventListener('keydown', this.key); removeEventListener('keyup', this.key); removeEventListener('blur', this.blur); removeEventListener('resize', this.size); this.rig.dispose(); this.s.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) x?.dispose(); }); this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove(); }
}
