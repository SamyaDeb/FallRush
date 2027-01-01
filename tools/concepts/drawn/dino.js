// The drawn Dino the user picked (docs/21), in 3D. Front view keeps the drawing's coordinates: x = (sx − 65)/100, y = (136 − sy)/100.
import { smin, smax, ell, cone, chain, box } from '../characters/sdf.js';
import { part, INK } from './ink.js';
const { abs, max, min, hypot, PI } = Math;
export const DINO = { main: '#5CC95A', fin: '#FF8A3D', belly: '#E9FFC9' };
const bez = (a, b, c, r0, r1, n = 30) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [...[0, 1, 2].map((k) => u * u * a[k] + 2 * u * t * b[k] + t * t * c[k]), r0 + (r1 - r0) * t]; });
const tube = (x, y, z, P) => { let d = 9; for (let i = 1; i < P.length; i++) d = min(d, cone(x, y, z, P[i - 1], P[i], P[i - 1][3], P[i][3])); return d; };
const torso = (x, y, z) => cone(x, y, z, [0, 0.36, 0], [0, 0.72, 0], 0.28, 0.28);
const snout = (x, y, z) => { const q = ell(x, y, z, 0, 0.632, 0.2, 0.245, 0.118, 0.235); return smax(q, -(z - 0.02), 0.02); };
const armPts = (s) => bez([s * 0.255, 0.53, 0.01], [s * 0.45, 0.45, 0.02], [s * 0.39, 0.245, 0.09], 0.043, 0.047);
const AR = [armPts(1), armPts(-1)], TAIL = [...bez([0.04, 0.2, -0.17], [0.34, 0.1, -0.3], [0.49, 0.29, -0.23], 0.15, 0.075, 26), ...bez([0.49, 0.29, -0.23], [0.55, 0.38, -0.2], [0.545, 0.55, -0.16], 0.075, 0.01, 22).slice(1)];
const arms = (x, y, z) => min(...AR.map((p) => tube(x, y, z, p))), tail = (x, y, z) => tube(x, y, z, TAIL);
const feet = (x, y, z) => box(abs(x), y, z, 0.165, 0.076, 0.035, 0.088, 0.076, 0.125, 0.0745);
const body = (x, y, z) => min(torso(x, y, z), snout(x, y, z), arms(x, y, z), feet(x, y, z), tail(x, y, z));
// the sunburst crest: five chunky horns on the drawing's tips, melted together at the base
const TIPS = [[-0.175, 0.825, -0.345, 0.935, 0.108], [-0.11, 0.89, -0.224, 1.105, 0.12], [0, 0.92, 0, 1.21, 0.125], [0.11, 0.89, 0.224, 1.105, 0.12], [0.175, 0.825, 0.345, 0.935, 0.108]];
const crest = (x, y, z) => { const Z = (z + 0.05) * 1.25; let d = smax(hypot(hypot(x, y - 0.72) - 0.245, z + 0.05) - 0.074, 0.84 - y, 0.09); for (const [a, b, e, f, r] of TIPS) d = smin(d, cone(x, y, Z, [a, b, 0], [e, f, -0.08], r, 0.013), 0.03); return d * 0.85; };
const spike = (x, y, z, a, b, r, w = 1) => cone(x * w, y, z, [a[0] * w, a[1], a[2]], [b[0] * w, b[1], b[2]], r, 0.016) / max(1, w * 0.8);
const back = (x, y, z) => min(spike(x, y, z, [0, 0.76, -0.23], [0, 0.86, -0.44], 0.095, 1.5), spike(x, y, z, [0, 0.55, -0.24], [0, 0.61, -0.45], 0.09, 1.5), spike(x, y, z, [0, 0.36, -0.24], [0, 0.4, -0.42], 0.078, 1.5));
const fin = (x, y, z, a, b, r) => cone(x, y, (z - a[2]) * 1.5, [a[0], a[1], 0], [b[0], b[1], (b[2] - a[2]) * 1.5], r, 0.016) / 1.3;
const tailFins = (x, y, z) => min(fin(x, y, z, [0.55, 0.385, -0.21], [0.635, 0.44, -0.22], 0.044), fin(x, y, z, [0.49, 0.232, -0.245], [0.605, 0.225, -0.26], 0.06), fin(x, y, z, [0.37, 0.125, -0.285], [0.46, 0.045, -0.34], 0.054));
// teeth: a zigzag hanging from the lip, wrapped round the front of the snout
const teeth = (x, y, z) => { const a = Math.atan2(x, z - 0.17) / 0.98, k = 3 * (a + 1), tri = 1 - abs((((k % 1) + 1) % 1) * 2 - 1), rim = abs(hypot(x / 0.222, (z - 0.2) / 0.222) - 1) * 0.215 - 0.013; return max(smax(smax(rim, y - 0.592, 0.006), (0.574 - 0.088 * tri - y) * 0.55, 0.004), (abs(a) - 1) * 0.25); };
export function dino(g, c = DINO, q = 1) {
  const s = (v) => v / q, all = { occ: body };
  // ink where one part grows out of another, like the lines the drawing has there
  const join = (f, w = 0.024) => (x, y, z) => f(x, y, z) - w, on = (f) => ({ zone: (x, y, z) => [f(x, y, z), 1, 1] });
  part(g, 'body', torso, [-0.31, 0.31, 0.04, 1.03, -0.31, 0.31], s(0.009), [c.main, c.belly, c.fin, INK], { ...all, zone: (x, y, z) => { const b = max((hypot(x / 0.17, (y - 0.3) / 0.18) - 1) * 0.17, -z), st = min(...[[0.36, 0.14], [0.27, 0.16], [0.18, 0.12]].map(([Y, w]) => hypot(max(abs(x) - w, 0), y - Y) - 0.0105)); return [b, max(st, -z), snout(x, y, z) - 0.024]; } });
  part(g, 'snout', snout, [-0.27, 0.27, 0.49, 0.77, -0.01, 0.46], s(0.0075), [c.main, INK], { zone: (x, y, z) => [max(hypot(abs(x) - 0.06, y - 0.672) - 0.021, 0.2 - z), 1, 1] });
  part(g, 'teeth', teeth, [-0.26, 0.26, 0.46, 0.61, 0.12, 0.46], s(0.0045), ['#FFFFFF'], { line: 0.0125, unlit: true });
  for (const e of [-1, 1]) { const X = e * 0.132, C = Math.cos(e * 0.2), D = Math.sin(e * 0.2), u = (x, z) => (x - X) * C - (z - 0.225) * D, w = (x, z) => (x - X) * D + (z - 0.225) * C; // a disc turned to face out of the curved head
    part(g, 'eye' + e, (x, y, z) => smax(smax(hypot(u(x, z), y - 0.82) - 0.084, torso(x, y, z) - 0.022, 0.02), -0.09 - w(x, z), 0.01), [X - 0.11, X + 0.11, 0.72, 0.92, 0.08, 0.32], s(0.006), [INK, '#FFFFFF'], { line: 0, unlit: true, zone: (x, y, z) => [max(hypot(u(x, z) - 0.02, y - 0.85) - 0.031, -0.05 - w(x, z)), 1, 1] }); }
  part(g, 'crest', crest, [-0.4, 0.4, 0.7, 1.25, -0.24, 0.1], s(0.008), [c.fin, INK], on(join(torso)));
  part(g, 'back', back, [-0.13, 0.13, 0.24, 0.93, -0.48, -0.1], s(0.0075), [c.fin, INK], on(join(torso)));
  part(g, 'tail', tail, [-0.14, 0.6, 0.01, 0.6, -0.46, 0.02], s(0.008), [c.main, INK], on((x, y, z) => min(torso(x, y, z), tailFins(x, y, z)) - 0.02));
  part(g, 'tailfins', tailFins, [0.26, 0.67, 0.0, 0.48, -0.42, -0.12], s(0.0065), [c.fin]);
  part(g, 'arms', arms, [-0.46, 0.46, 0.17, 0.6, -0.08, 0.16], s(0.0075), [c.main, INK], on(join(torso)));
  part(g, 'feet', feet, [-0.28, 0.28, -0.02, 0.17, -0.11, 0.18], s(0.0075), [c.main, INK], on(join(torso)));
}
