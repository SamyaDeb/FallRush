// Is a player card right? (docs/28) Works a card out again from public Solana data only, without our server:
//   1. finds every transaction that changed the card, 2. reads each match it counted, 3. applies the rules again in other
//   code than the program's (the server's ranks.ts / missions.ts / played.ts), 4. compares every number.
//   node --experimental-strip-types tools/cards/check.ts <player wallet> [--missed]
// --missed also looks for finished matches of this player that were never counted (slower). Exit code 1 = it does not match.
import { Connection, PublicKey } from "@solana/web3.js";
import { cardsOf, decodeCard, decodeMatch, seatsOf, weekOfS, OP, P6_DISC, MATCH_DISC, b58, type Card, type MatchPlay } from "../indexer/cards.ts";
import { addResult, newPlayer, dayOf, ITEMS, ROAD } from "../indexer/missions.ts";
import { award, seasonOf, tierOf, type Out } from "../indexer/ranks.ts";

const S1 = Date.UTC(2027, 0, 11), DEPTH = ["r1", "r2", "r3", "third", "second", "crown"];
type Step = { at: string; what: string; sig: string };
/** The card again, from nothing. */
export class Recount {
  p = newPlayer(); pts = 0; best = 0; season = -1; crowns = 0; played = 0; day = -1; gain = new Map<number, number>(); claims = new Set<number>(); cards = 0; imported = 0; importOwned = 0; seen = new Set<string>(); steps: Step[] = [];
  roll(n: number) { if (this.season < 0) this.season = n; while (this.season < n) { this.pts = this.season === 0 ? 0 : Math.floor(this.pts / 2); this.best = tierOf(this.pts); this.crowns = 0; this.played = 0; this.season++; } }
  match(id: string, m: MatchPlay, wallet: string) {
    const all = seatsOf(m), me = all.find((x) => x.wallet === wallet); if (!me || this.seen.has(id)) return null; this.seen.add(id);
    const ms = m.completedAt * 1000, real = all.filter((x) => x.slot !== me.slot && x.ok), day = Math.floor(m.completedAt / 86_400), old = Object.keys(this.p.days).sort();
    if (me.ok) {
      if (old.length >= 2 && !this.p.days[dayOf(ms)] && dayOf(ms) < old[old.length - 2]) { this.p.m++; this.p.r += me.rounds; this.p.f += +me.final; this.p.c += +me.crown; } // a very late match: no daily stamps
      else addResult(this.p, { wallet, rounds: me.rounds, final: me.final, crown: me.crown, friends: real.length > 0 }, ms, "");
    }
    const s = seasonOf(ms, S1), from = this.pts;
    if (!m.unranked && s >= this.season) {
      this.roll(s); const was = this.pts, out = (me.ok ? me.out : "left") as Out;
      this.pts = award(was, this.best, out, { firstToday: day > this.day, outlasted: real.filter((x) => DEPTH.indexOf(x.out) < DEPTH.indexOf(me.out)).length }).now;
      if (me.ok) { this.day = Math.max(this.day, day); this.played++; this.crowns += +me.crown; }
      this.best = Math.max(this.best, tierOf(this.pts)); const w = weekOfS(m.completedAt); this.gain.set(w, (this.gain.get(w) ?? 0) + this.pts - was);
      return `${me.ok ? me.out : "did not play"}, ${from} → ${this.pts} points`;
    }
    return `${me.ok ? me.out : "did not play"}, no rank points`;
  }
  import(d: Buffer, a: Buffer, at: number) {
    const u16 = (o: number) => d.readUInt16LE(o); this.imported = d.readUInt32LE(0); this.importOwned = d.readUInt32LE(20);
    this.p.m += d.readUInt32LE(0); this.p.r += d.readUInt32LE(4); this.p.f += u16(8); this.p.c += u16(10); this.p.stamps += u16(12); this.cards += u16(14);
    for (let i = 0; i < 5; i++) if ((d.readUInt32LE(16) >> i) & 1) this.claims.add(i);
    if (seasonOf(at * 1000, S1) === 0) { this.roll(0); this.pts += u16(24); this.best = Math.max(this.best, d[26], tierOf(this.pts)); this.crowns += u16(28); this.played += u16(30); const w = weekOfS(at); this.gain.set(w, (this.gain.get(w) ?? 0) + a.readInt32LE(0)); }
    if (a[4]) { const t = (this.p.days[dayOf(at * 1000)] ??= { m: 0, r: 0, h: 0 }); t.m += a[4]; t.r += a[5]; t.h += a[6]; } if (a[7] & 1) this.day = Math.max(this.day, Math.floor(at / 86_400));
  }
  /** Every number that is different on the card. */
  diff(c: Card): string[] {
    const bad: string[] = [], eq = (k: string, a: number, b: number) => { if (a !== b) bad.push(`${k}: the card says ${a}, the matches say ${b}`); };
    eq("matches", c.matches, this.p.m); eq("rounds survived", c.rounds, this.p.r); eq("Finals", c.finals, this.p.f); eq("Crowns", c.crowns, this.p.c); eq("stamps", c.stamps, this.p.stamps);
    if (c.started) { eq("rank points", c.pts, this.pts); eq("best rank", c.best, this.best); eq("season", c.season, this.season); eq("season matches", c.seasonMatches, this.played); eq("season Crowns", c.seasonCrowns, this.crowns); }
    for (const w of c.weeks) if (w.week) eq(`points in week ${w.week}`, w.gain, this.gain.get(w.week) ?? 0);
    eq("missions claimed", c.claimed, [...this.claims].reduce((a, i) => a | (1 << i), 0)); eq("week cards claimed", c.cardsClaimed, this.cards);
    // an owned item must come from a claim or from the import
    const prize = [...ROAD.map((x) => x.item as string), "char.tumble"]; let may = this.importOwned; for (const i of this.claims) may |= 1 << ITEMS.findIndex((x) => x.id === prize[i]);
    const extra = ITEMS.filter((_, i) => ((c.owned & ~may) >>> i) & 1).length; if (extra > this.cards) bad.push(`${extra} prizes without a claim`);
    return bad;
  }
}

