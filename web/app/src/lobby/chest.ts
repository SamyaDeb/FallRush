// The prize chest (docs/24 §7.1): a toy chest with a little screen face, in the lobby's own 3D. Three presses open it; then the
// prize jumps out. Poses and pictures only: which prize it is, and whether it is yours, is the page's and the server's business.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** What comes out: an item of the lobby (data.ts), or a rank with its picture. */
export type Inside = { kind: string; item: string; img?: string; tint?: string };
const PINK = '#FF3E9D', DARK = '#C41E74', GOLD = '#FFC62B', INK = '#1B0E36', MINT = '#5BE3B5';
const W = 0.92, D = 0.62, H = 0.4, R = D / 2, T = 0.055; // width, depth, height of the box; the lid is a half barrel
const ease = (k: number, dt: number) => 1 - Math.exp(-k * dt), rnd = (a: number, b: number) => a + Math.random() * (b - a);
const std = (color: string, roughness = 0.34, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness, fog: false });

/** The glow picture every light in here uses. */
const soft = () => { const g = document.createElement('canvas').getContext('2d')!; g.canvas.width = g.canvas.height = 128; const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.3, '#ffffffa0'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(g.canvas); };
type Mood = 'open' | 'blink' | 'happy' | 'squint' | 'wide' | 'no' | 'star';

export class Chest {
  group = new THREE.Group(); private body = new THREE.Group(); private lid = new THREE.Group(); private light: THREE.PointLight; private glow: THREE.Sprite; private beam: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>; private bed: THREE.MeshBasicMaterial;
  private screen: CanvasRenderingContext2D; private tex: THREE.CanvasTexture; private mood: Mood | '' = ''; private moodT = 0;
  private t = 0; private sq = 0; private sqV = 0; private tip = 0; private tipV = 0; private a = 0; private aV = 0; private rest = 0; private amp = 0; private noT = 0; private y = 0; private vy = 0; private hopT = 1.4; private blink = 2;
  hits = 0; opened = false; landed = false; shine = 0;

