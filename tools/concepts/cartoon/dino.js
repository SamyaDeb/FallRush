// Prototype 1: Dino — a cheeky kid dinosaur. Big head, wide grin, one brow up, waving mid-step.
import { smin, smax, ell, cone, chain } from '../characters/sdf.js';
import { begin, part, paint, plain, ball, eye } from './toon.js';
const { abs, max, min, hypot } = Math;
const up = (x) => 0.598 + 1.25 * x * x, lo = (x) => 0.462 + 4.1 * x * x; // lips: the corners turn up into a grin
const mouth = (x, y, z) => smax(smax(y - up(x), (lo(x) - y) * 0.7, 0.02), 0.07 - z, 0.02);
const solid = (x, y, z) => {
  const a = abs(x); let d = cone(x, y, z, [0, 0.23, -0.02], [0, 0.44, 0], 0.185, 0.135);
  let h = smin(ell(x, y, z, 0, 0.735, -0.03, 0.235, 0.205, 0.215), ell(x, y, z, 0, 0.63, 0.165, 0.235, 0.135, 0.2), 0.1); // skull + big muzzle
  h = smin(h, ell(x, y, z, 0, 0.515, 0.12, 0.19, 0.098, 0.185), 0.07); h = smin(h, ell(a, y, z, 0.105, 0.845, 0.055, 0.112, 0.125, 0.1), 0.05); // jaw, eye mounds
  h = smin(h, ell(a, y, z, 0.2, 0.64, 0.07, 0.066, 0.06, 0.09), 0.08); h = smin(h, ell(a, y, z, 0.072, 0.73, 0.315, 0.045, 0.036, 0.045), 0.05); d = smin(d, h, 0.07); // cheeks, nostrils
  d = smin(d, ell(x, y, z, -0.13, 0.17, 0, 0.1, 0.125, 0.115), 0.05); d = smin(d, cone(x, y, z, [-0.145, 0.13, 0], [-0.15, 0.05, 0], 0.075, 0.066), 0.04); d = smin(d, ell(x, y, z, -0.158, 0.045, 0.06, 0.082, 0.055, 0.118), 0.035); // planted leg
  d = smin(d, ell(x, y, z, 0.135, 0.185, 0.045, 0.1, 0.115, 0.12), 0.05); d = smin(d, cone(x, y, z, [0.16, 0.15, 0.09], [0.18, 0.09, 0.125], 0.075, 0.066), 0.04); d = smin(d, cone(x, y, z, [0.183, 0.078, 0.13], [0.2, 0.135, 0.245], 0.062, 0.072), 0.035); // stepping leg, toes up
  d = smin(d, chain(x, y, z, [[0.13, 0.41, 0.03, 0.055], [0.3, 0.39, 0.06, 0.044], [0.39, 0.5, 0.09, 0.042]], 0.05), 0.05); d = smin(d, ell(x, y, z, 0.415, 0.56, 0.1, 0.064, 0.06, 0.044), 0.03); // waving arm
  for (const f of [[0.372, 0.65, 0.11], [0.435, 0.665, 0.11], [0.495, 0.622, 0.105], [0.345, 0.572, 0.125]]) d = smin(d, cone(x, y, z, [0.415, 0.565, 0.1], f, 0.03, 0.027), 0.014);
  d = smin(d, chain(x, y, z, [[-0.13, 0.41, 0.03, 0.055], [-0.29, 0.37, 0.03, 0.046], [-0.225, 0.275, 0.13, 0.044]], 0.05), 0.05); d = smin(d, ell(x, y, z, -0.205, 0.27, 0.14, 0.054, 0.052, 0.05), 0.03); for (const i of [0, 1, 2]) d = smin(d, cone(x, y, z, [-0.215 + i * 0.012, 0.302 - i * 0.033, 0.17], [-0.17 + i * 0.008, 0.3 - i * 0.033, 0.182], 0.02, 0.02), 0.01); // fist on the hip
  return smin(d, chain(x, y, z, [[0, 0.22, -0.12, 0.165], [0.0, 0.15, -0.3, 0.12], [-0.06, 0.17, -0.45, 0.085], [-0.14, 0.29, -0.53, 0.055], [-0.16, 0.41, -0.51, 0.028]], 0.08), 0.09); // tail curls up
};
const skin = (x, y, z) => smax(smax(solid(x, y, z), -mouth(x, y, z), 0.022), -ell(abs(x), y, z, 0.08, 0.744, 0.358, 0.016, 0.011, 0.02), 0.008);
const belly = (x, y, z) => { const b = (hypot(x / 0.135, (y - 0.25) / 0.17) - 1) * 0.13, j = (hypot(x / 0.2, (y - 0.475) / 0.1) - 1) * 0.1; return max(smin(b, j, 0.07), y - lo(x) - 0.03, 0.045 - z); };
const SP = [[-0.2, 0.8, -0.13, 0.05], [-0.225, 0.7, -0.1, 0.032], [0.2, 0.82, -0.12, 0.048], [0.235, 0.72, -0.09, 0.034], [0.16, 0.36, -0.13, 0.045], [-0.17, 0.35, -0.1, 0.04], [0.13, 0.24, -0.25, 0.042], [-0.14, 0.2, -0.3, 0.04], [0.225, 0.24, 0, 0.036], [-0.22, 0.21, -0.02, 0.034], [0.04, 0.24, -0.42, 0.036]];
const spots = (x, y, z) => min(...SP.map((s) => hypot(x - s[0], y - s[1], z - s[2]) - s[3] * 1.15));
export const DINO = { main: '#1FCB1A', spot: '#0A9A2C', belly: '#FFE335', fin: '#FF5A00', brow: '#04702C', iris: ['#FFD02A', '#FF7A00'] };
export const LOOKS = {
  Original: DINO, Lava: { main: '#3A1230', spot: '#FF4A00', belly: '#FF7A00', fin: '#FFC400', brow: '#FFC400', iris: ['#FFF04A', '#FF3B00'] },
  Glacier: { main: '#1FA8FF', spot: '#0B62E0', belly: '#D9FBFF', fin: '#8CF3FF', brow: '#0A3FA8', iris: ['#7DFBFF', '#0A7BFF'] },
  Bubblegum: { main: '#FF3D9E', spot: '#C9107A', belly: '#FFD3EC', fin: '#A24BFF', brow: '#8A0A5C', iris: ['#E08BFF', '#7A1FFF'] },
  Midnight: { main: '#5B2BE8', spot: '#2D0FA6', belly: '#FFD23A', fin: '#FF3DB0', brow: '#1E0A6E', iris: ['#7CFFB0', '#00B86B'] } };
