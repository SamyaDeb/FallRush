// One time, after the program upgrade (docs/28): puts the old server record (missions.json + ranks.json) on the cards, then
// compares what every player sees before and after. The program marks a card as imported, takes an import once, and refuses
// all of them from a week into Season 1 on.
//   node --experimental-strip-types tools/cards/import.ts <archive dir> [--send | --compare]     (neither: only shows the plan)
//   PAYER=<game authority keypair.json>; safe to run again: cards already imported are skipped. Exit code 1 = not everybody
//   is imported, or somebody would see another number. Run it while no match is being played.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { Connection, Keypair, PublicKey, sendAndConfirmTransaction, Transaction } from "@solana/web3.js";
import { cardsOf, decodeCard, importData, missionPlayer, weekOfS, type Card } from "../indexer/cards.ts";
import { Missions, newPlayer, viewOf } from "../indexer/missions.ts";
import { Ranks } from "../indexer/ranks.ts";
const dir = process.argv[2], send = process.argv.includes("--send"), json = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8"));
const conn = new Connection(process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com", "confirmed"), program = new PublicKey(process.env.FALL_RUSH_PROGRAM_ID ?? "4yehffTS5zxw9vqHpmiAgxoqqUDBVgrCTyH5eyL4Dsk4"), C = cardsOf(program);
const M = json("missions.json").players, R = json("ranks.json").players, todo: PublicKey[] = [], nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (const w of new Set([...Object.keys(M), ...Object.keys(R)])) { if (!((M[w]?.m ?? 0) > 0 || (R[w]?.pts ?? 0) > 0 || (R[w]?.matches ?? 0) > 0)) continue; try { todo.push(new PublicKey(w)); } catch { console.warn("not a wallet:", w); } }
const read = async () => { const out: (Card | null)[] = []; for (let i = 0; i < todo.length; i += 100) out.push(...(await conn.getMultipleAccountsInfo(todo.slice(i, i + 100).map(C.card))).map((x) => (x?.owner.equals(program) ? decodeCard(x.data as Buffer) : null))); return out; };
const cards = await read(), left = todo.map((w, i) => ({ w, c: cards[i] })).filter((x) => !x.c?.imported);
const rent = (await conn.getMinimumBalanceForRentExemption(256)) / 1e9, fresh = left.filter((x) => !x.c).length;
console.log(`${todo.length} players with a match, ${todo.length - left.length} already imported, ${left.length} to do (${fresh} new cards, ${(fresh * rent).toFixed(3)} SOL of rent)`);
if (send) {
  const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(process.env.PAYER!, "utf8")))); let n = 0;
  const go = (tx: Transaction) => sendAndConfirmTransaction(conn, tx, [payer], { maxRetries: 5 });
  for (let i = 0; i < left.length; i += 4) {
    const part = left.slice(i, i + 4), tx = new Transaction().add(...part.flatMap((x) => { const k = x.w.toBase58(); return [...(x.c ? [] : [C.initCard(payer.publicKey, x.w)]), C.importCard(payer.publicKey, x.w, importData(M[k] ?? newPlayer(), R[k] ?? null))]; }));
    try { await go(tx); n += part.length; } catch (e: any) { console.error("failed, run again:", part.map((x) => x.w.toBase58()).join(" "), String(e?.message ?? e).slice(0, 200)); }
    await nap(400);
  }
  console.log(`imported ${n} of ${left.length}`); if (n < left.length) process.exit(1);
  // this week's public top 20
  const wk = weekOfS(Date.now() / 1000), up = (await read()).filter((c): c is Card => !!c && c.weeks.some((x) => x.week === wk && x.gain > 0)).map((c) => new PublicKey(c.wallet));
  if (up.length && !(await conn.getAccountInfo(C.week(wk)))) await go(new Transaction().add(C.openWeek(payer.publicKey, wk)));
  for (let i = 0; i < up.length; i += 12) { await go(new Transaction().add(C.syncWeek(payer.publicKey, wk, up.slice(i, i + 12)))); await nap(400); }
  console.log(`week board: ${up.length} players`);
}
if (send || process.argv.includes("--compare")) {
  const now = Date.now(), s1 = process.env.RANKS_SEASON1 ? Date.parse(process.env.RANKS_SEASON1 + "T00:00:00Z") : Date.UTC(2027, 0, 11), after = await read(), old = new Missions(join(dir, "missions.json"));
  const before = new Ranks(join(dir, "ranks.json"), s1), then = new Ranks(join(dir, "ranks.json"), s1); then.chain = new Map(after.filter((c): c is Card => !!c).map((c) => [c.wallet, c]));
  let bad = 0; const same = (who: string, a: any, b: any) => { for (const k of Object.keys(a)) if (k !== "chain" && !isDeepStrictEqual(a[k], b[k])) { bad++; console.log(`DIFFERENT ${who} ${k}: before ${JSON.stringify(a[k])?.slice(0, 200)} after ${JSON.stringify(b[k])?.slice(0, 200)}`); } };
  todo.forEach((w, i) => { const k = w.toBase58(); same(k, viewOf(old.data.players[k] ?? newPlayer(), now), viewOf(missionPlayer(after[i], old.data.players[k]), now)); same(k, before.view(k, now), then.view(k, now)); });
  for (const b of ["season", "week"] as const) same(b + " board", before.board(b, "", now), then.board(b, "", now));
  console.log(bad ? `${bad} differences: do not switch the cards on` : `SAME: all ${todo.length} players see exactly what they saw before (points, rank, place, Crowns, missions, prizes, chest, both boards)`); if (bad) process.exitCode = 1;
}
