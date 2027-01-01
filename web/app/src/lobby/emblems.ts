// Fall Rush rank emblems: 3D metal medals built from our own parts (capsule, star, mallets, wings, crown).
// Each rank adds to the silhouette, so it reads even at 32 px.
import * as THREE from 'three';

export type RankKey = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'ace' | 'unfallen';
export const RANKS: RankKey[] = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'ace', 'unfallen'];

interface Look { metal: string; light: string; enamel: string; enamel2: string; shell: string; face: string }
const LOOK: Record<RankKey, Look> = {
  bronze: { metal: '#A8603A', light: '#E0A178', enamel: '#4A2414', enamel2: '#6B3820', shell: '#C77A4E', face: '#FFC48A' },
  silver: { metal: '#9AA6B8', light: '#E9EFF8', enamel: '#2C3A55', enamel2: '#4B6188', shell: '#7F95B8', face: '#CFE4FF' },
  gold: { metal: '#D67A08', light: '#FFB52E', enamel: '#5A2E05', enamel2: '#8C4A08', shell: '#FFB300', face: '#FFF0B8' },
  platinum: { metal: '#8FC9C6', light: '#E4FFFC', enamel: '#07474C', enamel2: '#0E7A7C', shell: '#35D6C4', face: '#9CFFF0' },
  diamond: { metal: '#8E9BFF', light: '#E6E9FF', enamel: '#211A78', enamel2: '#4A3BE0', shell: '#6F7BFF', face: '#B9D2FF' },
  ace: { metal: '#CF7410', light: '#FFB83A', enamel: '#8C0F2E', enamel2: '#D21C46', shell: '#FF3357', face: '#FFD9A0' },
  unfallen: { metal: '#E08A12', light: '#FFC94A', enamel: '#4A0E8F', enamel2: '#8A2BFF', shell: '#FF3EA5', face: '#FFF3B8' },
};

const metal = (c: string, r = 0.24) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: r, clearcoat: 0.5, clearcoatRoughness: 0.2 });
const enamel = (c: string) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 });
const gem = (c: string) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.15, roughness: 0.05, clearcoat: 1, emissive: c, emissiveIntensity: 0.28, flatShading: true });

const poly = (pts: [number, number][]) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
const ring = (n: number, r: number, r2 = r, rot = 0): [number, number][] =>
  Array.from({ length: r2 === r ? n : n * 2 }, (_, i) => { const a = rot + (i / (r2 === r ? n : n * 2)) * Math.PI * 2 + Math.PI / 2, q = r2 === r || i % 2 === 0 ? r : r2; return [Math.cos(a) * q, Math.sin(a) * q]; });
const shield = (w: number, h: number): [number, number][] => [[-w * 0.62, h], [w * 0.62, h], [w, h * 0.5], [w, -h * 0.35], [0, -h * 1.12], [-w, -h * 0.35], [-w, h * 0.5]];
const scale = (p: [number, number][], k: number): [number, number][] => p.map(([x, y]) => [x * k, y * k]);

function plate(pts: [number, number][], depth: number, mat: THREE.Material, z = 0, bevel = 0.045, seg = 3) {
  const g = new THREE.ExtrudeGeometry(poly(pts), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: seg, curveSegments: 48 });
  const m = new THREE.Mesh(g, mat); m.position.z = z; m.castShadow = m.receiveShadow = true; return m;
}
/** A raised frame: outline with a hole. */
function frame(pts: [number, number][], k: number, depth: number, mat: THREE.Material, z: number) {
  const s = poly(pts); s.holes.push(new THREE.Path(scale(pts, k).reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 }), mat);
  m.position.z = z; m.castShadow = m.receiveShadow = true; return m;
}

