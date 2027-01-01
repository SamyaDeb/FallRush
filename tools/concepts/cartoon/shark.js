// Prototype 2: Shark — loud and overconfident. Giant laugh, smug eyelids, flexing one arm, fist on the hip.
import { smin, smax, ell, cone, chain } from '../characters/sdf.js';
import { begin, part, paint, eye } from './toon.js';
const { abs, max, min, hypot } = Math;
const up = (x) => 0.672 + 0.55 * x * x, lo = (x) => 0.452 + 4.3 * x * x;
const mouth = (x, y, z) => smax(smax(y - up(x), (lo(x) - y) * 0.7, 0.02), 0.03 - z, 0.02);
const fin = (x, y, z, pts, flat = 2.2) => chain(x * flat, y, z, pts, 0.03) * 0.7; // flat, rounded blade
const solid = (x, y, z) => {
  const a = abs(x); let d = cone(x, y, z, [0, 0.25, -0.02], [0, 0.48, 0], 0.19, 0.165);
  let h = smin(ell(x, y, z, 0, 0.72, -0.03, 0.235, 0.215, 0.23), cone(x, y, z, [0, 0.755, 0.1], [0, 0.785, 0.33], 0.155, 0.062), 0.12); // skull + pointed snout
  h = smin(h, ell(x, y, z, 0, 0.51, 0.1, 0.215, 0.105, 0.195), 0.07); h = smin(h, ell(a, y, z, 0.1, 0.87, 0.06, 0.1, 0.105, 0.09), 0.05); d = smin(d, h, 0.08); // jaw, eye mounds
  d = smin(d, fin(x, y, z, [[0, 0.87, -0.1, 0.12], [0, 0.99, -0.17, 0.085], [0, 1.08, -0.25, 0.05], [0, 1.12, -0.31, 0.025]]), 0.04); // head fin
  d = smin(d, ell(a, y, z, 0.125, 0.17, 0.01, 0.1, 0.125, 0.115), 0.05); d = smin(d, cone(a, y, z, [0.15, 0.13, 0.01], [0.17, 0.05, 0.02], 0.074, 0.066), 0.04); d = smin(d, ell(a, y, z, 0.185, 0.045, 0.07, 0.086, 0.054, 0.12), 0.035); // wide power stance
  d = smin(d, chain(x, y, z, [[0.13, 0.42, 0.02, 0.06], [0.31, 0.405, 0.04, 0.056], [0.345, 0.54, 0.075, 0.045]], 0.05), 0.05); d = smin(d, ell(x, y, z, 0.235, 0.445, 0.035, 0.065, 0.05, 0.055), 0.03); // flexed arm with a proud bicep
  d = smin(d, ell(x, y, z, 0.338, 0.605, 0.09, 0.066, 0.062, 0.058), 0.025); d = smin(d, cone(x, y, z, [0.3, 0.6, 0.13], [0.345, 0.615, 0.152], 0.024, 0.022), 0.012); // fist, thumb across
  d = smin(d, fin(z - 0.0, y, x, [[0, 0.4, 0.34, 0.05], [0, 0.375, 0.41, 0.03], [0, 0.375, 0.445, 0.016]], 1.8), 0.025); // elbow fin
  d = smin(d, chain(x, y, z, [[-0.13, 0.42, 0.02, 0.06], [-0.31, 0.375, 0.02, 0.05], [-0.235, 0.27, 0.12, 0.045]], 0.05), 0.05); d = smin(d, ell(x, y, z, -0.215, 0.262, 0.135, 0.058, 0.055, 0.054), 0.025); // fist on the hip
  d = smin(d, fin(z - 0.0, y, x, [[0, 0.375, -0.33, 0.045], [0, 0.375, -0.395, 0.028], [0, 0.385, -0.43, 0.016]], 1.8), 0.025);
  let t = chain(x, y, z, [[0, 0.22, -0.12, 0.155], [0.02, 0.16, -0.29, 0.1], [0.05, 0.19, -0.42, 0.058]], 0.07); // tail and its two blades
  t = smin(t, min(fin(x - 0.055, y, z, [[0, 0.2, -0.43, 0.065], [0, 0.31, -0.5, 0.055], [0, 0.42, -0.585, 0.022]]), fin(x - 0.055, y, z, [[0, 0.19, -0.43, 0.06], [0, 0.12, -0.5, 0.042], [0, 0.07, -0.56, 0.02]])), 0.03);
  return smin(d, t, 0.08);
};
const skin = (x, y, z) => smax(smax(solid(x, y, z), -mouth(x, y, z), 0.02), -ell(abs(x), y, z, 0.045, 0.835, 0.34, 0.012, 0.01, 0.03), 0.008);
const belly = (x, y, z) => { const b = (hypot(x / 0.145, (y - 0.25) / 0.18) - 1) * 0.14, j = (hypot(x / 0.235, (y - 0.5) / 0.13) - 1) * 0.12; return max(smin(b, j, 0.08), y - lo(x) - 0.03, 0.03 - z); };
const gills = (x, y, z) => min(...[0, 1, 2].map((i) => max(hypot(max(abs(y - 0.5) - 0.036 + i * 0.006, 0), z + 0.035 + i * 0.042 - (y - 0.5) * 0.25) - 0.0085, 0.1 - abs(x))));
export const SHARK = { main: '#0A6BFF', deep: '#0636B8', belly: '#FFFFFF', mouth: '#D1064F', brow: '#041F7A', iris: ['#FFE23A', '#FF8A00'] };
export const LOOKS = { Original: SHARK };
export function shark(g, c = SHARK, q = 1) {
  begin('Shark' + q);
  part(g, skin, [-0.47, 0.44, -0.03, 1.17, -0.64, 0.44], 0.0074 / q, paint(c.main, [c.deep, c.belly, c.mouth]), { zone: (x, y, z) => [gills(x, y, z), belly(x, y, z), mouth(x, y, z) + 0.004] });
  part(g, (x, y, z) => max(solid(x, y, z) + 0.035, mouth(x, y, z) - 0.016), [-0.28, 0.28, 0.4, 0.76, -0.02, 0.38], 0.0095, paint(c.mouth, [], { rim: 0 }), { occ: (x, y, z) => -mouth(x, y, z) * 0.6 });
  part(g, (x, y, z) => smin(ell(x, y, z, -0.038, 0.5, 0.17, 0.076, 0.04, 0.12), ell(x, y, z, 0.038, 0.5, 0.17, 0.076, 0.04, 0.12), 0.018), [-0.16, 0.16, 0.42, 0.58, 0, 0.34], 0.0065, paint('#FF6FA5', [], { gloss: 0.6 }));
  const row = (xs, f, dir) => xs.map(([x, s]) => { const y = f(x) + dir * -0.012; let z = 0.42; while (solid(x, y, z) > -0.018 && z > 0) z -= 0.002; return [x, y, z, s * dir]; });
  const T = [...row([[-0.185, 0.7], [-0.133, 0.95], [-0.08, 1.05], [-0.027, 1.05], [0.027, 1.05], [0.08, 1.05], [0.133, 0.95], [0.185, 0.7]], up, -1), ...row([[-0.135, 0.7], [-0.09, 0.8], [0.09, 0.8], [0.135, 0.7]], lo, 1)];
  part(g, (x, y, z) => min(...T.map(([a, b, e, s]) => cone(x, y, z, [a, b, e], [a * 0.98, b + 0.056 * s, e], 0.0265 * abs(s), 0.005))), [-0.23, 0.23, 0.42, 0.74, 0, 0.42], 0.0055, paint('#FFFFFF', [], { rough: 0.3, gloss: 0.5, rim: 0.1 }));
  const E = [0.1, 0.888, 0.105], R = [0.093, 0.106, 0.086];
  for (const s of [-1, 1]) eye(g, [s * E[0], E[1], E[2]], R, [0.06 - s * 0.12, -0.06, 1], { iris: c.iris, pupil: 0.46, ring: 0.7 });
  // smug half-closed lids, then the brows
  part(g, (x, y, z) => min(...[-1, 1].map((s) => smax(ell(x, y, z, s * E[0], E[1], E[2], R[0] * 1.07, R[1] * 1.06, R[2] * 1.1), E[1] + (s < 0 ? 0.03 : 0.052) + (s * x - E[0]) * 0.22 - y, 0.012))), [-0.23, 0.23, 0.86, 1.02, -0.02, 0.22], 0.006, paint(c.main), { occ: () => 1 });
  const arc = (s, y0, lift, tilt) => Array.from({ length: 14 }, (_, i) => { const t = i / 13, k = Math.sin(t * Math.PI); return [s * (0.025 + t * 0.165), y0 + k * lift + (t - 0.5) * tilt, 0.175 - t * t * 0.075, 0.009 + k * 0.011]; }), B = [arc(1, 1.0, 0.034, 0.01), arc(-1, 0.965, 0.018, 0.045)];
  part(g, (x, y, z) => min(...B.map((b) => chain(x, y, z, b, 0.0015))), [-0.24, 0.24, 0.9, 1.08, 0.05, 0.23], 0.0055, paint(c.brow));
}
