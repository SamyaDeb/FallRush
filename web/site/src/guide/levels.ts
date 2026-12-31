/** The guide's playable lessons: one per control, and the free-play hub. Data only (no three.js). */
import type { Surf, V3, World } from './sim.ts';

export type LevelId = 'hub' | 'look' | 'move' | 'jump' | 'dive';

export type GoalBy = 'zone' | 'dive' | 'look' | 'cursorOff' | 'cursorOn';

export interface Zone { x: number; y: number; z: number; r: number; kind: 'ring' | 'flag' | 'finish'; goal: number }

export interface Level {
  id: LevelId;
  world: World;
  spawn: { x: number; y: number; z: number; yaw: number; faceCam?: boolean };
  goals: { by: GoalBy; need: number }[];
  zones: Zone[];
  look?: V3[];
}

const SODA = '#5FB8F0', TANG = '#FFA45C', GUM = '#FF8CC0', APPLE = '#8EDB6A', GRAPE = '#B08CF0', MINT = '#2FE0A8', CREAM = '#FFF3E0';

export const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const box = (x: number, z: number, w: number, d: number, y: number, rim: string, extra: Partial<Surf> = {}): Surf => ({ kind: 'box', x, z, w, d, y, h: 1.2, rim, ...extra });
const disc = (x: number, z: number, r: number, y: number, rim: string, extra: Partial<Surf> = {}): Surf => ({ kind: 'disc', x, z, r, y, h: 1.2, rim, ...extra });
const world = (w: Partial<World>): World => ({ surfs: [], hazards: [], springs: [], killY: -6, ...w });

function hub(): Level {
  return {
    id: 'hub',
    world: world({
      surfs: [disc(0, 0, 7.2, 0, GUM), disc(0, -4.4, 1.15, 2.2, GUM, { h: 2.2, skin: 'none' })],
      springs: [{ x: -4.2, y: 0, z: 0.6, r: 0.62, v: [0, 10, 0] }],
      hazards: [
        { kind: 'bumper', x: 4.3, y: 0, z: -0.6, r: 0.85 },
        { kind: 'bumper', x: 3.2, y: 0, z: 3.4, r: 0.65 },
      ],
    }),
    spawn: { x: 0, y: 0, z: 1.6, yaw: 0, faceCam: true },
    goals: [],
    zones: [],
  };
}

function look(): Level {
  return {
    id: 'look',
    world: world({ surfs: [disc(0, 0, 4.6, 0, SODA)] }),
    spawn: { x: 0, y: 0, z: 0, yaw: 0 },
    goals: [{ by: 'cursorOff', need: 1 }, { by: 'look', need: 3 }, { by: 'cursorOn', need: 1 }],
    zones: [],
    look: [[-6.4, 2, -3.6], [1.2, 2.4, 8.4], [7.4, 1.4, 0.6]],
  };
}

function move(): Level {
  const rail = (x: number) => box(x, -8.2, 0.5, 23.6, 0.5, SODA, { h: 1.7, top: CREAM });
  return {
    id: 'move',
    world: world({
      surfs: [box(0, -8, 9, 24, 0, SODA), rail(-4.5), rail(4.5), box(0, -5.6, 3.4, 1.5, 1.7, TANG, { h: 1.7 }), box(0, -10.6, 3.4, 1.5, 1.7, GUM, { h: 1.7 })],
    }),
    spawn: { x: 0, y: 0, z: 2.2, yaw: 0 },
    goals: [{ by: 'zone', need: 4 }],
    zones: [
      { x: 2.8, y: 0, z: -3, r: 0.95, kind: 'ring', goal: 0 },
      { x: -2.8, y: 0, z: -8.1, r: 0.95, kind: 'ring', goal: 0 },
      { x: 2.8, y: 0, z: -13, r: 0.95, kind: 'ring', goal: 0 },
      { x: 0, y: 0, z: -17.4, r: 0.95, kind: 'ring', goal: 0 },
    ],
  };
}

function jump(): Level {
  return {
    id: 'jump',
    world: world({
      surfs: [
        box(0, 0.5, 6, 7, 0, APPLE),
        box(0, -6, 4, 3, 0, SODA),
        box(0, -11, 4, 3, 0.6, TANG),
        box(0, -16.2, 4, 3, 0.3, GUM),
        disc(0, -23.7, 4.2, 0.08, GRAPE),
        box(0, -30.2, 6, 5.8, 0, MINT, { skin: 'finish' }),
      ],
      hazards: [{ kind: 'bar', x: 0, y: 0.08, z: -23.7, arm: 3.9, speed: 1.35, phase: 0 }],
    }),
    spawn: { x: 0, y: 0, z: 2.4, yaw: 0 },
    goals: [{ by: 'zone', need: 3 }, { by: 'zone', need: 1 }],
    zones: [
      { x: 0, y: 0, z: -6, r: 1.6, kind: 'flag', goal: 0 },
      { x: 0, y: 0.6, z: -11, r: 1.6, kind: 'flag', goal: 0 },
      { x: 0, y: 0.3, z: -16.2, r: 1.6, kind: 'flag', goal: 0 },
      { x: 0, y: 0, z: -30.4, r: 2, kind: 'finish', goal: 1 },
    ],
  };
}

function dive(): Level {
  return {
    id: 'dive',
    world: world({ surfs: [box(0, -3, 5.6, 14, 0, GRAPE), box(0, -17.6, 5.6, 7, 0, MINT, { skin: 'finish' })] }),
    spawn: { x: 0, y: 0, z: 2.6, yaw: 0 },
    goals: [{ by: 'dive', need: 1 }, { by: 'zone', need: 1 }],
    zones: [{ x: 0, y: 0, z: -17.3, r: 2.2, kind: 'finish', goal: 1 }],
  };
}

export const LEVELS: Record<LevelId, () => Level> = { hub, look, move, jump, dive };
