// The rank-up poster (docs/24 §7.3): your Rushling in front of the emblem you just won, 1080 × 1350, and the words for the post.
// Everything on it comes from the server's own count. It stays on this computer until the player saves or posts it.
import { COATS } from './coats';
import { RUSHLINGS, TIERS } from './screens';
import type { Pose } from './scene';

/** A rank-up: from and tier are places in TIERS, out is how the match ended (data.ts Line). */
export interface Won { from: number; tier: number; name: string; pts: number; season: string; out?: string; by: string }
export const POSE: Pose[] = ['cheer', 'cheer', 'jump', 'cheer', 'jump', 'jump', 'jump'];
const W = 1080, H = 1350, AT = '@FallRushdotfun';

/** The caption, ready to post. The link to the game comes after it (share.ts postUrl). */
export function caption(w: Won): string {
  if (w.tier === 6) return `I am ${w.name} in ${AT}: one of the top 10. Come and take my seat:`;
  const how = ({ crown: `I won the Crown and ranked up to ${w.name} in ${AT}!`, second: `I made the Final and ranked up to ${w.name} in ${AT}!`, third: `I made the Final and ranked up to ${w.name} in ${AT}!`, r3: `Top 5 finish, new rank: I am ${w.name} in ${AT}!`, r2: `Top 8 finish, new rank: I am ${w.name} in ${AT}!`, r1: `Out in round 1 and I still ranked up to ${w.name} in ${AT}!` } as Record<string, string>)[w.out ?? ''];
  return `${how ?? `I just ranked up to ${w.name} in ${AT}!`} Come and race me:`;
}
/** The address for the post. X takes the picture under a post from the page behind its link, so every rank has one for each
 *  Rushling: public/rank/*.jpg (tools/ui/lobby/rankcards.mjs), and the page around it (vite.config.ts). It sends people to the lobby. */
export const linkOf = (w: Pick<Won, 'name'>, who: number) => `https://fallrush.fun/rank/${`${w.name} ${RUSHLINGS[who][0]}`.toLowerCase().replace(/[^a-z]+/g, '-')}/`;
export const fileOf = (w: Won) => `fall-rush-${w.name.toLowerCase().replace(/[^a-z]+/g, '-')}.png`;

const picture = async (u: string) => { const i = new Image(); i.src = u; await i.decode().catch(() => {}); return i; };
/** Without 3D: the same picture from flat parts. */
export async function flatShot(w: Won, who: number): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, t = COATS[w.tier]; c.width = W; c.height = H; const q = g.createRadialGradient(W / 2, 560, 40, W / 2, 560, 1000); q.addColorStop(0, t.far); q.addColorStop(0.45, t.a); q.addColorStop(1, t.b); g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.fillStyle = t.far + '40'; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; g.beginPath(); g.moveTo(W / 2, 560); g.arc(W / 2, 560, 1200, a, a + 0.26); g.fill(); }
  const put = async (u: string, h: number, y: number) => { const i = await picture(u); if (i.width) g.drawImage(i, (W - (i.width / i.height) * h) / 2, y, (i.width / i.height) * h, h); }; await put(TIERS[w.tier][2], 560, 270); await put(RUSHLINGS[who][2], 480, 700); return c;
}
/** Puts the words on the picture. */
export async function develop(w: Won, shot: HTMLCanvasElement): Promise<Blob> {
  await Promise.all(['italic 700 90px BC', '700 30px BC', '600 30px BC'].map((f) => document.fonts.load(f))).catch(() => {});
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W; c.height = H; g.drawImage(shot, 0, 0, W, H);
  const dark = (y0: number, y1: number, a: string, b: string) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, y0, W, y1 - y0); }; dark(0, 420, '#150A2BD9', '#150A2B00'); dark(H - 300, H, '#150A2B00', '#150A2BF2');
  const say = (t: string, x: number, y: number, font: string, fill: string) => { g.font = font; g.fillStyle = fill; g.fillText(t, x, y); return g.measureText(t).width; };
  g.textAlign = 'center'; say('RANKED UP', W / 2, 92, '700 46px BC', '#fff');
  const name = w.name.toUpperCase(); g.font = 'italic 700 100px BC'; const size = Math.min(232, 96000 / g.measureText(name).width), y = 112 + size * 0.79; g.font = `italic 700 ${size}px BC`; g.lineJoin = 'round'; g.strokeStyle = '#150A2B'; g.lineWidth = size * 0.13; g.strokeText(name, W / 2, y); say(name, W / 2, y, `italic 700 ${size}px BC`, '#FFD21F');
  g.textAlign = 'left'; const x = 56 + say('FALL', 56, H - 96, 'italic 700 66px BC', '#fff') + 14; say('RUSH', x, H - 96, 'italic 700 66px BC', '#FFD21F'); say('fallrush.fun', 56, H - 50, '600 36px BC', '#fff');
  g.textAlign = 'right'; if (w.by) say(w.by, W - 56, H - 96, '700 54px BC', '#fff'); say(`${w.pts.toLocaleString('en-US')} points, ${w.season}`, W - 56, H - 50, '600 36px BC', '#fff');
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'));
}
