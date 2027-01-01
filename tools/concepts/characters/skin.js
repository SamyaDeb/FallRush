// One toy material: three colour zones (main, accent, light), a surface per zone, and the capsule-skin patterns.
import * as THREE from 'three';
export const SURF = { smooth: 0, scales: 1, grain: 2, fuzz: 3, metal: 4, cloth: 5 };
export const SKINS = {
  Original: null,
  Lava: { c: ['#4A1D28', '#E8622A', '#B8482C'], pat: 1, glow: '#FF7A2E', rough: 0.55 },
  Glacier: { c: ['#7FBFE2', '#E9F7FF', '#D3EDFA'], pat: 2, glow: '#BFEFFF', rough: 0.16 },
  Starlight: { c: ['#3B3387', '#D9B84E', '#8C80D8'], pat: 3, glow: '#FFE9A0', rough: 0.3 },
  Bubblegum: { c: ['#F193C4', '#FFF2F8', '#FBD3E6'], pat: 4, glow: '#FFFFFF', rough: 0.18 },
  SourApple: { c: ['#79BD48', '#F1D24E', '#DDF0B4'], pat: 5, glow: '#E9FFC4', rough: 0.28 },
  Aurora: { c: ['#24406F', '#49CFA3', '#A78BE8'], pat: 6, glow: '#5BF0B5', rough: 0.24 },
};
const GLSL = `
uniform vec3 uC[3]; uniform vec3 uRough, uMetal, uBump, uBumpAmt; uniform int uPat; uniform vec3 uGlow; uniform mat3 normalMatrix;
varying vec3 vZone; varying vec3 vP; varying vec3 vNo;
vec3 h3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 #define H(a) h3(i+a).x
 return mix(mix(mix(H(vec3(0,0,0)),H(vec3(1,0,0)),f.x),mix(H(vec3(0,1,0)),H(vec3(1,1,0)),f.x),f.y),mix(mix(H(vec3(0,0,1)),H(vec3(1,0,1)),f.x),mix(H(vec3(0,1,1)),H(vec3(1,1,1)),f.x),f.y),f.z);}
vec3 vor(vec3 p){vec3 n=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 g=vec3(i,j,k),o=h3(n+g)*.8+.1;vec3 r=g+o-f;float d=dot(r,r);if(d<a){b=a;a=d;id=h3(n+g).y;}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
float hgt(vec3 p,float k){
 if(k<.5)return 0.;
 if(k<1.5){vec3 v=vor(p*vec3(27.,30.,27.));return smoothstep(0.,.32,v.y-v.x)*.0042;}
 if(k<2.5)return (vn(p*150.)*.6+vn(p*70.)*.4)*.0011;
 if(k<3.5)return (vn(p*vec3(210.,90.,210.))*.5+vn(p*vec3(105.,50.,105.))*.6)*.0030;
 if(k<4.5)return vn(p*vec3(20.))*.0022+vn(p*60.)*.0003;
 return vn(p*13.)*.004+vn(p*vec3(34.,17.,34.))*.0016;}
float star4(vec2 q,float r){q=abs(q);return smoothstep(r,r*.6,q.x+q.y+3.2*sqrt(max(q.x*q.y,0.)));}
vec2 pat(vec3 p,vec3 n){ // x: blend to the accent colour, y: glow
 vec2 q=vec2(atan(p.x,p.z)*.29,p.y);
 if(uPat==1){vec3 v=vor(p*7.+vn(p*9.)*.7);float e=v.y-v.x;return vec2(smoothstep(.13,.05,e),smoothstep(.1,.0,e));}
 if(uPat==2){vec3 v=vor(p*6.5);float e=v.y-v.x;return vec2(v.z*.55+smoothstep(.07,.02,e)*.45,0.);}
 if(uPat==3){vec2 g=q*7.5,i=floor(g),f=fract(g)-.5;vec3 r=h3(vec3(i,3.));f-=(r.xy-.5)*.45;float s=star4(f,.17+.24*r.z)*step(.42,r.x);vec2 g2=q*26.;float t=smoothstep(.13,.05,length(fract(g2)-.5))*step(.86,h3(vec3(floor(g2),1.)).x);return vec2(max(s,t),max(s,t)*.55);}
 if(uPat==4){vec2 g=q*8.;g.x+=.5*mod(floor(g.y),2.);vec3 r=h3(vec3(floor(g),7.));float d=length(fract(g)-.5);return vec2(smoothstep(.24+.16*r.x,.2+.16*r.x,d)*.85,0.);}
 if(uPat==5){float s=abs(fract((q.x*1.+q.y)*6.)-.5);return vec2(smoothstep(.12,.15,s)*0.+smoothstep(.17,.13,s)*.9,0.);}
 if(uPat==6){float w=q.y+.045*sin(q.x*13.)+.02*sin(q.x*29.+1.);float s=fract(w*4.6);float b=smoothstep(.0,.12,s)*smoothstep(.55,.2,s);return vec2(b*.95,b*.32);}
 return vec2(0.);}
vec3 zw(){vec3 w=pow(max(vZone,0.),vec3(4.));return w/max(w.x+w.y+w.z,1e-4);}
`;
export function toy(c, surf, rough, metal = [0, 0, 0], opt = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', clearcoat: opt.coat ?? 0.35, clearcoatRoughness: opt.coatRough ?? 0.3, sheen: opt.sheen ?? 0, sheenRoughness: 0.5, sheenColor: new THREE.Color('#fff'), side: opt.side ?? THREE.FrontSide });
  const u = m.userData.u = { uC: { value: c.map((x) => new THREE.Color(x)) }, uRough: { value: new THREE.Vector3(...rough) }, uMetal: { value: new THREE.Vector3(...metal) }, uBump: { value: new THREE.Vector3(...surf) }, uBumpAmt: { value: new THREE.Vector3(1, 1, 1) }, uPat: { value: 0 }, uGlow: { value: new THREE.Color('#000') } };
  m.userData.base = { c, rough, metal };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec3 zone; varying vec3 vZone; varying vec3 vP; varying vec3 vNo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vZone=zone; vP=position; vNo=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <color_fragment>', `vec3 W=zw(); vec2 PT=uPat>0?pat(vP,vNo):vec2(0.); PT*=W.x; diffuseColor.rgb=uC[0]*W.x+uC[1]*W.y+uC[2]*W.z; diffuseColor.rgb=mix(diffuseColor.rgb,uC[1],PT.x); diffuseColor.rgb*=.93+.12*vn(vP*5.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=dot(W,uRough);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=dot(W,uMetal);')
      .replace('#include <normal_fragment_maps>', `{ vec3 no=normalize(vNo),gr=vec3(0.); const float e=.0012; for(int i=0;i<3;i++){ float k=i==0?uBump.x:i==1?uBump.y:uBump.z, w=i==0?W.x:i==1?W.y:W.z; if(k>.5&&w>.02){ float h=hgt(vP,k); gr+=w*vec3(hgt(vP+vec3(e,0,0),k)-h,hgt(vP+vec3(0,e,0),k)-h,hgt(vP+vec3(0,0,e),k)-h)/e; } } gr-=no*dot(gr,no); normal=normalize(normal-normalMatrix*gr*(gl_FrontFacing?1.:-1.)); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uGlow*PT.y;');
  };
  return m;
}
export function wear(mat, name) {
  const s = SKINS[name], u = mat.userData.u, b = mat.userData.base;
  u.uC.value = (s ? s.c : b.c).map((x) => new THREE.Color(x)); u.uPat.value = s ? s.pat : 0; u.uGlow.value.set(s ? s.glow : '#000');
  const r = b.rough.map((v) => (s ? (v + s.rough) / 2 : v)); u.uRough.value.set(...r);
}
