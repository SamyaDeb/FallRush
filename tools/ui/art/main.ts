// Renders the prototype's art on transparent canvases: window.emblem(key,size) and window.rushling(opts) return PNG data URLs.
let rs = 11; Math.random = () => ((rs = (rs * 16807) % 2147483647) - 1) / 2147483646;
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RushlingRig } from '@site/three/Rushling';
import { PRESETS } from '@site/lib/presets';
import { renderScene } from './scenes';
import { buildEmblem, studio, type RankKey } from './emblems';

const make = (w: number, h: number) => {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(w, h, false); r.setClearColor(0, 0); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; return r;
};
const W = window as any;

W.emblem = (k: RankKey, size = 1024) => {
  const r = make(size, size), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0; s.environment = studio(r);
  const key = new THREE.DirectionalLight('#FFF3DC', 2.6); key.position.set(-2.6, 4, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  const q = key.shadow.camera; q.left = q.bottom = -3; q.right = q.top = 3; q.far = 14; s.add(key);
  const rim = new THREE.DirectionalLight('#BFD2FF', 1.4); rim.position.set(4, -1, 3); s.add(rim);
  const e = buildEmblem(k); e.rotation.set(-0.04, -0.1, 0); s.add(e);
  const b = new THREE.Box3().setFromObject(e), m = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()), d = Math.max(z.x, z.y) / 2 / Math.tan((10 * Math.PI) / 180) * 1.06 + z.z;
  c.position.set(m.x, m.y + 0.35, d); c.lookAt(m.x, m.y, 0); r.render(s, c);
  const u = r.domElement.toDataURL('image/png'); r.dispose(); r.forceContextLoss(); return u;
};

W.rushling = (o: { i: number; yaw?: number; pose?: 'idle' | 'celebrate' | 'run' | 'jump' | 'hit'; w?: number; h?: number; frames?: number; dist?: number; cy?: number }) => {
  rs = 11; const w = o.w || 900, h = o.h || 1100, r = make(w, h), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(22, w / h, 0.1, 50);
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02;
  s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture; s.environmentIntensity = 0.62;
  const k = new THREE.DirectionalLight('#FFF4E2', 2.5); k.position.set(2.4, 4.2, 4.5); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.radius = 5; k.shadow.bias = -0.0004; k.shadow.normalBias = 0.012;
  const q = k.shadow.camera; q.left = -2; q.right = 2; q.top = 2.4; q.bottom = -1; q.far = 14;
  const rim = new THREE.DirectionalLight('#FFFFFF', 2.2); rim.position.set(-3, 2.4, -3.2); s.add(k, rim, new THREE.HemisphereLight('#fff', '#8A6BD8', 0.55));
  const rig = new RushlingRig(PRESETS[o.i], { shadows: true }) as any; if (o.pose === 'celebrate') rig.pose = 'celebrate'; if (o.pose === 'jump') rig.cheer(3, true); if (o.pose === 'hit') rig.hit();
  for (let f = 0; f < (o.frames ?? 60); f++) rig.update(1 / 60, { run: o.pose === 'run' ? 1 : 0 });
  rig.group.rotation.y = o.yaw ?? -0.3; s.add(rig.group);
  c.position.set(0, (o.cy ?? 0.6) + 0.12, o.dist ?? 4.4); c.lookAt(0, o.cy ?? 0.6, 0); r.render(s, c);
  const u = r.domElement.toDataURL('image/png'); rig.dispose(); r.dispose(); r.forceContextLoss(); return u;
};
W.scene = (k: any, w = 1920, h = 1080) => { rs = 11; return renderScene(k, w, h); };
W.ready = true;
