// Tumble in 3D on the web: the game's own mesh and paint (packed to 185 KB zipped) on the bendy rig of the skins video
// (tools/promo/skins/tumble.ts). It loads only when he is shown, and moves through the same calls as the Rushling rig.
import * as THREE from 'three';
import binUrl from './img/tumble.bin?url';
import paintUrl from './img/tumble-paint.webp';
const INK = '#2A1250', GREEN = '#5CC95A', lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const FACE = { open: 0, blink: 1, happy: 2, wide: 3, dizzy: 4, cool: 5, sleepy: 6, wink: 7, love: 8, sad: 9 };
let geo: THREE.BufferGeometry, paint: THREE.Texture;
const fetchParts = async () => {
  const buf = await fetch(binUrl).then((r) => { if (!r.ok) throw new Error('tumble ' + r.status); return r.arrayBuffer(); }), [nv, ni] = new Uint32Array(buf, 0, 2);
  let o = 8; const at = (bytes: number) => { const x = o; o += bytes; return x; };
  const P = new Int16Array(buf, at(nv * 8), nv * 4), N = new Int8Array(buf, at(nv * 4), nv * 4), U = new Uint16Array(buf, at(nv * 4), nv * 2), F = new Uint16Array(buf, at(nv * 4), nv * 2), I = new Uint16Array(buf, at(ni * 2), ni);
  const pos = new Float32Array(nv * 3), fl = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = (P[i * 4 + k] / 32767) * 1.3; fl[i * 2] = F[i * 2] / 8000; fl[i * 2 + 1] = F[i * 2 + 1] / 8000; }
  geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2, true)); geo.setAttribute('fl', new THREE.BufferAttribute(fl, 2)); geo.setIndex(new THREE.BufferAttribute(I, 1));
  paint = await new THREE.TextureLoader().loadAsync(paintUrl); paint.colorSpace = THREE.SRGBColorSpace; paint.anisotropy = 8;
};
let parts: Promise<void> | null = null;
/** Asks for the files once; a failed try can be asked again. */
export const loadTumble = (): Promise<void> => parts ??= fetchParts().catch((e) => { parts = null; throw e; });

