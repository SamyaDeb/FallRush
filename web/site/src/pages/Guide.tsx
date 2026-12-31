/**
 * `/guide` — the playable guide: controls and game sense. A coach card walks a first-timer through the cursor and camera,
 * running, jumping and diving, then how a match goes. Everything can be skipped, replayed or demonstrated ("Show me").
 * Without WebGL the cards still work as a plain guide.
 */
import { Component, Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import '../guide.css';
import { Coach, Crown, MedalPic, Out, Start, StepIcon, Survive, Tick, Welcome, medalFor, type Mood } from '../guide/cards';
import { Controls, CURSOR_KEY, IS_TOUCH, type Key } from '../guide/controls';
import type { DropKind, Run, RunEv } from '../guide/run';
import { ACTS, CONTROLS, STEPS } from '../guide/steps';
import { PLAY_URL } from '../lib/links';
import { loadGuideScene } from '../lib/preload';
import { PLAYABLE, presetByName } from '../lib/presets';
import { play, restoreSound, useSound } from '../lib/sfx';
import type { Hud } from '../three/GuideScene';

const GuideScene = lazy(loadGuideScene);
const KEY = 'fr_guide';

interface Saved { done: string[]; preset: string; /** Best time per lesson (s). */ best: Record<string, number>; quiz: number | null }
const load = (): Saved => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Saved>;
    return { done: Array.isArray(s.done) ? s.done : [], preset: s.preset ?? 'Bolt', best: s.best && typeof s.best === 'object' ? s.best : {}, quiz: typeof s.quiz === 'number' ? s.quiz : null };
  } catch {
    return { done: [], preset: 'Bolt', best: {}, quiz: null };
  }
};

class StageBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.warn('Guide stage failed, showing the cards only', e);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
const webglOk = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
};

const fromHash = () => Math.max(0, STEPS.findIndex((s) => '#' + s.id === location.hash));