/** The Rushling capsule: metal dome, coloured shell, dark screen with two lit eyes. */
function capsule(L: Look, s: number) {
  const g = new THREE.Group(), R = 0.5;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), metal(L.light, 0.16)); dome.position.y = 0.16;
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.3, 64), metal(L.light, 0.16)); mid.position.y = 0.02;
  const band = new THREE.Mesh(new THREE.TorusGeometry(R + 0.005, 0.045, 20, 80), metal(L.metal, 0.2)); band.rotation.x = Math.PI / 2; band.position.y = -0.13;
  const low = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.16, 64), enamel(L.shell)); low.position.y = -0.21;
  const bot = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 32, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), enamel(L.shell)); bot.position.y = -0.29;
  const face = new THREE.Shape(); const fw = 0.3, fh = 0.17, fr = 0.12;
  face.moveTo(-fw + fr, -fh); face.lineTo(fw - fr, -fh); face.quadraticCurveTo(fw, -fh, fw, -fh + fr); face.lineTo(fw, fh - fr); face.quadraticCurveTo(fw, fh, fw - fr, fh); face.lineTo(-fw + fr, fh); face.quadraticCurveTo(-fw, fh, -fw, fh - fr); face.lineTo(-fw, -fh + fr); face.quadraticCurveTo(-fw, -fh, -fw + fr, -fh);
  const screen = new THREE.Mesh(new THREE.ExtrudeGeometry(face, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 20 }), new THREE.MeshPhysicalMaterial({ color: '#170A2E', roughness: 0.16, clearcoat: 1 }));
  screen.position.set(0, 0.17, 0.43);
  const eye = new THREE.MeshBasicMaterial({ color: L.face, toneMapped: false });
  for (const x of [-0.13, 0.13]) { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.085, 6, 16), eye); e.position.set(x, 0.18, 0.565); e.scale.z = 0.35; g.add(e); }
  g.add(dome, mid, band, low, bot, screen); g.scale.set(s, s, s * 0.62);
  g.traverse((o) => { o.castShadow = true; }); return g;
}

/** Stepped wing blades, mirrored. */
function wings(L: Look, blades: number, len: number, y: number, z: number, second = false) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) for (let i = 0; i < blades; i++) {
    const l = len * (1 - i * 0.17), a = 0.5 - i * 0.24, h = 0.27;
    const b = plate([[0, -h / 2], [l * 0.82, -h * 0.2], [l, h * 0.95], [l * 0.72, h * 0.62], [0, h / 2]], 0.07, metal(second && i % 2 ? L.metal : L.light, 0.2), z - i * 0.035, 0.028);
    b.rotation.z = a; const w = new THREE.Group(); w.add(b); w.position.set(0.62, y - i * 0.25, 0); const k = new THREE.Group(); k.add(w); k.scale.x = sx; g.add(k);
  }
  return g;
}
function laurel(L: Look, r: number, n: number, z: number) {
  const g = new THREE.Group(), leaf = new THREE.Shape(); leaf.moveTo(0, 0); leaf.quadraticCurveTo(0.09, 0.11, 0, 0.3); leaf.quadraticCurveTo(-0.09, 0.11, 0, 0);
  const geo = new THREE.ExtrudeGeometry(leaf, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.014, bevelSegments: 2 }), m = metal(L.light, 0.22);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) for (const o of [0, 1]) {
    const a = -Math.PI / 2 + s * (0.34 + (i / n) * 2.0), e = new THREE.Mesh(geo, m);
    e.position.set(Math.cos(a) * r, Math.sin(a) * r, z + o * 0.03); e.rotation.z = a - Math.PI / 2 + s * (Math.PI / 2) + (o ? 0.55 : -0.5) * s; e.scale.setScalar(1 - i * 0.045); e.castShadow = true; g.add(e);
  }
  return g;
}
/** Our toy "weapon": the striped mallet that bonks players in Capsule Run. */
function mallets(L: Look, z: number) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const m = new THREE.Group(), stick = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.3, 24), metal(L.metal, 0.25));
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.34, 12, 36), enamel(L.shell)); head.rotation.z = Math.PI / 2; head.position.y = 1.15;
    m.add(stick, head);
    for (const x of [-0.17, 0.17]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 14, 40), metal(L.light, 0.18)); t.rotation.y = Math.PI / 2; t.position.set(x, 1.15, 0); m.add(t); }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 24, 16), metal(L.light, 0.18)); knob.position.y = -1.15; m.add(knob);
    m.rotation.z = s * 0.82; m.position.z = z; m.traverse((o) => { o.castShadow = true; }); g.add(m);
  }
  return g;
}
function star(L: Look, r: number, z: number, mat: THREE.Material = metal(L.light, 0.14)) { return plate(ring(5, r, r * 0.46), 0.05, mat, z, 0.03, 2); }
function crown(L: Look, y: number, z: number, s: number) {
  const g = new THREE.Group();
  g.add(plate([[-0.52, 0], [-0.64, 0.5], [-0.3, 0.26], [0, 0.66], [0.3, 0.26], [0.64, 0.5], [0.52, 0]], 0.12, metal(L.light, 0.13), 0, 0.04));
  g.add(plate([[-0.54, -0.12], [0.54, -0.12], [0.54, 0.03], [-0.54, 0.03]], 0.16, metal(L.metal, 0.18), 0, 0.03));
  for (const [x, yy] of [[-0.64, 0.56], [0, 0.73], [0.64, 0.56]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), gem(L.shell)); b.position.set(x, yy, 0.08); g.add(b); }
  const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), gem(L.shell)); c.position.set(0, 0.2, 0.17); g.add(c);
  g.position.set(0, y, z); g.scale.setScalar(s); return g;
}
function gems(L: Look, pts: [number, number][], z: number, s = 0.1) { const g = new THREE.Group(); for (const [x, y] of pts) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(s, 0), gem(L.enamel2)); o.position.set(x, y, z); o.scale.z = 0.6; g.add(o); } return g; }
function rivets(L: Look, n: number, r: number, z: number) { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.PI / n, m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 18, 12), metal(L.light, 0.2)); m.position.set(Math.cos(a) * r, Math.sin(a) * r, z); g.add(m); } return g; }
function ribbon(L: Look, y: number, z: number) {
  const g = new THREE.Group(), e = enamel(L.enamel2), d = enamel(L.enamel);
  g.add(plate([[-0.82, -0.17], [0.82, -0.17], [0.82, 0.17], [-0.82, 0.17]], 0.07, e, 0.1, 0.02));
  for (const s of [-1, 1]) { const p: [number, number][] = [[0.66, -0.3], [1.28, -0.3], [1.12, -0.13], [1.28, 0.04], [0.66, 0.04]]; const q = (s < 0 ? p.map(([x, yy]) => [-x, yy]).reverse() : p) as [number, number][]; g.add(plate(q, 0.04, d, 0, 0.02)); }
  const st = star(L, 0.15, 0.2); g.add(st); g.position.set(0, y, z); return g;
}

