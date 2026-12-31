/** What the coach says. Facts come from docs/08-MAP-DESIGN.md, movement_v4.json, ruleset_v1.json and rush-core/drops.rs. */
import type { ReactNode } from 'react';
import type { LevelId } from './levels';
import type { DropKind } from './run';
import { CURSOR_KEY, IS_TOUCH, type Key } from './controls';

export type Act = 'controls' | 'sense';
export const ACTS: { id: Act; label: string }[] = [
  { id: 'controls', label: 'Controls' },
  { id: 'sense', label: 'Game sense' },
];

export interface Step {
  id: string;
  act: Act | null;
  level: LevelId;
  /** Short name on the rail and the Next button. */
  name: string;
  eyebrow: string;
  title: string;
  body: ReactNode;
  /** One label per goal of the level. */
  goals: string[];
  /** Shown once the goals are done. */
  real?: { head: string; facts: ReactNode[] };
  keys?: Key[];
  crown?: boolean;
  /** Seconds for gold and silver. */
  medal?: [number, number];
}

export const K = ({ children, wide }: { children: ReactNode; wide?: boolean }) => <kbd className={'gk' + (wide ? ' wide' : '')}>{children}</kbd>;

const T = IS_TOUCH;

const ALL: Key[] = ['w', 'a', 's', 'd', 'space', 'shift'];

export const STEPS: Step[] = [
  {
    id: 'welcome', act: null, level: 'hub', name: 'Welcome', eyebrow: 'FIRST TIME HERE?', title: 'Learn it by playing it',
    body: 'Everyone drops in, every round knocks some out, and the last one standing takes the crown.',
    goals: [], keys: ALL,
  },
  // ------------------------------------------------------------------ controls
  {
    id: 'camera', act: 'controls', level: 'look', name: 'Camera', eyebrow: 'CONTROLS · 1 OF 4', title: T ? 'Look around' : 'Hide the cursor',
    body: T ? (
      <>Drag anywhere on the right side to turn the camera. The real game is made for a computer, where the mouse does this.</>
    ) : (
      <>
        The mouse turns the camera, but only while the cursor is hidden. Tap <K>{CURSOR_KEY}</K> to hide it, and tap again whenever you need to click something.
      </>
    ),
    goals: [`Tap ${CURSOR_KEY} to hide the cursor`, 'Look at the 3 golden stars', `Tap ${CURSOR_KEY} to bring the cursor back`],
    real: {
      head: T ? 'On a computer' : 'In a match',
      facts: [
        <>Clicking the game hides the cursor too.</>,
        <>
          <K>Esc</K> brings it back and opens settings, where you can change mouse speed, camera distance and sound.
        </>,
      ],
    },
    keys: ['cursor'],
  },
  {
    id: 'run', act: 'controls', level: 'move', name: 'Run', eyebrow: 'CONTROLS · 2 OF 4', title: 'Run',
    body: T ? (
      <>Push the left thumbstick to run. You always run where the camera looks.</>
    ) : (
      <>
        <span className="nb"><K>W</K> runs</span> where the camera looks. <span className="nb"><K>S</K> backs up,</span> <span className="nb"><K>A</K> and <K>D</K></span> go sideways. Turn the mouse while you run to steer.
      </>
    ),
    medal: [8, 11],
    goals: ['Run through the 4 pink rings'],
    real: { head: 'In a match', facts: [<>Every Rushling runs at the same speed. You gain ground with a cleaner line, not a faster character.</>] },
    keys: ['w', 'a', 's', 'd'],
  },
  {
    id: 'jump', act: 'controls', level: 'jump', name: 'Jump', eyebrow: 'CONTROLS · 3 OF 4', title: 'Jump',
    body: <>{T ? 'The Jump button' : <K wide>Space</K>} clears about 3 metres at full speed. Take off close to the edge, and hop the striped bar when it comes round.</>,
    medal: [10, 15],
    goals: ['Cross the 3 gaps', 'Hop the bar and reach the finish'],
    real: { head: 'In a match', facts: [<>Fall in a race and you are back at your last checkpoint after 1 second. Annoying, not fatal.</>] },
    keys: ['w', 'a', 's', 'd', 'space'],
  },
  {
    id: 'dive', act: 'controls', level: 'dive', name: 'Dive', eyebrow: 'CONTROLS · 4 OF 4', title: 'Dive',
    body: <>{T ? 'The Dive button' : <K wide>Shift</K>} throws you forward. For a wide gap, jump on the yellow line and dive on the way down. That is the longest leap in the game.</>,
    medal: [6, 10],
    goals: ['Dive once', 'Jump, then dive over the wide gap'],
    real: {
      head: 'In a match',
      facts: [
        <>You slide on your belly for half a second after landing, so don’t dive right before an obstacle.</>,
        <>{T ? 'On a computer, a left click' : 'With the cursor hidden, a left click'} dives too.</>,
      ],
    },
    keys: ['w', 'a', 's', 'd', 'space', 'shift'],
  },
  // ------------------------------------------------------------------ game sense
  { id: 'start', act: 'sense', level: 'hub', name: 'Start a match', eyebrow: 'GAME SENSE · 1 OF 4', title: 'Start a match', body: null, goals: [], keys: ALL },
  { id: 'survive', act: 'sense', level: 'hub', name: 'Stay in', eyebrow: 'GAME SENSE · 2 OF 4', title: 'Stay in the match', body: 'Four situations, one from each round. What would you do?', goals: [], keys: ALL },
  { id: 'out', act: 'sense', level: 'hub', name: 'Knocked out?', eyebrow: 'GAME SENSE · 3 OF 4', title: 'Knocked out? Stay in the show', body: null, goals: [], keys: ALL },
  { id: 'crown', act: 'sense', level: 'hub', name: 'The crown', eyebrow: 'GAME SENSE · 4 OF 4', title: 'You know the game', body: null, goals: [], keys: ALL, crown: true },
];

export const CONTROLS: { keys: ReactNode; does: string }[] = [
  { keys: <><K>W</K><K>A</K><K>S</K><K>D</K></>, does: 'Run (arrow keys work too)' },
  { keys: <K wide>Space</K>, does: 'Jump' },
  { keys: <><K wide>Shift</K><span>or left click</span></>, does: 'Dive' },
  { keys: <K>{CURSOR_KEY}</K>, does: 'Hide or show the cursor' },
  { keys: <span className="gk-mouse">Mouse</span>, does: 'Turn the camera (cursor hidden)' },
  { keys: <><K>1</K><K>2</K><K>3</K><K>4</K></>, does: 'Emotes, between rounds' },
  { keys: <><K>Q</K><K>E</K></>, does: 'Watch another player, once you are out' },
  { keys: <K>B</K>, does: 'Open bets' },
  { keys: <K>F1</K>, does: 'Show or hide the controls card' },
  { keys: <K>Esc</K>, does: 'Settings and menu' },
];

export const DROPS: { kind: DropKind; name: string; cost: number; does: string; c: string }[] = [
  { kind: 'lids', name: 'Lid Frenzy', cost: 50, does: 'Extra lids flip open', c: '#FFD21F' },
  { kind: 'bumpers', name: 'Bumper Rain', cost: 40, does: 'Three bumpers fall in', c: '#FF7FBD' },
  { kind: 'wind', name: 'Wind Gust', cost: 30, does: 'A side wind for 2 seconds', c: '#5FB8F0' },
  { kind: 'sweeper', name: 'Sweeper Rush', cost: 40, does: 'The bar speeds up for 3 seconds', c: '#FF9A3D' },
];
