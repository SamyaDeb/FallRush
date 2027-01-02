// Points while the match still runs (docs/23 §8, docs/28). Somebody who is knocked out has their result at once: it is in
// the match on the rollup. This file reads it there and works out the points with the same rules, so the lobby does not
// show the old number until the Final is over. It writes nothing. The player card on Solana stays the record: as soon as
// the finished match is counted there, these lines go away.
import { Connection, PublicKey } from "@solana/web3.js";
import { decodeMatch, seatsOf, type MatchPlay } from "./cards.ts";
import { DEPTH, award, tierOf, type Line, type Out } from "./ranks.ts";
import { dayOf } from "./missions.ts";
import { type Inputs } from "./played.ts";

const N = 12, A = { match: 40, wallets: 616, inputs: 1000, humans: 1412, size: 1432 }, MOVED = 113, COMPLETED = 5, ABORTED = 6;
/** What the arena says about the running match (programs/fall_rush/src/sim.rs Arena). */
export function decodeArena(d: Buffer) {
  if (d.length < A.size) throw new Error("not an arena");
  const key = (o: number) => new PublicKey(d.subarray(o, o + 32));
  return { match: key(A.match).toBase58(), humanMask: d.readUInt16LE(A.humans), wallets: Array.from({ length: N }, (_, s) => key(A.wallets + 32 * s).toBase58()), inputs: Array.from({ length: N }, (_, s) => key(A.inputs + 32 * s)) };
}
/** Ticks with a movement input per round: 4 × 14 bits in an InputBuf (cards.rs moved_get). */
export function movedOf(d: Buffer): number[] {
  let v = 0n; for (let i = 0; i < 7; i++) v |= BigInt(d[MOVED + i]) << BigInt(8 * i);
  return [0, 1, 2, 3].map((r) => Number((v >> BigInt(14 * r)) & 0x3fffn));
}

export type Out1 = { wallet: string; out: Out; outlasted: number; map: number; humans: number };
/** Everybody whose result is final: out in rounds 1 to 3, or everybody once the match is over. */
export function decided(m: MatchPlay, a: { humanMask: number; wallets: string[] }, moved: number[][]): Out1[] {
  const over = m.status === COMPLETED, inputs: Inputs = { ticks: m.inputs.ticks, moved: [Array(N).fill(0), ...[0, 1, 2, 3].map((r) => moved.map((x) => x[r]))] };
  const seats = seatsOf({ ...m, humanMask: a.humanMask, wallets: a.wallets, inputs }), is = (s: number) => over || (m.elim[s] >= 1 && m.elim[s] <= 3);
  return seats.filter((x) => is(x.slot)).map((x) => ({
    wallet: x.wallet, out: (x.ok ? x.out : "left") as Out, humans: seats.length, map: m.champion === x.slot ? 3 : (m.elim[x.slot] || 4) - 1,
    outlasted: x.ok ? seats.filter((o) => o.slot !== x.slot && o.wallet !== x.wallet && o.ok && is(o.slot) && DEPTH.indexOf(o.out as never) < DEPTH.indexOf(x.out as never)).length : 0,
  }));
}

export type Live = Line & { live: true; best: number };
type Was = { pts: number; best: number; firstToday: boolean; lastAt?: number };
export class LivePoints {
  private er: Connection; private was: (w: string) => Promise<Was>; private counted: (m: string) => boolean; private rooms: (hex: string) => boolean;
  private arenas = new Map<string, { a: ReturnType<typeof decodeArena>; n: number }>(); private closed = new Map<string, number>(); private busy = false;
  lines = new Map<string, Live[]>();
  constructor(er: Connection, x: { was: (w: string) => Promise<Was>; counted: (m: string) => boolean; unranked: (hex: string) => boolean }) { this.er = er; this.was = x.was; this.counted = x.counted; this.rooms = x.unranked; }

  /** A player's results that are not on their card yet, newest first. */
  of(w: string, now = Date.now()): Live[] {
    const xs = (this.lines.get(w) ?? []).filter((l) => !this.counted(l.m) && now - l.at < 20 * 60_000);
    if (xs.length) this.lines.set(w, xs); else this.lines.delete(w);
    return xs.slice().reverse();
  }
  async poll(running: { arena: string; match: string; hex: string }[]) {
    if (this.busy) return; this.busy = true;
    try {
      for (const k of [...this.arenas.keys()]) if (!running.some((r) => r.match === k)) this.arenas.delete(k);
      for (const [k, t] of this.closed) if (Date.now() - t > 3_600_000) this.closed.delete(k);
      await Promise.all(running.filter((r) => !this.closed.has(r.match) && !this.counted(r.match)).map((r) => this.one(r).catch((e) => console.warn("[live]", r.match.slice(0, 8), String(e?.message ?? e).slice(0, 120)))));
    } finally { this.busy = false; }
  }
  private async one(r: { arena: string; match: string; hex: string }) {
    const key = new PublicKey(r.match); let got = this.arenas.get(r.match);
    const [mi, ai] = await this.er.getMultipleAccountsInfo([key, ...(got ? [] : [new PublicKey(r.arena)])], "confirmed");
    if (!got) {
      if (!ai) return;
      const a = decodeArena(ai.data as Buffer);
      if (a.match !== r.match) return; // the next match is being prepared
      got = { a, n: 0 };
    }
    if (!mi) return;
    const m = decodeMatch(mi.data as Buffer);
    if (m.status === ABORTED) { for (const [w, xs] of this.lines) this.lines.set(w, xs.filter((l) => l.m !== r.match)); this.closed.set(r.match, Date.now()); return; } // nothing counts
    if (m.round < 1) return; // seats can still change
    this.arenas.set(r.match, got);
    if (!got.a.humanMask || m.unranked || !m.fullChain || this.rooms(r.hex)) { this.closed.set(r.match, Date.now()); return; }
    const done = m.elim.filter((e, s) => (got!.a.humanMask >> s) & 1 && e >= 1 && e <= 3).length + (m.status === COMPLETED ? 100 : 0);
    if (done === got.n) return;
    const bufs = await this.er.getMultipleAccountsInfo(got.a.inputs, "confirmed");
    if (bufs.some((b) => !b)) return;
    for (const x of decided(m, got.a, bufs.map((b) => movedOf(b!.data as Buffer)))) await this.add(r.match, x, Date.now(), m.status === COMPLETED ? m.completedAt : 0);
    got.n = done;
    if (m.status === COMPLETED) this.closed.set(r.match, Date.now());
  }
  async add(match: string, x: Out1, at = Date.now(), completedAt = 0) {
    const have = this.lines.get(x.wallet) ?? [];
    if (have.some((l) => l.m === match)) return;
    const before = this.of(x.wallet, at), b = before[0], rec = await this.was(x.wallet), pts = b ? b.to : rec.pts, best = Math.max(rec.best, b?.best ?? 0);
    if (completedAt && (rec.lastAt ?? 0) >= completedAt) return; // the card has it already (this server just started)
    const a = award(pts, best, x.out, { firstToday: rec.firstToday && !before.some((l) => l.out !== "left" && dayOf(l.at) === dayOf(at)), outlasted: x.outlasted });
    this.lines.set(x.wallet, [...(this.lines.get(x.wallet) ?? []), { live: true, m: match, at, out: x.out, map: x.map, from: pts, to: a.now, parts: a.parts, share: 0, humans: x.humans, best: Math.max(best, tierOf(a.now)) }]);
    console.log(`[live] ${match.slice(0, 8)}: ${x.wallet.slice(0, 6)} ${x.out}, ${pts} -> ${a.now}`);
  }
}
