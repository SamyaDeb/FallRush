// Rank rules (docs/23).  node --experimental-strip-types --no-warnings --test tools/indexer/ranks.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as R from "./ranks.ts";
import { noInputs, played, readInputs, type Inputs } from "./played.ts";

const S1 = Date.UTC(2027, 0, 11), DAY = 86_400_000, T = S1 + 9 * 3_600_000;
const bots = Array.from({ length: 12 }, (_, i) => `bot${i}`);
/** humans: slot → [wallet, the round they went out in (1..3), or "crown" | "second" | "third"]. */
type Who = [string, 1 | 2 | 3 | "crown" | "second" | "third"];
function match(humans: Record<number, Who>, o: { at?: number; status?: number; judge?: boolean; trust?: number; hex?: string } = {}) {
  const wallets = [...bots], q = [0xf00, 0xf00, 0xf00], pl = [9, 8, 10]; let humanMask = 0, champion = 9;
  for (const [i, [w, end]] of Object.entries(humans)) {
    const s = +i; wallets[s] = w; humanMask |= 1 << s;
    const r = typeof end === "number" ? end - 1 : 3;
    for (let k = 0; k < r; k++) q[k] |= 1 << s;
    if (end === "crown") { champion = s; pl[0] = s; } else if (end === "second") pl[1] = s; else if (end === "third") pl[2] = s;
  }
  return { matchHex: o.hex ?? "aa", doneAt: o.at ?? T, judge: o.judge, receipt: { status: o.status ?? 5, trust: o.trust ?? 6, humanMask, champion, wallets, placements: [...pl, ...Array(9).fill(255)], markets: [{}, {}, ...q.map((winners) => ({ winners, status: 3 }))] } };
}
/** Everybody moves half of the time, except the slots in `idle`. */
function inputs(idle: number[] = []): Inputs { const x = noInputs(); for (let r = 1; r < 5; r++) { x.ticks[r] = 2000; for (let s = 0; s < 12; s++) x.moved[r][s] = idle.includes(s) ? 0 : 1000; } return x; }
const log = (names: Record<number, string> = {}, more = {}) => ({ type: "match", roster: bots.map((_, i) => ({ slot: i, name: names[i] ?? `Name ${i}` })), ...more });
const store = () => join(mkdtempSync(join(tmpdir(), "fr-ranks-")), "ranks.json");
const fresh = (f = store()) => new R.Ranks(f, S1);
let n = 0; const id = () => `m${++n}`;
const play = (r: R.Ranks, h: Record<number, Who>, o: Parameters<typeof match>[1] & { idle?: number[] } = {}) => r.ingest(id(), match(h, o), inputs(o.idle), log());
const set = (r: R.Ranks, w: string, pts: number, at = T) => { play(r, { 0: [w, 1] }, { at }); const p = r.data.players[w]; p.pts = pts; p.best = R.tierOf(pts); };

