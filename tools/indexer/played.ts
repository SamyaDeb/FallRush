// Did a player really play? (docs/23 §5). Read from the match's own recording, never from the browser.
// world2.bin: records of [u32 tick][u8 part][u16 len][80 B World account header @128..208][len B World]
// (tools/keeper/daemon.ts). The header holds the inputs latched for the tick: cur[12] x 4 B at +16, cur_some at +64.
import { createReadStream } from "node:fs";

export const ROUND_ACTIVE = 6;
/** Per round 1..4: active ticks, and per slot the ticks with a movement input. */
export type Inputs = { ticks: number[]; moved: number[][] };
export const noInputs = (): Inputs => ({ ticks: [0, 0, 0, 0, 0], moved: Array.from({ length: 5 }, () => Array(12).fill(0)) });

const HEAD = 7 + 80;
/** Streams the file once and keeps only the headers: about 40 MB per match, constant memory. */
export const readInputs = (file: string): Promise<Inputs> => readStream(createReadStream(file, { highWaterMark: 1 << 18 }) as AsyncIterable<Buffer>);
export async function readStream(chunks: AsyncIterable<Uint8Array>): Promise<Inputs> {
  const out = noInputs(), head = Buffer.alloc(HEAD);
  let have = 0, skip = 0, last = -1;
  for await (const c of chunks) {
    const chunk = Buffer.from(c.buffer, c.byteOffset, c.byteLength);
    let o = 0;
    while (o < chunk.length) {
      if (skip) { const n = Math.min(skip, chunk.length - o); skip -= n; o += n; continue; }
      const n = Math.min(HEAD - have, chunk.length - o);
      chunk.copy(head, have, o, o + n); have += n; o += n;
      if (have < HEAD) break;
      have = 0; skip = head.readUInt16LE(5);
      const tick = head.readUInt32LE(0), phase = head[7 + 10], round = head[7 + 11];
      if (phase !== ROUND_ACTIVE || round < 1 || round > 4 || tick === last) continue;
      last = tick; out.ticks[round]++;
      const some = head.readUInt16LE(7 + 64);
      for (let s = 0; s < 12; s++) if ((some >> s) & 1 && (head[7 + 16 + 4 * s] || head[7 + 17 + 4 * s])) out.moved[round][s]++;
    }
  }
  return out;
}

export const MIN_SHARE = 0.1, MIN_LAST_TICKS = 90; // 10 % of the time, and 3 s in the round that put you out
/** `out` = the round the player went out in (4 for everyone in the Final). */
export function played(x: Inputs, slot: number, out: number): { ok: boolean; share: number } {
  let t = 0, m = 0;
  for (let r = 1; r <= out; r++) { t += x.ticks[r]; m += x.moved[r][slot]; }
  const share = t ? m / t : 0;
  return { ok: share >= MIN_SHARE && x.moved[out][slot] >= Math.min(MIN_LAST_TICKS, x.ticks[out] * MIN_SHARE), share: Math.round(share * 1000) / 1000 };
}
/** The last round this player really played (0 = none), looking back from the round they went out in. */
export function lastPlayed(x: Inputs, slot: number, out: number): { last: number; share: number } {
  for (let r = out; r >= 1; r--) { const p = played(x, slot, r); if (p.ok) return { last: r, share: p.share }; }
  return { last: 0, share: played(x, slot, out).share };
}