export default function Guide() {
  const [saved, setSaved] = useState(load);
  const [i, setI] = useState(fromHash);
  const [attempt, setAttempt] = useState(0);
  const [demo, setDemo] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [failed, setFailed] = useState(() => !webglOk());
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string; big?: boolean } | null>(null);
  const [keys, setKeys] = useState<ReadonlySet<Key>>(new Set());
  const [hidden, setHidden] = useState(false);
  const [sound, setSound] = useSound();
  const [narrow, setNarrow] = useState(false);
  const [inset, setInset] = useState({ left: 0, bottom: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const run = useRef<Run | null>(null);
  const inner = useRef<HTMLDivElement>(null);
  const toastId = useRef(0);
  const [mood, setMood] = useState<Mood | null>(null);
  /** The time of the attempt just finished, and whether it beat the best. */
  const [result, setResult] = useState<{ secs: number; record: boolean } | null>(null);

  const step = STEPS[i], next = STEPS[i + 1];
  const playable = step.goals.length > 0;
  const done = playable && !!hud?.done;
  const preset = presetByName(saved.preset) ?? PLAYABLE[0];

  const controls = useMemo(() => new Controls(document.createElement('div')), []);
  useEffect(restoreSound, []);
  useEffect(() => {
    document.title = 'How to play Fall Rush';
    return () => {
      document.title = 'Fall Rush — the knockout party game with a Final on Solana';
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      /* private mode */
    }
  }, [saved]);

  const savedRef = useRef(saved);
  savedRef.current = saved;

  const say = useCallback((text: string, ms = 2200, big = false) => {
    const id = ++toastId.current;
    setToast({ id, text, big });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, []);

  /** After a demo: hands the lesson over. Any other move cancels it. */
  const turnTimer = useRef(0);
  const go = useCallback((to: number) => {
    clearTimeout(turnTimer.current);
    const n = Math.max(0, Math.min(STEPS.length - 1, to));
    controls.release();
    setHud(null);
    setDemo(false);
    setToast(null);
    setMood(null);
    setResult(null);
    setI(n);
    setAttempt((a) => a + 1);
    history.replaceState(history.state, '', n ? '#' + STEPS[n].id : location.pathname);
    inner.current?.scrollTo({ top: 0 });
  }, [controls]);
  const mark = useCallback((id: string) => setSaved((s) => (s.done.includes(id) ? s : { ...s, done: [...s.done, id] })), []);
  const again = useCallback((asDemo = false) => {
    clearTimeout(turnTimer.current);
    controls.release();
    setHud(null);
    setResult(null);
    setDemo(asDemo);
    setAttempt((a) => a + 1);
  }, [controls]);
  const forward = useCallback(() => {
    if (!STEPS[i].goals.length) mark(STEPS[i].id);
    go(i + 1);
  }, [go, i, mark]);

  // back / forward and typed hashes
  useEffect(() => {
    const f = () => go(fromHash());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, [go]);

  // input
  const demoRef = useRef(demo);
  demoRef.current = demo;
  useEffect(() => {
    if (!stage.current) return;
    controls.setHost(stage.current);
    controls.onKeys = () => setKeys(new Set(controls.down));
    controls.onHidden = (h) => {
      setHidden(h);
      const r = run.current;
      if (r?.level.id !== 'look') return;
      if (h) r.bumpBy('cursorOff', r.pending);
      else if (r.looked.every(Boolean)) r.bumpBy('cursorOn', r.pending);
    };
    controls.onTakeOver = () => {
      if (!demoRef.current) return;
      setDemo(false);
      again();
    };
    return controls.attach();
  }, [controls, again]);

  // the cursor comes back by itself when there is something to click
  useEffect(() => {
    if (!done || !hidden) return;
    const t = setTimeout(() => controls.hide(false), 900);
    return () => clearTimeout(t);
  }, [done, hidden, controls]);

  useEffect(() => () => clearTimeout(turnTimer.current), []);

  // Enter = next
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || !next || (playable && !done && !failed) || (step.id === 'survive' && savedRef.current.quiz === null)) return;
      if ((e.target as HTMLElement).closest('button, a, dialog, input')) return;
      forward();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [forward, next, playable, done, failed, step.id]);

  const onEvents = useCallback((ev: RunEv[], r: Run) => {
    for (const e of ev) {
      if (e === 'jump') play('jump', { vol: 0.5 });
      else if (e === 'land') play('land', { vol: 0.4 });
      else if (e === 'dive') play('jump', { vol: 0.5, rate: 0.7 });
      else if (e === 'spring') play('jump', { vol: 0.7, rate: 1.4 });
      else if (e === 'hit') play('bonk');
      else if (e === 'lookstar') play('capsulepop', { rate: 1.2 });
      else if (e === 'goal' && !r.done) play('count', { rate: 1.3 });
      else if (e === 'cheer') play('confetti', { vol: 0.5 });
      else if (e === 'oops') play('bonk', { vol: 0.7 });
      else if (e === 'boom') play('mallet');
      else if (e === 'rush') play('rush');
      else if (e === 'flip') play('capsulepop', { rate: 0.7 });
      else if (e === 'fall') play('eliminated', { vol: 0.5 });
    }
    if (ev.includes('lookstar') && IS_TOUCH && r.looked.every(Boolean)) r.bumpBy('cursorOn', r.pending);
    if (ev.includes('done')) {
      play('qualify');
      play('confetti', { vol: 0.7 });
      if (demoRef.current) {
        say('Your turn!', 1800, true);
        turnTimer.current = window.setTimeout(() => again(), 1500);
      } else {
        const s = STEPS.find((q) => q.level === r.level.id && q.goals.length)!;
        mark(s.id);
        if (s.medal) {
          const old = savedRef.current.best[s.id], record = !old || r.clock < old;
          setResult({ secs: r.clock, record: record && !!old });
          if (record) setSaved((q) => ({ ...q, best: { ...q.best, [s.id]: r.clock } }));
        }
        say(['Nice!', 'Got it!', 'Clean!', 'Smooth!'][Math.floor(r.t * 7) % 4], 1500, true);
      }
    }
  }, [again, mark, say]);
  const onRun = useCallback((r: Run) => {
    run.current = r;
    if (IS_TOUCH && r.level.id === 'look') r.bumpBy('cursorOff', r.pending);
  }, []);
  const onDemoKeys = useCallback((k: Key[]) => setKeys(new Set(k)), []);
  /** The quiz: the Rushling on the stage reacts too. */
  const react = useCallback((ok: boolean) => {
    run.current?.pending.push(ok ? 'cheer' : 'oops');
    setMood(ok ? 'happy' : 'oops');
    window.setTimeout(() => setMood(null), 1800);
  }, []);
  const quizDone = useCallback((quiz: number) => setSaved((s) => ({ ...s, quiz: Math.max(quiz, s.quiz ?? 0) })), []);
  const dropNow = useCallback((k: DropKind) => run.current?.drop(k) ?? false, []);
  const goId = useCallback((id: string) => go(STEPS.findIndex((s) => s.id === id)), [go]);
  const waiting = step.id === 'survive' && saved.quiz === null;

  // how much of the stage the card covers
  const compact = narrow && playable && !done && !failed;
  useLayoutEffect(() => {
    const f = () => {
      const n = window.innerWidth < 860 && window.innerHeight > window.innerWidth;
      setNarrow(n);
      const c = card.current?.getBoundingClientRect();
      if (c) setInset(n ? { left: 0, bottom: compact ? 0 : Math.round(c.height) } : { left: Math.round(c.width + 24), bottom: 0 });
    };
    f();
    const ro = new ResizeObserver(f);
    if (card.current) ro.observe(card.current);
    window.addEventListener('resize', f);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', f);
    };
  }, [compact, i]);

  const openSheet = () => {
    controls.hide(false);
    controls.release();
    controls.enabled = false;
    sheet.current?.showModal();
  };

  const goals = step.goals.map((label, g) => ({ label, g })).filter(({ g }) => !(IS_TOUCH && step.level === 'look' && g !== 1));
  const need = (g: number) => run.current?.level.goals[g]?.need ?? 1;

  return (
    <div className={'guide' + (narrow ? ' narrow' : '') + (compact ? ' compact' : '') + (failed ? ' flat' : '')}
      // a clicked button must not keep the focus, or Enter and Space would press it again instead of going on / jumping
      onClickCapture={(e) => e.detail > 0 && (e.target as HTMLElement).closest<HTMLElement>('button, a')?.blur()} style={{ ['--gl' as string]: inset.left + 'px', ['--gb' as string]: inset.bottom + 'px' }}>
      <div ref={stage} className="g-stage">
        {!failed && (
          <StageBoundary onError={() => setFailed(true)}>
            <Suspense fallback={null}>
              <GuideScene
                level={step.level}
                attempt={attempt}
                demo={demo}
                crown={!!step.crown}
                preset={preset}
                controls={controls}
                inset={inset}
                onRun={onRun}
                onEvents={onEvents}
                onHud={setHud}
                onDemoKeys={onDemoKeys}
                onReady={() => setReady(true)}
              />
            </Suspense>
          </StageBoundary>
        )}
      </div>

      <header className="g-top">
        <Link to="/" className="g-brand" aria-label="Fall Rush home">
          <span className="word">
            FALL <span className="yellow">RUSH</span>
          </span>
        </Link>
        <nav className="g-rail" aria-label="Guide steps">
          {ACTS.map((a) => (
            <div key={a.id} className={'g-act' + (step.act === a.id ? ' on' : '')}>
              <span>{a.label}</span>
              <ol>
                {STEPS.map((s, n) =>
                  s.act !== a.id ? null : (
                    <li key={s.id}>
                      <button type="button" className={'g-dot' + (n === i ? ' cur' : '') + (saved.done.includes(s.id) ? ' done' : '')} aria-label={s.name + (saved.done.includes(s.id) ? ', done' : '')} aria-current={n === i ? 'step' : undefined} data-tip={s.name} onClick={() => go(n)}>
                        <StepIcon id={s.id} />
                        {saved.done.includes(s.id) && (
                          <i>
                            <Tick />
                          </i>
                        )}
                      </button>
                    </li>
                  ),
                )}
              </ol>
            </div>
          ))}
        </nav>
        <div className="g-tools">
          <button type="button" className="iconbtn btn" aria-pressed={sound} aria-label={sound ? 'Sound off' : 'Sound on'} onClick={() => setSound(!sound)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
              {sound ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
            </svg>
          </button>
          <button type="button" className="navlink btn" onClick={openSheet}>
            All keys
          </button>
          <a className="playfree btn" href={PLAY_URL}>
            ▶ Play
          </a>
        </div>
      </header>

      <main ref={card} className={'g-card ' + (step.act ?? 'hello') + (done ? ' won' : '') + (step.act === 'sense' ? ' tall' : '')} key={step.id} aria-live="polite">
        <Coach shell={preset.shell} face={preset.face} mood={mood ?? (done || step.crown ? 'happy' : demo ? 'watch' : 'idle')} />
        <div className="g-head">
          <span className="eyebrow">{step.eyebrow}</span>
          <h1>{step.title}</h1>
        </div>
        <div className="g-in" ref={inner}>
        {step.body && !done && <p className="g-body">{step.body}</p>}

        {step.id === 'welcome' && <Welcome preset={preset.name} pick={(name) => setSaved((s) => ({ ...s, preset: name }))} />}
        {step.id === 'start' && <Start />}
        {step.id === 'survive' && <Survive onAnswer={react} onDone={quizDone} />}
        {step.id === 'out' && <Out drop={dropNow} live={!failed} />}
        {step.id === 'crown' && <Crown best={saved.best} quiz={saved.quiz} go={goId} playable={!failed} />}

        {playable && !failed && (
          <ul className="g-goals">
            {goals.map(({ label, g }) => {
              const p = hud?.progress[g] ?? 0, n = need(g), ok = p >= n;
              return (
                <li key={g} className={ok ? 'ok' : ''}>
                  <i>{ok && <Tick />}</i>
                  <span>{label}</span>
                  {n > 1 && !ok && (
                    <b>
                      {p}/{n}
                    </b>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {done && result && step.medal && (
          <div className="g-medal">
            <MedalPic m={medalFor(result.secs, step.medal)} />
            <div>
              <b>
                {result.secs.toFixed(1)} s{result.record && <em>New best</em>}
              </b>
              <span>{result.secs <= step.medal[0] ? 'Gold. Nothing left to prove here.' : `Gold is under ${step.medal[0]} seconds.`}</span>
            </div>
          </div>
        )}
        {step.real && (done || failed) && (
          <div className="g-real">
            <h2>{step.real.head}</h2>
            <ul>
              {step.real.facts.map((f, n) => (
                <li key={n}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="g-actions">
          {step.id === 'crown' ? (
            <>
              <a className="btn btn-play small" href={PLAY_URL}>
                ▶ Play the beta
              </a>
              <button type="button" className="btn btn-s" onClick={openSheet}>
                All keys
              </button>
            </>
          ) : playable && !done && !failed ? (
            <>
              {step.level !== 'look' && (
                <button type="button" className="btn btn-s" onClick={() => again(!demo)}>
                  {demo ? 'Let me try' : 'Show me'}
                </button>
              )}
              <button type="button" className="g-skip" onClick={forward}>
                Skip
              </button>
            </>
          ) : (
            <>
              {waiting ? (
                <button type="button" className="g-skip" onClick={forward}>
                  Skip
                </button>
              ) : (
                <button type="button" className="btn btn-play small" onClick={forward}>
                  {step.id === 'welcome' ? 'Start' : `Next: ${next.name}`}
                </button>
              )}
              {done && (
                <button type="button" className="g-skip" onClick={() => again()}>
                  Play again
                </button>
              )}
              {step.id === 'welcome' && (
                <button type="button" className="g-skip" onClick={openSheet}>
                  Just the controls
                </button>
              )}
            </>
          )}
          {i > 0 && (
            <button type="button" className="g-skip back" onClick={() => go(i - 1)}>
              Back
            </button>
          )}
        </div>
        </div>
      </main>

      <div className="g-play" aria-hidden="true">
        {!failed && !ready && <div className="g-load">Setting up the course…</div>}
        {step.medal && hud && !done && !demo && !failed && (
          <div className="g-clock">
            <b>{hud.clock.toFixed(1)}</b>
            <span>Gold under {step.medal[0]} s</span>
          </div>
        )}
        {demo && !done && <div className="g-demo">{IS_TOUCH ? 'Demo · touch the stick to take over' : 'Demo · move to take over'}</div>}
        {toast && (
          <div key={toast.id} className={'g-toast' + (toast.big ? ' big' : '')}>
            {toast.big ? <span className="word yellow">{toast.text}</span> : toast.text}
          </div>
        )}
        {!IS_TOUCH && !failed && step.keys && !done && <Keyboard need={step.keys} down={keys} hidden={hidden} />}
      </div>
      {IS_TOUCH && playable && !failed && step.level !== 'look' && !(narrow && !compact) && <Thumbs controls={controls} jump={!step.keys || step.keys.includes('space')} dive={!step.keys || step.keys.includes('shift')} />}
      {IS_TOUCH && !failed && <LookPad controls={controls} />}

      <dialog ref={sheet} className="g-sheet" onClose={() => (controls.enabled = true)} onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}>
        <div>
          <header>
            <h2>Controls</h2>
            <button type="button" className="iconbtn btn" aria-label="Close" onClick={() => sheet.current?.close()}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true">
                <path d="M5 5l14 14M19 5L5 19" />
              </svg>
            </button>
          </header>
          <dl>
            {CONTROLS.map((c, n) => (
              <div key={n}>
                <dt>{c.keys}</dt>
                <dd>{c.does}</dd>
              </div>
            ))}
          </dl>
          <p>The game shows this card too, for the first seconds of every round.</p>
        </div>
      </dialog>
    </div>
  );
}

function Keyboard({ need, down, hidden }: { need: Key[]; down: ReadonlySet<Key>; hidden: boolean }) {
  const cap = (k: Key, label: string, cls = '') => (need.includes(k) ? <kbd className={'gk ' + cls + (down.has(k) ? ' down' : '')}>{label}</kbd> : null);
  return (
    <div className="g-keys">
      {need.includes('w') && (
        <div className="wasd">
          {cap('w', 'W', 'w')}
          {cap('a', 'A')}
          {cap('s', 'S')}
          {cap('d', 'D')}
        </div>
      )}
      {need.includes('space') && (
        <label>
          {cap('space', 'Space', 'space')}
          <span>Jump</span>
        </label>
      )}
      {need.includes('shift') && (
        <label>
          {cap('shift', 'Shift', 'wide')}
          <span>Dive</span>
        </label>
      )}
      <label>
        <kbd className={'gk wide' + (down.has('cursor') ? ' down' : '')}>{CURSOR_KEY}</kbd>
        <span>{hidden ? 'Show cursor' : 'Hide cursor'}</span>
      </label>
    </div>
  );
}

/** Left thumb: a stick that appears where you touch. Right thumb: jump and dive. */
function Thumbs({ controls, jump, dive }: { controls: Controls; jump: boolean; dive: boolean }) {
  const base = useRef<HTMLDivElement>(null);
  const nub = useRef<HTMLElement>(null);
  const id = useRef<number | null>(null);
  const at = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / (R * 0.8), y = (e.clientY - r.top - R) / (R * 0.8);
    const l = Math.hypot(x, y);
    if (l > 1) (x /= l), (y /= l);
    controls.stick.x = x;
    controls.stick.y = -y;
    controls.onTakeOver();
    nub.current!.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
  };
  const off = () => {
    id.current = null;
    controls.stick.x = controls.stick.y = 0;
    if (nub.current) nub.current.style.transform = '';
  };
  return (
    <div className="g-thumbs" aria-hidden="true">
      <div
        ref={base}
        className="stick"
        onPointerDown={(e) => {
          id.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          at(e);
        }}
        onPointerMove={(e) => id.current === e.pointerId && at(e)}
        onPointerUp={off}
        onPointerCancel={off}
      >
        <i ref={nub} />
      </div>
      <div className="acts">
        {dive && (
          <div className="act dive" onPointerDown={() => ((controls.dive = true), controls.onTakeOver())}>
            Dive
          </div>
        )}
        {jump && (
          <div className="act" onPointerDown={() => ((controls.jump = true), controls.onTakeOver())}>
            Jump
          </div>
        )}
      </div>
    </div>
  );
}

function LookPad({ controls }: { controls: Controls }) {
  const last = useRef<{ id: number; x: number; y: number } | null>(null);
  return (
    <div
      className="g-look"
      aria-hidden="true"
      onPointerDown={(e) => {
        last.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const l = last.current;
        if (l?.id !== e.pointerId) return;
        controls.look(e.clientX - l.x, e.clientY - l.y, 2.6);
        l.x = e.clientX;
        l.y = e.clientY;
      }}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
    />
  );
}
