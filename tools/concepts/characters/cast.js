// The cast. Body space as in the game: feet on y = 0, height 1, torso inside the 0.31 m capsule, front = +Z.
import * as THREE from 'three';
import { smin, smax, clamp, step, sph, ell, cone, chain, box, ring, seam, sculpt } from './sdf.js';
import { toy, SURF as S } from './skin.js';
const P = (o) => new THREE.MeshPhysicalMaterial(o), { abs, sin, cos, hypot, atan2, exp, max, min, PI } = Math;
const M = {
  brass: P({ color: '#D9A93A', metalness: 1, roughness: 0.28 }), steel: P({ color: '#C4CBDA', metalness: 1, roughness: 0.3 }), ink: P({ color: '#2B1B45', roughness: 0.5, clearcoat: 0.3 }),
  screen: P({ color: '#150D26', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }), tooth: P({ color: '#FFF8E6', roughness: 0.25, clearcoat: 0.6 }), mouth: P({ color: '#7A2036', roughness: 0.45, clearcoat: 0.4 }),
  tongue: P({ color: '#E0657C', roughness: 0.4, clearcoat: 0.5 }), leather: P({ color: '#6B432A', roughness: 0.7 }), lens: P({ color: '#4FA9D8', roughness: 0.05, metalness: 0.2, clearcoat: 1 }), claw: P({ color: '#F1E4C8', roughness: 0.35, clearcoat: 0.4 }),
  red: P({ color: '#D9485A', roughness: 0.3, clearcoat: 0.7 }), yellow: P({ color: '#F2C53D', roughness: 0.3, clearcoat: 0.7 }), blush: P({ color: '#F08FA6', roughness: 0.6 }),
};
const led = (c) => P({ color: '#111', emissive: c, emissiveIntensity: 1.5, roughness: 0.4 });
const add = (g, geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r); Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
const SG = new THREE.SphereGeometry(1, 40, 28), tube = (pts, r, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 14);
const band = (v, at, w, e = 0.006) => step(w + e, w - e, abs(v - at)); // soft-edged colour band
const B = [-0.42, 0.42, -0.02, 1.12, -0.42, 0.46];

