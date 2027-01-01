// The chest's sounds: made here, no files. Quiet, and only after a press.
let ctx: AudioContext | null = null; const MUTE = 'fr.lobby.mute';
export const muted = () => { try { return localStorage.getItem(MUTE) === '1'; } catch { return false; } };
export const mute = (on: boolean) => { try { localStorage.setItem(MUTE, on ? '1' : '0'); } catch { /* private mode */ } };
export function sound(k: 'tap' | 'land' | 'shake' | 'open' | 'prize', n = 0) {
  if (muted()) return; try { ctx ??= new AudioContext(); void ctx.resume(); } catch { return; }
  const c = ctx, t = c.currentTime + 0.01, out = c.createGain(); out.gain.value = 0.16; out.connect(c.destination);
  const note = (f: number, to: number, at: number, len: number, type: OscillatorType = 'sine', v = 1) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(to, t + at + len); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(v, t + at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + at + len); o.connect(g).connect(out); o.start(t + at); o.stop(t + at + len + 0.02); };
  const hiss = (at: number, len: number, f: number, v = 1) => { const b = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; g.gain.value = v; s.connect(q).connect(g).connect(out); s.start(t + at); };
  if (k === 'land') { note(150, 52, 0, 0.2, 'sine', 1.1); hiss(0, 0.09, 700, 0.6); } else if (k === 'tap') { note(210 + n * 50, 80 + n * 20, 0, 0.13, 'triangle', 1.2); hiss(0, 0.06, 1500, 0.7); note(700 + n * 260, 980 + n * 300, 0.05, 0.14, 'sine', 0.4); }
  else if (k === 'shake') { for (let i = 0; i < 9; i++) { note(150 + i * 14, 90 + i * 12, i * 0.075, 0.06, 'triangle', 0.35 + i * 0.07); } note(220, 880, 0, 0.72, 'sine', 0.3); } else if (k === 'open') { note(120, 46, 0, 0.3, 'sine', 1.4); hiss(0, 0.5, 2600, 0.9); [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, f * 1.003, 0.05 + i * 0.06, 0.5, 'triangle', 0.5)); } else [784, 1175, 1568].forEach((f, i) => note(f, f, i * 0.08, 0.7, 'sine', 0.45));
}
