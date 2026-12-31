/** The guide's 3D stage: runs a lesson (guide/run.ts) at 60 Hz, poses the Rushling, and follows it with the game's camera. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DT, groundUnder, type Input } from '../guide/sim';
import { LEVELS, type LevelId } from '../guide/levels';
import { Run, type RunEv } from '../guide/run';
import { Autopilot } from '../guide/autopilot';
import type { Controls, Key } from '../guide/controls';
import { PRESETS, type Preset } from '../lib/presets';
import { RushlingRig } from './Rushling';
import { AdaptiveDpr, Confetti, Daylight, FirstFrames, blobShadowTexture, disposeTree, prefersReducedMotion, useActive } from './common';
import { loadProps } from './props';
import { GUIDE_PROPS, STANDS, buildView, type Props, type View } from './guideView';
import { makeCrown, makeSky } from './story/kit';
import { QUALITY } from './quality';

export interface Hud {
  progress: number[];
  done: boolean;
  /** Seconds since the first move. */
  clock: number;
}

export interface GuideSceneProps {
  level: LevelId;
  /** Changes to start the lesson again. */
  attempt: number;
  demo: boolean;
  crown: boolean;
  preset: Preset;
  controls: Controls;
  /** Pixels of the stage hidden by the card: left on wide screens, bottom on phones. */
  inset: { left: number; bottom: number };
  /** A new attempt began. */
  onRun: (run: Run) => void;
  onEvents: (ev: RunEv[], run: Run) => void;
  onHud: (h: Hud) => void;
  /** The keys the demo is pressing. */
  onDemoKeys: (keys: Key[]) => void;
  onReady: () => void;
}

export default function GuideScene(props: GuideSceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const active = useActive(host);
  const focus = useRef(new THREE.Vector3());
  const [shown, setShown] = useState(false);
  const [geos, setGeos] = useState<Props | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    let on = true;
    loadProps(GUIDE_PROPS).then((g) => on && setGeos(g), (e: Error) => on && setError(e));
    return () => {
      on = false;
    };
  }, []);
  if (error) throw error; // the page shows its cards without the stage
  return (
    <div ref={host} className={'stage' + (shown ? ' on' : '')} aria-hidden="true">
      <Canvas
        shadows={QUALITY.shadows ? { type: THREE.PCFShadowMap } : false}
        dpr={QUALITY.dpr}
        frameloop={active ? 'always' : 'never'}
        camera={{ fov: 55, near: 0.1, far: 900, position: [0, 3, 9] }}
        gl={{ antialias: QUALITY.antialias, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 0.94 }}
      >
        <fog attach="fog" args={['#CFE7F8', 34, 95]} />
        <AdaptiveDpr min={1} max={QUALITY.dpr[1]} />
        <Daylight shadowExtent={13} sunPos={[6, 15, 7]} shadows={QUALITY.shadows} shadowMap={QUALITY.shadowMap * 2} follow={focus} />
        {geos && (
          <>
            <FirstFrames
              onShown={() => {
                setShown(true);
                props.onReady();
              }}
            />
            <Stage {...props} geos={geos} focus={focus} />
          </>
        )}
      </Canvas>
    </div>
  );
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const wrap = (a: number) => ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