test("the table of docs/23 §4", () => {
  const rows = [[20, 50, 80, 120, 150, 220, 0], [5, 20, 35, 55, 70, 105, 0], [-5, 10, 25, 45, 60, 95, -15], [-15, 0, 15, 35, 50, 85, -25], [-25, -10, 5, 25, 40, 75, -35], [-35, -20, -5, 15, 30, 65, -45]];
  rows.forEach((want, t) => assert.deepEqual(R.payTable(t).map((x) => x.pts), want, R.TIERS[t]));
});
test("names of ranks and steps", () => {
  const f = (p: number) => `${R.TIERS[R.tierOf(p)]} ${R.stepOf(p)}`.trim();
  assert.deepEqual([0, 99, 100, 399, 400, 1040, 1999, 2000, 9000].map(f), ["Bronze IV", "Bronze IV", "Bronze III", "Bronze I", "Silver IV", "Gold II", "Diamond I", "Ace", "Ace"]);
});
test("the lines always add up to the change, and a reached rank is safe", () => {
  for (const pts of [0, 390, 400, 800, 803, 1200, 1999, 2000, 2450]) for (const { k } of R.payTable(0)) for (const firstToday of [true, false]) for (const outlasted of [0, 1, 9]) {
    const a = R.award(pts, R.tierOf(pts), k, { firstToday, outlasted });
    assert.equal(a.parts.reduce((x, p) => x + p[1], 0), a.delta); assert.equal(pts + a.delta, a.now); assert.ok(R.tierOf(a.now) >= R.tierOf(pts));
  }
  assert.equal(R.award(803, 2, "r1").now, 800);
});
test("first match of the day +20, once, and only up to Gold", () => {
  const r = fresh();
  play(r, { 0: ["a", 1] }); assert.equal(r.view("a", T).pts, 40);
  play(r, { 0: ["a", 1] }); assert.equal(r.view("a", T).pts, 60);
  play(r, { 0: ["a", 1] }, { at: T + DAY }); assert.equal(r.view("a", T + DAY).pts, 100);
  assert.equal(r.view("a", T + DAY).step, "III");
  assert.equal(R.award(1200, 3, "r3", { firstToday: true }).delta, 15);
});
test("a match counts once, also after a restart", () => {
  const f = store(), a = fresh(f), m = match({ 0: ["a", 2] });
  assert.equal(a.ingest("x", m, inputs(), log()), 1); assert.equal(a.ingest("x", m, inputs(), log()), 0);
  const b = fresh(f);
  assert.equal(b.ingest("x", m, inputs(), log()), 0); assert.equal(b.view("a", T).pts, 70); assert.equal(b.view("a", T).log.length, 1);
  assert.equal(readFileSync(f.replace(".json", ".log.jsonl"), "utf8").trim().split("\n").length, 1);
});
test("idle or left early: nothing in Bronze and Silver, a loss from Gold up, never the first-match bonus", () => {
  const r = fresh();
  play(r, { 0: ["a", 1] }, { idle: [0] }); assert.equal(r.view("a", T).pts, 0); assert.equal(r.view("a", T).log[0].out, "left"); assert.equal(r.view("a", T).firstToday, true);
  assert.equal(r.board("season", "a", T).rows.length, 0); // someone who never played is not on the board
  set(r, "g", 1000); play(r, { 0: ["g", 1] }, { idle: [0] }); assert.equal(r.view("g", T).pts, 985);
});
test("played: 10 % of the time and still moving in the last round", () => {
  const x = inputs(); x.moved[1][0] = 150; assert.equal(played(x, 0, 1).ok, false); x.moved[1][0] = 250; assert.equal(played(x, 0, 1).ok, true);
  x.moved[2][0] = 20; assert.equal(played(x, 0, 2).ok, false); // played round 1, left in round 2
});
test("real players outlasted: +5 each, same round none, idle ones none", () => {
  const r = fresh();
  play(r, { 0: ["a", "second"], 1: ["b", 1], 2: ["c", 1], 3: ["d", 2] }, { idle: [2] });
  assert.equal(r.view("a", T).pts, 150 + 20 + 10); assert.equal(r.view("b", T).pts, 40); assert.equal(r.view("d", T).pts, 50 + 20 + 5);
});
test("each round you reach pays, and the lines add up to the result", () => {
  const sum = (xs: [string, number][]) => xs.reduce((a, p) => a + p[1], 0);
  for (const k of ["r1", "r2", "r3", "third", "second", "crown"] as const) { assert.equal(sum(R.rounds(k)), R.RESULT[k]); assert.equal(sum(R.rounds(k, 2)), 2 * R.RESULT[k]); }
  assert.deepEqual(R.award(500, 1, "r3").parts, [["Round 1", 10], ["Round 2", 15], ["Round 3", 15], ["Silver match cost", -5]]);
  assert.deepEqual(R.award(0, 0, "crown").parts.map((p) => p[0]), ["Round 1", "Round 2", "Round 3", "The Final", "Crown"]);
});
test("leaving keeps the rounds you reached; leaving after you are out changes nothing", () => {
  assert.deepEqual([R.outOf("r1", 0), R.outOf("r3", 1), R.outOf("third", 2), R.outOf("second", 3), R.outOf("crown", 4), R.outOf("r1", 1)], ["left", "r2", "r3", "third", "crown", "r1"]);
  const r = fresh(), m = match({ 0: ["a", 3], 1: ["b", 1], 2: ["c", "second"] }), x = inputs();
  x.moved[3][0] = 0; // a walked away in round 3
  x.moved[2][1] = x.moved[3][1] = x.moved[4][1] = 0; // b went out in round 1 and left at once
  x.moved[2][2] = x.moved[3][2] = x.moved[4][2] = 0; // c left in round 2; the body slid into the Final
  r.ingest("lv", m, x, log());
  assert.deepEqual(["a", "b", "c"].map((w) => r.view(w, T).log[0].out), ["r3", "r1", "r2"]);
});
test("the record on Solana decides, and is linked", () => {
  const r = fresh(), m: any = match({ 0: ["a", 2] }); m.ranks = { sig: "SIG", rows: { a: { pda: "PDA", from: 0, to: 75 } } };
  r.ingest("oc", m, inputs(), log()); const v = r.view("a", T);
  assert.equal(v.pts, 75); assert.deepEqual(v.chain, { pda: "PDA", sig: "SIG" }); assert.deepEqual(v.log[0].parts.at(-1), ["Solana record", 5]); assert.equal(v.log[0].sig, "SIG");
  assert.equal(v.log[0].parts.reduce((x, p) => x + p[1], 0), 75);
});
test("places in the Final", () => {
  const r = fresh(); play(r, { 0: ["a", "crown"], 1: ["b", "second"], 2: ["c", "third"] });
  assert.deepEqual(["a", "b", "c"].map((w) => r.view(w, T).log[0].out), ["crown", "second", "third"]); assert.equal(r.view("a", T).crowns, 1);
});
test("no points: stopped match, judge room, private room, no recording, rounds not on-chain", () => {
  const r = fresh(), m = (o = {}) => match({ 0: ["a", "crown"] }, o);
  r.ingest("s", m({ status: 6 }), inputs(), log()); assert.equal(r.seen("s"), false);
  r.ingest("j", m({ judge: true }), inputs(), log()); r.ingest("p", m(), inputs(), log({}, { room: true }));
  r.noteRoom("bb"); r.ingest("q", m({ hex: "bb" }), inputs(), log()); r.ingest("n", m(), null, log()); r.ingest("t", m({ trust: 2 }), inputs(), log());
  assert.equal(r.view("a", T).pts, 0); assert.equal(r.view("a", T).log.length, 0);
});
test("season end: half the points stay, the best rank is kept; the pre-season starts at 0", () => {
  const r = fresh(), end = S1 + 28 * DAY;
  set(r, "a", 2100); set(r, "b", 600);
  assert.deepEqual([r.view("a", end).pts, r.view("a", end).rank, r.view("a", end).step], [1050, "Gold", "II"]);
  assert.deepEqual([r.view("b", end).pts, r.view("b", end).rank, r.view("b", end).step], [300, "Bronze", "I"]);
  assert.equal(r.view("a", end).past[0].best, 5); assert.equal(r.view("a", end - 1).season.name, "Season 1"); assert.equal(r.view("a", end).season.name, "Season 2");
  const p = fresh(); play(p, { 0: ["z", "crown"] }, { at: S1 - DAY }); assert.equal(p.view("z", S1 - 1).pts, 240); assert.equal(p.view("z", S1 - 1).season.name, "Pre-season"); assert.equal(p.view("z", S1).pts, 0);
});
test("Unfallen: top 10 with 2,400, given at 00:00 UTC", () => {
  const r = fresh(); for (let i = 0; i < 12; i++) set(r, `p${i}`, 2400 + i); set(r, "low", 2399);
  assert.equal(r.view("p11", T).rank, "Ace");
  assert.equal(r.view("p11", T + DAY).rank, "Unfallen"); assert.equal(r.view("p0", T + DAY).rank, "Ace"); assert.equal(r.view("low", T + DAY).rank, "Ace");
});
test("boards: order, ties, this week, near you, own row", () => {
  const r = fresh(); for (let i = 0; i < 120; i++) set(r, `w${String(i).padStart(3, "0")}`, 1000 - i, T + i);
  const b = r.board("season", "w110", T + 200);
  assert.equal(b.rows.length, 100); assert.equal(b.me!.place, 111); assert.equal(b.of, 120);
  assert.deepEqual(r.board("near", "w110", T + 200).rows.map((x) => x.place), [109, 110, 111, 112, 113]);
  assert.deepEqual(r.board("near", "w000", T + 200).rows.map((x) => x.place), [1, 2, 3, 4, 5]);
  assert.deepEqual(r.board("near", "nobody", T).rows, []);
  const t = fresh(); set(t, "x", 500, T + 5); set(t, "y", 500, T); set(t, "z", 500, T + 9); t.data.players.z.crowns = 1;
  assert.deepEqual(t.board("season", "", T + 10).rows.map((x) => x.tail), ["z", "y", "x"]);
  const nextMonday = S1 + 7 * DAY; assert.equal(t.board("week", "", nextMonday).rows.length, 0); play(t, { 0: ["y", 1] }, { at: nextMonday + 5 }); assert.deepEqual(t.board("week", "y", nextMonday + 9).rows.map((x) => [x.tail, x.pts]), [["y", 25]]);
});
test("names: rude words, markup and empty names", () => {
  const w = "AAAAwxyz", f = (s: string) => R.cleanName(s, w);
  for (const s of ["FUCK", "f.u.c.k", "sh1tty", "fuuuuck", "", "  ", "<>", "dick", "N4zi"]) assert.match(f(s), /^Player wxyz$/, s);
  for (const s of ["Zoë", "Big Cila", "Peacock", "Player 1", "Grape", "देव", "Scunny", "Randie"]) assert.equal(f(s), s);
  assert.equal(f("a<b>c"), "abc"); assert.equal(f("x".repeat(40)).length, 16);
});
test("the recording: movement is counted per round and slot, each tick once", async () => {
  const f = store(), recs: Buffer[] = [];
  const rec = (tick: number, part: number, phase: number, round: number, move: number[]) => { const b = Buffer.alloc(7 + 80 + 300); b.writeUInt32LE(tick, 0); b[4] = part; b.writeUInt16LE(300, 5); b[17] = phase; b[18] = round; for (const s of move) { b[7 + 16 + 4 * s + (s & 1)] = 200; } b.writeUInt16LE(0xfff, 7 + 64); recs.push(b); };
  rec(1, 0, 5, 1, [0]); for (let t = 2; t < 2002; t++) { rec(t, 0, 6, 1, t % 2 ? [3] : [3, 4]); if (t % 5 === 0) rec(t, 1, 6, 1, [3]); } rec(3000, 0, 6, 2, [4]);
  writeFileSync(f, Buffer.concat(recs)); const x = await readInputs(f);
  assert.deepEqual(x.ticks, [0, 2000, 1, 0, 0]); assert.equal(x.moved[1][3], 2000); assert.equal(x.moved[1][4], 1000); assert.equal(x.moved[1][0], 0); assert.equal(x.moved[2][4], 1);
});

