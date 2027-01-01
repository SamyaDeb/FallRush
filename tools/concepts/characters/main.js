import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CAST } from './cast.js';
import { SKINS, wear } from './skin.js';
const q = new URLSearchParams(location.search || location.hash.slice(1)), shot = q.get('shot');
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!shot }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02; document.body.prepend(r.domElement);
const s = new THREE.Scene(); s.background = new THREE.Color('#CFE6F3'); s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture; s.environmentIntensity = 0.62;
const sun = new THREE.DirectionalLight('#FFF0DC', 2.5); sun.position.set(-3, 6, 4.5); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 1, far: 16 }); sun.shadow.radius = 5; sun.shadow.blurSamples = 16; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; s.add(sun, new THREE.HemisphereLight('#DDF0FF', '#D9C9E8', 0.55));
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#CFE6F3', roughness: 0.9 })); floor.receiveShadow = true; s.add(floor); s.fog = new THREE.Fog('#CFE6F3', 22, 46);
const pad = (x, z = 0) => { const g = new THREE.Group(); for (const [R, h, y, c] of [[0.5, 0.07, 0.035, '#F7F2E4'], [0.525, 0.035, 0.0175, '#8FD9BE']]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.012, h, 64), new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, clearcoat: 0.4 })); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); } g.position.set(x, 0, z); s.add(g); };
const mats = {}, make = (n) => { const g = new THREE.Group(); mats[g.uuid] = CAST[n](g); return g; }, dress = (g, k) => mats[g.uuid].forEach((m) => wear(m, k));
const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 60), view = (w, h, px, py, pz, tx, ty, tz, fov = 20) => { r.setPixelRatio(2); r.setSize(w, h); cam.fov = fov; cam.aspect = w / h; cam.position.set(px, py, pz); cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix(); };
const N = Object.keys(CAST), K = Object.keys(SKINS), put = (n, x, z, ry, sk) => { const g = make(n); g.position.set(x, 0.07, z); g.rotation.y = ry; g.userData.label = q.get('shot') === 'cast' ? n : sk; dress(g, sk || 'Original'); s.add(g); pad(x, z); return g; };
if (shot) {
  document.body.classList.add('shot');
  if (shot === 'one') { const n = q.get('n'), k = q.get('k'); [-0.35, 0.9, Math.PI - 0.5].forEach((a, i) => put(n, (i - 1) * 1.2, 0, a, k)); view(1800, 740, 0, 1.2, 9.6, 0, 0.62, 0, 9.4); }
  if (shot === 'cast') { N.forEach((n, i) => put(n, (i - 3) * 1.13, -0.1 * Math.abs(i - 3), -(i - 3) * 0.05 - 0.3)); view(2400, 620, 0, 1.45, 17, 0, 0.53, 0, 7.02); }
  if (shot === 'skins') { const w = ['Bubblegum', 'Lava', 'Starlight', 'SourApple', 'Glacier', 'Bubblegum', 'Aurora'].map((k, i) => [N[i], k]); w.forEach(([n, k], i) => put(n, (i - 3) * 1.13, -0.1 * Math.abs(i - 3), -(i - 3) * 0.05 - 0.3, k)); view(2400, 620, 0, 1.45, 17, 0, 0.53, 0, 7.02); }
  if (shot === 'dino') { K.forEach((k, i) => put(q.get('n') || 'Dino', (i - 3) * 1.13, 0, -0.45, k)); view(2400, 620, 0, 1.45, 17, 0, 0.53, 0, 7.02); }
  r.render(s, cam); r.render(s, cam); if (shot !== 'one') s.children.filter((g) => g.userData.label).forEach((g) => { const v = new THREE.Vector3(g.position.x, 0, g.position.z).project(cam), d = document.createElement('b'); d.textContent = g.userData.label; d.style.cssText = `position:fixed;left:${(v.x + 1) * 1200}px;top:548px;transform:translateX(-50%);font:700 34px system-ui;color:#2A1250`; document.body.append(d); }); window.info = r.info.render.triangles; window.ready = true;
} else {
  let cur, n = 'Dino', k = 'Original'; const cache = {}, ctl = new OrbitControls(cam, r.domElement); pad(0);
  const el = (id, list, get, set) => { const d = document.getElementById(id); list.forEach((v) => { const b = document.createElement('button'); b.textContent = v; b.onclick = () => { set(v); show(); }; b.dataset.v = v; d.append(b); }); return () => [...d.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === get())); };
  const u1 = el('chars', N, () => n, (v) => (n = v)), u2 = el('skins', K, () => k, (v) => (k = v));
  function show() { if (cur) s.remove(cur); cur = cache[n] ??= make(n); cur.position.y = 0.07; dress(cur, k); s.add(cur); u1(); u2(); }
  const fit = () => { r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
  cam.position.set(1.4, 1.35, 4.6); ctl.target.set(0, 0.58, 0); ctl.enableDamping = true; ctl.minDistance = 2; ctl.maxDistance = 8; ctl.maxPolarAngle = 1.55; ctl.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; ctl.autoRotateSpeed = 1.6; addEventListener('resize', fit); fit(); show(); r.setAnimationLoop(() => { ctl.update(); r.render(s, cam); });
}
