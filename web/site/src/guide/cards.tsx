/** The things on the coach card you can press: the knockout ladder, the match stepper, the quiz, the drops, the scorecard. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import lobbyShot from '../assets/guide-lobby.webp';
import { LIVE_URL } from '../lib/links';
import { PLAYABLE, presetByName } from '../lib/presets';
import { play } from '../lib/sfx';
import { DROP_SECS, type DropKind } from './run';
import { IS_TOUCH } from './controls';
import { DROPS, K, STEPS } from './steps';

const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const Tick = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 13l5 5L19 7" />
  </svg>
);
const Cross = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4.4" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

const ICON: Record<string, ReactNode> = {
  camera: <path d="M5 3l13 8-6 1.4L9 18z" fill="currentColor" />,
  run: <path d="M4 7h9M2 12h8M4 17h9M14 6l6 6-6 6" />,
  jump: <path d="M12 20V6M6 11l6-6 6 6" />,
  dive: <path d="M4 7c7 0 11 3 14 10M19 9l-1 8-8-1" />,
  start: <path d="M8 5l11 7-11 7z" fill="currentColor" />,
  survive: <path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" />,
  out: <><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="2.6" fill="currentColor" /></>,
  crown: <path d="M3 18V7l5 4 4-6 4 6 5-4v11z" fill="currentColor" />,
};
export const StepIcon = ({ id }: { id: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICON[id]}
  </svg>
);

/** The coach: your own Rushling, peeking over the card. */
export type Mood = 'idle' | 'happy' | 'oops' | 'watch';
export const Coach = ({ shell, face, mood }: { shell: string; face: string; mood: Mood }) => (
  <div className={'g-coach ' + mood} style={{ ['--shell' as string]: shell, ['--led' as string]: face }} aria-hidden="true">
    <div className="bod">
      <div className="visor">
        <i />
        <i />
      </div>
    </div>
    <b />
    <b />
  </div>
);

export type Medal = 'gold' | 'silver' | 'bronze';
export const medalFor = (secs: number, [gold, silver]: [number, number]): Medal => (secs <= gold ? 'gold' : secs <= silver ? 'silver' : 'bronze');
export const MedalPic = ({ m }: { m: Medal | null }) => (
  <svg className={'g-medal-pic ' + (m ?? 'none')} viewBox="0 0 48 56" aria-hidden="true">
    <path d="M12 2h9l5 16-9 5zM36 2h-9l-5 16 9 5z" className="rib" />
    <circle cx="24" cy="36" r="16.5" className="disc" />
    <path d="M24 26.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4-5.8-3-5.8 3 1.1-6.4-4.7-4.6 6.5-.9z" className="star" />
  </svg>
);

// ------------------------------------------------------------------------------------------------ welcome

const CUTS = [
  { left: 12, tab: 'Drop in', say: '12 Rushlings drop in' },
  { left: 8, tab: 'Race', say: '8 cross the line in time' },
  { left: 5, tab: 'Goo', say: '5 reach the top first' },
  { left: 3, tab: 'Stars', say: '3 top scores make the Final' },
  { left: 1, tab: 'Final', say: '1 takes the crown' },
];
/** Who goes out when: every pip's last round (you, pip 4, win). */
const LAST = [3, 0, 1, 2, 4, 0, 2, 1, 0, 3, 1, 0];

export function Welcome({ preset, pick }: { preset: string; pick: (name: string) => void }) {
  const [k, setK] = useState(0);
  const [auto, setAuto] = useState(() => !still());
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => setK((q) => (q + 1) % CUTS.length), k === CUTS.length - 1 ? 2600 : 1500);
    return () => clearTimeout(t);
  }, [auto, k]);
  const me = presetByName(preset) ?? PLAYABLE[0];
  return (
    <>
      <div className="g-cut">
        <div className="pips" role="img" aria-label="In a 12-player match, 8 players survive round 1, 5 survive round 2, 3 reach the Final and 1 wins">
          {LAST.map((last, n) => {
            const you = last === 4, out = last < k;
            return (
              <i key={n} className={(out ? 'out' : '') + (you ? ' you' : '')} style={{ ['--c' as string]: you ? me.shell : PLAYABLE[n % PLAYABLE.length].shell, ['--d' as string]: (n * 37) % 100 + 'ms' }}>
                {you && k === 4 && <StepIcon id="crown" />}
              </i>
            );
          })}
        </div>
        <p>{CUTS[k].say}</p>
        <div className="tabs">
          {CUTS.map((c, n) => (
            <button key={c.tab} type="button" aria-pressed={n === k} onClick={() => (setAuto(false), setK(n), play('capsulepop', { vol: 0.5, rate: 1 + n * 0.08 }))}>
              <b>{c.left}</b>
              {c.tab}
            </button>
          ))}
        </div>
      </div>
      <fieldset className="g-pick">
        <legend>Pick your Rushling</legend>
        {PLAYABLE.map((p) => (
          <label key={p.name} title={p.name}>
            <input type="radio" name="rushling" value={p.name} checked={p.name === preset} onChange={() => (play('chirp'), pick(p.name))} />
            <span style={{ ['--c' as string]: p.shell, ['--f' as string]: p.face }}>
              <i />
              <i />
            </span>
            <em>{p.name}</em>
          </label>
        ))}
      </fieldset>
      <p className="g-line" key={me.name}>
        {me.personality} <span>Looks only, no head start.</span>
      </p>
    </>
  );
}

