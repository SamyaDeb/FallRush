// Small signed-distance sculpting kit: smooth-blended shapes → a mesh (surface nets) with colour-zone weights.
import * as THREE from 'three';
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const sph = (x, y, z, cx, cy, cz, r) => Math.hypot(x - cx, y - cy, z - cz) - r;
export const ell = (x, y, z, cx, cy, cz, a, b, c) => {
  x -= cx; y -= cy; z -= cz;
  const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
  return k1 < 1e-6 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
/** Capsule whose radius goes from r1 at A to r2 at B. */
export const cone = (x, y, z, A, B, r1, r2) => {
  const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r1 + (r2 - r1) * h);
};
export const chain = (x, y, z, pts, k = 0.03) => { let d = 9; for (let i = 0; i < pts.length - 1; i++) d = smin(d, cone(x, y, z, pts[i], pts[i + 1], pts[i][3], pts[i + 1][3]), k); return d; };
export const box = (x, y, z, cx, cy, cz, a, b, c, r) => {
  const qx = Math.abs(x - cx) - a + r, qy = Math.abs(y - cy) - b + r, qz = Math.abs(z - cz) - c + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
export const ring = (x, y, z, cy, R, r) => Math.hypot(Math.hypot(x, z) - R, y - cy) - r;
/** The capsule seam shared by the whole cast: a fine groove at the height where the toy pops open. */
export const seam = (y, at = 0.54) => 0.007 * Math.exp(-(((y - at) / 0.007) ** 2));

export function sculpt(f, b, zone, cell = 0.012) {
  const [x0, x1, y0, y1, z0, z1] = b, nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1;
  const g = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[id(i, j, k)] = f(x0 + i * cell, y0 + j * cell, z0 + k * cell);
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = []; let m = 0;
    for (let q = 0; q < 8; q++) { c[q] = g[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (!m || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, d] of E) if ((c[a] < 0) !== (c[d] < 0)) {
      const t = c[a] / (c[a] - c[d]);
      sx += (a & 1) + t * ((d & 1) - (a & 1)); sy += ((a >> 1) & 1) + t * (((d >> 1) & 1) - ((a >> 1) & 1)); sz += (a >> 2) + t * ((d >> 2) - (a >> 2)); n++;
    }
    vid[id(i, j, k)] = pos.length / 3; pos.push(x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell);
  }
  const quad = (a, b2, c, d, flip) => { if (a < 0 || b2 < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b2, a, d, c) : idx.push(a, b2, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = g[id(i, j, k)] < 0, V = (a, b2, c) => vid[id(i - a, j - b2, k - c)];
    if (s !== g[id(i + 1, j, k)] < 0) quad(V(0, 1, 1), V(0, 0, 1), V(0, 0, 0), V(0, 1, 0), !s);
    if (s !== g[id(i, j + 1, k)] < 0) quad(V(1, 0, 1), V(1, 0, 0), V(0, 0, 0), V(0, 0, 1), !s);
    if (s !== g[id(i, j, k + 1)] < 0) quad(V(1, 1, 0), V(0, 1, 0), V(0, 0, 0), V(1, 0, 0), !s);
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), zn = new Float32Array(N * 3), e = 0.003;
  for (let i = 0; i < N; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a, c, d, l;
    for (let it = 0; it < 2; it++) { // pull the vertex onto the surface, then keep the gradient as its normal
      a = f(x + e, y, z) - f(x - e, y, z); c = f(x, y + e, z) - f(x, y - e, z); d = f(x, y, z + e) - f(x, y, z - e); l = Math.hypot(a, c, d) || 1;
      if (!it) { const v = clamp(f(x, y, z), -cell, cell) * 0.8; x -= (a / l) * v; y -= (c / l) * v; z -= (d / l) * v; }
    }
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor.set([a / l, c / l, d / l], i * 3); zn.set(zone ? zone(x, y, z, c / l, d / l) : [1, 0, 0], i * 3);
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('zone', new THREE.BufferAttribute(zn, 3)); G.setIndex(idx);
  return G;
}