export function dino(g, c = DINO, q = 1) {
  begin('Dino' + q);
  part(g, skin, [-0.38, 0.56, -0.03, 1.02, -0.62, 0.42], 0.0072 / q, paint(c.main, [c.spot, c.belly, '#A00A3C']), { zone: (x, y, z) => [spots(x, y, z), belly(x, y, z), mouth(x, y, z) + 0.004] });
  part(g, (x, y, z) => max(solid(x, y, z) + 0.035, mouth(x, y, z) - 0.018), [-0.26, 0.26, 0.4, 0.74, 0, 0.4], 0.0095, paint('#A00A3C', [], { rim: 0, gloss: 0.4 }), { occ: (x, y, z) => -mouth(x, y, z) * 0.6 });
  part(g, (x, y, z) => smin(ell(x, y, z, -0.034, 0.505, 0.2, 0.066, 0.038, 0.11), ell(x, y, z, 0.034, 0.505, 0.2, 0.066, 0.038, 0.11), 0.018), [-0.14, 0.14, 0.43, 0.57, 0.05, 0.35], 0.0065, paint('#FF4F86', [], { gloss: 0.8 }));
  const ivory = paint('#FFFDF0', [], { rough: 0.25, gloss: 0.8, rim: 0.1 }), T = [[-0.152, 0.75], [-0.094, 1], [-0.032, 0.8], [0.032, 0.8], [0.094, 1], [0.152, 0.75]].map(([x, s]) => { const y = up(x) + 0.014; let z = 0.42; while (solid(x, y, z) > -0.02 && z > 0) z -= 0.002; return [x, y, z, s]; });
  part(g, (x, y, z) => min(...T.map(([a, b, c2, s]) => cone(x, y, z, [a, b, c2], [a * 0.98, b - 0.046 * s, c2], 0.0255 * s, 0.012 * s))), [-0.2, 0.2, 0.53, 0.7, 0.06, 0.42], 0.0055, ivory);
  const curve = (a, b, e, a2, b2, e2, e3, r) => Array.from({ length: 9 }, (_, i) => { const t = i / 8, u = 1 - t, q2 = (p0, p1, p2) => u * u * p0 + 2 * u * t * p1 + t * t * p2; return [q2(a, a2, a2), q2(b, b2, b2 + 0.03), q2(e, e2, e3), r * (1 - t) ** 0.8 + 0.013 * t]; });
  const F = [[0, 0.905, 0.0, 0, 1.03, -0.02, -0.07, 0.066], [0, 0.85, -0.15, 0, 0.955, -0.24, -0.3, 0.07], [0, 0.7, -0.215, 0, 0.75, -0.33, -0.4, 0.068], [0, 0.5, -0.14, 0, 0.54, -0.24, -0.3, 0.06], [0, 0.36, -0.21, 0, 0.42, -0.3, -0.35, 0.055], [-0.015, 0.255, -0.35, -0.01, 0.335, -0.4, -0.44, 0.047]];
  part(g, (x, y, z) => min(...F.map(([a, b, e, a2, b2, e2, e3, r]) => { const X = (x - a) * 1.55 + a; return chain(X, y, z, curve(a, b, e, a2, b2, e2, e3, r), 0.0015) * 0.8; })), [-0.12, 0.1, 0.17, 1.12, -0.5, 0.1], 0.0075, paint(c.fin), { occ: (x, y, z) => solid(x, y, z) + 0.01 });
  for (const n of [[-0.207, 0.034, 0.153], [-0.158, 0.034, 0.176], [-0.109, 0.034, 0.158], [0.152, 0.146, 0.304], [0.204, 0.151, 0.317], [0.256, 0.146, 0.299]]) ball(g, plain('#FFFDF0'), n, [0.022, 0.021, 0.024]);
  for (const s of [-1, 1]) eye(g, [s * 0.0985, 0.862, 0.112], [0.098, 0.121, 0.088], [0.1 - s * 0.12, 0.1, 1], { iris: c.iris });
  const arc = (s, y0, lift, tilt) => Array.from({ length: 14 }, (_, i) => { const t = i / 13, k = Math.sin(t * Math.PI); return [s * (0.03 + t * 0.155), y0 + k * lift + (t - 0.5) * tilt, 0.165 - t * t * 0.075, 0.0085 + k * 0.0095]; });
  const B1 = arc(1, 0.968, 0.036, -0.02), B2 = arc(-1, 0.94, 0.022, 0.035); part(g, (x, y, z) => min(chain(x, y, z, B1, 0.0015), chain(x, y, z, B2, 0.0015)), [-0.23, 0.23, 0.89, 1.07, 0.04, 0.22], 0.0055, paint(c.brow));
}
