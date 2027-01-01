// Three lobby backdrops: 'drop' (falling down a candy tunnel), 'machine' (inside the capsule machine), 'night' (a giant Rushling moon).
// Each leaves the middle calm and puts a round stage where the player's Rushling stands.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type SceneKey = 'drop' | 'machine' | 'night';
const V = THREE.Vector3, C = ['#FF3EA5', '#3FA9F5', '#FFD21F', '#5BE3B5', '#7B2FF7', '#FF8A3D', '#FF4D5E'];
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a), pick = <T,>(x: T[]) => x[Math.floor(Math.random() * x.length)];
const std = (color: string, rough = 0.3, x: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...x });

/** Many simple Rushlings in few draw calls: shell, dome, belt, screen, eyes, arms. */
class Crowd {
  m: THREE.Matrix4[] = []; c: string[] = []; e: string[] = [];
  add(p: THREE.Vector3, r: THREE.Euler, s: number, c = pick(C)) { this.m.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(r), new V(s, s, s))); this.c.push(c); this.e.push(pick(['#5BF0B5', '#58E1FF', '#FFB547', '#FF9AD6'])); }
  build(s: THREE.Scene, arms = true) {
    const n = this.m.length, L = (x: number, y: number, z: number, a = 1, b = 1, c = 1, rz = 0) => new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new V(a, b, c));
    const put = (g: THREE.BufferGeometry, mat: THREE.Material, l: THREE.Matrix4, col?: string[]) => { const i = new THREE.InstancedMesh(g, mat, n); this.m.forEach((m, k) => { i.setMatrixAt(k, m.clone().multiply(l)); if (col) i.setColorAt(k, new THREE.Color(col[k])); }); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; s.add(i); };
    const half = new THREE.SphereGeometry(0.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), cyl = new THREE.CylinderGeometry(0.5, 0.5, 0.26, 28), eye = new THREE.CapsuleGeometry(0.04, 0.09, 4, 8), arm = new THREE.CapsuleGeometry(0.07, 0.34, 4, 10);
    const dome = this.c.map((c, k) => (k % 2 ? '#ffffff' : '#' + new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.5).getHexString()));
    put(half, std('#ffffff', 0.25), L(0, 0.24, 0), dome);
    put(cyl, std('#ffffff', 0.25), L(0, 0.12, 0), dome); put(cyl, std('#ffffff', 0.28), L(0, -0.14, 0), this.c);
    put(new THREE.SphereGeometry(0.5, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), std('#ffffff', 0.28), L(0, -0.26, 0), this.c);
    put(new THREE.TorusGeometry(0.5, 0.03, 8, 36).rotateX(Math.PI / 2), std('#2A1250', 0.4), L(0, 0, 0));
    put(new THREE.SphereGeometry(0.34, 24, 16), std('#1B0E36', 0.12), L(0, 0.25, 0.25, 1.06, 0.74, 0.88));
    for (const x of [-0.12, 0.12]) put(eye, new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), L(x, 0.25, 0.545), this.e);
    if (arms) for (const x of [-1, 1]) put(arm, std('#ffffff', 0.3), L(x * 0.62, 0.02, 0, 1, 1, 1, x * -2.5), this.c);
  }
}
const stripes = (cols: string[], n = 1, vertical = false) => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!, k = cols.length * n; for (let i = 0; i < k; i++) { g.fillStyle = cols[i % cols.length]; const a = (i / k) * 512, w = 512 / k + 1; vertical ? g.fillRect(0, a, 512, w) : g.fillRect(a, 0, w, 512); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
const ball = (r: number) => new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshPhysicalMaterial({ map: stripes(['#F0147D', '#F0147D', '#FFD21F', '#F0147D', '#F0147D', '#ffffff'], 1, true), roughness: 0.18, clearcoat: 1 }));
const starGeo = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.46 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 5 }); g.center(); return g; })();
const star = (r: number) => { const m = new THREE.Mesh(starGeo, new THREE.MeshPhysicalMaterial({ color: '#FFC91F', roughness: 0.2, clearcoat: 1, emissive: '#FF9A00', emissiveIntensity: 0.35 })); m.scale.setScalar(r); return m; };
const mallet = (r: number) => { const g = new THREE.Group(), h = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.1, 12, 36).rotateZ(Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: stripes(['#F0147D', '#FFD21F'], 3, true), roughness: 0.25, clearcoat: 0.8 })), s = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3, 20), std('#4B1FA8')); s.position.y = -1.6; g.add(h, s); g.scale.setScalar(r); return g; };
const ring = (r: number) => new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.3, 24, 64), new THREE.MeshPhysicalMaterial({ map: (() => { const t = stripes(['#F0147D', '#FFD21F'], 4); return t; })(), roughness: 0.2, clearcoat: 1 }));
const spin = <T extends THREE.Object3D>(o: T) => { o.rotation.set(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)); return o; };
const glow = (color: string, size: number, p: THREE.Vector3, op = 1) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!, r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, '#fff'); r.addColorStop(0.3, color); r.addColorStop(1, color + '00'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: op, fog: false })); s.scale.setScalar(size); s.position.copy(p); return s; };