  constructor() {
    const pink = std(PINK), dark = std(DARK, 0.5), gold = std(GOLD, 0.22, 0.15), ink = std(INK, 0.25), add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; to.add(q); return q; };
    // the box: four walls and a floor, so there is a real inside
    const long = new RoundedBoxGeometry(W, H, T, 4, 0.024), side = new RoundedBoxGeometry(T, H, D, 4, 0.024);
    add(long, pink, this.body, 0, H / 2, R - T / 2); add(long, pink, this.body, 0, H / 2, -R + T / 2); add(side, pink, this.body, W / 2 - T / 2, H / 2); add(side, pink, this.body, -W / 2 + T / 2, H / 2); add(new THREE.BoxGeometry(W - T, 0.03, D - T), dark, this.body, 0, 0.03);
    this.bed = new THREE.MeshBasicMaterial({ color: '#FFE27A', transparent: true, opacity: 0, fog: false, toneMapped: false }); const bed = new THREE.Mesh(new THREE.PlaneGeometry(W - T * 2, D - T * 2).rotateX(-Math.PI / 2), this.bed); bed.position.y = H - 0.05; this.body.add(bed);
    // gold: a rim, feet, and two straps that run on over the lid
    const rim = new THREE.Group(); this.body.add(rim); for (const k of [-1, 1]) { add(new RoundedBoxGeometry(W + 0.04, 0.055, 0.05, 4, 0.022), gold, rim, 0, H - 0.02, k * (R - 0.004)); add(new RoundedBoxGeometry(0.05, 0.055, D + 0.04, 4, 0.022), gold, rim, k * (W / 2 - 0.004), H - 0.02); for (const j of [-1, 1]) add(new THREE.SphereGeometry(0.055, 20, 14), gold, this.body, k * (W / 2 - 0.05), 0.02, j * (R - 0.05)).scale.y = 0.7; add(new RoundedBoxGeometry(0.1, H, 0.03, 4, 0.014), gold, this.body, k * 0.29, H / 2, R + 0.006); }
    // the lid: an arch with two end caps, hinged at the back edge
    const arch = (r: number, w: number, thick: number) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI, false); s.absarc(0, 0, r - thick, Math.PI, 0, true); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 40 }).translate(0, 0, -w / 2).rotateY(Math.PI / 2); };
    const cap = new THREE.Shape(); cap.absarc(0, 0, R - 0.02, 0, Math.PI, false);
    this.lid.position.set(0, H + 0.008, -R); const L = new THREE.Group(); L.position.z = R; L.scale.y = 0.86; this.lid.add(L); this.body.add(this.lid);
    add(arch(R, W - 0.03, T), pink, L); for (const k of [-1, 1]) { add(new THREE.ExtrudeGeometry(cap, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 32 }).translate(0, 0, -0.015).rotateY(Math.PI / 2), pink, L, k * (W / 2 - 0.04)); add(arch(R + 0.018, 0.1, 0.03), gold, L, k * 0.29); add(arch(R + 0.016, 0.045, 0.03), gold, L, k * (W / 2 - 0.02)); }
    // the face, where a lock would be: the same kind of screen the Rushlings have
    add(new RoundedBoxGeometry(0.37, 0.25, 0.06, 6, 0.03), gold, this.body, 0, H * 0.53, R + 0.02); add(new RoundedBoxGeometry(0.315, 0.195, 0.06, 6, 0.028), ink, this.body, 0, H * 0.53, R + 0.032);
    this.screen = document.createElement('canvas').getContext('2d')!; this.screen.canvas.width = 256; this.screen.canvas.height = 160; this.tex = new THREE.CanvasTexture(this.screen.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.181), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, fog: false, toneMapped: false })); face.position.set(0, H * 0.53, R + 0.0635); this.body.add(face);
    // the light that waits inside
    this.light = new THREE.PointLight('#FFD76A', 0, 2.4, 1.6); this.light.position.y = H + 0.12; const map = soft();
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#FFE48A', transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending })); this.glow.position.y = H + 0.1; this.glow.scale.set(1.9, 1.3, 1);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.3, 2.4, 48, 1, true).translate(0, 1.2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } },
      vertexShader: 'varying vec2 u; varying float e; void main(){ u = uv; vec3 n = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.); e = abs(dot(n, normalize(-m.xyz))); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec2 u; varying float e; uniform float k, t; void main(){ float r = .55 + .45 * sin(u.x * 75.4 + t) * sin(u.x * 31.4 - t * .7); gl_FragColor = vec4(1., .86, .45, k * r * pow(1. - u.y, 1.6) * smoothstep(0., .7, e) * .3); }' }));
    this.beam.position.y = H; this.beam.scale.z = 0.6; this.group.add(this.body, this.light, this.glow, this.beam);
    this.look('open', 0);
  }

  private look(m: Mood, hold = 0.5) {
    this.moodT = hold; if (m === this.mood) return; this.mood = m; const g = this.screen; g.clearRect(0, 0, 256, 160); g.strokeStyle = g.fillStyle = MINT; g.lineWidth = 17; g.lineCap = g.lineJoin = 'round';
    for (const k of [-1, 1]) { const x = 128 + k * 52, y = 80; g.beginPath();
      if (m === 'open') { g.roundRect(x - 14, y - 28, 28, 56, 14); g.fill(); } else if (m === 'wide') { g.arc(x, y, 31, 0, 7); g.stroke(); } else if (m === 'blink') { g.moveTo(x - 22, y); g.lineTo(x + 22, y); g.stroke(); } else if (m === 'happy') { g.moveTo(x - 24, y + 14); g.lineTo(x, y - 16); g.lineTo(x + 24, y + 14); g.stroke(); }
      else if (m === 'squint') { g.moveTo(x - k * -20, y - 24); g.lineTo(x - k * 14, y); g.lineTo(x - k * -20, y + 24); g.stroke(); } else if (m === 'no') { g.moveTo(x - 20, y - k * 12); g.lineTo(x + 20, y + k * 12); g.stroke(); }
      else { for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 15 : 36; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fillStyle = GOLD; g.fill(); } }
    this.tex.needsUpdate = true;
  }

  /** Falls in from above and lands on the stage. */
  drop(y = 3) { this.y = y; this.vy = -1; this.landed = false; }
  /** Pressed while it still falls: it is down at once, so no press is lost. */
  slam() { this.y = this.vy = 0; this.landed = true; }
  /** A press: 1 and 2 loosen the lid, from 3 on it shakes until `open`. */
  hit() { this.hits++; this.sqV = -3.4; this.tipV = (this.hits % 2 ? 1 : -1) * 2.6; this.aV += 2.2 * this.hits; this.rest = this.hits === 1 ? 0.07 : 0.17; this.shine = this.hits === 1 ? 0.25 : 0.55; this.look('squint', 0.45); if (this.hits >= 3) { this.amp = 0.35; this.look('wide', 99); } }
  open(now = false) { this.opened = true; this.amp = 0; this.rest = 1.95; this.aV = 15; this.sqV = -5; this.shine = 1; this.look('star', 2.2); if (now) { this.a = this.rest; this.aV = 0; this.sqV = 0; } }
  /** It did not work: shakes its head and closes. */
  no() { this.noT = 0.7; this.hits = 0; this.amp = 0; this.rest = 0; this.shine = 0; this.look('no', 1.2); }

  update(dt: number): { land: boolean } {
    this.t += dt; let land = false;
    if (this.y > 0 || this.vy) { this.vy -= 9.5 * dt; this.y += this.vy * dt; if (this.y <= 0) { const v = this.vy; this.y = 0; this.vy = 0; if (!this.landed) { this.landed = true; land = true; this.sqV = -4.6; this.look('blink', 0.3); } else this.sqV = Math.max(-2.4, v * 0.9); } }
    else if (!this.hits && !this.opened && (this.hopT -= dt) < 0) { this.hopT = rnd(1.6, 2.8); this.vy = 1.5; this.sqV = 1.6; this.look('happy', 0.9); }
    this.sqV += (-this.sq * 260 - this.sqV * 12) * dt; this.sq += this.sqV * dt; const k = Math.min(1.25, Math.max(0.68, 1 + this.sq)), w = 1 / Math.sqrt(k); this.body.scale.set(w, k, w);
    this.tipV += (-this.tip * 190 - this.tipV * 9) * dt; this.tip += this.tipV * dt; if (this.amp) this.amp = Math.min(1, this.amp + dt * 0.9);
    const s = this.amp; this.noT = Math.max(0, this.noT - dt); this.body.rotation.set(0, this.noT ? Math.sin(this.noT * 27) * 0.24 : 0, this.tip * 0.5 + s * 0.05 * Math.sin(this.t * 46)); this.body.position.set(s * 0.016 * Math.sin(this.t * 61), this.y + s * 0.03 * Math.abs(Math.sin(this.t * 23)), 0);
    this.aV += (((this.rest + s * 0.09 * (1 + Math.sin(this.t * 31))) - this.a) * 120 - this.aV * (this.opened ? 9 : 14)) * dt; this.a = Math.max(0, this.a + this.aV * dt); this.lid.rotation.x = -this.a;
    const on = this.shine * (this.opened ? 1 : 0.85 + 0.15 * Math.sin(this.t * 9)) + s * 0.25, v = (this.light.userData.v ??= 0) + (on - this.light.userData.v) * ease(9, dt); this.light.userData.v = v; this.light.intensity = v * 2.4; this.bed.opacity = Math.min(1, v * 1.6); (this.glow.material as THREE.SpriteMaterial).opacity = v * 0.3; this.beam.material.uniforms.k.value = this.opened ? v : v * 0.35; this.beam.material.uniforms.t.value = this.t;
    if ((this.moodT -= dt) < 0) { if ((this.blink -= dt) < 0) { this.blink = rnd(1.8, 3.6); this.look('blink', 0.12); } else this.look(this.opened ? 'happy' : 'open', 0); }
    return { land };
  }
  dispose() { this.tex.dispose(); (this.glow.material as THREE.SpriteMaterial).map?.dispose(); this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); if (m.material) for (const x of [m.material].flat()) x.dispose(); }); this.light.dispose(); this.group.removeFromParent(); }
}

