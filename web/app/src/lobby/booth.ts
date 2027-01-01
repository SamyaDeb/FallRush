// The poster booth (docs/25): a background, a character, a pose and a headline become a picture of 1080 × 1350.
// Everything stays on the player's computer until they post it themselves.
import { ARENAS, BG, ic, RUSHLINGS, scr, top, TUMBLE } from './screens';
import type { Colour, LobbyScene, Pose } from './scene';

export interface Poster { bg: number; who: number; pose: number; text: string }
export const W = 1080, H = 1350, LETTERS = 24;
/** [name, a colour of the 3D lobby or an arena's picture, what the button shows] */
export const PLACES: [string, Colour | null, string][] = [
  ['Violet', 'violet', 'linear-gradient(135deg,#9a74ff,#5522dd)'], ['Ocean', 'ocean', 'linear-gradient(135deg,#5cc4ff,#0b74cc)'], ['Sunset', 'sunset', 'linear-gradient(135deg,#ffb36b,#f05f33)'],
  [ARENAS[0][0], null, BG.cap], [ARENAS[1][0], null, BG.goo], [ARENAS[2][0], null, BG.star], ['Lid Flip', null, BG.lid],
];
export const POSES: [string, Pose][] = [['Jump', 'jump'], ['Cheer', 'cheer'], ['Knocked out', 'dizzy'], ['Run', 'run'], ['Fall', 'fall']];
export const LINES = ['I meant to do that', 'Gravity started it', 'The floor and I have met', 'Round 1 and proud'];
export const words = 'My @FallRushdotfun poster. #FallRushPoster';

