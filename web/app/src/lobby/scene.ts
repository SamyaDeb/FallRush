// The live 3D lobby: "The Big Drop". One colour family, a two-tone swirl, four rings, at most three others falling,
// and the player's Rushling on a stage with a hatch. START warms it up; a full match opens the hatch.
// Used by pages/lobby.ts, and by the prototype (tools/ui/lobby builds it into docs/media/ui/lobby.js).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RushlingRig } from '@site/three/Rushling';
import { PRESETS } from '@site/lib/presets';
import { Burst, Chest, thing, type Inside } from './chest';
import { COATS, type Theme } from './coats';
import { blend, RankUp } from './rankup';
import { sound } from './sound';
import { inside } from '../lib/turn';
import { FACE, loadTumble, TumbleRig } from './tumble';

type Mode = 'idle' | 'warm';
export type Colour = 'violet' | 'ocean' | 'sunset';
export type Pose = 'jump' | 'cheer' | 'dizzy' | 'run' | 'fall';
const THEMES: Record<Colour, Theme> = {
  violet: { a: '#7E4DFF', b: '#5522DD', far: '#C7ADFF', ring: '#E6D9FF', top: '#F7F1FF', side: '#3A189C', rim: '#FFD21F' },
  ocean: { a: '#25A6F5', b: '#0B74CC', far: '#A4E2FF', ring: '#D6F3FF', top: '#F2FBFF', side: '#0C4C9E', rim: '#FFD21F' },
  sunset: { a: '#FF9150', b: '#F05F33', far: '#FFD79A', ring: '#FFEBCB', top: '#FFF8EC', side: '#A8324A', rim: '#FFD21F' },
};
const TUBE = 6, LEN = 64, SLOPE = 0.045, STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Tumble's place while his files load: nothing to see. */
class Hold { group = new THREE.Group(); tilt = new THREE.Group(); constructor() { this.tilt.position.y = 0.5; } jump() {} cheer() {} hit() {} update() {} dispose() { this.group.removeFromParent(); } }
/** Tumble as a flat picture that hops like the others, only when his 3D files do not load. */
class Flat {
  group = new THREE.Group(); tilt = new THREE.Group(); private v = 0; private m: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; private t = 0;
  constructor(url: string, done: () => void) {
    const map = new THREE.TextureLoader().load(url, (x) => { const i = x.image as HTMLImageElement; this.m.scale.x = i.width / i.height; done(); }); map.colorSpace = THREE.SRGBColorSpace;
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15).translate(0, 0.575, 0), new THREE.MeshBasicMaterial({ map, transparent: true, fog: false, toneMapped: false, alphaTest: 0.05 })); this.tilt.position.y = 0.5; this.group.add(this.m);
  }
  jump(p = 1) { if (this.m.position.y <= 0) this.v = 3.2 * p; } cheer() { this.jump(0.9); } hit() { this.jump(0.5); }
  update(dt: number) { this.t += dt; this.v -= 9.5 * dt; const y = Math.max(0, this.m.position.y + this.v * dt); if (!y) this.v = Math.max(0, this.v); this.m.position.y = y; this.tilt.position.y = 0.5 + y; this.m.scale.y = 1 + Math.sin(this.t * 2.4) * 0.012; this.m.rotation.y = -this.group.rotation.y; }
  dispose() { this.m.geometry.dispose(); this.m.material.map?.dispose(); this.m.material.dispose(); this.group.removeFromParent(); }
}
const BACK = -4.2; // how far the camera stands back for a rank-up
const ease = (k: number, dt: number) => 1 - Math.exp(-k * dt), clamp = THREE.MathUtils.clamp;