// ------------------------------------------------------------------ the prizes that are things
/** A prize as an object about 0.6 m tall, its middle on the origin. Characters are not made here. */
export function thing(p: Inside): THREE.Group {
  const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
  const star = (r: number, d: number) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + Math.PI / 2, q = i % 2 ? r * 0.5 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 4 }).translate(0, 0, -d / 2); };
  if (p.kind === 'title') { // a medal
    for (const k of [-1, 1]) { const s = new THREE.Shape(); s.moveTo(-0.08, 0); s.lineTo(0.08, 0); s.lineTo(0.08, -0.36); s.lineTo(0, -0.29); s.lineTo(-0.08, -0.36); const m = add(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false }), std(k > 0 ? PINK : '#FF6DB5', 0.5), k * 0.07, -0.08, -0.03 + k * 0.006); m.rotation.z = k * 0.32; }
    add(new THREE.CylinderGeometry(0.245, 0.245, 0.07, 56).rotateX(Math.PI / 2), std(GOLD, 0.2, 0.2), 0, 0.08); add(new THREE.TorusGeometry(0.245, 0.035, 16, 64), std('#FFAE00', 0.2, 0.2), 0, 0.08); add(new THREE.CylinderGeometry(0.19, 0.19, 0.085, 56).rotateX(Math.PI / 2), std('#FFF3D0', 0.4), 0, 0.08); add(star(0.14, 0.05), std(PINK, 0.3), 0, 0.075, 0.045);
  } else if (p.kind === 'puff') { // a cloud
    const m = std(p.tint ?? MINT, 0.6); m.emissive.set(p.tint ?? MINT); m.emissiveIntensity = 0.28; for (const [x, y, z, r] of [[0, 0.04, 0, 0.21], [-0.2, -0.03, 0.02, 0.16], [0.21, -0.04, 0, 0.17], [0.09, 0.15, -0.02, 0.15], [-0.1, 0.12, 0.05, 0.14], [0.05, -0.07, 0.13, 0.14], [-0.08, -0.08, -0.1, 0.14]]) add(new THREE.SphereGeometry(r, 32, 24), m, x, y, z);
  } else if (p.kind === 'confetti') { // a star in a ring of paper
    add(star(0.2, 0.08), std(GOLD, 0.22, 0.1)); const C = ['#FF3EA5', '#3FA9F5', '#5BE3B5', '#9C6BFF', '#FFA51F', '#FFFFFF'], round = p.item.endsWith('candy'); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, r = i % 2 ? 0.29 : 0.36, m = add(round ? new THREE.SphereGeometry(0.04, 18, 14) : new RoundedBoxGeometry(0.075, 0.05, 0.02, 2, 0.008), std(C[i % 6], 0.35), Math.cos(a) * r, Math.sin(a) * r, 0.05 * Math.sin(i * 2.4)); m.rotation.set(i, i * 2, i * 0.7); }
  } else if (p.kind === 'sock') { // the joke prize
    const m = std('#FFF6E6', 0.9), pink = std(PINK, 0.9), leg = new THREE.CapsuleGeometry(0.1, 0.24, 8, 24); add(leg, m, -0.06, 0.1); const foot = add(new THREE.CapsuleGeometry(0.1, 0.18, 8, 24), m, 0.05, -0.12); foot.rotation.z = 1.25; add(new THREE.SphereGeometry(0.103, 24, 18), pink, 0.15, -0.15); add(new THREE.CylinderGeometry(0.112, 0.112, 0.09, 32), pink, -0.06, 0.25); add(new THREE.CylinderGeometry(0.104, 0.104, 0.035, 32), pink, -0.06, 0.14); g.scale.setScalar(1.25);
  } else { // a rank emblem: its picture, a little in front of its own gold edge
    const map = new THREE.TextureLoader().load(p.img!, (t) => { const i = t.image as HTMLImageElement; q.scale.x = i.width / i.height; }); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const q = add(new THREE.PlaneGeometry(0.78, 0.78), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, alphaTest: 0.04, fog: false, toneMapped: false })); q.castShadow = false;
  }
  return g;
}
// ------------------------------------------------------------------ paper in the air
const PAPER = ['#FF3EA5', '#3FA9F5', '#5BE3B5', '#9C6BFF', '#FFD21F', '#FFFFFF'];
export class Burst {
  mesh: THREE.InstancedMesh; private p: { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; s: number; w: number }[] = []; private o = new THREE.Object3D(); live = false;
  constructor(private n = 150) { this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.034), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, toneMapped: false }), n); this.mesh.frustumCulled = false; this.mesh.visible = false; for (let i = 0; i < n; i++) this.mesh.setColorAt(i, new THREE.Color(PAPER[i % PAPER.length])); }
  /** `n` pieces from one point; a few for a press, all of them for the opening. */
  fire(y: number, z: number, n = this.n, power = 1) { this.p = Array.from({ length: n }, () => { const a = Math.random() * 6.2832, r = Math.random() ** 0.6 * 1.5 * power; return { x: rnd(-0.25, 0.25), y, z: z + rnd(-0.1, 0.1), vx: Math.cos(a) * r, vy: rnd(1.9, 4.5) * power, vz: Math.sin(a) * r * 0.8, r: Math.random() * 6, s: rnd(4, 13), w: rnd(0.7, 1.5) }; }); this.live = this.mesh.visible = true; }
  update(dt: number) {
    if (!this.live) return; let up = 0; const o = this.o;
    for (let i = 0; i < this.n; i++) { const q = this.p[i]; if (!q || q.y < -2.2) { o.scale.setScalar(0); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); continue; } up++;
      const k = Math.exp(-1.9 * dt); q.vx *= k; q.vz *= k; q.vy = Math.max(-0.95, (q.vy - 6.2 * dt) * Math.exp(-0.5 * dt)); q.r += q.s * dt; q.x += (q.vx + Math.sin(q.r * 0.6) * 0.16) * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      o.position.set(q.x, q.y, q.z); o.rotation.set(q.r, q.r * 0.7, q.r * 0.3); o.scale.setScalar(q.w); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); }
    this.mesh.instanceMatrix.needsUpdate = true; if (!up) this.live = this.mesh.visible = false;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