// The game shows the points the moment you are out (client-unity RankClient.cs), from the same cases: pts, best tier, result,
// first match today, outlasted → new total. After a change of the rules: UPDATE=1 node … --test tools/indexer/ranks.test.ts
test("the game's own sums use the same cases", () => {
  const file = new URL("../../client-unity/Assets/_Game/Tests/EditMode/rank-cases.txt", import.meta.url), out: string[] = [];
  for (const pts of [0, 95, 380, 399, 400, 404, 795, 800, 1010, 1210, 1600, 1999, 2000, 2390])
    for (const k of ["r1", "r2", "r3", "third", "second", "crown", "left"] as const)
      for (const [first, beat] of [[false, 0], [true, 0], [true, 2], [false, 9]] as [boolean, number][]) {
        const best = R.tierOf(pts), a = R.award(pts, best, k, { firstToday: first, outlasted: beat });
        out.push([pts, best, k, R.pay(R.tierOf(pts), k), Number(first), beat, a.now, `${R.TIERS[R.tierOf(a.now)]} ${R.stepOf(a.now)}`.trim()].join(","));
      }
  if (process.env.UPDATE) writeFileSync(file, out.join("\n") + "\n");
  assert.equal(readFileSync(file, "utf8"), out.join("\n") + "\n");
});