function Stage(props: GuideSceneProps & { geos: Props; focus: React.RefObject<THREE.Vector3> }) {
  const { level, attempt, preset, geos, focus, controls } = props;
  const { scene, camera, size } = useThree();
  const live = useRef(props);
  live.current = props;
  const reduced = useMemo(prefersReducedMotion, []);

  const run = useMemo(() => new Run(LEVELS[level]()), [level, attempt]);
  const st = useRef({ acc: 0, yaw: 0, pitch: 0.39, target: V(), eyeY: 0, hudAt: 0, lookHold: [0, 0, 0], shake: 0, pop: 1, first: true, jumpT: 0, diveT: 0, keys: '', drop: 0, step: 0, party: 0 });

  // the lesson's world
  const sky = useMemo(makeSky, []);
  const view = useRef<View | null>(null);
  useEffect(() => {
    const v = buildView(run, geos, sky);
    view.current = v;
    scene.add(v.group);
    live.current.onRun(run);
    const s = st.current;
    s.acc = 0;
    s.first = true;
    s.pop = 1;
    s.drop = reduced ? 0 : 1;
    s.party = 0;
    s.lookHold = [0, 0, 0];
    if (import.meta.env.DEV) (window as unknown as { __guide: unknown }).__guide = { run, st: s, camera };
    return () => {
      view.current = null;
      v.dispose();
    };
  }, [run, geos, scene, sky, camera, reduced]);

  // the player
  const rig = useMemo(() => new RushlingRig(preset, { shadows: QUALITY.shadows }), [preset]);
  const crown = useMemo(() => {
    const c = makeCrown(0.35);
    c.scale.setScalar(0.36);
    c.position.y = 1.08;
    c.rotation.z = -0.12;
    return c;
  }, []);
  useEffect(() => {
    scene.add(rig.group);
    rig.squash.add(crown);
    return () => {
      rig.squash.remove(crown);
      rig.dispose();
    };
  }, [rig, scene, crown]);

  // the others watch, wave and celebrate with you
  const friends = useMemo(() => {
    const others = PRESETS.filter((p) => p.name !== preset.name);
    return STANDS[level].map(([x, y, z], i) => {
      const r = new RushlingRig(others[(i + level.length) % others.length], { shadows: QUALITY.shadows });
      r.group.position.set(x, y, z);
      return { r, next: 1 + i * 0.9 };
    });
  }, [level, preset]);
  useEffect(() => {
    friends.forEach((f) => scene.add(f.r.group));
    return () => friends.forEach((f) => f.r.dispose());
  }, [friends, scene]);

  const dust = useMemo(() => new Dust(reduced), [reduced]);
  useEffect(() => {
    scene.add(dust.mesh);
    return () => dust.dispose();
  }, [scene, dust]);

  // a new look: a little celebration
  const look = useRef(preset);
  useEffect(() => {
    if (look.current === preset) return;
    look.current = preset;
    run.pending.push('cheer');
  }, [preset, run]);

  // contact shadow (it also shows where a jump will land)
  const blob = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 1;
    return m;
  }, []);
  const confetti = useMemo(() => {
    const c = new Confetti(QUALITY.confetti, { x: 1, yTop: -50, z0: 0, z1: 1, floor: -9 }, reduced);
    c.ambient = false;
    return c;
  }, [reduced]);
  useEffect(() => {
    scene.add(blob, confetti.mesh);
    return () => {
      scene.remove(blob, confetti.mesh);
      disposeTree(blob);
      confetti.dispose();
    };
  }, [scene, blob, confetti]);

  const bot = useMemo(() => new Autopilot(run), [run, props.demo]);

  // keep the player in the middle of the part of the screen the card leaves free
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.setViewOffset(size.width, size.height, -props.inset.left / 2, props.inset.bottom / 2, size.width, size.height);
    return () => cam.clearViewOffset();
  }, [camera, size, props.inset.left, props.inset.bottom]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.1, dtRaw), s = st.current, p = live.current;
    const ev: RunEv[] = run.pending.splice(0);

    // camera input
    const now = performance.now();
    if (run.snapYaw !== null) {
      if (s.first || Math.abs(wrap(run.snapYaw - s.yaw)) > 1.6) s.yaw = run.snapYaw;
      run.snapYaw = null;
      if (s.first) s.pitch = run.level.look ? 0.2 : 0.39;
    }
    if (controls.edge) controls.look((controls.edge * dt * 2) / 0.0021, 0);
    s.yaw -= controls.lookX;
    s.pitch = Math.max(-0.12, Math.min(1.15, s.pitch + controls.lookY));
    controls.lookX = controls.lookY = 0;

    // fixed steps
    s.acc += dt;
    while (s.acc >= DT) {
      s.acc -= DT;
      let inp: Input;
      if (p.demo && !run.done) {
        inp = bot.input(s.yaw);
        const c = Math.cos(s.yaw), q = Math.sin(s.yaw), f = -inp.mx * q - inp.mz * c, r = inp.mx * c - inp.mz * q;
        if (inp.jump) s.jumpT = run.t + 0.22;
        if (inp.dive) s.diveT = run.t + 0.22;
        const on = [f > 0.35 && 'w', f < -0.35 && 's', r < -0.35 && 'a', r > 0.35 && 'd', run.t < s.jumpT && 'space', run.t < s.diveT && 'shift'].filter(Boolean) as Key[];
        if (on.join() !== s.keys) (s.keys = on.join()), p.onDemoKeys(on);
      }
      else {
        const m = controls.enabled ? controls.move(s.yaw) : { mx: 0, mz: 0 };
        inp = { ...m, jump: controls.jump, dive: controls.dive, yaw: s.yaw };
        controls.jump = controls.dive = false;
      }
      run.tick(inp, ev);
    }
    // looking at stars
    if (run.level.look && !run.done) {
      const f = V();
      camera.getWorldDirection(f);
      run.level.look.forEach((q, i) => {
        if (run.looked[i]) return;
        const d = V(q[0], q[1], q[2]).sub(camera.position).normalize();
        // facing it is enough: within 20° sideways and 32° up or down, so it is well on screen
        const side = Math.abs(wrap(Math.atan2(d.x, d.z) - Math.atan2(f.x, f.z))), up = Math.abs(Math.asin(d.y) - Math.asin(f.y));
        s.lookHold[i] = side < 0.35 && up < 0.56 ? s.lookHold[i] + dt : 0;
        if (s.lookHold[i] > 0.15 && (now - controls.lookedAt < 900 || controls.hidden)) {
          run.looked[i] = true;
          ev.push('lookstar');
          run.bumpBy('look', ev);
        }
      });
    }

    // events → view
    const bodyNow = run.b;
    if (ev.length) {
      const at = V(bodyNow.x, bodyNow.y + 0.4, bodyNow.z);
      if (ev.includes('hit')) {
        rig.hit(0.85);
        s.shake = reduced ? 0 : 0.22;
        view.current?.bump(bodyNow.x, bodyNow.z);
      }
      if (ev.includes('spring')) view.current?.bump(bodyNow.x, bodyNow.z);
      if (ev.includes('done')) {
        confetti.burst(at, 120);
        rig.cheer(3, false);
        s.party = 3.5;
      } else if (ev.includes('goal') || ev.includes('flag')) {
        confetti.burst(at, 26);
        rig.cheer(0.8, false);
      }
      if (ev.includes('cheer')) {
        confetti.burst(at, 44);
        rig.cheer(1.6, false);
        s.party = Math.max(s.party, 1.6);
      }
      if (ev.includes('oops')) rig.hit(1.1);
      if (ev.includes('land')) dust.puff(bodyNow.x, bodyNow.y, bodyNow.z, 7);
      if (ev.includes('jump') || ev.includes('dive')) dust.puff(bodyNow.x, bodyNow.y, bodyNow.z, 4);
      if (ev.includes('boom')) s.shake = reduced ? 0 : 0.25;
      if (ev.includes('respawn')) s.pop = 0;
      p.onEvents(ev, run);
    }

    // the Rushling
    const speed = Math.hypot(bodyNow.vx, bodyNow.vz);
    // each step starts with a drop from the sky
    const falling = s.drop > 0;
    s.drop = Math.max(0, s.drop - dt / 0.5);
    if (falling && s.drop === 0) dust.puff(bodyNow.x, bodyNow.y, bodyNow.z, 10);
    const sinking = run.sunk && run.wait > 0.55;
    rig.group.visible = run.wait <= 0 || sinking;
    rig.group.position.set(bodyNow.x, bodyNow.y + 8 * (1 - (1 - s.drop) ** 2) - (sinking ? (1 - run.wait) * 5 : 0), bodyNow.z);
    s.step -= dt * speed;
    if (bodyNow.on >= 0 && speed > 2.5 && s.step <= 0) (s.step = 1.25), dust.puff(bodyNow.x, bodyNow.y, bodyNow.z, 1);
    s.pop = Math.min(1, s.pop + dt * 4);
    rig.group.scale.setScalar(0.35 + 0.65 * s.pop + Math.sin(s.pop * Math.PI) * 0.18);
    const turn = wrap(bodyNow.face - rig.group.rotation.y);
    rig.group.rotation.y += s.first ? turn : turn * Math.min(1, dt * 16);
    rig.pose = p.crown && speed < 0.4 && bodyNow.on >= 0 ? 'celebrate' : 'auto';
    crown.visible = p.crown;
    rig.update(dt, {
      run: bodyNow.on >= 0 && bodyNow.slide <= 0 ? Math.min(1, speed / 5) : 0,
      ext: { air: bodyNow.on < 0 || falling || sinking, vy: falling || sinking ? -7 : bodyNow.vy, dive: bodyNow.diving ? 1 : bodyNow.slide > 0.14 ? 1 : 0 },
    });
    s.party = Math.max(0, s.party - dt);
    for (const f of friends) {
      f.next -= dt;
      if (f.next <= 0) {
        f.next = s.party > 0 ? 0.55 + Math.random() * 0.3 : 3 + Math.random() * 4;
        if (s.party > 0) f.r.cheer(1.2);
        else f.r.jump(0.7);
      }
      const q = f.r.group;
      q.rotation.y = Math.atan2(bodyNow.x - q.position.x, bodyNow.z - q.position.z);
      f.r.pose = p.crown || s.party > 0 ? 'celebrate' : 'auto';
      f.r.update(dt, { run: 0 });
    }
    dust.update(dt);
    const under = run.wait > 0 ? null : groundUnder(run.level.world, bodyNow.x, bodyNow.y, bodyNow.z);
    blob.visible = under !== null;
    if (under !== null) {
      const up = bodyNow.y - under;
      blob.position.set(bodyNow.x, under + 0.025, bodyNow.z);
      blob.scale.setScalar(1 / (1 + up * 0.25));
      (blob.material as THREE.MeshBasicMaterial).opacity = QUALITY.shadows ? Math.min(0.9, 0.35 + up * 0.8) : 0.9;
    }

    // the camera: the game's orbit (6.6 m, 22.5° up, 55°), eased
    const goal = V(bodyNow.x, Math.max(bodyNow.y, run.level.world.killY + 2) + 0.75, bodyNow.z);
    if (s.first) s.target.copy(goal);
    else {
      const k = 1 - Math.exp(-dt * 14), ky = 1 - Math.exp(-dt * (bodyNow.on >= 0 ? 9 : 5));
      s.target.x += (goal.x - s.target.x) * k;
      s.target.z += (goal.z - s.target.z) * k;
      s.target.y += (goal.y - s.target.y) * ky;
    }
    const portrait = size.height > size.width ? 1.18 : 1;
    const dist = 6.6 * portrait * (run.level.id === 'hub' ? 0.92 : 1);
    const cp = Math.cos(s.pitch);
    camera.position.set(s.target.x + Math.sin(s.yaw) * cp * dist, s.target.y + Math.sin(s.pitch) * dist, s.target.z + Math.cos(s.yaw) * cp * dist);
    camera.lookAt(s.target);
    if (s.shake > 0) {
      s.shake = Math.max(0, s.shake - dt);
      camera.position.x += Math.sin(now * 0.09) * s.shake * 0.35;
      camera.position.y += Math.cos(now * 0.11) * s.shake * 0.35;
    }
    sky.mesh.position.copy(camera.position);
    focus.current.set(bodyNow.x, Math.max(-2, bodyNow.y), bodyNow.z);
    view.current?.update(run, dt);
    confetti.update(dt);
    s.first = false;

    // the page's numbers, ten times a second (at once when something happened)
    s.hudAt += dt;
    if (s.hudAt > 0.1 || ev.length) {
      s.hudAt = 0;
      p.onHud({
        progress: [...run.progress], done: run.done, clock: run.clock,
      });
    }
  });
  return null;
}

/** Little cartoon dust puffs for steps, landings and dives. */
class Dust {
  mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.85 }), 36);
  private p = Array.from({ length: 36 }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, r: 0, life: 0 }));
  private i = 0;
  private o = new THREE.Object3D();
  private off: boolean;
  constructor(off: boolean) {
    this.off = off;
    this.mesh.frustumCulled = false;
    this.update(0);
  }
  puff(x: number, y: number, z: number, n: number) {
    if (this.off) return;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random(), v = n > 1 ? 1.5 + Math.random() : 0.3;
      this.p[this.i++ % 36] = { x, y: y + 0.08, z, vx: Math.sin(a) * v, vy: 0.5 + Math.random() * 0.6, vz: Math.cos(a) * v, r: (n > 1 ? 0.13 : 0.1) + Math.random() * 0.06, life: 1 };
    }
  }
  update(dt: number) {
    this.p.forEach((q, i) => {
      q.life = Math.max(0, q.life - dt * 2.4);
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      this.o.position.set(q.x, q.y, q.z);
      this.o.scale.setScalar(Math.max(0.0001, q.r * Math.sin(Math.sqrt(q.life) * Math.PI) * 1.4));
      this.o.updateMatrix();
      this.mesh.setMatrixAt(i, this.o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