// ------------------------------------------------------------------------------------------------ start a match

const WAYS = [
  { name: 'Quick Match', say: 'Finds players of your level.' },
  { name: 'Create Room', say: 'Gives you a code to send to friends.' },
  { name: 'Join Room', say: 'Type in a friend’s code.' },
];
function Ways() {
  const [w, setW] = useState(0);
  return (
    <>
      <div className="g-ways">
        {WAYS.map((q, n) => (
          <button key={q.name} type="button" aria-pressed={n === w} onClick={() => setW(n)}>
            {q.name}
          </button>
        ))}
      </div>
      {WAYS[w].say}
    </>
  );
}
const HOW: { head: string; body: ReactNode }[] = [
  { head: 'Press Play', body: 'You get a guest account by itself. No wallet, no sign-up.' },
  { head: 'Choose how to play', body: <Ways /> },
  {
    head: 'Warm up in the lobby',
    body: (
      <>
        Run around while people join. Bots fill the empty seats when the countdown ends.
        <img src={lobbyShot} width={1200} height={676} alt="The game's lobby: your Rushling on the warm-up floor, the player list, and the controls card" />
      </>
    ),
  },
  { head: 'Check the deal', body: 'It shows the four rounds and any twist, like Moon Bounce (higher jumps) or Butter Floors (slippery).' },
];
export function Start() {
  const [open, setOpen] = useState(0);
  return (
    <ol className="g-acc">
      {HOW.map((h, n) => (
        <li key={h.head} className={n === open ? 'open' : n < open ? 'past' : ''}>
          <button type="button" aria-expanded={n === open} onClick={() => (setOpen(n === open && n < HOW.length - 1 ? n + 1 : n), play('capsulepop', { vol: 0.4, rate: 1.2 }))}>
            <i>{n < open ? <Tick /> : n + 1}</i>
            {h.head}
          </button>
          <div className="fold">
            <div>
              <div className="in" inert={n !== open}>
                {h.body}
              </div>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

// ------------------------------------------------------------------------------------------------ stay in the match

interface Ask { round: string; c: string; ask: string; a: [string, string]; right: 0 | 1; why: string }
export const QUIZ: Ask[] = [
  { round: 'Race', c: '#FFB478', ask: 'You fall off close to the finish. What happens?', a: ['I am out of the match', 'I go back to my checkpoint'], right: 1, why: 'A fall only costs about a second. The first two-thirds over the line go through, so keep running.' },
  { round: 'Goo', c: '#CDB2FF', ask: 'The goo is rising. Who is safe?', a: ['The first ones to the top', 'Everyone still climbing'], right: 0, why: 'The first 3 in 5 to reach the top go through. Touch the goo and you are knocked out.' },
  { round: 'Stars', c: '#FFE070', ask: 'One golden star or two normal ones. Which do you run for?', a: ['The golden one', 'The two normal ones'], right: 0, why: 'Gold is worth 3, a normal star is 1. The top 3 scores reach the Final, and every hit costs you a star.' },
  { round: 'Final', c: '#FFA9D2', ask: 'The lid under you turns yellow. Now what?', a: ['Jump on the spot', 'Step onto another lid'], right: 1, why: 'A yellow lid opens one second later. The last Rushling standing wins the match.' },
];
export function Survive({ onAnswer, onDone }: { onAnswer: (ok: boolean) => void; onDone: (score: number) => void }) {
  const [n, setN] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const score = picks.filter((p, i) => p === QUIZ[i].right).length;
  const end = n >= QUIZ.length;
  const q = QUIZ[Math.min(n, QUIZ.length - 1)], pick = picks[n];
  const answer = (a: number) => {
    if (pick !== undefined) return;
    const all = [...picks, a];
    setPicks(all);
    onAnswer(a === q.right);
    if (all.length === QUIZ.length) onDone(all.filter((p, i) => p === QUIZ[i].right).length);
  };
  return (
    <div className="g-quiz" style={{ ['--c' as string]: end ? '#BFF3DD' : q.c }}>
      <div className="marks" aria-label={`${picks.length} of ${QUIZ.length} answered`}>
        {QUIZ.map((x, i) => (
          <i key={x.round} className={picks[i] === undefined ? (i === n ? 'now' : '') : picks[i] === x.right ? 'ok' : 'no'}>
            {picks[i] === undefined ? x.round : picks[i] === x.right ? <Tick /> : <Cross />}
          </i>
        ))}
      </div>
      {end ? (
        <div className="ask" key="end">
          <h2>{score === QUIZ.length ? 'Perfect. You read the game.' : `${score} of ${QUIZ.length} right`}</h2>
          <ul>
            {QUIZ.map((x) => (
              <li key={x.round}>
                <b>{x.round}</b> {x.why}
              </li>
            ))}
          </ul>
          <button type="button" className="g-skip" onClick={() => (setPicks([]), setN(0))}>
            Try again
          </button>
        </div>
      ) : (
        <div className="ask" key={n}>
          <h2>{q.ask}</h2>
          {q.a.map((t, a) => (
            <button key={t} type="button" className={'opt' + (pick === undefined ? '' : a === q.right ? ' ok' : a === pick ? ' no' : ' dim')} disabled={pick !== undefined} onClick={() => answer(a)}>
              <i>{pick === undefined ? 'AB'[a] : a === q.right ? <Tick /> : a === pick ? <Cross /> : 'AB'[a]}</i>
              {t}
            </button>
          ))}
          {pick !== undefined && (
            <div className="why" role="status" ref={(e) => e?.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' })}>
              <p>
                <b>{pick === q.right ? 'Right.' : 'Not quite.'}</b> {q.why}
              </p>
              <button type="button" className="btn btn-s" onClick={() => setN(n + 1)}>
                {n === QUIZ.length - 1 ? 'See my score' : 'Next question'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ knocked out

export function Out({ drop, live }: { drop: (k: DropKind) => boolean; live: boolean }) {
  const [busy, setBusy] = useState<Partial<Record<DropKind, boolean>>>({});
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const buy = (k: DropKind) => {
    if (busy[k] || !drop(k)) return;
    play('rush', { vol: 0.6 });
    setBusy((b) => ({ ...b, [k]: true }));
    timers.current.push(window.setTimeout(() => setBusy((b) => ({ ...b, [k]: false })), DROP_SECS[k] * 1000 + 150));
  };
  return (
    <>
      <p className="g-body">
        <b>Drop chaos.</b> Your chips can buy trouble for everyone still in the Final. {live && 'Try each one on yourself.'}
      </p>
      <div className="g-drops">
        {DROPS.map((d) => (
          <button key={d.kind} type="button" disabled={!live} className={busy[d.kind] ? 'busy' : ''} style={{ ['--c' as string]: d.c, ['--s' as string]: DROP_SECS[d.kind] + 's' }} onClick={() => buy(d.kind)}>
            <b>{d.name}</b>
            <span>{d.does}</span>
            <i>{busy[d.kind] ? 'Look out!' : `${d.cost} RUSH`}</i>
          </button>
        ))}
      </div>
      <ul className="g-steps">
        <li>
          <b>Watch.</b> {IS_TOUCH && 'On a computer, '}<K>Q</K> and <K>E</K> switch player. Hold the right mouse button to look around.
        </li>
        <li>
          <b>Bet.</b> <K>B</K> opens the markets: who gets through, who wins. RUSH are free test chips with no money value.
        </li>
      </ul>
    </>
  );
}

// ------------------------------------------------------------------------------------------------ the crown

export function Crown({ best, quiz, go, playable }: { best: Record<string, number>; quiz: number | null; go: (id: string) => void; playable: boolean }) {
  return (
    <>
      <p className="g-body">Win the Final and the crown is yours, plus a Crown collectible. Every player also gets a capsule to open after the match.</p>
      {playable && (
        <div className="g-score">
          {STEPS.filter((s) => s.medal).map((s) => {
            const t = best[s.id];
            return (
              <button key={s.id} type="button" onClick={() => go(s.id)} aria-label={t ? `${s.name}: ${t.toFixed(1)} seconds. Play again` : `${s.name}: not played yet. Play it`}>
                <MedalPic m={t ? medalFor(t, s.medal!) : null} />
                <b>{s.name}</b>
                <span>{t ? t.toFixed(1) + ' s' : 'Play it'}</span>
              </button>
            );
          })}
          <button type="button" onClick={() => go('survive')}>
            <em>{quiz === null ? '?' : `${quiz}/${QUIZ.length}`}</em>
            <b>Quiz</b>
            <span>{quiz === null ? 'Play it' : quiz === QUIZ.length ? 'Perfect' : 'Try again'}</span>
          </button>
        </div>
      )}
      <ul className="g-steps">
        <li>
          <b>A match is four rounds, 6 to 7 minutes.</b>
        </li>
        <li>
          <b>Check the result.</b> Each match has a receipt you can replay in your browser.
        </li>
        <li>
          <b>Not ready?</b> <a href={LIVE_URL}>Watch a live match</a> first.
        </li>
      </ul>
    </>
  );
}
