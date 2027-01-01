// Drawn look in 3D: the drawing's flat colours in two tones, and a thick ink line round every part (inverted hull).
import * as THREE from 'three';
import { sculpt } from '../characters/sdf.js';
export const INK = '#2A1250', LINE = 0.021;
const C = (c) => new THREE.Color(c), cache = new Map();
const flat = (cols, unlit) => new THREE.ShaderMaterial({ uniforms: { u: { value: unlit ? 1 : 0 }, c: { value: cols.map(C) } },
  vertexShader: 'attribute vec3 zone; attribute float ao; varying vec3 vZ,vN; varying float vA; void main(){ vZ=zone; vA=ao; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform vec3 c[4]; uniform float u; varying vec3 vZ,vN; varying float vA; float cut(float v){ float w=max(fwidth(v),1e-5); return smoothstep(w,-w,v); }
  void main(){ vec3 b=c[0]; b=mix(b,c[1],cut(vZ.x)); b=mix(b,c[2],cut(vZ.y)); b=mix(b,c[3],cut(vZ.z));
    float l=dot(normalize(vN),normalize(vec3(-.45,.75,.6))), lit=smoothstep(-.06,.0,l)*smoothstep(.32,.46,vA);
    vec3 s=b*vec3(.66,.70,.86); gl_FragColor=vec4(mix(s,b,max(lit,u)),1.);
    #include <colorspace_fragment>
  }` });
const hull = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { c: { value: C(INK) }, w: { value: LINE } }, vertexShader: 'uniform float w; attribute float ao; void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*w,1.); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' });
const hulls = new Map(), hullOf = (w) => { if (!hulls.has(w)) { const m = hull.clone(); m.uniforms.w.value = w; hulls.set(w, m); } return hulls.get(w); };
/** cols = [base, zone x, zone y, zone z]; zone(x,y,z) < 0 shows that colour with a crisp edge. line: ink width (0 = none). occ: what casts soft contact shade. */
export function part(g, name, f, box, cell, cols, { zone, occ, line = LINE, unlit } = {}) {
  let geo = cache.get(name + cell);
  if (!geo) { geo = sculpt(f, box, zone ?? (() => [1, 1, 1]), cell); cache.set(name + cell, geo); const p = geo.attributes.position, n = geo.attributes.normal, ao = new Float32Array(p.count).fill(1);
    if (occ) for (let i = 0; i < p.count; i++) { let s = 0; for (const h of [0.03, 0.06, 0.1]) s += Math.max(0, h - occ(p.getX(i) + n.getX(i) * h, p.getY(i) + n.getY(i) * h, p.getZ(i) + n.getZ(i) * h)) / h / 3; ao[i] = 1 - s; }
    geo.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); }
  const full = [0, 1, 2, 3].map((i) => cols[i] ?? cols[0]), m = new THREE.Mesh(geo, flat(full, unlit)); m.name = name; m.userData.cols = full; g.add(m);
  if (line) { const h = new THREE.Mesh(geo, hullOf(line)); h.name = name + '_ink'; h.userData.ink = line; g.add(h); } return m;
}