const DEF = `attribute vec2 fl;uniform vec3 hd;uniform vec2 bd;uniform vec3 tl;uniform float cell;uniform float lw;varying vec3 n;varying vec3 v;varying vec2 u;varying vec3 p;
mat2 R(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 D(vec3 q){if(fl.y>5.9&&fl.y<7.5){float k=(fl.y-6.)/.98;q-=vec3(.04,.2,-.17);q.xz=R(-tl.x*(.35*k+.65*k*k))*q.xz;q.y+=tl.y*k*k;q+=vec3(.04,.2,-.17);}
if(fl.x>.5){q-=vec3(0.,.86,-.03);q.yz=R(tl.z*smoothstep(0.,.35,length(q)))*q.yz;q+=vec3(0.,.86,-.03);}
float k=fl.y>5.9&&fl.y<7.5?0.:smoothstep(.27,.46,q.y);vec3 h=hd*k;q.y-=.55;q.yz=R(h.x)*q.yz;q.xz=R(-h.y)*q.xz;q.xy=R(h.z)*q.xy;q.y+=.55;
float a=bd.x*max(q.y,0.);q=vec3(q.x*cos(a)+ (abs(bd.x)>.001?(1.-cos(a))/bd.x:0.),abs(bd.x)>.001?sin(a)/bd.x-q.x*sin(a):q.y,q.z);float b=bd.y*max(q.y,0.);q=vec3(q.x,abs(bd.y)>.001?sin(b)/bd.y-q.z*sin(b):q.y,q.z*cos(b)+(abs(bd.y)>.001?(1.-cos(b))/bd.y:0.));return q;}`;
const LIT = `vec3 N=normalize(n);float l=dot(N,normalize(vec3(-.5,.62,.6)));c*=mix(vec3(.60,.52,.86),vec3(1.),smoothstep(-.10,.05,l));c*=mix(vec3(.88,.83,.96),vec3(1.),smoothstep(-.05,.8,l));float f=1.-max(dot(N,normalize(v)),0.);c+=rim*pow(f,3.)*.75*smoothstep(-.2,.6,N.y*.5-N.x*rs);`;
const AR = 18, AS = 16; function limb() { const g = new THREE.BufferGeometry(), n = (AR + 1) * (AS + 1), I: number[] = []; for (let i = 0; i < AR; i++) for (let j = 0; j < AS; j++) { const a = i * (AS + 1) + j, b = a + AS + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(I); return g; }
const P0 = { ar: 12, al: 12, afr: 0, afl: 0, hr2: 14, hl2: 14, hfr: 0, hfl: 0, hn: 0, hy: 0, hr: 0, br: 0, bp: 0, tail: 0, tup: 0, flop: 0, run: 0, ph: 0, fr: 0, fl: 0, fx: 0, sa: 1, face: 0, lw: 1 }; type Pose = typeof P0;
const d = Math.PI / 180;
const V = THREE.Vector3;
/** The same calls as RushlingRig, so the lobby and the chest treat him like every other racer. */
export class TumbleRig {
  group = new THREE.Group(); tilt = new THREE.Group(); act = new THREE.Group(); private u: any; private lu: any; private arms: THREE.BufferGeometry[] = []; private armK: THREE.BufferGeometry[] = []; private hands: THREE.Group[] = []; private feet: THREE.Group[] = []; private body: THREE.Mesh;
  private t = 0; private y = 0; private v = 0; private sq = 0; private sqV = 0; private cheerT = 0; private dizzyT = 0; private blink = 2; private roll = 0; private rolls = 0; private face = -1; private faceT = 0;
  constructor() {
    const U = (this.u = { A: { value: paint }, B: { value: paint }, w: { value: -9 }, wc: { value: new THREE.Color('#fff') }, hd: { value: new V() }, bd: { value: new THREE.Vector2() }, tl: { value: new V() }, cell: { value: 0 }, lw: { value: 1 }, rim: { value: new THREE.Color('#ffd0a0') }, rs: { value: 0.6 }, glow: { value: 0 }, wash: { value: new THREE.Color('#fff') }, wk: { value: 0 } });
    const vs = (k: number) => `${DEF}void main(){p=position;u=uv;if(fl.y>4.5&&fl.y<5.5){float r=floor(cell/2.);u+=vec2((cell-r*2.)*172./1024.,r*76./512.);}vec3 q=position;${k ? 'if(fl.y>4.5&&fl.y<5.5){gl_Position=vec4(9.);return;}q+=normal*(fl.y>7.5?.011:.0215)*lw;' : ''}vec3 a=D(q),b=D(q+normal*.01);n=normalize(normalMatrix*normalize(b-a));vec4 m=modelViewMatrix*vec4(a,1.);v=-m.xyz;gl_Position=projectionMatrix*m;}`;
    const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs(0), fragmentShader: `varying vec3 n;varying vec3 v;varying vec2 u;varying vec3 p;uniform sampler2D A;uniform sampler2D B;uniform float w;uniform vec3 wc;uniform vec3 rim;uniform float rs;uniform float glow;uniform vec3 wash;uniform float wk;
void main(){float y=p.y+.035*sin(p.x*19.+p.z*13.)+.02*sin(p.z*31.-p.x*23.);vec3 c=mix(texture2D(A,u).rgb,texture2D(B,u).rgb,step(y,w));vec3 s=c;${LIT}c+=s*glow*smoothstep(.34,.62,s.g)*step(.3,max(s.r,s.b));float e=abs(y-w);c=mix(c,wc*1.35,(1.-smoothstep(.02,.05,e))*step(-.5,w)*step(w,1.5));c=mix(c,wash,wk);gl_FragColor=vec4(min(c,vec3(1.5)),1.);
#include <colorspace_fragment>
}` });
    const ink = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, vertexShader: vs(1), fragmentShader: `void main(){gl_FragColor=vec4(${new THREE.Color(INK).toArray().map((x) => x.toFixed(4)).join(',')},1.);
#include <colorspace_fragment>
}` });
    this.body = new THREE.Mesh(geo, mat); this.body.castShadow = true; const k = new THREE.Mesh(geo, ink); this.body.frustumCulled = k.frustumCulled = false; this.act.add(this.body, k);
    this.lu = { c: { value: new THREE.Color(GREEN) }, rim: U.rim, rs: U.rs, wash: U.wash, wk: U.wk }; const lm = new THREE.ShaderMaterial({ uniforms: this.lu, vertexShader: 'varying vec3 n;varying vec3 v;void main(){n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);v=-m.xyz;gl_Position=projectionMatrix*m;}', fragmentShader: `varying vec3 n;varying vec3 v;uniform vec3 c;uniform vec3 rim;uniform float rs;uniform vec3 wash;uniform float wk;void main(){vec3 k=c;${LIT.replace(/\bc\*=/g, 'k*=').replace('c+=', 'k+=')}gl_FragColor=vec4(mix(k,wash,wk),1.);
#include <colorspace_fragment>
}` }), im = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    for (let s = 0; s < 2; s++) { const a = limb(), b = limb(); this.arms.push(a); this.armK.push(b); const m = new THREE.Mesh(a, lm), q = new THREE.Mesh(b, im), h = new THREE.Group(), hs = new THREE.SphereGeometry(0.064, 28, 20), hm = new THREE.Mesh(hs, lm), hk = new THREE.Mesh(new THREE.SphereGeometry(0.0845, 28, 20), im); h.add(hm, hk); this.hands.push(h); m.castShadow = hm.castShadow = true; m.frustumCulled = q.frustumCulled = false; this.act.add(m, q, h);
      const f = new THREE.Group(), fm = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 20), lm), fk = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 20), im); fm.scale.set(0.09, 0.078, 0.125); fk.scale.set(0.111, 0.099, 0.146); fm.castShadow = true; f.add(fm, fk); this.feet.push(f); this.act.add(f); }
    this.act.scale.setScalar(0.86); this.act.position.y = -0.5; this.tilt.position.y = 0.5; this.tilt.add(this.act); this.group.add(this.tilt); this.pose({});
  }
  jump(p = 1) { if (this.y <= 0) { this.v = 3.2 * p; this.sqV = 2; } }
  cheer(s = 1.2) { this.cheerT = s; }
  hit(s = 0.9) { this.dizzyT = s; }
  /** Rolls forward `n` times while he is in the air. */
  tumble(n: number) { this.rolls = n; this.roll = 0; }
  show(face: number, s: number) { this.face = face; this.faceT = s; }
  update(dt: number, s?: { run?: number; ext?: { air: boolean; vy: number } }) {
    const ext = s?.ext; this.t += dt; const t = this.t, out = !!ext?.air, run = s?.run ?? 0;
    this.v -= 9.5 * dt; const was = this.y; this.y = Math.max(0, this.y + this.v * dt); if (!this.y) { if (was > 0) this.sqV = -3.2; this.v = Math.max(0, this.v); }
    if (ext && !ext.air) this.sqV = -4.2; // he just landed
    this.sqV += (-this.sq * 210 - this.sqV * 13) * dt; this.sq += this.sqV * dt; const k = Math.max(0.72, 1 + this.sq), w = 1 / Math.sqrt(k);
    this.act.scale.set(0.86 * w, 0.86 * k, 0.86 * w); this.tilt.position.y = 0.5 + this.y;
    if (this.rolls > 0) { this.roll += dt * 11; if (this.roll >= this.rolls * 6.2832 || !out) { this.rolls = 0; this.roll = 0; } } this.tilt.rotation.x = this.roll;
    this.cheerT -= dt; this.dizzyT -= dt; this.faceT -= dt; if ((this.blink -= dt) < -0.12) this.blink = 1.6 + Math.random() * 3;
    const air = out || this.y > 0.02, yay = this.cheerT > 0, diz = this.dizzyT > 0 && !air;
    const face = this.faceT > 0 ? this.face : diz ? FACE.dizzy : air ? FACE.wide : yay ? FACE.happy : this.blink < 0 ? FACE.blink : FACE.open;
    this.pose(air ? { face, ar: 140 + 12 * Math.sin(t * 20), al: 140 - 12 * Math.sin(t * 20), fr: 30, fl: -30, tail: 26 * Math.sin(t * 10), tup: 0.1 }
      : diz ? { face, ar: 62, al: 62, hr: 12 * Math.sin(t * 7), br: 9 * Math.sin(t * 5), fx: 0.05, tail: 14 * Math.sin(t * 4) }
      : run > 0.1 ? { face, run, ph: t * 15, ar: 34, al: 34, afr: 60 * Math.sin(t * 15), afl: -60 * Math.sin(t * 15), tail: 20 * Math.sin(t * 15) }
      : yay ? { face, ar: 142 + 14 * Math.sin(t * 13), al: 142 - 14 * Math.sin(t * 13), br: 5 * Math.sin(t * 6.5), tail: 28 * Math.sin(t * 9) }
      : { face, ar: 16 + 3 * Math.sin(t * 1.9), al: 16 + 3 * Math.sin(t * 1.9 + 0.5), hr: 3 * Math.sin(t * 1.1), hn: 1.5 * Math.sin(t * 2), br: 1.6 * Math.sin(t * 1.3), tail: 20 * Math.sin(t * 2.4), flop: 4 * Math.sin(t * 2) });
  }
  dispose() { this.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; if (m.geometry !== geo) m.geometry.dispose(); (m.material as THREE.Material).dispose(); }); this.group.removeFromParent(); }
  private pose(o: Partial<Pose>) {
    const a = { ...P0, ...o }, s = Math.sin(a.ph), c = Math.cos(a.ph), r = a.run, U = this.u; U.hd.value.set(a.hn * d, a.hy * d, (a.hr - s * r * 4) * d); U.bd.value.set((a.br + s * r * 5) * d, (a.bp + r * 8) * d); U.tl.value.set(a.tail * d, a.tup, a.flop * d); U.cell.value = a.face; U.lw.value = a.lw;
    for (let i = 0; i < 2; i++) { const S = i ? 1 : -1, up = (i ? a.al : a.ar) * d, fw = (i ? a.afl : a.afr) * d, e = up + (i ? a.hl2 : a.hr2) * d, ef = fw + (i ? a.hfl : a.hfr) * d, L = 0.155 * a.sa, dir = (u: number, f: number) => new V(S * Math.sin(u) * Math.cos(f * 0.35), -Math.cos(u) * Math.cos(f), Math.sin(f) * Math.max(0.35, Math.abs(Math.cos(u)))).normalize(), A = new V(S * 0.25 + Math.sin(U.bd.value.x * 0.53) * 0.27, 0.53, 0.01 + Math.sin(U.bd.value.y * 0.53) * 0.27), B = A.clone().addScaledVector(dir(up, fw), L), C = B.clone().addScaledVector(dir(e, ef), L);
      for (const [g, w] of [[this.arms[i], 0], [this.armK[i], 0.0205 * a.lw]] as [THREE.BufferGeometry, number][]) { const P = g.attributes.position as THREE.BufferAttribute, N = g.attributes.normal as THREE.BufferAttribute, T = new V(), X = new V(0, 0, 1), Y = new V(), Z = new V(); let x: THREE.Vector3 | null = null; for (let k = 0; k <= AR; k++) { const t = k / AR, m = 1 - t; Z.set(0, 0, 0).addScaledVector(A, m * m).addScaledVector(B, 2 * m * t).addScaledVector(C, t * t); T.set(0, 0, 0).addScaledVector(A, -2 * m).addScaledVector(B, 2 - 4 * t).addScaledVector(C, 2 * t).normalize(); x = x ? x.addScaledVector(T, -x.dot(T)).normalize() : X.addScaledVector(T, -X.dot(T)).normalize().clone(); Y.crossVectors(T, x); const rr = lerp(0.05, 0.044, t) + w; for (let j = 0; j <= AS; j++) { const q = (j / AS) * 6.28319, cq = Math.cos(q), sq = Math.sin(q), id = k * (AS + 1) + j; N.setXYZ(id, x.x * cq + Y.x * sq, x.y * cq + Y.y * sq, x.z * cq + Y.z * sq); P.setXYZ(id, Z.x + N.getX(id) * rr, Z.y + N.getY(id) * rr, Z.z + N.getZ(id) * rr); } } P.needsUpdate = N.needsUpdate = true; }
      this.hands[i].position.copy(C); const f = this.feet[i], sg = i ? -1 : 1; f.position.set(S * (0.15 + a.fx), 0.076 + r * Math.max(0, sg * s) * 0.13 + Math.max(0, -Math.sin((i ? a.fl : a.fr) * d)) * 0.12, 0.035 + sg * r * c * 0.17 - Math.sin((i ? a.fl : a.fr) * d) * 0.06); f.rotation.x = (i ? a.fl : a.fr) * d + sg * r * c * 0.85; }
  }
}
