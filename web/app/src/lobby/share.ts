// The picture and the words for a post on X (docs/24 §7.2). The page makes both; nothing is sent until the player posts it.
import type { Box } from './screens';

const SITE = 'https://fallrush.fun', AT = '@FallRushdotfun';
export const words = (b: Box) => (b.kind === 'rank' ? `I just reached ${b.name} in ${AT}` : b.kind === 'character' ? `${b.name} just jumped out of my chest in ${AT}` : b.kind === 'sock' ? `I opened a chest in ${AT} and got one sock.` : `Out of my chest in ${AT}: ${b.name}`);
export const postUrl = (text: string) => 'https://x.com/intent/post?' + new URLSearchParams({ text, url: SITE });

const KIND: Record<string, string> = { character: 'NEW CHARACTER', title: 'NEW TITLE', puff: 'NEW LANDING CLOUD', confetti: 'NEW CONFETTI', sock: 'FROM THE CHEST', rank: 'NEW RANK' };
/** 1200 × 675, the size X shows without cutting. `shot` is the 3D picture with the prize on the right; without 3D, `flat` is the prize's own picture. */
export async function card(b: Box, name: string, shot: HTMLCanvasElement | null, flat: string | null): Promise<Blob> {
  await Promise.all(['italic 700 90px BC', '700 30px BC', '600 30px BC'].map((f) => document.fonts.load(f))).catch(() => {});
  const W = 1200, H = 675, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W; c.height = H;
  if (shot) g.drawImage(shot, 0, 0, W, H); else {
    const q = g.createRadialGradient(860, 330, 20, 860, 330, 800); q.addColorStop(0, '#8B5BFF'); q.addColorStop(1, '#2A1250'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    if (flat) { const i = new Image(); i.src = flat; await i.decode().catch(() => {}); if (i.width) { const k = Math.min(500 / i.width, 480 / i.height), w = i.width * k, h = i.height * k; g.drawImage(i, 870 - w / 2, 337 - h / 2, w, h); } }
  }
  const q = g.createLinearGradient(0, 0, 800, 0); q.addColorStop(0, '#150A2BF2'); q.addColorStop(0.55, '#150A2BB8'); q.addColorStop(1, '#150A2B00'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  const say = (t: string, x: number, y: number, font: string, fill: string) => { g.font = font; g.fillStyle = fill; g.fillText(t, x, y); return g.measureText(t).width; };
  const w = say('FALL', 60, 106, 'italic 700 64px BC', '#fff'); say('RUSH', 60 + w + 12, 106, 'italic 700 64px BC', '#FFD21F');
  // the name, as large as two lines allow
  const parts = b.name.toUpperCase().split(' '), lines: string[] = []; let size = 168;
  for (; size > 60; size -= 6) { g.font = `italic 700 ${size}px BC`; lines.length = 0; let l = ''; for (const p of parts) { const n = l ? l + ' ' + p : p; if (l && g.measureText(n).width > 620) { lines.push(l); l = p; } else l = n; } lines.push(l); if (lines.length <= 2 && lines.every((x) => g.measureText(x).width <= 620)) break; }
  const y0 = 400 - ((lines.length - 1) * size * 0.9) / 2; say(KIND[b.kind] ?? 'NEW', 60, y0 - size * 0.86, '700 34px BC', '#5BE3B5'); lines.forEach((l, i) => say(l, 56, y0 + i * size * 0.9, `italic 700 ${size}px BC`, '#FFD21F'));
  say(b.kind === 'rank' ? name : name ? `${name} has it.` : 'It is mine.', 60, y0 + (lines.length - 1) * size * 0.9 + 56, '600 34px BC', '#fff');
  g.fillStyle = '#FFD21F'; g.beginPath(); g.moveTo(60, 560); g.lineTo(346, 560); g.lineTo(360, 574); g.lineTo(360, 622); g.lineTo(60, 622); g.fill(); say('FALLRUSH.FUN', 82, 605, 'italic 700 42px BC', '#150A2B');
  return new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('no picture'))), 'image/png'));
}