export class LobbyScene {
  canvas = document.createElement('canvas');
  r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
  s = new THREE.Scene(); cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 120);
  rig!: RushlingRig; worn = -1; theme: Colour = 'violet'; mode: Mode = 'idle'; fps = 0;
  private host: HTMLElement | null = null; private raf = 0; private last = 0; private t = 0; private flow = 0; private speed = 1;
  private px = 0; private py = 0; private lx = 0; private ly = 0; private ratio = Math.min(2, devicePixelRatio || 1); private slow = 0; private before = 0; private tried = 0; private aim = 0.5; /* tall windows: see the whole stage, above the buttons */ private sharp = 1;
  private tube = new THREE.Group(); private stage = new THREE.Group(); private doors: THREE.Group[] = []; private open = 0; private wantOpen = 0; private bob = 0; private bobV = 0;
  private y = 0; private vy = 0; private air = false; private landed = false; private idleT = 2.5; private glance = 0; private glanceT = 0;
  private spot: THREE.Mesh; private done: (() => void) | null = null; private doneT = 0;
  private wall: THREE.ShaderMaterial; private rings: THREE.Mesh[] = []; private end: THREE.Mesh; private hemi = new THREE.HemisphereLight('#fff', '#fff', 1.1); private back = new THREE.DirectionalLight('#fff', 2.4);
  private mats: Record<'top' | 'side' | 'rim' | 'ring' | 'halo', THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.SpriteMaterial>;
  // the prize chest (chest.ts): it takes your Rushling's place on the stage
  private chest: Chest | null = null; private burst: Burst | null = null; private prize: THREE.Group | null = null; private hero: TumbleRig | null = null; private outT = -1; private from = new THREE.Vector3(); private heroUp = false; private heroV = 0; private sideTo = 0; private near = 0; private up = 0;
  // the rank-up (rankup.ts): your Rushling stays on the stage, the emblem hangs above
  private rise: RankUp | null = null; private rising = false; private riseDone: (() => void) | null = null;
  private fall: { rig: RushlingRig; d: number; x: number; y: number; v: number; spin: THREE.Vector3; wait: number }[] = [];

  constructor() {
    const { r, s } = this; r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture; s.environmentIntensity = 0.32; s.fog = new THREE.Fog('#fff', 16, LEN + 4);

    // The swirl is drawn by maths, not by a picture, so its edges stay sharp at any size.
    this.wall = new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, far: { value: new THREE.Color() }, flow: { value: 0 } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 p; uniform vec3 a, b, far; uniform float flow;
        void main(){ float d = -p.z, n = atan(p.y, p.x) / 6.2831853, m = fract(n);
          float w = min(fwidth(n), fwidth(m)) * 7. + fwidth(d) * .055, f = abs(fract(n * 7. + d * .055 + flow) - .5) * 2.;
          float e = mix(smoothstep(.5 - 1.2 * w, .5 + 1.2 * w, f), .5, smoothstep(.25, .6, w));
          float l = pow(smoothstep(12., ${(LEN - 10).toFixed(1)}, d), 1.3);
          gl_FragColor = vec4(mix(mix(a, b, e) * mix(.8, 1., smoothstep(6., 24., d)), far, l), 1.);
          #include <colorspace_fragment>
        }`,
    });
    const tube = this.tube; tube.position.set(0, 1, 3.4); tube.rotation.x = -SLOPE; s.add(tube);
    tube.add(new THREE.Mesh(new THREE.CylinderGeometry(TUBE, TUBE, LEN, 96, 64, true).rotateX(Math.PI / 2).translate(0, 0, -LEN / 2), this.wall));
    this.end = new THREE.Mesh(new THREE.CircleGeometry(TUBE + 1, 64).translate(0, 0, -LEN + 1), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false })); tube.add(this.end);

    const std = (rough: number) => new THREE.MeshStandardMaterial({ roughness: rough, fog: false });
    const g = document.createElement('canvas').getContext('2d')!; g.canvas.width = g.canvas.height = 256; const q = g.createRadialGradient(128, 128, 0, 128, 128, 128); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#ffffff90'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 256, 256);
    this.mats = { top: std(0.5), side: std(0.35), rim: std(0.25), ring: new THREE.MeshBasicMaterial({ toneMapped: false }), halo: new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(g.canvas), transparent: true, opacity: 0.45, depthWrite: false, fog: false, toneMapped: false }) };
    const halo = new THREE.Sprite(this.mats.halo as THREE.SpriteMaterial); halo.scale.setScalar(11); halo.position.z = -30; tube.add(halo);
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(TUBE - 0.35, 0.075, 12, 128), this.mats.ring); m.userData.d = 14 + i * 13; this.rings.push(m); tube.add(m); }

    // The stage: a ring with a hatch in the middle. The two doors hang from their outer edges.
    const P = (x: number, y: number) => new THREE.Vector2(x, y), R = 0.8, H = 0.46;
    const body = new THREE.Mesh(new THREE.LatheGeometry([P(H, -0.02), P(H, -0.16), P(R - 0.14, -0.2), P(R - 0.03, -0.12), P(R, -0.05)], 96), this.mats.side); body.material.side = THREE.DoubleSide;
    const top = new THREE.Mesh(new THREE.RingGeometry(H + 0.012, R, 96).rotateX(-Math.PI / 2), this.mats.top);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(R, 0.042, 16, 128).rotateX(Math.PI / 2), this.mats.rim); edge.position.y = -0.03;
    const inner = new THREE.Mesh(new THREE.TorusGeometry(H + 0.012, 0.012, 10, 96).rotateX(Math.PI / 2), this.mats.rim); this.stage.add(body, top, edge, inner);
    for (const k of [-1, 1]) { const d = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(H, H, 0.035, 64, 1, false, k < 0 ? Math.PI : 0, Math.PI), this.mats.top); d.position.set(k * H, -0.018, 0); m.position.x = -k * H; d.add(m); this.doors.push(d); this.stage.add(d); }
    this.spot = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(g.canvas), color: '#2A1250', transparent: true, depthWrite: false, fog: false })); this.spot.position.y = 0.006; this.stage.add(this.spot);
    this.stage.traverse((o) => { o.receiveShadow = true; }); s.add(this.stage);

    const key = new THREE.DirectionalLight('#FFF6E6', 2.1); key.position.set(-1.6, 3.6, 3.4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.normalBias = 0.012; key.shadow.bias = -0.0005;
    const c = key.shadow.camera; c.left = c.bottom = -1.5; c.right = c.top = 1.6; c.near = 1; c.far = 8; this.back.position.set(1.4, 2.2, -4); s.add(key, this.hemi, this.back);

    [1, 2, 3].forEach((i, k) => { const rig = new RushlingRig(PRESETS[i], { shadows: false }); s.add(rig.group); this.fall.push({ rig, d: 0, x: 0, y: 0, v: 0, spin: new THREE.Vector3(), wait: 1.2 + k * 2.6 }); rig.group.visible = false; });
    this.wear(0); this.paint('violet');
    addEventListener('pointermove', this.point);
    this.canvas.addEventListener('click', (e) => { const [x, y] = inside(e, this.canvas), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), this.cam); if (ray.intersectObject(this.rig.group, true).length) this.hop(); });
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.unmount(); });
  }

  // the size it is laid out in: a phone page may be turned (lib/turn.ts)
  private point = (e: PointerEvent) => { if (!this.host) return; const [x, y] = inside(e, this.host); this.px = clamp(x * 2 - 1, -1, 1); this.py = clamp(y * 2 - 1, -1, 1); };

  paint(k: Colour) {
    this.theme = k; this.coat(THEMES[k] ?? THEMES.violet);
  }
  private coat(t: Theme) {
    const u = this.wall.uniforms; u.a.value.set(t.a); u.b.value.set(t.b); u.far.value.set(t.far);
    (this.end.material as THREE.MeshBasicMaterial).color.set(t.far); (this.s.fog as THREE.Fog).color.set(t.far); this.s.background = new THREE.Color(t.far); this.hemi.color.set(t.far); this.hemi.groundColor.set(t.a); this.back.color.set(t.far);
    for (const n of ['top', 'side', 'rim', 'ring'] as const) this.mats[n].color.set(t[n]); this.mats.halo.color.set(t.far); if (STILL) this.draw();
  }
  /** 0–4 = the Rushlings; any other number needs `flat`, the picture of a character. */
  wear(i: number, flat?: string) {
    const own = i < 5; if (i === this.worn || (!own && !flat)) return; this.worn = i; const put = (x: unknown) => { this.rig?.dispose(); this.rig = x as RushlingRig; this.s.add(this.rig.group); if (!STILL) this.dropIn(); else if (this.host) { this.step(1 / 60); this.draw(); } };
    if (own) return put(new RushlingRig(PRESETS[i], { shadows: true }));
    put(new Hold()); loadTumble().then(() => { if (this.worn === i && !this.freed) put(new TumbleRig()); }, () => { if (this.worn === i && !this.freed) put(new Flat(flat!, () => { if (STILL) this.draw(); })); });
  }
  /** Moves the picture sideways by a part of its width (a screen with a list on the right shows the Rushling on the left). */
  shift(f: number) { this.side = this.sideTo = f; this.size(); }
  private side = 0; private freed = false;

  // ---- the chest: box → press, press, press → reveal → unbox
  /** The chest falls onto the stage in place of your Rushling. */
  box() {
    this.unbox(); this.chest = new Chest(); this.chest.group.position.z = -0.12; this.burst = new Burst(); this.s.add(this.chest.group, this.burst.mesh); this.rig.group.visible = false; this.outT = -1; this.mode = 'idle';
    if (STILL) this.still(); else { this.wantOpen = this.open = 0; this.chest.drop(); }
  }
  /** One press. Gives the number of presses so far. */
  press(): number { const c = this.chest; if (!c || c.opened) return 0; if (!c.landed) { c.slam(); this.bobV = -0.8; } c.hit(); if (c.hits < 3) { this.burst!.fire(0.5, 0.1, 10 + c.hits * 8, 0.55); sound('tap', c.hits); } else if (c.hits === 3) { sound('shake'); this.mode = 'warm'; } this.bobV = -0.3; if (STILL) this.still(); return c.hits; }
  /** The server did not give the prize: the chest shakes its head and is whole again. */
  refuse() { this.chest?.no(); this.mode = 'idle'; if (STILL) this.still(); }
  /** The lid flies open and the prize jumps out. */
  async reveal(p: Inside) {
    if (p.kind === 'character') await loadTumble().catch(() => {}); const c = this.chest; if (!c) return;
    c.open(STILL); this.mode = 'idle'; this.outT = 0; this.bobV = -0.7; sound('open'); this.from.set(0, 0.45, -0.12); this.heroUp = false;
    if (p.kind === 'character') { try { this.hero = new TumbleRig(); this.hero.tumble(2); this.heroV = 4.7; this.prize = this.hero.group; } catch { this.prize = thing({ ...p, kind: 'rank' }); } } else this.prize = thing(p);
    this.s.add(this.prize); if (STILL) { this.outT = 9; this.heroUp = true; this.still(); } else this.burst!.fire(0.55, -0.1);
  }
  unbox() { for (const x of [this.chest, this.burst]) x?.dispose(); if (this.hero) this.hero.dispose(); else this.prize?.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) { (x as THREE.MeshBasicMaterial | undefined)?.map?.dispose(); x?.dispose(); } }); this.prize?.removeFromParent(); if (this.chest) { this.near = this.up = 0; this.y = 0; this.dropIn(); if (STILL) { this.y = 0; this.air = false; } } this.chest = this.burst = this.prize = this.hero = null; this.outT = -1; }
  // ---- the rank-up: forge (while another screen covers the lobby) → climb → ground
  /** Builds both emblems ahead of time, so nothing stops for a moment when the rank-up starts. */
  forge(from: number, to: number): RankUp { if (this.rise?.from !== from || this.rise.to !== to) { this.ground(); this.rise = new RankUp(from, to, this.r); } return this.rise; }
  /** Plays the rank-up; done when the new emblem stands. */
  climb(from: number, to: number): Promise<void> {
    const c = this.forge(from, to); this.rising = true; this.burst?.dispose(); this.burst = new Burst(); c.group.position.set(0, 1.5, -0.5); this.s.add(c.group, this.burst.mesh); this.mode = 'idle'; this.y = this.vy = 0; this.air = false; this.near = BACK; this.coat(COATS[from]); this.rig.group.visible = true;
    return new Promise((ok) => { this.riseDone = ok; if (STILL) this.land(); });
  }
  /** Straight to the end of it. */
  land() { const c = this.rise; if (!c || !this.rising) return; for (let i = 0; i < 400 && !c.update(1 / 60, true).done; i++); this.coat(COATS[c.to]); if (c.to < 6) this.wantOpen = this.open = 0; this.rig.cheer(3, false); this.riseDone?.(); this.riseDone = null; if (STILL) this.still(); }
  /** Back to the plain lobby. */
  ground() { if (!this.rise) return; this.rise.dispose(); this.rise = null; this.riseDone?.(); this.riseDone = null; if (!this.rising) return; this.rising = false; this.burst?.dispose(); this.burst = null; this.near = 0; this.y = 0; this.air = false; this.wantOpen = this.open = 0; this.coat(THEMES[this.theme]); }
  private stepRise(dt: number) {
    const c = this.rise!, b = c.update(dt), six = c.to === 6, u = c.building; this.burst!.update(dt); this.coat(c.coat >= 1 ? COATS[c.to] : blend(COATS[c.from], COATS[c.to], c.coat));
    this.speed += ((c.rushing ? 9 : 1) - this.speed) * ease(c.rushing ? 9 : 3, dt); if (b.bump) { this.bobV = -0.7 * b.bump; if (b.bump > 0.9 && !six) this.rig.jump(0.35); } if (b.burst) this.burst!.fire(1.1, 0.8, b.done ? undefined : 50, b.done ? 1 : 0.8);
    // Unfallen: the hatch opens under you, and you stay up
    if (six) { this.wantOpen = u > -0.25 && u < 2.55 ? 1 : 0; const up = u > -0.1 ? 0.16 + Math.sin(this.t * 2.6) * 0.035 : 0; this.y += ((u < 2.6 ? up : 0) - this.y) * ease(u < 2.6 ? 5 : 9, dt); }
    if (b.done) { this.rig.cheer(3, false); this.rig.jump(0.7); this.riseDone?.(); this.riseDone = null; }
  }
  /** Moves the picture sideways without a jump. */
  glide(f: number) { this.sideTo = f; if (STILL) { this.side = f; this.size(); this.draw(); } }
  private still() { for (let i = 0; i < 50; i++) this.step(1 / 60); this.draw(); }
  /** What is on the stage now, as a picture of its own size (for the share card). `f` moves it sideways. */
  photo(w: number, h: number, f: number): HTMLCanvasElement {
    const out = document.createElement('canvas'); out.width = w; out.height = h; const side = this.side; this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = 32; this.cam.setViewOffset(w, h, w * f, 0, w, h); this.cam.updateProjectionMatrix(); this.cam.translateZ(-1); this.draw(); this.cam.translateZ(1); out.getContext('2d')!.drawImage(this.canvas, 0, 0); this.side = side; this.size(); this.draw(); return out;
  }
  /** One character holding one pose, as a picture of its own (the poster booth). `bg` is a lobby colour, a picture of the same size, or a rank-up: its emblem hangs behind the character, in its colours. */
  async hold(w: number, h: number, who: number, pose: Pose, bg: Colour | HTMLCanvasElement | RankUp): Promise<HTMLCanvasElement> {
    if (who > 4) await loadTumble(); if (this.freed) throw new Error('no 3D any more');
    const rig = (who > 4 ? new TumbleRig() : new RushlingRig(PRESETS[who], { shadows: true })) as RushlingRig, was = this.theme, seen = [this.rig, ...this.fall.map((f) => f.rig)].map((x) => [x.group, x.group.visible] as const), all = this.fall.map((f) => [f.rig.group, f.rig.group.position.clone(), f.rig.group.rotation.clone()] as const);
    const st = this.stage, at = [st.position.y, st.rotation.z], spot = this.spot.material as THREE.MeshBasicMaterial, op = spot.opacity, air = pose === 'jump' || pose === 'fall', rank = bg instanceof RankUp ? bg : null; let map: THREE.CanvasTexture | null = null, undo = () => {};
    try {
      if (typeof bg === 'string') this.paint(bg); else if (rank) { this.coat(COATS[rank.to]); undo = rank.show(); const e = rank.now; e.position.set(0, 1.35, -0.55); e.scale.setScalar(rank.to === 6 ? 0.44 : 0.48); this.s.add(e); } else { map = new THREE.CanvasTexture(bg as HTMLCanvasElement); map.colorSpace = THREE.SRGBColorSpace; this.s.background = map; this.tube.visible = false; }
      for (const [g] of seen) g.visible = false; st.position.y = st.rotation.z = 0; this.doors.forEach((d, i) => { d.rotation.z = rank?.to === 6 ? (i ? 1.45 : -1.45) : 0; }); st.visible = pose !== 'fall'; spot.opacity = pose === 'jump' ? 0.3 : 0.5;
      const G = rig.group; this.s.add(G); if (pose === 'jump' || pose === 'cheer') rig.cheer(9, false); if (pose === 'cheer' && who < 5) rig.pose = 'celebrate'; if (pose === 'dizzy') rig.hit(1.25);
      for (let i = 0; i < (pose === 'dizzy' ? 36 : 44); i++) rig.update(1 / 60, { run: pose === 'run' ? 1 : 0, ext: air ? { air: true, vy: pose === 'jump' ? 2 : -4, dive: 0 } : undefined } as never);
      G.position.set(0, pose === 'jump' ? (rank ? 0.08 : 0.17) : pose === 'run' ? 0.05 : 0, 0); G.rotation.set(0, -0.16, 0); if (pose === 'run') G.rotation.set(0.1, 0.75, -0.3); if (pose === 'dizzy') { if (who < 5) { G.rotation.set(0.75, 1.3, 0); G.position.set(0.2, 0.1, 0.05); } else { G.rotation.set(0.1, 0.15, 1.3); G.position.set(0.42, 0.34, 0.1); } } // on the back; Tumble on his side, his tail is in the way
      if (pose === 'fall') { G.rotation.set(0.25, -0.35, 2.55); G.position.set(0.28, 1.02, 0); } // head first
      // the others fall past, where the words and the stage leave room
      const spots: [number, number, number, number][] = rank ? (rank.to === 6 ? [[-0.92, 0.35, -0.9, 2.6], [1.0, 0.1, -1.3, -2.2]] : []) : pose === 'fall' ? [[-0.95, 0.1, -1.4, 0.9], [1.25, -0.05, -2.2, -2.2]] : [[1.05, 1.0, -1.1, -2.4]]; spots.forEach(([x, y, z, turn], i) => { const f = this.fall[(i + (who === this.fallWho(i) ? 1 : 0)) % 3].rig.group; f.position.set(x, y, z); f.rotation.set(0.3, -0.5, turn); f.visible = true; });
      this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = 32; this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); this.cam.position.set(0, 1.2, rank ? 5.3 : 4.9); this.cam.lookAt(0, rank ? 1.14 : 0.93, 0); this.draw();
      const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d')!.drawImage(this.canvas, 0, 0); return out;
    } finally { undo(); rig.dispose(); map?.dispose(); this.tube.visible = st.visible = true; [st.position.y, st.rotation.z] = at; spot.opacity = op; for (const [g, v] of seen) g.visible = v; for (const [g, p, r] of all) { g.position.copy(p); g.rotation.copy(r); } this.paint(was); if (this.host) { this.size(); this.draw(); } }
  }
  private fallWho(i: number) { return (PRESETS as object[]).indexOf(this.fall[i].rig.preset); }
  private stepBox(dt: number) {
    const c = this.chest!, out = this.outT >= 0; this.rig.group.visible = false;
    if (c.update(dt).land) { this.bobV = -0.8; sound('land'); } this.burst!.update(dt);
    const big = !!this.hero, k = out ? ease(4, dt) : 1; // the chest makes room for a character
    c.group.position.x += ((big && out ? -0.34 : 0) - c.group.position.x) * k; c.group.position.z += ((big && out ? -0.34 : -0.12) - c.group.position.z) * k; c.group.rotation.y += ((big && out ? 0.32 : this.lx * 0.5) - c.group.rotation.y) * ease(5, dt); c.group.position.y = this.stage.position.y; (this.spot.material as THREE.MeshBasicMaterial).opacity = 0.55;
    this.near += ((out ? -2.3 : c.hits >= 3 ? 1 : 0) - this.near) * ease(out ? 5 : 1.6, dt); this.up += (Number(out) - this.up) * ease(5, dt); // in close, then back and up, so the name has its own room
    if (!out || !this.prize) return; const t = (this.outT += dt), g = this.prize;
    if (this.hero) {
      const h = this.hero, x = Math.min(1, t / 0.9), e = { air: !this.heroUp, vy: this.heroV };
      if (!this.heroUp) { this.heroV -= 9.5 * dt; this.from.y += this.heroV * dt; if (this.heroV < 0 && this.from.y <= 0) { this.from.y = 0; this.heroUp = true; this.bobV = -0.9; e.air = false; h.hit(0.95); sound('land'); setTimeout(() => { if (this.hero === h) { h.show(FACE.wink, 0.8); h.cheer(2.4); h.jump(0.75); sound('prize'); } }, 950); } }
      g.position.set(0.24 * x, this.from.y + (this.heroUp ? this.stage.position.y : 0), -0.12 + 0.44 * x); g.scale.setScalar(Math.min(1, 0.35 + t * 1.6)); g.rotation.y = -0.12 + this.lx * 0.7;
      if (this.heroUp && Math.random() < dt * 0.3) h.jump(0.5); h.update(dt, this.heroUp && e.air === false ? undefined : { ext: e });
      if (STILL) { g.position.set(0.24, 0, 0.32); g.scale.setScalar(1); }
    } else {
      const q = Math.min(1, t / 0.55), pop = 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2; if (!this.heroUp && t > 0.5) { this.heroUp = true; sound('prize'); }
      g.position.set(0, 0.5 + 0.44 * pop + Math.sin(t * 1.7) * 0.025 * q, 0.05); g.scale.setScalar(Math.max(0.05, pop) * 1.08); g.rotation.set(0, (1 - q) ** 2 * -14 + Math.sin(t * 1.15) * 0.42 * q + this.lx * 0.5, Math.sin(t * 0.9) * 0.05);
    }
  }
  private hop(stars = 1.2) { if (this.air || this.chest || this.rising) return; this.rig.cheer(stars, false); this.rig.jump(0.6); }
  private dropIn() { this.y = 3.2; this.vy = -1; this.air = true; this.wantOpen = this.open = 0; }

  mount(el: HTMLElement, mode: Mode = 'idle') {
    this.host = el; if (this.canvas.parentNode !== el) el.prepend(this.canvas); this.mode = mode; this.size(); if (this.y < -1) this.dropIn();
    cancelAnimationFrame(this.raf); this.last = 0; if (STILL) { this.y = 0; this.air = false; for (let i = 0; i < 40; i++) this.step(1 / 60); this.draw(); } else { this.draw(); this.raf = requestAnimationFrame(this.loop); }
  }
  /** Stops, and leaves the last picture where it is: another screen covers it, and coming back shows no gap. */
  pause() { cancelAnimationFrame(this.raf); this.host = null; this.done = null; }
  unmount() { this.pause(); this.canvas.remove(); }
  /** Gives the graphics memory back (the game needs it). The scene cannot be used after this. */
  free() {
    this.freed = true; this.unbox(); this.ground(); this.unmount(); removeEventListener('pointermove', this.point); this.rig.dispose(); for (const f of this.fall) f.rig.dispose();
    this.s.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const x of [m.material].flat()) { (x as THREE.MeshBasicMaterial | undefined)?.map?.dispose(); x?.dispose(); } });
    this.s.environment?.dispose(); this.s.clear(); this.r.dispose(); this.r.forceContextLoss();
  }
  size() { if (!this.host) return; const b = { width: this.host.clientWidth, height: this.host.clientHeight }; this.r.setPixelRatio(1); this.r.setSize(Math.round(b.width * this.ratio), Math.round(b.height * this.ratio), false); this.view(); }
  /** Where the camera looks for this size of window; moving it does not touch the canvas. */
  private view() { if (!this.host) return; const b = { width: this.host.clientWidth, height: this.host.clientHeight }; const k = this.cam.aspect = b.width / b.height || 16 / 9; this.cam.fov = k < 1 ? 2 * THREE.MathUtils.RAD2DEG * Math.atan(0.287 / k) : 32; this.aim = k < 1 ? 0.5 - (1 - k) * 0.6 : 0.5; if (this.side) this.cam.setViewOffset(b.width, b.height, b.width * this.side, 0, b.width, b.height); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); if (STILL) this.draw(); }
  /** The match is full: hop, hatch open, fall out of sight. Resolves when the next screen should show. */
  launch() { if (STILL || !this.host || this.done) return Promise.resolve(); this.mode = 'idle'; this.y = Math.max(this.y, 0); this.vy = 2.5; this.air = true; this.wantOpen = 1; this.doneT = 1.05; return new Promise<void>((ok) => { this.done = ok; }); }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop); const ms = this.last ? now - this.last : 16; this.last = now;
    this.fps += (1000 / Math.max(ms, 1) - this.fps) * 0.05;
    // Weak machine: after about a second of slow frames, draw fewer pixels. If that does not help, the limit is elsewhere: go back to sharp.
    if (this.tried > 0 && (this.tried -= ms) <= 0 && this.fps < this.before * 1.15) { this.ratio = this.sharp; this.size(); this.slow = -1e9; }
    this.slow = ms > 24 && ms < 200 ? this.slow + 1 : Math.max(Math.min(this.slow, 0), this.slow - 0.5);
    if (this.slow > 50 && this.tried <= 0 && this.ratio > 1) { this.before = this.fps; this.sharp = this.ratio; this.ratio = Math.max(1, this.ratio - 0.4); this.slow = 0; this.tried = 2000; this.size(); }
    this.step(Math.min(0.05, ms / 1000)); this.draw();
  };

  private step(dt: number) {
    const warm = this.mode === 'warm', out = this.wantOpen > 0 && !this.rising, up = this.rising; this.t += dt;
    if (Math.abs(this.sideTo - this.side) > 0.001) { this.side += (this.sideTo - this.side) * ease(7, dt); this.view(); }
    if (!up) this.speed += ((out ? 4.5 : warm ? 2.4 : 1) - this.speed) * ease(2.5, dt); this.flow += dt * 0.05 * this.speed; this.wall.uniforms.flow.value = this.flow;
    for (const m of this.rings) { m.userData.d -= dt * 2.6 * this.speed; if (m.userData.d < 9) m.userData.d += 52; m.position.z = -m.userData.d; }

    // Your Rushling: falls in, lands, idles; gravity is its own so the landing can push the stage.
    let ext: { air: boolean; vy: number; dive: number } | undefined;
    if (this.air) {
      this.vy -= 9.5 * dt; this.y += this.vy * dt; ext = { air: true, vy: this.vy, dive: 0 };
      if (!out && this.y <= 0) { this.y = 0; this.air = false; this.bobV = -0.55; this.landed = true; ext = { air: false, vy: 0, dive: 0 }; }
    } else if (this.landed) { this.landed = false; this.idleT = 2.2; }
    this.open += (this.wantOpen - this.open) * ease(this.wantOpen ? 13 : 7, dt); this.doors[0].rotation.z = -this.open * 1.45; this.doors[1].rotation.z = this.open * 1.45;
    this.bobV += (-this.bob * 130 - this.bobV * 9) * dt; this.bob += this.bobV * dt; this.stage.position.y = this.bob + Math.sin(this.t * 1.1) * 0.012; this.stage.rotation.z = Math.sin(this.t * 0.7) * 0.008;

    if (!this.chest && !up && !this.air && !warm && (this.idleT -= dt) < 0) { const n = Math.random(); if (n < 0.3) this.rig.jump(0.5); else if (n < 0.5) this.hop(); else { this.glance = (Math.random() < 0.5 ? -1 : 1) * 0.55; this.glanceT = 1.3; } this.idleT = 3 + Math.random() * 3; }
    this.glanceT -= dt; const look = this.glanceT > 0 ? this.glance : this.px * 0.42; this.lx += (look - this.lx) * ease(6, dt); this.ly += (this.py - this.ly) * ease(4, dt);
    this.rig.update(dt, { run: warm && !this.air ? 0.75 : 0, ext } as never); const G = this.rig.group; G.position.y = this.y + (this.y >= 0 ? this.stage.position.y : 0); G.rotation.set(this.air ? 0 : this.ly * 0.06, -0.16 + this.lx + (out ? (1.05 - this.doneT) * 3 : 0), 0); G.visible = this.y > -3.2;
    const lift = this.y + Math.max(0, this.rig.tilt.position.y - 0.5); (this.spot.material as THREE.MeshBasicMaterial).opacity = out ? 0 : 0.5 / (1 + lift * 3);

    if (this.chest) this.stepBox(dt); else if (this.rising) this.stepRise(dt);

    // The others drop in from above the frame, beside your Rushling, and shrink into the light behind it.
    for (const f of this.fall) {
      const alone = !!this.chest || (up && this.rise!.to < 6); if (alone) f.rig.group.visible = false; // the chest and the emblem are alone on the stage
      if (f.wait > 0) { f.wait -= dt; if (f.wait <= 0) { const k = Math.random() < 0.5 ? -1 : 1; f.d = 6; f.x = k * (1.9 + Math.random() * 0.7); f.y = 2.6 + Math.random() * 0.5; f.v = 2.6 + Math.random(); f.spin.set(Math.random() - 0.5, k * 0.8, k * 0.9); f.rig.group.rotation.set(0.2, -k * 0.6, k * 0.3); } continue; }
      f.d += dt * f.v * (0.7 + 0.3 * this.speed); const u = (f.d - 6) / 46, g = f.rig.group; f.v += dt * 1.6; g.position.set(f.x * (1 + u * 1.2) * (1 - u), 0.6 - SLOPE * f.d + f.y * (1 - u) ** 6 * (1 - u), 3.4 - f.d); g.visible = !alone;
      g.rotation.x += f.spin.x * dt; g.rotation.y += f.spin.y * dt; g.rotation.z += f.spin.z * dt; f.rig.update(dt, { run: 0, ext: { air: true, vy: -3, dive: 0 } } as never);
      if (f.d > 51) { g.visible = false; f.wait = 0.6 + Math.random() * 3; }
    }

    this.cam.position.set(Math.sin(this.t * 0.25) * 0.05 + this.lx * 0.1, 1.02 - this.ly * 0.05 + (this.chest ? 0.12 : 0), 3.5 - this.near * 0.55); this.cam.lookAt(0, this.aim + (up ? 0.15 : 0) + (this.chest ? 0.14 + this.up * (this.cam.aspect < 1 ? 0.1 : 0.24) : 0), 0);
    if (this.done && (this.doneT -= dt) <= 0) { const d = this.done; this.done = null; d(); }
  }
  draw() { this.r.render(this.s, this.cam); }
  /** For the poster: the empty stage, without any Rushling. */
  poster(w = 1600) { const v = this.rig.group.visible; this.rig.group.visible = false; for (const f of this.fall) f.rig.group.visible = false; this.r.setSize(w, (w * 9) / 16, false); this.cam.aspect = 16 / 9; this.cam.updateProjectionMatrix(); this.cam.position.set(0, 1.02, 3.5); this.cam.lookAt(0, 0.5, 0); for (const m of this.rings) m.position.z = -m.userData.d; this.draw(); const u = this.canvas.toDataURL('image/png'); this.rig.group.visible = v; this.size(); return u; }
}