/** The round stage the player stands on; its top is at y = 0. */
function stage(s: THREE.Scene, top: string, side: string, rim: string, lights = 20) {
  const g = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.35, 0.5, 96), [std(side, 0.35), std(top, 0.45), std(side)]); t.position.y = -0.25;
  const r = new THREE.Mesh(new THREE.TorusGeometry(2.48, 0.12, 20, 120).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: rim, roughness: 0.2, clearcoat: 1 })); r.position.y = -0.04;
  const i = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.6, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: rim })); i.position.y = 0.006; g.add(t, r, i);
  for (let k = 0; k < lights; k++) { const a = (k / lights) * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFF0B0').multiplyScalar(1.7), toneMapped: false })); b.position.set(Math.cos(a) * 2.44, -0.28, Math.sin(a) * 2.44); g.add(b); }
  g.traverse((o) => { o.receiveShadow = true; }); s.add(g);
}

export function renderScene(key: SceneKey, w: number, h: number) {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(w, h, false); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.06; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, w / h, 0.1, 400), crowd = new Crowd(); let bloom = 0.22, th = 1.25;
  s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture;
  const sun = (c: string, i: number, p: [number, number, number], size = 14) => { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.normalBias = 0.03; l.shadow.bias = -0.0005; const q = l.shadow.camera; q.left = q.bottom = -size; q.right = q.top = size; q.near = 0.1; q.far = 80; s.add(l); return l; };
  cam.position.set(0, 2.15, 9.2); cam.lookAt(0, 1.55, 0);

  if (key === 'drop') {
    // A twisting candy tunnel with a bright way out. Everyone is falling into it, except you.
    s.fog = new THREE.Fog('#FF8FD0', 26, 125); s.background = new THREE.Color('#FFC2E4'); s.environmentIntensity = 0.28;
    const g = new THREE.CylinderGeometry(11, 11, 130, 160, 200, true), p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const d = 65 - p.getY(i), b = Math.max(0, d - 10) / 110; uv.setX(i, uv.getX(i) * 3 + d * 0.021); p.setX(i, p.getX(i) * (1 + 0.07 * Math.sin(d * 0.5)) + 9 * b * b); p.setZ(i, p.getZ(i) * (1 + 0.07 * Math.sin(d * 0.5)) - 7 * b * b); }
    g.computeVertexNormals(); const t = new THREE.Mesh(g, std('#ffffff', 0.38, { map: stripes(['#FF3EA5', '#7B2FF7', '#FFC91F', '#FF6FC0', '#3F8CF5', '#5BE3B5']), side: THREE.BackSide })); t.rotation.x = Math.PI / 2; t.position.set(0, 2, -53); t.receiveShadow = true; s.add(t);
    for (let i = 0; i < 7; i++) { const d = 14 + i * 12, b = Math.max(0, d - 10) / 110, k = new THREE.Mesh(new THREE.TorusGeometry(10.2, 0.28, 16, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFE58A').multiplyScalar(1.5), toneMapped: false })); k.position.set(9 * b * b, 2 + 7 * b * b, 12 - d); s.add(k); }
    s.add(glow('#FFE9A0', 34, new V(6.5, 6.6, -92)), new THREE.HemisphereLight('#FFF4FB', '#8A4BE8', 0.75)); sun('#FFF2D6', 1.55, [3, 9, 9], 12);
    for (let i = 0; i < 92; i++) { const d = rnd(6, 82), b = Math.max(0, d - 10) / 110, a = rnd(0, 6.283), q = rnd(d < 24 ? 5.4 : 1.4, 9); crowd.add(new V(9 * b * b + Math.cos(a) * q * 1.05, 2 + 7 * b * b + Math.sin(a) * q * 0.9, 9 - d), new THREE.Euler(rnd(-1, 1), rnd(-0.9, 0.9), rnd(0, 6.28)), rnd(1, 1.6)); }
    for (let i = 0; i < 34; i++) { const d = rnd(14, 78), b = Math.max(0, d - 10) / 110, a = rnd(0, 6.283), q = rnd(5, 9), o = spin(pick([() => ball(rnd(0.7, 1.5)), () => star(rnd(0.5, 1)), () => mallet(rnd(0.6, 1)), () => ring(rnd(0.7, 1.3))])()); o.position.set(9 * b * b + Math.cos(a) * q, 2 + 7 * b * b + Math.sin(a) * q * 0.9, 9 - d); s.add(o); }
    stage(s, '#FFF3FA', '#FF3EA5', '#FFD21F');
  } else if (key === 'machine') {
    // Inside the capsule machine: a mountain of Rushlings waiting to be picked, under a claw and a bulb ring.
    s.background = new THREE.Color('#5A1FC9'); s.fog = new THREE.Fog('#5A1FC9', 16, 50); s.environmentIntensity = 0.26; bloom = 0.35;
    const H = (x: number, z: number) => -1.5 + Math.max(0, Math.hypot(x * 0.85, z * 0.8) - 4.2) * 0.62 + Math.sin(x * 1.3) * 0.28 + Math.cos(z * 1.1 + x) * 0.25;
    for (let i = 0; i < 1500; i++) { const x = rnd(-20, 20), z = rnd(-21, 4.5); if (Math.hypot(x, z) < 3.1) continue; const sc = rnd(1, 1.35); crowd.add(new V(x, H(x, z) - rnd(0, 0.5), z), new THREE.Euler(rnd(-0.7, 0.5), rnd(-0.9, 0.9) - x * 0.03, rnd(-1.1, 1.1)), sc); }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(23, 64, 40), new THREE.MeshPhysicalMaterial({ color: '#B98CFF', transparent: true, opacity: 0.16, roughness: 0.05, side: THREE.BackSide, clearcoat: 1, fog: false })); dome.position.y = -2; s.add(dome);
    for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 2 ? '#FFD21F' : '#FF7AC6').multiplyScalar(1.9), toneMapped: false, fog: false })); b.position.set(Math.cos(a) * 17, 9.4, -6 + Math.sin(a) * 13); s.add(b); }
    for (const y of [10.1, 8.7]) { const k = new THREE.Mesh(new THREE.TorusGeometry(17, 0.32, 16, 120).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#FF3EA5', roughness: 0.2, clearcoat: 1, fog: false })); k.scale.z = 0.765; k.position.set(0, y, -6); s.add(k); }
    for (const [x, z, k] of [[-7.2, -5, 1], [7.6, -7, 1.1]]) { const g = new THREE.Group(), mt = std('#FFC91F', 0.18, { metalness: 0.55 }), rod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 9, 16), std('#E9E2FF', 0.2, { metalness: 0.6 })), hub = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 20), mt); rod.position.y = 4.8; g.add(rod, hub);
      for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.12, 14, 30, 2.3), mt), w2 = new THREE.Group(); f.rotation.z = -1.2; f.position.set(0.25, -0.95, 0); w2.add(f); w2.rotation.y = (i / 4) * Math.PI * 2 + 0.5; g.add(w2); } g.position.set(x, 6.1, z); g.scale.setScalar(k); g.traverse((o) => { o.castShadow = true; }); s.add(g); crowd.add(new V(x, 4.7, z), new THREE.Euler(0.1, x < 0 ? 0.5 : -0.5, 0.25), 1.5, x < 0 ? '#3FA9F5' : '#FFD21F'); }
    for (const [c, x, y] of [['#FF5DB8', -19, 7], ['#58C8FF', 19, 8], ['#FFD86B', -9, 13], ['#8BFFD6', 10, 13]] as const) s.add(glow(c, 17, new V(x, y, -28), 0.35));
    s.add(new THREE.HemisphereLight('#FFE3FA', '#3A0F96', 0.6)); sun('#FFF1DA', 1.5, [-4, 14, 9], 20); const pt = new THREE.PointLight('#FF6EC7', 60, 30); pt.position.set(9, 5, -3); s.add(pt);
    stage(s, '#FFF0C2', '#7B2FF7', '#5BE3B5');
  } else {
    // Party night: a giant Rushling looks over the clouds while the others rain down.
    const c = document.createElement('canvas'); c.width = 4; c.height = 512; const g2 = c.getContext('2d')!, gr = g2.createLinearGradient(0, 0, 0, 512); [['#1B0B4F', 0], ['#4A179E', 0.34], ['#B62DB0', 0.6], ['#FF7AA8', 0.78], ['#FFC58A', 1]].forEach(([q, p]) => gr.addColorStop(p as number, q as string)); g2.fillStyle = gr; g2.fillRect(0, 0, 4, 512); const bt = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace; s.background = bt; s.environmentIntensity = 0.24; bloom = 0.35;
    const big = new THREE.Group(), R = 11, wm = new THREE.MeshPhysicalMaterial({ color: '#FFF6FF', roughness: 0.28, clearcoat: 1 }); const head = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), wm);
    const face = new THREE.Mesh(new THREE.SphereGeometry(R * 0.8, 64, 48), new THREE.MeshPhysicalMaterial({ color: '#1A0B3A', roughness: 0.14, clearcoat: 1 })); face.scale.set(1, 0.62, 0.7); face.position.set(0, 0.6, R * 0.5); big.add(head, face);
    const em = new THREE.MeshBasicMaterial({ color: new THREE.Color('#6BFFD0').multiplyScalar(1.5), toneMapped: false }); for (const x of [-1, 1]) { const e = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.42, 20, 48, Math.PI), em); e.position.set(x * 3.3, 0.9, R * 1.055); e.rotation.y = x * 0.18; big.add(e); }
    for (const x of [-1, 1]) { const q = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.75, 24, 64), std('#FFC91F', 0.22)); q.position.set(x * 3.5, 7.4, R * 0.66); q.rotation.x = -0.72; const l = new THREE.Mesh(new THREE.SphereGeometry(2.5, 40, 24), new THREE.MeshPhysicalMaterial({ color: '#3FC4FF', roughness: 0.08, clearcoat: 1, emissive: '#1B7BD8', emissiveIntensity: 0.4 })); l.scale.z = 0.4; l.position.copy(q.position); l.rotation.x = -0.72; big.add(q, l); }
    const strap = new THREE.Mesh(new THREE.TorusGeometry(R * 0.86, 0.7, 20, 120).rotateX(Math.PI / 2), std('#7A3F1C', 0.5)); strap.position.y = 6.6; strap.scale.set(0.98, 1, 0.98); big.add(strap); big.scale.setScalar(0.8); big.position.set(0, 5.7, -33); s.add(big);
    for (let i = 0; i < 420; i++) { const st = new THREE.Mesh(new THREE.SphereGeometry(rnd(0.05, 0.16), 6, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(pick(['#ffffff', '#FFE6A6', '#FFC6EC'])).multiplyScalar(1.6), toneMapped: false })); st.position.set(rnd(-75, 75), rnd(10, 46), -80); s.add(st); }
    const cl = std('#FF9AD0', 0.85, { emissive: '#8A2BB8', emissiveIntensity: 0.25 }); for (let i = 0; i < 260; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(rnd(1.4, 3.6), 24, 16), cl); const z = rnd(-42, -7); m.position.set(rnd(-34, 34), -5.2 + rnd(-1, 0.7) + (-z > 24 ? 0.6 : 0), z); m.scale.y = 0.62; s.add(m); }
    for (const [x, z, a, col] of [[-13, -20, -0.42, '#FF6EC7'], [13, -20, 0.42, '#FFD86B']] as const) { const b = new THREE.Mesh(new THREE.ConeGeometry(2.8, 34, 40, 1, true).translate(0, -17, 0).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); b.position.set(x, -4, z); b.rotation.z = -a; s.add(b); }
    const isl = (x: number, y: number, z: number, k: number, top: string, side: string) => { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.1, 0.5, 48), std(top, 0.4)), b = new THREE.Mesh(new THREE.ConeGeometry(2, 2.6, 48).rotateX(Math.PI), std(side, 0.4)); b.position.y = -1.5; const e = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.16, 16, 64).rotateX(Math.PI / 2), std('#FFD21F', 0.25)); e.position.y = 0.18; g.add(a, b, e); g.position.set(x, y, z); g.scale.setScalar(k); s.add(g); for (let i = 0; i < 3; i++) crowd.add(new V(x + (i - 1) * 1.1 * k, y + 0.95 * k, z + rnd(-0.4, 0.6)), new THREE.Euler(0, -x * 0.05 + rnd(-0.3, 0.3), rnd(-0.12, 0.12)), 1.15 * k); return g; };
    isl(-9.6, 1.2, -9, 1, '#5BE3B5', '#2F9C86'); isl(9.9, 1.9, -10, 1, '#FF7AC6', '#B52A86'); isl(-15.5, 6.2, -20, 1.2, '#58C8FF', '#2C62C9'); isl(16, 7.2, -21, 1.2, '#FFB547', '#C25A1C');
    for (let i = 0; i < 58; i++) { const z = rnd(-28, -3), x = rnd(4.2, 20) * (i % 2 ? 1 : -1); crowd.add(new V(x, rnd(0, 17), z), new THREE.Euler(rnd(-0.8, 0.8), rnd(-0.8, 0.8), rnd(0, 6.28)), rnd(0.7, 1.15)); }
    for (let i = 0; i < 18; i++) { const o = spin(pick([() => ball(rnd(0.5, 1)), () => star(rnd(0.4, 0.8)), () => mallet(rnd(0.5, 0.8)), () => ring(rnd(0.5, 0.9))])()); o.position.set(rnd(5, 18) * (i % 2 ? 1 : -1), rnd(2, 14), rnd(-24, -5)); s.add(o); }
    for (const [x, y, col] of [[-21, 15, '#FFD86B'], [20, 17, '#FF8AD0'], [-27, 23, '#7FE9FF'], [28, 24, '#9CFFCF']] as const) for (let i = 0; i < 46; i++) { const a = rnd(0, 6.283), q = rnd(1.4, 5), m = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.7 * (q / 4), 4, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2), toneMapped: false })); m.position.set(x + Math.cos(a) * q, y + Math.sin(a) * q, -48); m.rotation.z = a - Math.PI / 2; s.add(m); }
    s.add(new THREE.HemisphereLight('#FFC7F2', '#5A1FC9', 0.6)); sun('#FFE2C0', 1.25, [6, 10, 10], 18); const k = new THREE.DirectionalLight('#FF7AD0', 0.9); k.position.set(-10, 4, 3); s.add(k);
    stage(s, '#FFE9F7', '#3F1FA8', '#FF3EA5');
  }
  crowd.build(s);
  const fx = new EffectComposer(r, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 })); fx.setSize(w, h); fx.addPass(new RenderPass(s, cam)); fx.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), bloom, 0.55, th)); fx.addPass(new OutputPass()); fx.render();
  const u = r.domElement.toDataURL('image/png'); r.dispose(); r.forceContextLoss(); return u;
}
