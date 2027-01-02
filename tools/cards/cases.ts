// Shared cases for docs/28: random seasons of matches, counted by the SERVER's code (ranks.ts, missions.ts, played.ts).
// `cards::tests::same_as_the_server` in the program replays them and must reach the same cards. Times are in order.
//   node --experimental-strip-types --no-warnings tools/cards/cases.ts > tools/cards/cases.json
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Ranks } from "../indexer/ranks.ts";
import { addResult, newPlayer, resultsOf, type Player } from "../indexer/missions.ts";
import { lastPlayed, noInputs } from "../indexer/played.ts";
import { countsAs } from "../indexer/cards.ts";

let x = 20270102;
const rnd = (n: number) => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return Math.floor((x / 0x80000000) * n); };
const S1 = Date.UTC(2027, 0, 11), dir = mkdtempSync(join(tmpdir(), "cards-")), ranks = new Ranks(join(dir, "r.json"), S1);
const miss: Record<string, Player> = {}, W = 9, out: any[] = [];
let at = Date.UTC(2027, 0, 8) / 1000;
for (let k = 0; k < 900; k++) {
  at += rnd(16) ? 200 + rnd(3600) : 20_000 + rnd(120_000);
  if (k === 600) at += 5 * 7 * 86_400; // a long break: a whole season without a match
  const humans = [...Array(W).keys()].sort(() => rnd(3) - 1).slice(0, 1 + (rnd(3) ? 0 : rnd(4)));
  if (!humans.includes(8) && rnd(3)) humans[0] = 8; // one strong regular reaches the top rank
  // slots 0..11; who leaves in which round: 4 in round 1, 3 in round 2, 2 in round 3, 2 in the Final
  const order = [...Array(12).keys()]; for (let i = 11; i > 0; i--) { const j = rnd(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  // better players are likelier to come far, so that the higher ranks get cases too
  const slotOf: Record<number, number> = {}; for (const h of humans) { const good = rnd(10) < h; let i; let n = 0; do i = n++ ? rnd(12) : h >= 7 && rnd(12) ? (h === 8 ? 11 : 10) : h >= 7 ? 8 + rnd(4) : good ? 7 + rnd(5) : rnd(12); while (Object.values(slotOf).includes(order[i])); slotOf[h] = order[i]; }
  const elim = Array(12).fill(0); order.forEach((s, i) => { elim[s] = i < 4 ? 1 : i < 7 ? 2 : i < 9 ? 3 : i < 11 ? 4 : 0; });
  const champion = order[11], placements = [champion, order[10], order[9], ...Array(9).fill(255)];
  const inputs = noInputs(); for (let r = 1; r <= 4; r++) inputs.ticks[r] = [0, 3000, 2500, 2700, 1800][r] + rnd(900);
  const humanMask = humans.reduce((m, h) => m | (1 << slotOf[h]), 0), wallets = Array(12).fill(-1);
  for (const h of humans) {
    const s = slotOf[h], last = elim[s] || 4, idle = rnd(h === 8 ? 25 : 7) === 0, short = rnd(h === 8 ? 30 : 9) === 0, leaves = rnd(h === 8 ? 40 : 6) === 0 ? 1 + rnd(4) : 9; wallets[s] = h;
    for (let r = 1; r <= last; r++) inputs.moved[r][s] = r >= leaves ? 0 : idle ? rnd(60) : short && r === last ? rnd(120) : Math.floor((inputs.ticks[r] * (5 + rnd(90))) / 100);
  }
  const win = (r: number) => elim.reduce((m, e, s) => (e === 0 || e > r ? m | (1 << s) : m), 0), ranked = rnd(12) > 0;
  const id = `m${k}`, name = (i: number) => `w${i}`;
  const s: any = { doneAt: at * 1000, matchHex: id, judge: !ranked, receipt: { status: 5, trust: 6, humanMask, champion, placements, wallets: wallets.map((w) => (w < 0 ? "bot" : name(w))),
    markets: [null, null, ...[1, 2, 3].map((r) => ({ status: 3, winners: win(r) }))] } };
  const roster = Array.from({ length: 12 }, () => ({ name: "P" }));
  ranks.ingest(id, s, inputs, { roster });
  const real = resultsOf(s)!.map((r) => { const sl = wallets.indexOf(Number(r.wallet.slice(1))), out = r.crown ? "crown" : r.final ? (placements[1] === sl ? "second" : "third") : (["r1", "r2", "r3"] as const)[r.rounds];
    return { wallet: r.wallet, ...countsAs(out, lastPlayed(inputs, sl, Math.min(4, r.rounds + 1)).last) }; }).filter((r) => r.ok);
  for (const r of real) addResult((miss[r.wallet] ??= newPlayer()), { ...r, friends: real.length > 1 }, at * 1000, id);
  const p = (ranks as any).data.players;
  out.push({ at, ranked, champion, elim, placements, wallets, ticks: inputs.ticks.slice(1), moved: Array.from({ length: 12 }, (_, s) => [1, 2, 3, 4].map((r) => inputs.moved[r][s])),
    want: humans.map((h) => { const a = p[name(h)], m = miss[name(h)] ?? newPlayer(); return { w: h, pts: a?.pts ?? 0, best: a?.best ?? 0, season: a?.season ?? -1, gain: a?.gain ?? 0, crowns: a?.crowns ?? 0, played: a?.matches ?? 0, m: m.m, r: m.r, f: m.f, c: m.c, stamps: m.stamps }; }) });
}
rmSync(dir, { recursive: true });
console.log("[\n" + out.map((o) => JSON.stringify(o)).join(",\n") + "\n]");
console.error("top points", Math.max(...out.flatMap((o) => o.want.map((w: any) => w.pts))), "results", out.flatMap((o) => o.want).length);