/** The brass wind-up key every toy has on its back. */
function key(g, y = 0.5, z = -0.29) {
  const k = new THREE.Group(); k.position.set(0, y, z); g.add(k);
  add(k, new THREE.CylinderGeometry(0.045, 0.05, 0.03, 24), M.steel, [0, 0, 0], [PI / 2, 0, 0]); add(k, new THREE.CylinderGeometry(0.02, 0.02, 0.12, 16), M.brass, [0, 0, -0.06], [PI / 2, 0, 0]);
  for (const s of [-1, 1]) add(k, new THREE.TorusGeometry(0.058, 0.019, 14, 32), M.brass, [s * 0.07, 0, -0.13], [0, 0, 0], [1.12, 0.92, 1]);
}
/** A glossy toy eye: painted iris under a clear coat. */
function eyeTex(iris, slit) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), X = 256, Y = 256;
  x.fillStyle = '#FFFDF6'; x.fillRect(0, 0, 1024, 512);
  const g = x.createRadialGradient(X, Y, 20, X, Y, 104); g.addColorStop(0, iris[0]); g.addColorStop(0.7, iris[1]); g.addColorStop(1, iris[2]);
  x.fillStyle = g; x.beginPath(); x.arc(X, Y, 104, 0, 7); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 2; for (let i = 0; i < 60; i++) { const a = i * 0.1047; x.beginPath(); x.moveTo(X + cos(a) * 58, Y + sin(a) * 58); x.lineTo(X + cos(a) * 96, Y + sin(a) * 96); x.stroke(); }
  x.fillStyle = '#120A1C'; x.beginPath(); x.ellipse(X, Y, slit ? 38 : 62, slit ? 74 : 62, 0, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.arc(X + 34, Y - 40, 22, 0, 7); x.fill(); x.beginPath(); x.arc(X - 34, Y + 36, 9, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function eyes(g, p, r, iris, { slit = false, yaw = 0.25, pitch = 0 } = {}) {
  const m = P({ map: eyeTex(iris, slit), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 });
  for (const s of [-1, 1]) add(g, SG, m, [s * p[0], p[1], p[2]], [pitch, s * yaw, 0], r);
}
/** Glowing ^ ^ eyes that sit on a surface: strokes pushed through `body`. */
const caret = (body, cx, cy, w, h, t, up) => (x, y, z) => { const a = abs(x) - cx; const d = min(cone(a, y, 0, [-w, cy - h, 0], [0, cy + h, 0], t, t), cone(a, y, 0, [w, cy - h, 0], [0, cy + h, 0], t, t)); return z < 0.02 ? 1 : max(d, abs(body(x, y, z) - up) - 0.004); };
const toes = (g, x, z, y, n = 3, r = 0.024) => { for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.42; add(g, SG, M.claw, [s * x + sin(a) * 0.11, y, z + cos(a) * 0.1], [0, a, 0], [r, r * 0.85, r * 1.5]); } };
const body = (x, y, z, lo = 0.29, hi = 0.28) => cone(x, y, z, [0, 0.38, 0], [0, 0.7, 0], lo, hi);

export const CAST = {
  Rushling(g) {
    const m = toy(['#E94C9B', '#F4C63A', '#F7F4F8'], [0, 0, 0], [0.24, 0.3, 0.26], [0, 0, 0], { coat: 1, coatRough: 0.08 });
    const cap = (x, y, z) => cone(x, y, z, [0, 0.4, 0], [0, 0.69, 0], 0.3, 0.3);
    add(g, sculpt((x, y, z) => cap(x, y, z) + 2 * seam(y), B, (x, y) => (y > 0.54 ? [0, 0, 1] : [1, 0, 0])), m);
    add(g, sculpt((x, y, z) => ring(x, y, z, 0.54, 0.3, 0.013), [-0.34, 0.34, 0.5, 0.58, -0.34, 0.34], null, 0.007), M.steel);
    const face = (o, w, h, r) => (x, y, z) => (z < 0 ? 1 : smax(cap(x, y, z) - o, box(x, y, 0, 0, 0.725, 0, w, h, 1, r), 0.012));
    add(g, sculpt(face(0.004, 0.2, 0.115, 0.08), B, null, 0.01), M.steel); add(g, sculpt(face(0.012, 0.183, 0.098, 0.07), B, null, 0.01), M.screen);
    add(g, sculpt(caret(cap, 0.082, 0.735, 0.036, 0.02, 0.0125, 0.014), [-0.2, 0.2, 0.66, 0.8, 0.1, 0.36], null, 0.005), led('#5BF0B5'));
    const bolt = [[0.03, 0.47], [-0.055, 0.345], [-0.004, 0.345], [-0.03, 0.235], [0.062, 0.375], [0.008, 0.375], [0.05, 0.47]];
    const poly = (x, y) => { let d = 9, s = 1; for (let i = 0, j = 6; i < 7; j = i++) { const [ax, ay] = bolt[i], [bx, by] = bolt[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)); d = min(d, hypot(wx - ex * t, wy - ey * t)); const a = y >= ay, b = y < by, c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s; } return s * d; };
    add(g, sculpt((x, y, z) => (z < 0 ? 1 : smax(poly(x, y) - 0.004, cap(x, y, z) - 0.014, 0.008)), [-0.1, 0.1, 0.2, 0.5, 0.15, 0.36], () => [0, 1, 0], 0.006), m);
    for (const s of [-1, 1]) {
      add(g, sculpt((x, y, z) => { const a = s * x; return chain(a, y, z, [[0.285, 0.56, 0, 0.042], [0.37, 0.47, 0.03, 0.04], [0.385, 0.34, 0.07, 0.04]]) + 0.004 * sin(y * 190); }, s > 0 ? [0.22, 0.46, 0.27, 0.64, -0.08, 0.16] : [-0.46, -0.22, 0.27, 0.64, -0.08, 0.16], () => [0, 0, 1], 0.007), m);
      add(g, sculpt((x, y, z) => { const a = s * x; return smin(ell(a, y, z, 0.385, 0.29, 0.09, 0.062, 0.068, 0.06), cone(a, y, z, [0.35, 0.3, 0.13], [0.33, 0.32, 0.16], 0.024, 0.022), 0.03); }, s > 0 ? [0.27, 0.48, 0.2, 0.4, 0, 0.21] : [-0.48, -0.27, 0.2, 0.4, 0, 0.21], () => [0, 0, 1], 0.008), m);
      add(g, sculpt((x, y, z) => max(ell(s * x, y, z, 0.12, 0.055, 0.045, 0.085, 0.075, 0.125), 0.004 - y), s > 0 ? [0.02, 0.22, -0.01, 0.15, -0.1, 0.19] : [-0.22, -0.02, -0.01, 0.15, -0.1, 0.19], null, 0.009), M.ink);
      const lp = [s * 0.098, 0.905, 0.205], lr = [-0.75, s * 0.32, 0];
      add(g, new THREE.TorusGeometry(0.068, 0.018, 16, 36), M.brass, lp, lr); add(g, SG, M.lens, lp, lr, [0.066, 0.066, 0.02]);
    }
    add(g, sculpt((x, y, z) => max(abs(cap(x, y, z) - 0.006) - 0.007, abs(y - 0.862 - z * 0.13) - 0.022), [-0.33, 0.33, 0.78, 0.95, -0.33, 0.33], null, 0.0055), M.leather);
    key(g); return [m];
  },

  Dino(g) {
    const m = toy(['#74A860', '#D9793F', '#EADFB0'], [S.scales, S.grain, S.grain], [0.5, 0.45, 0.55], [0, 0, 0], { coat: 0.35 });
    const jaw = (x, z) => 0.655 + 0.9 * x * x - 0.05 * step(0.15, 0.4, z);
    const f = (x, y, z) => {
      const a = abs(x); let d = cone(x, y, z, [0, 0.34, 0], [0, 0.6, 0], 0.285, 0.235);
      d = smin(d, ell(x, y, z, 0, 0.77, 0.02, 0.25, 0.215, 0.24), 0.1); d = smin(d, ell(x, y, z, 0, 0.695, 0.2, 0.2, 0.125, 0.2), 0.09);
      d = smin(d, ell(a, y, z, 0.075, 0.775, 0.335, 0.045, 0.035, 0.045), 0.05); d = smin(d, ell(a, y, z, 0.125, 0.9, 0.13, 0.085, 0.05, 0.085), 0.05);
      d = smin(d, ell(a, y, z, 0.185, 0.21, 0.02, 0.125, 0.17, 0.16), 0.06); d = smin(d, max(ell(a, y, z, 0.185, 0.055, 0.09, 0.105, 0.075, 0.15), 0.004 - y), 0.04);
      d = smin(d, chain(a, y, z, [[0.235, 0.52, 0.08, 0.062], [0.325, 0.45, 0.13, 0.05], [0.315, 0.43, 0.23, 0.045]]), 0.05);
      d = smin(d, chain(x, y, z, [[0, 0.27, -0.16, 0.2], [0, 0.17, -0.36, 0.125], [0.07, 0.16, -0.54, 0.075], [0.17, 0.24, -0.66, 0.04], [0.22, 0.34, -0.7, 0.018]], 0.08), 0.08);
      d = smax(d, -sph(a, y, z, 0.075, 0.785, 0.385, 0.017), 0.012); // nostrils
      if (z > 0) d = smax(d, -max(abs(y - jaw(x, z)) - 0.022 * step(0.02, 0.3, z), 0.1 - z), 0.014); // the open mouth line
      return d + seam(y) * step(0.12, 0.2, hypot(x, z)) * (a < 0.27 ? 1 : 0) + (z > 0.1 && y < 0.6 && a < 0.17 ? 0.004 * exp(-(((((y * 15) % 1) - 0.5) / 0.12) ** 2)) : 0);
    };
    add(g, sculpt(f, [-0.44, 0.44, -0.02, 1.05, -0.78, 0.46], (x, y, z, ny, nz) => { const b = step(0.2, 0.165, hypot(x, (y - 0.36) * 0.72)) * step(0.05, 0.12, z), c = y < jaw(x, z) && y > 0.52 && z > 0.17 ? 1 : 0, t = z < -0.25 ? step(0.3, 0.7, sin(z * 38)) * 0.75 : 0, l = max(b, c); return [max(0, 1 - l - t), t, l]; }, 0.0115), m);
    add(g, sculpt((x, y, z) => ell(x, y, z, 0, 0.655, 0.2, 0.17, 0.05, 0.165), [-0.2, 0.2, 0.58, 0.72, 0, 0.4], null, 0.01), M.mouth);
    for (let i = -4; i <= 4; i++) { const a = i * 0.27, X = sin(a) * 0.168, Z = 0.2 + cos(a) * 0.165; add(g, new THREE.ConeGeometry(0.0165, 0.045, 12), M.tooth, [X, jaw(X, Z) + 0.008, Z], [PI + 0.05, 0, 0]); if (i < 4) { const b = a + 0.135, X2 = sin(b) * 0.158, Z2 = 0.195 + cos(b) * 0.155; add(g, new THREE.ConeGeometry(0.0125, 0.03, 12), M.tooth, [X2, jaw(X2, Z2) - 0.012, Z2]); } }
    const plates = [[0.99, 0.02, 0.09, 0.1], [0.96, -0.14, 0.11, -0.6], [0.83, -0.245, 0.12, -1.15], [0.66, -0.275, 0.12, -1.5], [0.36, -0.36, 0.11, -1.2], [0.28, -0.5, 0.085, -0.9]];
    add(g, sculpt((x, y, z) => { let d = 9; for (const [cy, cz, h, t] of plates) { const c = cos(t), s = sin(t), Y = (y - cy) * c + (z - cz) * s, Z = -(y - cy) * s + (z - cz) * c; const w = 0.62 * (h - Y); d = min(d, smax(max(abs(Z) - w * 0.95, -Y - 0.06), abs(x) - 0.012 - w * 0.26, 0.02) * 0.75); } return d - 0.004; }, [-0.12, 0.12, 0.15, 1.12, -0.7, 0.14], () => [0, 1, 0], 0.009), m);
    eyes(g, [0.148, 0.848, 0.178], 0.068, ['#FFD873', '#E08A1E', '#7A3A0C'], { slit: true, yaw: 0.42 });
    add(g, sculpt((x, y, z) => { const a = abs(x), d = sph(a, y, z, 0.148, 0.848, 0.178, 0.074); return max(d, -(y - 0.9 - (0.148 - a) * 0.2)); }, [-0.24, 0.24, 0.82, 0.95, 0.08, 0.27], null, 0.007), m);
    toes(g, 0.185, 0.115, 0.03); for (const s of [-1, 1]) for (const o of [-0.022, 0.022]) add(g, new THREE.ConeGeometry(0.014, 0.05, 12), M.claw, [s * 0.312 + o, 0.42, 0.285], [PI / 2 + 0.2, 0, 0]);
    key(g, 0.5, -0.235); return [m];
  },

  Shark(g) {
    const m = toy(['#5F86AC', '#46688C', '#EEF1F1'], [S.grain, S.grain, S.grain], [0.36, 0.36, 0.4], [0, 0, 0], { coat: 0.7, coatRough: 0.18 });
    const f0 = (x, y, z) => {
      const a = abs(x); let d = cone(x, y, z, [0, 0.33, 0], [0, 0.7, 0], 0.275, 0.275);
      d = smin(d, ell(x, y, z, 0, 0.87, 0.14, 0.215, 0.125, 0.29), 0.12); d = smin(d, ell(x, y, z, 0, 0.6, 0.15, 0.2, 0.1, 0.17), 0.08);
      d = smin(d, max(ell(a, y, z, 0.135, 0.055, 0.06, 0.1, 0.075, 0.14), 0.004 - y), 0.05);
      d = smin(d, chain(x, y, z, [[0, 0.27, -0.15, 0.18], [0, 0.23, -0.36, 0.09], [0, 0.26, -0.5, 0.05]], 0.06), 0.09); return d;
    };
    const mouth = (x, y, z) => ell(x, y, z, 0, 0.715 - 0.6 * x * x, 0.29, 0.185, 0.072, 0.2);
    const f = (x, y, z) => { let d = smax(f0(x, y, z), -mouth(x, y, z), 0.02); const a = abs(x); for (let i = 0; i < 4; i++) d = smax(d, -box(0, y, z + (y - 0.6) * 0.25, 0, 0.59, 0.075 - i * 0.045, 1, 0.075 - i * 0.008, 0.0065, 0.004) - (a < 0.2 ? 1 : 0), 0.01); return d + seam(y, 0.47); };
    const Z = (x, y, z) => { const l = step(-0.02, 0.05, z - 0.1 - 0.55 * max(0, y - 0.62) - 0.35 * abs(x) + 0.03) * step(0.86, 0.8, y - 0.28 * max(0, z - 0.1)); return [1 - l, 0, l]; };
    add(g, sculpt(f, [-0.34, 0.34, -0.02, 1.08, -0.58, 0.46], Z, 0.0115), m);
    add(g, sculpt((x, y, z) => max(f0(x, y, z) + 0.03, mouth(x, y, z) - 0.02), [-0.25, 0.25, 0.6, 0.82, 0.02, 0.44], null, 0.011), M.mouth);
    add(g, SG, M.tongue, [0, 0.655, 0.235], [0.1, 0, 0], [0.085, 0.022, 0.1]);
    for (const [n, up] of [[11, 1], [10, 0]]) for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 2.1, X = sin(a) * 0.168; let z = 0.1, y = 0.715 - 0.6 * X * X + (up ? 0.05 : -0.055) * cos(a * 0.8); for (let q = 0; q < 60; q++) { if (f0(X, y, z) > -0.018) break; z += 0.005; } add(g, new THREE.ConeGeometry(0.019, up ? 0.055 : 0.045, 4), M.tooth, [X, y, z], [up ? PI + 0.1 : -0.1, a, 0], [1, 1, 0.55]); }
    const fin = (x, y, z, A, C, w0, w1, t, sweep) => { // flattened, swept blade from A to C
      const bx = C[0] - A[0], by = C[1] - A[1], bz = C[2] - A[2], L = hypot(bx, by, bz), px = x - A[0], py = y - A[1], pz = z - A[2], h = clamp((px * bx + py * by + pz * bz) / (L * L)); return [h, px - bx * h, py - by * h, pz - bz * h, w0 + (w1 - w0) * h, sweep * h * h, t * (1 - 0.7 * h)]; };
    add(g, sculpt((x, y, z) => { let q = fin(x, y, z, [0, 0.72, -0.2], [0, 1.02, -0.4], 0.14, 0.03, 0.035, 0); let d = ell(q[1], hypot(q[2], q[3]), 0, 0, 0, 0, q[6], q[4], 1); for (const [c, w] of [[[0, 0.52, -0.66], 0.085], [[0, 0.08, -0.62], 0.07]]) { q = fin(x, y, z, [0, 0.27, -0.46], c, w, 0.02, 0.026, 0); d = smin(d, ell(q[1], hypot(q[2], q[3]), 0, 0, 0, 0, q[6], q[4], 1), 0.03); } return d * 0.6; }, [-0.08, 0.08, 0.02, 1.08, -0.72, 0], () => [0.4, 0.6, 0], 0.007), m);
    for (const s of [-1, 1]) add(g, sculpt((x, y, z) => { const a = s * x, q = fin(a, y, z, [0.22, 0.52, 0.02], [0.45, 0.25, 0.03], 0.115, 0.04, 0.04, 0), t0 = q[1] * 0.761 + q[2] * 0.648, u = t0 * 0.5 + q[3] * 0.866, v = -t0 * 0.866 + q[3] * 0.5; return ell(v, u, 0, 0, 0, 0, q[6], q[4], 1) * 0.6; }, s > 0 ? [0.12, 0.54, 0.16, 0.68, -0.14, 0.16] : [-0.54, -0.12, 0.16, 0.68, -0.14, 0.16], () => [0.75, 0.25, 0], 0.0065), m);
    for (const s of [-1, 1]) { add(g, SG, M.screen, [s * 0.196, 0.855, 0.15], [0, 0, 0], 0.052); add(g, SG, P({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.6 }), [s * 0.226, 0.878, 0.182], [0, 0, 0], 0.012); add(g, SG, M.screen, [s * 0.05, 0.862, 0.412], [0, 0, 0], [0.012, 0.007, 0.01]); }
    key(g, 0.45, -0.27); return [m];
  },

  Astronaut(g) {
    const m = toy(['#EDEEF2', '#E07A3C', '#AEB9CC'], [S.cloth, S.grain, 0], [0.62, 0.42, 0.3], [0, 0, 0.5], { coat: 0.15, sheen: 0.2 });
    const puff = (t, n) => 0.011 * abs(sin(t * n));
    const f = (x, y, z) => { const a = abs(x); let d = cone(x, y, z, [0, 0.34, 0], [0, 0.52, 0], 0.255, 0.235) + 0.006 * exp(-(((y - 0.3) / 0.012) ** 2));
      d = smin(d, chain(a, y, z, [[0.24, 0.5, 0, 0.085], [0.35, 0.43, 0.02, 0.083], [0.375, 0.3, 0.08, 0.075]]) - puff(y, 48), 0.035); d = smin(d, cone(a, y, z, [0.135, 0.24, 0], [0.145, 0.12, 0.01], 0.115, 0.105) - puff(y, 52), 0.03); return d; };
    add(g, sculpt(f, [-0.48, 0.48, 0.04, 0.62, -0.3, 0.32], (x, y, z) => { const a = abs(x), s = a > 0.29 ? band(y, 0.45, 0.017) : 0; return [1 - s, s, 0]; }, 0.011), m);
    add(g, sculpt((x, y, z) => { const a = abs(x); return min(max(smin(ell(a, y, z, 0.15, 0.06, 0.05, 0.112, 0.085, 0.155), cone(a, y, z, [0.148, 0.09, 0.01], [0.148, 0.13, 0.01], 0.115, 0.112), 0.03), 0.004 - y), smin(ell(a, y, z, 0.385, 0.235, 0.105, 0.078, 0.082, 0.072), cone(a, y, z, [0.34, 0.26, 0.15], [0.315, 0.285, 0.185], 0.031, 0.028), 0.03)); }, [-0.5, 0.5, -0.02, 0.36, -0.16, 0.26], () => [0, 1, 0], 0.01), m);
    add(g, sculpt((x, y, z) => min(max(hypot(abs(x) - 0.148, z - 0.01) - 0.122, abs(y - 0.142) - 0.014), max(sph(abs(x), y, z, 0.38, 0.315, 0.075, 0.09), abs(y - 0.315) - 0.013) ), [-0.5, 0.5, 0.1, 0.36, -0.16, 0.2], () => [0, 0, 1], 0.0065), m);
    const H = [0, 0.775, 0.01], hel = (x, y, z) => ell(x, y, z, ...H, 0.29, 0.272, 0.28), open = (x, y, z) => (z < 0 ? 1 : box(x, y, 0, 0, 0.775, 0, 0.205, 0.155, 1, 0.12));
    add(g, sculpt((x, y, z) => smax(hel(x, y, z), -max(open(x, y, z), -hel(x, y, z) - 0.05), 0.02), [-0.33, 0.33, 0.47, 1.08, -0.31, 0.33], (x, y) => { const l = y > 0.9 ? step(0.036, 0.026, abs(x)) * step(0.93, 0.945, y) : 0; return [1 - l, l, 0]; }, 0.0095), toyShell(m));
    add(g, sculpt((x, y, z) => smax(hel(x, y, z) + 0.008, open(x, y, z) - 0.004, 0.01), [-0.26, 0.26, 0.58, 0.97, 0.05, 0.31], null, 0.01), P({ color: '#241a3c', roughness: 0.05, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.02 }));
    add(g, sculpt((x, y, z) => (z < 0 ? 1 : max(abs(open(x, y, z) - 0.004) - 0.013, abs(hel(x, y, z)) - 0.015)) - 0.003, [-0.26, 0.26, 0.58, 0.97, 0.05, 0.33], () => [0, 0, 1], 0.006), m);
    add(g, sculpt(caret(hel, 0.088, 0.78, 0.04, 0.022, 0.0135, -0.004), [-0.2, 0.2, 0.7, 0.86, 0.1, 0.34], null, 0.005), led('#6FE3FF'));
    add(g, sculpt((x, y, z) => ring(x, y, z, 0.548, 0.215, 0.028), [-0.27, 0.27, 0.5, 0.6, -0.27, 0.27], null, 0.009), M.steel);
    add(g, sculpt((x, y, z) => box(x, y, z, 0, 0.395, 0.245, 0.105, 0.075, 0.04, 0.02), [-0.13, 0.13, 0.3, 0.5, 0.18, 0.3], () => [0, 0, 1], 0.009), m);
    add(g, SG, M.red, [-0.055, 0.42, 0.285], [0, 0, 0], [0.02, 0.02, 0.012]); add(g, SG, M.yellow, [0, 0.42, 0.285], [0, 0, 0], [0.02, 0.02, 0.012]); add(g, new THREE.BoxGeometry(0.15, 0.036, 0.01), M.screen, [0, 0.366, 0.284]); add(g, new THREE.BoxGeometry(0.03, 0.022, 0.012), led('#5BF0B5'), [0.057, 0.42, 0.284]);
    for (const s of [-1, 1]) { add(g, tube([[s * 0.1, 0.38, 0.25], [s * 0.2, 0.36, 0.25], [s * 0.255, 0.46, 0.1], [s * 0.2, 0.52, -0.16]], 0.016), M.ink); add(g, SG, M.steel, [s * 0.288, 0.775, 0], [0, 0, PI / 2], [0.055, 0.028, 0.055]); }
    add(g, sculpt((x, y, z) => { const a = abs(x); return min(box(x, y, z, 0, 0.43, -0.29, 0.2, 0.19, 0.085, 0.05), cone(a, y, z, [0.125, 0.29, -0.31], [0.125, 0.56, -0.31], 0.086, 0.086)); }, [-0.26, 0.26, 0.18, 0.68, -0.42, -0.16], () => [0, 1, 0], 0.011), m);
    for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.045, 0.07, 0.07, 28), M.steel, [s * 0.125, 0.185, -0.31]);
    add(g, tube([[0.21, 0.96, -0.06], [0.235, 1.05, -0.07], [0.24, 1.11, -0.07]], 0.008), M.steel); add(g, SG, M.red, [0.24, 1.125, -0.07], [0, 0, 0], 0.024);
    key(g, 0.45, -0.375); return [m, m.userData.shell];
  },

  Knight(g) {
    const m = toy(['#D3DAE8', '#B93A49', '#DDB04A'], [S.metal, S.cloth, 0], [0.3, 0.78, 0.27], [1, 0, 1], { coat: 0.1, side: THREE.DoubleSide });
    const f = (x, y, z) => { const a = abs(x); let d = cone(x, y, z, [0, 0.36, 0], [0, 0.55, 0], 0.25, 0.235); d = smin(d, ell(x, y, z, 0, 0.46, 0.1, 0.17, 0.13, 0.165), 0.06); return d + 0.006 * exp(-(((y - 0.335) / 0.008) ** 2)); };
    add(g, sculpt(f, [-0.3, 0.3, 0.08, 0.72, -0.28, 0.3], (x, y) => { const l = band(y, 0.312, 0.016); return [1 - l, 0, l]; }, 0.009), m);
    // faulds: three overlapping plates below the belt
    add(g, sculpt((x, y, z) => { let d = 9; const r = hypot(x, z); for (let i = 0; i < 3; i++) { const cy = 0.29 - i * 0.052, R = 0.258 + i * 0.012 + (0.29 - y) * 0.1; d = min(d, smax(abs(r - R) - 0.009, abs(y - cy) - 0.03, 0.016)); } return d - 0.002; }, [-0.32, 0.32, 0.12, 0.36, -0.32, 0.32], (x, y) => [1, 0, 0], 0.0065), m);
    const limb = (x, y, z) => { const a = abs(x); return min(smin(ell(a, y, z, 0.285, 0.545, 0, 0.115, 0.09, 0.115), ell(a, y, z, 0.32, 0.49, 0, 0.1, 0.045, 0.105), 0.012), cone(a, y, z, [0.335, 0.46, 0.01], [0.355, 0.36, 0.05], 0.058, 0.055), cone(a, y, z, [0.36, 0.35, 0.055], [0.37, 0.27, 0.095], 0.057, 0.074), ell(a, y, z, 0.372, 0.225, 0.115, 0.07, 0.068, 0.066), cone(a, y, z, [0.135, 0.2, 0], [0.14, 0.1, 0.01], 0.095, 0.092), max(ell(a, y, z, 0.142, 0.05, 0.055, 0.1, 0.075, 0.155) + 0.004 * abs(sin(z * 70)), 0.004 - y)); };
    add(g, sculpt(limb, [-0.46, 0.46, -0.02, 0.66, -0.15, 0.24], (x, y, z) => { const l = max(abs(x) > 0.2 ? band(y, 0.466, 0.013) : 0, abs(x) > 0.3 ? band(y, 0.283, 0.012) : 0); return [1 - l, 0, l]; }, 0.0085), m);
    const hm = (x, y, z) => { let d = cone(x, y, z, [0, 0.67, 0], [0, 0.76, 0], 0.252, 0.245); const a = abs(x); d = smin(d, cone(x, y, z, [0, 0.62, 0.17], [0, 0.78, 0.2], 0.09, 0.06), 0.09); return d; };
    const slit = (x, y, z) => (z < 0.02 ? 1 : box(x, y - 0.12 * abs(x), 0, 0, 0.775, 0, 0.2, 0.034, 1, 0.026));
    add(g, sculpt((x, y, z) => { const a = abs(x); let d = smax(hm(x, y, z), 0.575 - y, 0.02); d = smax(d, -max(slit(x, y, z), -hm(x, y, z) - 0.06), 0.012); return d; }, [-0.3, 0.3, 0.54, 1.06, -0.3, 0.33], (x, y, z) => { const r = z > 0.02 ? step(0.028, 0.017, slit(x, y, z)) : 0, c = z > 0 && y > 0.6 ? step(0.025, 0.015, abs(x)) : 0, b = step(0.61, 0.6, y); const l = max(r, c, b); return [1 - l, 0, l]; }, 0.009), m);
    add(g, sculpt((x, y, z) => hm(x, y, z) + 0.035, [-0.25, 0.25, 0.6, 0.96, -0.02, 0.28], null, 0.013), M.screen);
    add(g, sculpt(caret((x, y, z) => hm(x, y, z), 0.09, 0.782, 0.034, 0.015, 0.0115, -0.03), [-0.2, 0.2, 0.72, 0.84, 0.05, 0.3], null, 0.005), led('#FFB547'));
    for (const s of [-1, 1]) for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const X = 0.062 + i * 0.034, Y = 0.695 - r * 0.042 + i * 0.004; let z = 0.05; while (hm(X, Y, z) < -0.001 && z < 0.4) z += 0.001; add(g, SG, M.screen, [s * X, Y, z], [0, s * X * 3.6, 0], [0.0095, 0.0125, 0.005]); }
    // visor pivots, breast star, rivets
    for (const s of [-1, 1]) { add(g, SG, M.brass, [s * 0.247, 0.775, 0.02], [0, 0, 0], [0.018, 0.034, 0.034]); for (let i = 0; i < 4; i++) add(g, SG, M.brass, [s * (0.06 + i * 0.058), 0.522 - i * 0.004, 0.243 - i * i * 0.013], [0, 0, 0], 0.0105); }
    add(g, sculpt((x, y, z) => { if (z < 0) return 1; const X = x, Y = y - 0.425, a = atan2(X, Y), n = (2 * PI) / 5, t = ((((a % n) + n + n / 2) % n) - n / 2), r = hypot(X, Y); return smax(r * cos(abs(t)) * 0.31 + r * sin(abs(t)) * 0.95 - 0.0235, abs(f(x, y, z) - 0.008) - 0.008, 0.006); }, [-0.1, 0.1, 0.32, 0.53, 0.15, 0.31], () => [0, 0, 1], 0.006), m);
    // feather plume, swept back
    const pl = Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [0.01 * sin(i), 0.985 + 0.17 * sin(t * 2.3) - 0.02 * t, -0.02 - 0.36 * t - 0.02 * t * t, 0.03 + 0.062 * sin(PI * min(1, t * 0.9 + 0.12))]; });
    add(g, sculpt((x, y, z) => chain(x * 1.35, y, z, pl, 0.03) * 0.8 + 0.003 * sin(z * 190 + y * 120 + abs(x) * 170) * step(0.98, 1.05, y), [-0.12, 0.12, 0.88, 1.28, -0.52, 0.1], () => [0, 1, 0], 0.006), plume(m));
    add(g, new THREE.CylinderGeometry(0.03, 0.045, 0.06, 20), M.brass, [0, 1.0, -0.01]);
    // cape
    const c = new THREE.PlaneGeometry(1, 1, 60, 50), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = 0.5 - p.getY(i), w = 0.2 + 0.19 * v, fold = 0.022 * v * sin(u * 9 + 0.6) + 0.01 * v * sin(u * 17); p.setXYZ(i, u * w, 0.58 - 0.47 * v + 0.012 * sin(u * 9) * v, -0.2 - 0.17 * v * v - 0.06 * v - 0.05 * (1 - u * u) + fold); }
    c.computeVertexNormals(); c.setAttribute('zone', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => (i >= 61 * 47 ? [0, 0, 1] : [0, 1, 0])).flat(), 3)); add(g, c, m);
    key(g, 0.42, -0.36); return [m, m.userData.plume];
  },

  Bee(g) {
    const m = toy(['#EDB63A', '#3A2A33', '#F8E9C2'], [S.fuzz, S.fuzz, S.fuzz], [0.85, 0.7, 0.9], [0, 0, 0], { coat: 0, sheen: 0.7 });
    const f = (x, y, z) => { let d = cone(x, y, z, [0, 0.32, -0.01], [0, 0.46, 0], 0.27, 0.262); d = smin(d, ell(x, y, z, 0, 0.77, 0.03, 0.262, 0.222, 0.235), 0.05); d = smin(d, cone(x, y, z, [0, 0.24, -0.1], [0, 0.13, -0.24], 0.19, 0.07), 0.09); return d - 0.007 * sin(y * 41 + 0.4) * (y < 0.5 ? 1 : 0); };
    add(g, sculpt(f, [-0.33, 0.33, 0, 1.02, -0.36, 0.32], (x, y, z) => { const b = y + z * 0.28; const s = y < 0.52 ? step(-0.15, 0.25, sin(b * 41 + 3.4)) : 0; const face = y > 0.56 && z > 0.1 ? step(0.21, 0.18, hypot(x * 0.95, (y - 0.74) * 1.25)) : 0; return [max(0, 1 - s - face), s, face]; }, 0.0105), m);
    add(g, sculpt((x, y, z) => { const a = atan2(x, z), r = hypot(x, z); return (hypot(r - 0.205, (y - 0.555) * 1.15) - 0.075 - 0.012 * sin(a * 22 + y * 30) - 0.008 * sin(a * 37 - y * 60)) * 0.7; }, [-0.33, 0.33, 0.44, 0.66, -0.33, 0.33], () => [0, 0, 1], 0.0095), m);
    eyes(g, [0.125, 0.785, 0.2], 0.075, ['#8A5A2B', '#4A2A18', '#1D0F0C'], { yaw: 0.36 });
    for (const s of [-1, 1]) { add(g, SG, M.blush, [s * 0.165, 0.685, 0.192], [0.1, s * 0.7, 0], [0.036, 0.024, 0.012]); }
    add(g, tube([[-0.045, 0.69, 0.262], [0, 0.668, 0.272], [0.045, 0.69, 0.262]], 0.0075), M.ink);
    for (const s of [-1, 1]) {
      add(g, tube([[s * 0.085, 0.96, 0.08], [s * 0.11, 1.06, 0.1], [s * 0.18, 1.12, 0.16]], 0.011), M.ink); add(g, SG, M.ink, [s * 0.185, 1.125, 0.165], [0, 0, 0], [0.032, 0.028, 0.034]);
      add(g, tube([[s * 0.25, 0.49, 0.05], [s * 0.35, 0.42, 0.09], [s * 0.33, 0.33, 0.17]], 0.026), M.ink); add(g, SG, M.ink, [s * 0.325, 0.315, 0.185], [0, 0, 0], 0.045);
      add(g, tube([[s * 0.12, 0.2, 0.05], [s * 0.14, 0.1, 0.06], [s * 0.14, 0.05, 0.08]], 0.032), M.ink); add(g, SG, M.ink, [s * 0.14, 0.042, 0.1], [0, 0, 0], [0.062, 0.042, 0.085]);
      for (const [L, W, y, r] of [[0.52, 0.21, 0.56, 0.62], [0.36, 0.15, 0.5, -0.05]]) { const w = wing(L, W); const h = new THREE.Group(); h.position.set(s * 0.12, y, -0.235); h.rotation.set(0.1, s * 0.3, s * r); h.scale.x = s; g.add(h); add(h, w, WING()).castShadow = false; }
    }
    add(g, new THREE.ConeGeometry(0.03, 0.1, 20), M.ink, [0, 0.085, -0.315], [-2.2, 0, 0]); key(g, 0.42, -0.285); return [m];
  },

  Ghost(g) {
    const m = toy(['#E4E0F0', '#6B5A9E', '#F6F3FB'], [S.cloth, S.cloth, S.cloth], [0.82, 0.8, 0.8], [0, 0, 0], { coat: 0, sheen: 0.6, side: THREE.DoubleSide });
    const f = (x, y, z) => { const t = clamp((0.72 - y) / 0.66), th = atan2(x, z), r = hypot(x, z), fold = t ** 1.4 * (0.024 * sin(th * 9 + 0.5) + 0.014 * sin(th * 5 + 1.7 + y * 3)), R = 0.268 + 0.055 * t * t + fold;
      let d = y > 0.72 ? ell(x, y, z, 0, 0.72, 0, 0.268, 0.265, 0.268) * 0.85 : (r - R) * 0.85; const a = abs(x); d = smin(d, chain(a, y, z, [[0.21, 0.6, 0.04, 0.085], [0.34, 0.6, 0.12, 0.07], [0.41, 0.66, 0.17, 0.05]]), 0.08);
      d = smax(d, -max((r - R + 0.03) * 0.85, y - 0.6), 0.01); d = smax(d, 0.07 + 0.045 * sin(th * 9 + 0.5) * 0.7 + 0.02 * sin(th * 4) - y, 0.012);
      return smax(d, -min(ell(a, y, z, 0.098, 0.765, 0.27, 0.052, 0.074, 0.08), ell(x, y, z, 0, 0.625, 0.29, 0.042, 0.034, 0.08)), 0.014); };
    add(g, sculpt(f, [-0.5, 0.5, -0.02, 1.02, -0.38, 0.38], (x, y) => { const h = step(0.17, 0.11, y); return [1, 0, h * 0]; }, 0.0105), m);
    const dark = P({ color: '#1C1230', roughness: 0.35, clearcoat: 0.6 }); for (const s of [-1, 1]) { add(g, SG, dark, [s * 0.098, 0.765, 0.196], [0, s * 0.3, 0], [0.056, 0.078, 0.042]); add(g, SG, led('#D9CCFF'), [s * 0.098 + 0.016, 0.79, 0.236], [0, 0, 0], [0.013, 0.017, 0.007]); add(g, SG, M.blush, [s * 0.172, 0.685, 0.196], [0, s * 0.75, 0], [0.033, 0.02, 0.01]); }
    add(g, SG, dark, [0, 0.625, 0.225], [0, 0, 0], [0.046, 0.038, 0.035]);
    const hat = new THREE.Group(); hat.position.set(0.075, 0.965, -0.01); hat.rotation.set(-0.08, 0, -0.27); g.add(hat);
    add(hat, sculpt((x, y, z) => { const r = hypot(x, z); return min(smax(r - 0.112 - 0.05 * y, abs(y - 0.09) - 0.09, 0.02), smax(r - 0.19, abs(y + 0.16 * x * x * 4 - 0.004) - 0.011, 0.01)) * 0.9; }, [-0.22, 0.22, -0.06, 0.21, -0.22, 0.22], (x, y) => { const l = band(y, 0.042, 0.016, 0.005); return [0, 1 - l, l]; }, 0.006), m);
    key(g, 0.45, -0.29); return [m];
  },
};
function toyShell(m) { const s = toy(m.userData.base.c, [0, 0, 0], [0.22, 0.25, 0.3], [0, 0, 0], { coat: 1, coatRough: 0.06 }); m.userData.shell = s; return s; }
function plume(m) { const s = toy(m.userData.base.c, [S.fuzz, S.fuzz, S.fuzz], [0.85, 0.85, 0.85], [0, 0, 0], { coat: 0, sheen: 0.8 }); m.userData.plume = s; return s; }
let W_; const WING = () => { if (W_) return W_; const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = 'rgba(226,243,250,.72)'; x.fillRect(0, 0, 512, 256); x.strokeStyle = 'rgba(96,74,60,.75)'; x.lineCap = 'round';
  const L = (w, ...p) => { x.lineWidth = w; x.beginPath(); x.moveTo(p[0], p[1]); x.bezierCurveTo(...p.slice(2)); x.stroke(); }; L(7, 0, 128, 150, 60, 330, 40, 500, 96); L(5, 0, 128, 150, 120, 330, 110, 500, 140); L(5, 0, 128, 140, 190, 300, 210, 440, 190); for (let i = 0; i < 6; i++) L(3, 120 + i * 62, 84 - i * 3, 130 + i * 62, 120, 126 + i * 60, 150, 112 + i * 58, 190);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (W_ = P({ map: t, transparent: true, side: THREE.DoubleSide, roughness: 0.12, clearcoat: 1, iridescence: 0.7, iridescenceIOR: 1.4, depthWrite: false })); };
function wing(L, W) { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(L * 0.25, W * 0.95, L * 0.8, W * 1.05, L, W * 0.25); s.bezierCurveTo(L * 1.03, -W * 0.45, L * 0.5, -W * 0.75, 0, 0); const g = new THREE.ShapeGeometry(s, 24), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { uv.setXY(i, p.getX(i) / L, 0.5 + p.getY(i) / (2.1 * W)); p.setZ(i, -0.03 * sin((p.getX(i) / L) * 3)); } g.computeVertexNormals(); return g; }
