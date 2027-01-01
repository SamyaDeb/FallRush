import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { dino } from './dino.js';
const CAST = { Dino: dino }, q = new URLSearchParams(location.hash.slice(1)), shot = q.get('shot'), name = q.get('n') || 'Dino';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!shot }); document.body.append(r.domElement);
const s = new THREE.Scene(); s.background = new THREE.Color('#DDEEFA');
const put = (x, ry) => { const g = new THREE.Group(), o = new THREE.Group(), sh = new THREE.Mesh(new THREE.CircleGeometry(0.4, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#B9D3E6' })); CAST[name](g); sh.position.y = -0.024; sh.scale.set(1, 1, 0.85); o.add(g, sh); o.position.x = x; o.rotation.y = ry; s.add(o); return g; };
const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 60), view = (w, h, d, y, ty, fov, x = 0) => { r.setPixelRatio(2); r.setSize(w, h); cam.fov = fov; cam.aspect = w / h; cam.position.set(x, y, d); cam.lookAt(x, ty, 0); cam.updateProjectionMatrix(); };
if (shot) {
  if (shot === 'front') { put(0, 0); view(1000, 1154, 14, 0.64, 0.61, 6.15, 0.03); } else if (shot === 'hero') { put(0, 0.5); view(1100, 1100, 6, 1.35, 0.58, 13.6); } else { [0, 0.75, Math.PI / 2, Math.PI + 0.45].forEach((a, i) => put((i - 1.5) * 1.2 - 0.05, a)); view(2200, 700, 14, 1.9, 0.57, 5.75); }
  r.render(s, cam); window.info = r.info.render.triangles; window.ready = true;
} else {
  const g = put(0, 0), c = new OrbitControls(cam, r.domElement); c.target.set(0, 0.58, 0); c.enableDamping = true; c.minDistance = 2; c.maxDistance = 9; c.maxPolarAngle = 1.56; c.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; c.autoRotateSpeed = 1.6;
  const fit = () => { r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; cam.position.set(1.2, 1.15, 4.4); addEventListener('resize', fit); fit(); r.setAnimationLoop(() => { c.update(); r.render(s, cam); });
}
/** A plain .glb (Blender opens it): one mesh per part, colours stored per vertex; no ink line, which is a render effect. */
window.glb = async (quality) => { const g = new THREE.Group(), out = new THREE.Group(); out.name = name; CAST[name](g, undefined, quality); let tris = 0; for (const m of g.children) if (!m.userData.ink) { const geo = new THREE.BufferGeometry(), z = m.geometry.attributes.zone, col = m.userData.cols.map((c) => new THREE.Color(c)), a = new Float32Array(z.count * 3); for (let i = 0; i < z.count; i++) { let c = col[0]; [z.getX(i), z.getY(i), z.getZ(i)].forEach((v, k) => { if (v < 0) c = col[k + 1]; }); a.set([c.r, c.g, c.b], i * 3); } geo.setAttribute('position', m.geometry.attributes.position); geo.setAttribute('normal', m.geometry.attributes.normal); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.setIndex(m.geometry.index); tris += geo.index.count / 3; const o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })); o.name = m.name; out.add(o); } const buf = new Uint8Array(await new GLTFExporter().parseAsync(out, { binary: true })); let t = ''; for (let i = 0; i < buf.length; i += 8192) t += String.fromCharCode(...buf.subarray(i, i + 8192)); return { tris, b64: btoa(t) }; };
