// Points while the match runs (live.ts).  node --experimental-strip-types --no-warnings --test tools/indexer/live.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decided, movedOf, LivePoints } from "./live.ts";
import { Ranks } from "./ranks.ts";
import type { MatchPlay } from "./cards.ts";

const ws = Array.from({ length: 12 }, (_, i) => `w${i}`), all = (v: number[]) => Array.from({ length: 12 }, () => v);
const m = (elim: Record<number, number>, o: Partial<MatchPlay> = {}): MatchPlay => ({ status: 3, unranked: false, fullChain: true, receipt: false, playWritten: false, scored: 0, round: 3, champion: 255, humanMask: 0, wallets: [], placements: Array(12).fill(255),
  elim: Array.from({ length: 12 }, (_, s) => elim[s] ?? 0), inputs: { ticks: [0, 4500, 1559, 1800, 0], moved: Array.from({ length: 5 }, () => Array(12).fill(0)) }, completedAt: 0, ...o });
const live = (r: Ranks) => new LivePoints(null as never, { was: async (w) => r.now(w, T), counted: (x) => r.seen(x), unranked: () => false }), T = Date.UTC(2027, 0, 2, 14), fresh = () => new Ranks(join(mkdtempSync(join(tmpdir(), "fr-live-")), "ranks.json"), Date.UTC(2027, 0, 11));

test("out in round 3 of a running match: 3 rounds of points and today's bonus, at once (the user's match 3pVBty2N)", async () => {
  const xs = decided(m({ 0: 3, 1: 1, 5: 2 }), { humanMask: 1, wallets: ws }, all([1814, 1061, 1734, 0]));
  assert.deepEqual(xs, [{ wallet: "w0", out: "r3", humans: 1, map: 2, outlasted: 0 }]);
  const r = fresh(), l = live(r); await l.add("M", xs[0], T);
  const v = r.view("w0", T, l.of("w0", T));
  assert.equal(v.pts, 100); assert.equal(v.firstToday, false); assert.equal(v.log[0].live, true); assert.equal(v.log[0].from, 0); assert.equal(v.rank, "Bronze"); assert.equal(v.step, "III");
  assert.equal(r.view("w0", T).pts, 0, "nothing is written");
  await l.add("M", xs[0], T); assert.equal(l.of("w0", T).length, 1, "once per match");
});
test("only results that cannot change any more", () => {
  const a = { humanMask: 0b111, wallets: ws };
  assert.deepEqual(decided(m({ 0: 1 }), a, all([900, 900, 900, 0])).map((x) => x.wallet), ["w0"], "the others still play");
  assert.deepEqual(decided(m({ 0: 4 }, { round: 4 }), { humanMask: 1, wallets: ws }, all([900, 900, 900, 900])), [], "third or second is known at the end of the Final");
  const end = m({ 0: 4, 1: 2 }, { round: 4, status: 5, champion: 2, placements: [2, 0, ...Array(10).fill(255)] }); end.inputs.ticks[4] = 1700;
  assert.deepEqual(decided(end, a, all([900, 900, 900, 900])).map((x) => [x.out, x.map, x.outlasted]), [["second", 3, 1], ["r2", 1, 0], ["crown", 3, 2]]);
});
test("standing still gives nothing and keeps today's bonus", async () => {
  const [x] = decided(m({ 0: 1 }), { humanMask: 1, wallets: ws }, all([10, 0, 0, 0])), r = fresh(), l = live(r); assert.equal(x.out, "left");
  await l.add("M", x, T); assert.equal(r.view("w0", T, l.of("w0", T)).pts, 0); assert.equal(r.view("w0", T, l.of("w0", T)).firstToday, true);
});
test("a second match starts from the first one's points, and the bonus comes once", async () => {
  const r = fresh(), l = live(r), x = { wallet: "w0", out: "r1" as const, humans: 1, map: 0, outlasted: 0 };
  await l.add("A", x, T); await l.add("B", x, T + 1000);
  const v = r.view("w0", T + 2000, l.of("w0", T + 2000)); assert.equal(v.pts, 60); assert.deepEqual(v.log.map((q) => [q.m, q.from, q.to]), [["B", 40, 60], ["A", 0, 40]]);
});
test("a counted match, an old one, or one that is on the card already, is not shown twice", async () => {
  const r = fresh(), l = live(r), x = { wallet: "w0", out: "r1" as const, humans: 1, map: 0, outlasted: 0 };
  await l.add("A", x, T); r.data.done["A"] = T; assert.equal(l.of("w0", T).length, 0);
  await l.add("B", x, T); assert.equal(l.of("w0", T + 21 * 60_000).length, 0);
  const l2 = new LivePoints(null as never, { was: async () => ({ pts: 40, best: 0, firstToday: false, lastAt: 500 }), counted: () => false, unranked: () => false });
  await l2.add("C", x, T, 500); assert.equal(l2.of("w0", T).length, 0);
});
test("movement counters: 4 x 14 bits from byte 113", () => {
  const d = Buffer.alloc(400), v = 1814n | (1061n << 14n) | (1734n << 28n) | (16383n << 42n); for (let i = 0; i < 7; i++) d[113 + i] = Number((v >> BigInt(8 * i)) & 255n);
  assert.deepEqual(movedOf(d), [1814, 1061, 1734, 16383]);
});