/** Every piece has a name, so the rank-up (rankup.ts) can bring them in one by one. */
export function buildEmblem(k: RankKey) {
  const L = LOOK[k], g = new THREE.Group(), M = metal(L.metal), H = metal(L.light, 0.17), E = enamel(L.enamel), E2 = enamel(L.enamel2);
  const put = (o: Record<string, THREE.Object3D>) => { for (const [n, x] of Object.entries(o)) { x.name = n; g.add(x); } }, at = <T extends THREE.Object3D>(o: T, y: number, z?: number) => { o.position.y = y; if (z != null) o.position.z = z; return o; };
  if (k === 'bronze') {
    const c = ring(72, 1); put({ plate: plate(c, 0.16, M), enamel: plate(scale(c, 0.8), 0.06, E, 0.16, 0.02), frame: frame(scale(c, 0.98), 0.84, 0.08, H, 0.16), rivets: rivets(L, 8, 0.9, 0.3), capsule: at(capsule(L, 0.98), 0.06, 0.3) });
  } else if (k === 'silver') {
    const c = shield(0.98, 0.98); put({ plate: plate(c, 0.16, M), enamel: plate(scale(c, 0.8), 0.06, E, 0.16, 0.02), frame: frame(c, 0.84, 0.08, H, 0.17), capsule: at(capsule(L, 0.96), 0, 0.3), star: at(star(L, 0.27, 0.3), 1.02) });
  } else if (k === 'gold') {
    const c = shield(0.9, 0.9), cp = at(capsule(L, 0.96), 0, 0.36); cp.scale.multiplyScalar(0.92);
    put({ mallets: mallets(L, -0.02), plate: plate(c, 0.18, M, 0.05), enamel: plate(scale(c, 0.8), 0.06, E, 0.22, 0.02), frame: frame(c, 0.84, 0.09, H, 0.22), capsule: cp, star: at(star(L, 0.3, 0.36), 0.96) });
  } else if (k === 'platinum') {
    const c = ring(8, 0.98, undefined, Math.PI / 8); put({ laurel: laurel(L, 1.1, 8, 0.02), burst: plate(ring(8, 1.34, 0.92), 0.12, M, -0.06), plate: plate(c, 0.16, H, 0.08), enamel: plate(scale(c, 0.84), 0.06, E2, 0.22, 0.02), frame: frame(c, 0.86, 0.08, M, 0.24), gems: gems(L, [[0, 1.12], [1.12, 0], [-1.12, 0], [0, -1.12]], 0.16, 0.12), capsule: at(capsule(L, 0.94), 0.04, 0.38) });
  } else if (k === 'diamond') {
    const c = ring(6, 1.02); put({ wings: wings(L, 3, 1.3, 0.34, -0.02, true), burst: plate(ring(6, 1.42, 0.86), 0.14, M, -0.02, 0.05, 1), plate: plate(c, 0.16, H, 0.12, 0.05, 1), enamel: plate(scale(c, 0.84), 0.06, E2, 0.26, 0.02, 1), frame: frame(c, 0.86, 0.08, M, 0.28), gems: gems(L, [[0, 1.2], [0, -1.2]], 0.2, 0.17), capsule: at(capsule(L, 0.92), 0.04, 0.42) });
  } else if (k === 'ace') {
    const r = ring(72, 0.96); put({ wings: wings(L, 4, 1.2, 0.5, -0.1, true), burst: plate(ring(8, 1.42, 0.88), 0.12, H, -0.04, 0.05, 1), burst2: plate(ring(8, 1.24, 0.82, Math.PI / 8), 0.12, E2, 0.05, 0.03, 1), plate: plate(r, 0.16, M, 0.14), enamel: plate(scale(r, 0.84), 0.06, E, 0.3, 0.02), frame: frame(r, 0.86, 0.09, H, 0.3), capsule: at(capsule(L, 0.98), 0.1, 0.44), ribbon: ribbon(L, -0.78, 0.42), star: at(star(L, 0.3, 0.34), 1.02) });
  } else {
    const r = ring(72, 0.98); put({ wings: wings(L, 4, 1.4, 0.62, -0.14, false), laurel: laurel(L, 1.12, 8, 0.1), burst: plate(ring(12, 1.44, 1.06), 0.12, H, -0.06, 0.05, 1), burst2: plate(ring(12, 1.24, 0.96, Math.PI / 12), 0.12, E2, 0.05, 0.03, 1), plate: plate(r, 0.16, M, 0.16), enamel: plate(scale(r, 0.84), 0.06, E, 0.32, 0.02), frame: frame(r, 0.86, 0.1, H, 0.32), capsule: at(capsule(L, 1), 0.02, 0.48), crown: crown(L, 1.02, 0.26, 0.92), ribbon: ribbon(L, -0.86, 0.5) });
  }
  return g;
}

/** Studio lighting for metal: dark room, two soft strips and a warm floor, so edges catch light. */
export function studio(r: THREE.WebGLRenderer, room = '#2A2733') {
  const s = new THREE.Scene(); s.background = new THREE.Color(room);
  const box = (c: string, i: number, p: [number, number, number], z: [number, number, number]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...z), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(...p); s.add(m); };
  box('#FFFFFF', 9, [0, 6, 2], [7, 0.2, 4]); box('#FFF1D8', 7, [-6, 2, 3], [0.2, 5, 3]); box('#CFE0FF', 4, [6, 1, 3], [0.2, 5, 2]); box('#FFFFFF', 3, [0, 1.5, 8], [5, 1.2, 0.2]); box('#3A2A55', 1.2, [0, -6, 0], [14, 0.2, 14]);
  const t = new THREE.PMREMGenerator(r).fromScene(s, 0.02).texture; return t;
}