// Not perfect, and it does not have to be: a picture only leaves this computer when the player posts it, under their own name.
const ANYWHERE = /fuck|shit|cunt|bitch|nigg|faggot|whore|slut|hitler|nazi|porn|retard/, ALONE = /^(fag|rape|raped|rapist|dick|cock|pussy|sex|sexy|kill|kys|tits|penis|vagina|kkk|heil)$/;
/** True when the words should not be on a poster. Looks through tricks such as sh1t and f.u.c.k. */
export const rude = (s: string) => { const t = s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[0134578@$!]/g, (c) => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' } as Record<string, string>)[c]); return ANYWHERE.test(t.replace(/[^a-z]/g, '')) || t.split(/[^a-z]+/).some((w) => ALONE.test(w)); };
export const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').slice(0, LETTERS);

const picture = async (u: string) => { const i = new Image(); i.src = u; await i.decode().catch(() => {}); return i; };
/** An arena fills the picture a little out of focus (halved, then enlarged), so the character is what you look at. */
async function arena(u: string) {
  const i = await picture(u), a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = W / 3; a.height = H / 3; b.width = W; b.height = H;
  const k = Math.max(a.width / i.width, a.height / i.height), g = a.getContext('2d')!, f = b.getContext('2d')!; if (i.width) { g.imageSmoothingQuality = 'high'; g.drawImage(i, (a.width - i.width * k) / 2, (a.height - i.height * k) / 2, i.width * k, i.height * k); }
  f.imageSmoothingQuality = 'high'; f.drawImage(a, 0, 0, W, H); return b;
}
/** The picture under the words. Without 3D: the flat pictures of the lobby and the character. */
export async function shoot(p: Poster, scene: LobbyScene | null, lobby: Record<Colour, string>): Promise<HTMLCanvasElement> {
  const [, colour, pic] = PLACES[p.bg]; if (scene) return scene.hold(W, H, p.who, POSES[p.pose][1], colour ?? (await arena(pic)));
  const c = await arena(colour ? lobby[colour] : pic), i = await picture(RUSHLINGS[p.who][2]), h = 560, w = i.width ? (i.width / i.height) * h : 0; if (w) c.getContext('2d')!.drawImage(i, (W - w) / 2, 520, w, h); return c;
}
/** Puts picture and words together on `c`. The headline takes one or two lines, whichever makes it larger. */
export async function compose(c: HTMLCanvasElement, shot: HTMLCanvasElement, text: string, by: string) {
  await Promise.all(['italic 700 90px BC', '600 38px BC'].map((f) => document.fonts.load(f))).catch(() => {});
  const g = c.getContext('2d')!; if (c.width !== W) { c.width = W; c.height = H; } g.drawImage(shot, 0, 0);
  const dark = (y0: number, y1: number, a: string, b: string) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, y0, W, y1 - y0); }; dark(0, 560, '#150A2BD9', '#150A2B00'); dark(H - 260, H, '#150A2B00', '#150A2BE6');
  const w = text.trim().toUpperCase().split(' ').filter(Boolean), ways = w.length ? [[w.join(' ')], ...w.slice(1).map((_, i) => [w.slice(0, i + 1).join(' '), w.slice(i + 1).join(' ')])] : [];
  let lines: string[] = [], size = 0; g.font = 'italic 700 100px BC'; for (const l of ways) { const z = 96000 / Math.max(...l.map((x) => g.measureText(x).width)); if (z > size) { size = z; lines = l; } } size = Math.min(size, lines.length > 1 ? 212 : 250);
  g.textAlign = 'center'; g.font = `italic 700 ${size}px BC`; g.lineJoin = 'round'; g.strokeStyle = '#150A2B'; g.lineWidth = size * 0.13; g.fillStyle = '#FFD21F';
  const y = (i: number) => 62 + size * 0.8 + i * size * 0.9; lines.forEach((l, i) => g.strokeText(l, W / 2, y(i))); lines.forEach((l, i) => g.fillText(l, W / 2, y(i)));
  g.textAlign = 'left'; g.font = 'italic 700 62px BC'; g.fillStyle = '#fff'; g.fillText('FALL', 56, H - 56); const x = 56 + g.measureText('FALL ').width; g.fillStyle = '#FFD21F'; g.fillText('RUSH', x, H - 56);
  g.textAlign = 'right'; g.font = '600 38px BC'; g.fillStyle = '#fff'; g.fillText(by ? `by ${by}` : 'fallrush.fun', W - 56, H - 58);
}
/** Another poster, never the same place, pose or words as now. */
export const shuffle = (p: Poster, tumble: boolean): Poster => { const other = (n: number, not: number) => (not + 1 + Math.floor(Math.random() * (n - 1))) % n; return { bg: other(PLACES.length, p.bg), who: Math.floor(Math.random() * (tumble ? TUMBLE + 1 : TUMBLE)), pose: other(POSES.length, p.pose), text: LINES[other(LINES.length, Math.max(0, LINES.indexOf(p.text)))] }; };
/** The screen. Without 3D there are no poses. */
export function booth(p: Poster, tumble: boolean, flat: boolean, bad: boolean): string {
  const b = (k: string, i: number, on: boolean, html: string, more = '') => `<button class="l-p" data-${k}="${i}" aria-pressed="${on}" ${more}>${html}</button>`, part = (t: string, cls: string, h: string) => `<div class="l-part" role="group" aria-label="${t}"><b class="l-h3">${t}</b><div class="${cls}">${h}</div></div>`;
  return scr('booth', BG.star, 'l-dark', `${top('Poster booth')}<div class="l-body"><div class="l-pv"><canvas id="l-pv" width="1080" height="1350" role="img" aria-label="Your poster"></canvas></div><div class="l-tools">
    ${part('Place', 'l-places', PLACES.map((x, i) => b('place', i, i === p.bg, `<i style="background:${x[1] ? x[2] : `url(${x[2]}) center/cover`}"></i><span class="l-s">${x[0]}</span>`)).join(''))}
    ${part('Character', 'l-faces', RUSHLINGS.map((r, i) => { const lock = i === TUMBLE && !tumble; return b('face', i, i === p.who, `<img src="${r[2]}" alt="${r[0]}">${lock ? ic('lock', 26) : ''}`, lock ? 'disabled title="Play your first match to get Tumble"' : `title="${r[0]}"`); }).join(''))}
    ${flat ? '' : part('Pose', 'l-poses', POSES.map((x, i) => b('pose', i, i === p.pose, x[0])).join(''))}
    ${part('Your words', 'l-words', `<input id="l-pl" maxlength="${LETTERS}" autocomplete="off" spellcheck="false" aria-label="Your words" aria-describedby="l-pe" placeholder="Write something">${LINES.map((t, i) => b('line', i, t === p.text, t)).join('')}<span class="l-s l-r" id="l-pe" role="status">${bad ? 'Pick other words for your poster.' : ''}</span>`)}
    <div class="l-row l-go2"><button class="l-b2" data-mix>${ic('swap', 20)}Surprise me</button><button class="l-b1 l-cut" data-poster ${bad ? 'disabled' : ''}>SHARE</button></div></div></div>`);
}
