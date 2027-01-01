// Cartoon kit: bold flat paint with crisp borders, sculpted shading (occlusion from the shape itself), big eyes.
import * as THREE from 'three';
import { sculpt } from '../characters/sdf.js';
/** opt.zone(x,y,z) → up to 3 signed values; where one is < 0 its colour shows (crisp edge). opt.occ: the solid that casts soft contact shade. */
const cache = new Map(); let who = '', n0 = 0;
/** Call first in every character: skins share one sculpted shape, so it is only computed once. */
export const begin = (name) => { who = name; n0 = 0; };
export function part(g, f, box, cell, mat, opt = {}) {
  const key = `${who}:${n0++}`; let geo = cache.get(key); if (!geo) cache.set(key, (geo = build(f, box, cell, opt)));
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); return m;
}
function build(f, box, cell, opt) {
  const geo = sculpt(f, box, opt.zone ?? (() => [1, 1, 1]), cell), p = geo.attributes.position, n = geo.attributes.normal, ao = new Float32Array(p.count), occ = opt.occ ?? f;
  for (let i = 0; i < p.count; i++) { let s = 0, w = 1; const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), a = n.getX(i), b = n.getY(i), c = n.getZ(i); for (const h of [0.02, 0.045, 0.08, 0.13]) { s += (w * Math.max(0, h - Math.min(occ(X + a * h, Y + b * h, Z + c * h), Y + b * h))) / h; w *= 0.72; } ao[i] = Math.max(0, 1 - s * 0.52); }
  geo.setAttribute('ao', new THREE.BufferAttribute(ao, 1)); return geo;
}
export function paint(base, zones = [], { rough = 0.72, gloss = 0.04, rim = 0.3, shade } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: base, roughness: rough, clearcoat: gloss, clearcoatRoughness: 0.35 }), c = [0, 1, 2].map((i) => new THREE.Color(zones[i] ?? base));
  m.defines = { ...m.defines, TOON: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uZ: { value: c }, uRim: { value: rim }, uShade: { value: new THREE.Color(shade ?? '#6A4BFF') } });
    s.vertexShader = 'attribute vec3 zone; attribute float ao; varying vec3 vZ; varying float vA;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vZ=zone; vA=ao;');
    s.fragmentShader = 'uniform vec3 uZ[3]; uniform float uRim; uniform vec3 uShade; varying vec3 vZ; varying float vA; vec3 flatC;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `for(int i=0;i<3;i++){ float v=i==0?vZ.x:i==1?vZ.y:vZ.z, w=max(fwidth(v),1e-5); diffuseColor.rgb=mix(diffuseColor.rgb,uZ[i],smoothstep(w,-w,v)); } flatC=diffuseColor.rgb; vec3 deep=pow(flatC,vec3(1.35))*mix(vec3(1.),uShade*1.5,.22); diffuseColor.rgb=mix(deep*.55,flatC,smoothstep(0.,1.,vA));`)
      .replace('#include <emissivemap_fragment>', `{ float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.6); float up=.55+.45*normal.y; totalEmissiveRadiance+=flatC*(.10*vA+fr*uRim*up)+vec3(1.)*fr*fr*uRim*.16*up; }`);
  };
  return m;
}
export const plain = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15, ...o });
const SG = new THREE.SphereGeometry(1, 56, 40);
export const ball = (g, mat, p, r, rot = [0, 0, 0]) => { const m = new THREE.Mesh(SG, mat); m.position.set(...p); m.rotation.set(...rot); m.scale.set(...(Array.isArray(r) ? r : [r, r, r])); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
/** Big cartoon eye: flat iris and pupil aimed along `gaze`, two highlights that stay on the pupil. */
export function eye(g, p, r, gaze, { iris = ['#FFC21A', '#FF7A00'], pupil = 0.5, ring = 0.74 } = {}) {
  const G = new THREE.Vector3(...gaze).normalize(), m = new THREE.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uG: { value: G }, uI: { value: iris.map((c) => new THREE.Color(c)) }, uP: { value: new THREE.Vector2(pupil, ring) } }); s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vO=position;');
    s.fragmentShader = 'varying vec3 vO; uniform vec3 uG; uniform vec3 uI[2]; uniform vec2 uP;\n' + s.fragmentShader.replace('#include <color_fragment>', `{ vec3 o=normalize(vO); float a=acos(clamp(dot(o,uG),-1.,1.)), w=fwidth(a); vec3 X=normalize(cross(vec3(0.,1.,0.),uG)),Y=cross(uG,X); vec2 q=vec2(dot(o,X),dot(o,Y)); vec3 c=vec3(1.); c=mix(c,vec3(.10,.03,.02),smoothstep(w,-w,a-uP.y-.05)); c=mix(c,mix(uI[0],uI[1],smoothstep(-.45,.5,q.y)),smoothstep(w,-w,a-uP.y)); c=mix(c,vec3(.012,.006,.02),smoothstep(w,-w,a-uP.x)); float h=min(length((q-vec2(.20,.27))*vec2(1.,.85))-.155,length(q-vec2(-.19,-.23))-.065); float hw=fwidth(h); c=mix(c,vec3(1.),smoothstep(hw,-hw,h)); diffuseColor.rgb=c; }`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*.22;'); };
  return ball(g, m, p, r);
}