async function main() {
  const conn = new Connection(process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com", "confirmed"), program = new PublicKey(process.env.FALL_RUSH_PROGRAM_ID ?? "4yehffTS5zxw9vqHpmiAgxoqqUDBVgrCTyH5eyL4Dsk4"), C = cardsOf(program);
  const arg = process.argv[2]; if (!arg) { console.error("usage: node --experimental-strip-types tools/cards/check.ts <player wallet> [--missed]"); process.exit(2); }
  const wallet = new PublicKey(arg), key = C.card(wallet), info = await conn.getAccountInfo(key);
  if (!info) { console.log("This wallet has no card: none of its matches were counted."); return; }
  const c = decodeCard(info.data as Buffer), r = new Recount(), sigs: string[] = [];
  for (let before: string | undefined; ;) { const x = await conn.getSignaturesForAddress(key, { limit: 1000, before }); sigs.push(...x.filter((y) => !y.err).map((y) => y.signature)); if (x.length < 1000) break; before = x[x.length - 1].signature; }
  for (const sig of sigs.reverse()) {
    const t = await conn.getTransaction(sig, { maxSupportedTransactionVersion: 0 }); if (!t) throw new Error("this RPC no longer has transaction " + sig);
    const keys = t.transaction.message.getAccountKeys();
    for (const ix of t.transaction.message.compiledInstructions) {
      const d = Buffer.from(ix.data), a = (i: number) => keys.get(ix.accountKeyIndexes[i])!; if (!keys.get(ix.programIdIndex)!.equals(program) || !d.subarray(0, 8).equals(P6_DISC)) continue;
      const on = ix.accountKeyIndexes.some((i) => keys.get(i)!.equals(key)); if (!on) continue;
      let what: string | null = null;
      if (d[8] === OP.SCORE) { const m = await conn.getAccountInfo(a(1)); if (!m?.owner.equals(program)) throw new Error("match " + a(1).toBase58() + " is gone"); const x = r.match(a(1).toBase58(), decodeMatch(m.data as Buffer), arg); if (x) what = `match ${a(1).toBase58()}: ${x}`; }
      if (d[8] === OP.CLAIM) { const n = Number(d.readBigUInt64LE(9)); if (n === 16) r.cards++; else r.claims.add(n); what = `claimed ${n === 16 ? "week card " + r.cards : ROAD[n]?.title ?? "Tumble"}`; }
      if (d[8] === OP.IMPORT) { r.import(d.subarray(25, 57), d.subarray(9, 17), t.blockTime!); what = `imported from our old server record: ${r.imported} matches (these cannot be proven)`; }
      if (what) { const at = new Date((t.blockTime ?? 0) * 1000).toISOString().slice(0, 16); r.steps.push({ at, what, sig }); console.log(at, what); }
    }
  }
  const bad = r.diff(c);
  console.log(`\nCard ${key.toBase58()}: ${c.pts} points, ${c.matches} matches (${c.importedMatches} imported), ${c.crowns} Crowns, ${ITEMS.filter((_, i) => (c.owned >>> i) & 1).map((x) => x.name).join(", ") || "no prizes"}`);
  if (process.argv.includes("--missed")) {
    let n = 0;
    for (let s = 0; s < 12; s++) for (const x of await conn.getProgramAccounts(program, { filters: [{ memcmp: { offset: 0, bytes: b58(MATCH_DISC) } }, { memcmp: { offset: 295 + 209 + 32 * s, bytes: arg } }] })) {
      const m = decodeMatch(x.account.data as Buffer); if (m.status === 5 && m.fullChain && m.playWritten && m.inputs.ticks[1] && !((m.scored >> s) & 1) && seatsOf(m).find((y) => y.slot === s)?.ok) { n++; console.log(`not counted yet: ${x.pubkey.toBase58()} (anyone can: tools/cards/score.ts)`); }
    }
    if (!n) console.log("No finished match of this player is missing.");
  }
  if (bad.length) { console.log("DOES NOT MATCH:\n  " + bad.join("\n  ")); process.exitCode = 1; } else console.log("OK: every number on the card follows from the matches, claims and import above.");
}
if (import.meta.url === `file://${process.argv[1]}`) await main();
