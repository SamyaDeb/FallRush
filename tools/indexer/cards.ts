// Player cards on Solana (docs/28; programs/fall_rush/src/cards.rs): addresses, decoding, instructions, and what the
// server needs to show them. The program works out every number on a card; this file only reads, pays fees and sends.
// Used by the keeper, the indexer, tools/cards/*.ts. No secrets here.
import { createHash } from "node:crypto";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, type AccountMeta } from "@solana/web3.js";
import { ITEMS, SURPRISES, type Player as MissionPlayer, newPlayer, dayOf } from "./missions.ts";
import { lastPlayed, type Inputs } from "./played.ts";
import { DEPTH, outOf, type Out } from "./ranks.ts";

export const OP = { WRITE_PLAY: 20, MARK_UNRANKED: 21, INIT_CARD: 22, SCORE: 23, CLAIM: 24, IMPORT: 25, OPEN_WEEK: 26, SYNC_WEEK: 27 } as const;
const disc = (kind: string, name: string) => createHash("sha256").update(`${kind}:${name}`).digest().subarray(0, 8);
export const P6_DISC = disc("global", "p6"), CARD_DISC = disc("account", "PlayerCard"), MATCH_DISC = disc("account", "Match");
/** Mission id ↔ the number the program uses (16 = the next full week card). */
export const MISSION_NO: Record<string, number> = { first: 0, round1: 1, round5: 2, final: 3, tumble: 4 };
export const missionNo = (id: string) => MISSION_NO[id] ?? (/^card\.\d{1,5}$/.test(id) ? 16 : -1);

const r_ = (pubkey: PublicKey): AccountMeta => ({ pubkey, isSigner: false, isWritable: false });
const w_ = (pubkey: PublicKey): AccountMeta => ({ pubkey, isSigner: false, isWritable: true });
const u32le = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const DAY = 86_400, WEEK = 7 * DAY, MONDAY0 = 4 * DAY;
export const weekOfS = (s: number) => Math.floor((s - MONDAY0) / WEEK);

// ------------------------------------------------------------------ decoding
export type Card = {
  wallet: string; lastAt: number; ptsAt: number; season: number; pts: number; seasonMatches: number; seasonCrowns: number; prevSeason: number; prevPts: number; rankDay: number;
  stamps: number; matches: number; rounds: number; finals: number; crowns: number; claimed: number; owned: number; cardsClaimed: number; socks: number;
  days: { day: number; m: number; r: number; h: number }[]; weeks: { week: number; gain: number }[]; importedMatches: number; importedOwned: number; best: number; prevBest: number; started: boolean; imported: boolean;
};
export function decodeCard(d: Buffer): Card {
  if (d.length < 256 || !d.subarray(0, 8).equals(CARD_DISC)) throw new Error("not a player card");
  const u = (o: number) => d.readUInt32LE(8 + o), i = (o: number) => d.readInt32LE(8 + o), h = (o: number) => d.readUInt16LE(8 + o);
  return {
    wallet: new PublicKey(d.subarray(8, 40)).toBase58(), lastAt: Number(d.readBigInt64LE(40)), ptsAt: Number(d.readBigInt64LE(48)),
    season: u(48), pts: i(52), seasonMatches: u(56), seasonCrowns: u(60), prevSeason: u(64), prevPts: i(68), rankDay: u(72),
    stamps: u(76), matches: u(80), rounds: u(84), finals: u(88), crowns: u(92), claimed: u(96), owned: u(100), cardsClaimed: u(104), socks: u(108),
    days: [112, 124].map((o) => ({ day: u(o), m: h(o + 4), r: h(o + 6), h: h(o + 8) })), weeks: [136, 144].map((o) => ({ week: u(o), gain: i(o + 4) })),
    importedMatches: u(168), importedOwned: u(172), best: d[8 + 176], prevBest: d[8 + 177], started: !!(d[8 + 178] & 1), imported: !!(d[8 + 178] & 2),
  };
}
/** What a committed Match says about its players (offsets include the 8-byte account tag). */
export type MatchPlay = { status: number; unranked: boolean; fullChain: boolean; receipt: boolean; playWritten: boolean; scored: number; round: number; champion: number; humanMask: number; wallets: string[]; placements: number[]; elim: number[]; inputs: Inputs; completedAt: number };
export function decodeMatch(d: Buffer): MatchPlay {
  if (!d.subarray(0, 8).equals(MATCH_DISC)) throw new Error("not a match");
  const R = 295, S = R + 801, h = (o: number) => d.readUInt16LE(o), f = d[27];
  return {
    status: d[26], unranked: !!(f & 1), fullChain: !!(f & 0x20) && !(f & 0x40), receipt: !!(d[R] & 1), playWritten: d[S] >= 1, scored: h(S + 2), round: d[129], champion: d[294], humanMask: h(R + 4),
    wallets: Array.from({ length: 12 }, (_, s) => new PublicKey(d.subarray(R + 209 + 32 * s, R + 241 + 32 * s)).toBase58()), placements: [...d.subarray(R + 593, R + 605)],
    elim: Array.from({ length: 12 }, (_, s) => (d[214 + 4 * s] === 3 ? d[215 + 4 * s] : 0)), completedAt: Number(d.readBigInt64LE(R + 1089 + 16)),
    inputs: { ticks: [0, ...[0, 1, 2, 3].map((r) => h(S + 8 + 2 * r))], moved: [Array(12).fill(0), ...[0, 1, 2, 3].map((r) => Array.from({ length: 12 }, (_, s) => h(S + 16 + 8 * s + 2 * r)))] },
  };
}
/** A result after the "never past the first round you did not play" rule, with what the missions count of it. */
export function countsAs(real: Exclude<Out, "left">, last: number) {
  const out = outOf(real, last), d = out === "left" ? 0 : DEPTH.indexOf(out);
  return { ok: out !== "left", out, rounds: d === 5 ? 4 : Math.min(3, d), final: d >= 3, crown: d === 5 };
}
/** Same rules as cards.rs play_of, in the server's own code. */
export function seatsOf(m: MatchPlay) {
  return [...Array(12).keys()].filter((s) => (m.humanMask >> s) & 1).map((s) => {
    const crown = m.champion === s, e = m.elim[s], final = crown || (m.round >= 4 && !(e >= 1 && e <= 3));
    const rounds = crown ? 4 : final ? 3 : Math.min(3, Math.max(0, e - 1));
    const real = crown ? "crown" : final ? (m.placements[1] === s ? "second" : "third") : (["r1", "r2", "r3"] as const)[Math.min(2, rounds)];
    return { slot: s, wallet: m.wallets[s], ...countsAs(real, lastPlayed(m.inputs, s, Math.min(4, rounds + 1, Math.max(1, m.round))).last) };
  });
}

// ------------------------------------------------------------------ addresses and instructions
export function cardsOf(program: PublicKey) {
  const at = (...s: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(s, program)[0];
  const card = (w: PublicKey) => at(Buffer.from("card"), w.toBuffer()), week = (n: number) => at(Buffer.from("week"), u32le(n)), config = at(Buffer.from("config"));
  const ix = (signer: PublicKey, op: number, a: number | bigint, data: Uint8Array | null, accs: AccountMeta[]) => {
    const d = Buffer.alloc(57); P6_DISC.copy(d); d[8] = op; d.writeBigUInt64LE(BigInt(a), 9); if (data) Buffer.from(data).copy(d, 25);
    return new TransactionInstruction({ programId: program, keys: [{ pubkey: signer, isSigner: true, isWritable: true }, ...accs], data: d });
  };
  return {
    card, week, config, ix,
    writePlay: (s: PublicKey, match: PublicKey, arena: PublicKey, inputs: PublicKey[]) => ix(s, OP.WRITE_PLAY, 0, null, [w_(match), r_(arena), ...inputs.map(r_)]),
    markUnranked: (s: PublicKey, match: PublicKey) => ix(s, OP.MARK_UNRANKED, 0, null, [r_(config), w_(match)]),
    initCard: (s: PublicKey, w: PublicKey) => ix(s, OP.INIT_CARD, 0, null, [w_(card(w)), r_(w), r_(SystemProgram.programId)]),
    openWeek: (s: PublicKey, n: number) => ix(s, OP.OPEN_WEEK, n, null, [w_(week(n)), r_(SystemProgram.programId)]),
    score: (s: PublicKey, match: PublicKey, n: number, ws: PublicKey[]) => ix(s, OP.SCORE, 0, null, [w_(match), w_(week(n)), ...ws.map((x) => w_(card(x)))]),
    syncWeek: (s: PublicKey, n: number, ws: PublicKey[]) => ix(s, OP.SYNC_WEEK, 0, null, [w_(week(n)), ...ws.map((x) => r_(card(x)))]),
    importCard: (s: PublicKey, w: PublicKey, x: { data: Uint8Array; a: bigint }) => ix(s, OP.IMPORT, x.a, x.data, [r_(config), w_(card(w))]),
  };
}

/** Counts a finished match on the cards of its players: makes the cards that are missing (only for somebody who really
 * played), then SCORE. Anyone can run it; the program counts a match once. */
export async function scoreMatch(conn: Connection, program: PublicKey, match: PublicKey, payer: PublicKey, send: (ixs: TransactionInstruction[], what: string) => Promise<string>, waitMs = 0) {
  const C = cardsOf(program), out: { sigs: string[]; cards: string[]; skip?: string } = { sigs: [], cards: [] };
  const ours = (i: { owner: PublicKey } | null) => !!i?.owner.equals(program);
  let info = await conn.getAccountInfo(match, "confirmed"); // (right after a match it can take a moment to come back from the rollup)
  for (const t = Date.now(); !ours(info) && Date.now() - t < waitMs; info = await conn.getAccountInfo(match, "confirmed")) await new Promise((r) => setTimeout(r, 1000));
  if (!info || !ours(info)) throw new Error("the match is not back on Solana yet");
  const m = decodeMatch(info.data as Buffer);
  if (m.status !== 5 || !m.fullChain || !m.receipt || !m.playWritten || !m.inputs.ticks[1]) return { ...out, skip: "no play counts" };
  const seats = seatsOf(m).filter((x, i, all) => !((m.scored >> x.slot) & 1) && x.wallet !== PublicKey.default.toBase58() && all.findIndex((y) => y.wallet === x.wallet) === i);
  if (!seats.length) return { ...out, skip: "nobody to count" };
  const wk = weekOfS(m.completedAt), keys = seats.map((x) => new PublicKey(x.wallet));
  const infos = await conn.getMultipleAccountsInfo([C.week(wk), ...keys.map(C.card)], "confirmed"), have = infos.slice(1).map(ours);
  // (somebody who did not really play and has no card: nothing to write, nothing to lose)
  const go = seats.map((x, i) => ({ ...x, key: keys[i], have: have[i] })).filter((x) => x.have || x.ok);
  const need = go.filter((x) => !x.have).map((x) => C.initCard(payer, x.key));
  // (a board opens only around its own week; an older match still counts on the cards)
  if (!infos[0] && !m.unranked && go.length && Math.abs(wk - weekOfS(Date.now() / 1000)) <= 1) need.unshift(C.openWeek(payer, wk));
  for (let i = 0; i < need.length; i += 5) out.sigs.push(await send(need.slice(i, i + 5), "init_cards"));
  // a sender may return before everybody sees the new accounts: the next transaction would be refused
  const made = need.map((x) => x.keys.find((k) => k.isWritable && !k.isSigner)!.pubkey);
  for (const t = Date.now(); made.length && !(await conn.getMultipleAccountsInfo(made, "confirmed")).every(ours);) {
    if (Date.now() - t > 30_000) throw new Error("the new cards do not show on Solana yet");
    await new Promise((r) => setTimeout(r, 400));
  }
  for (let i = 0; i < go.length; i += 12) out.sigs.push(await send([C.score(payer, match, wk, go.slice(i, i + 12).map((x) => x.key))], "score_match"));
  out.cards = go.map((x) => x.wallet);
  return out;
}

// ------------------------------------------------------------------ the one-time import of the old server record
export type OldRank = { pts: number; best: number; season: number; crowns: number; matches: number; day: string; week: number; gain: number };
/** Everything a player sees: totals, prizes, points, this season's Crowns and matches, this week's gain, today's missions. */
export function importData(m: MissionPlayer, rank: OldRank | null, now = Date.now()): { data: Buffer; a: bigint } {
  const d = Buffer.alloc(32), c = Object.entries(m.claims), u16 = (v: number, o: number) => d.writeUInt16LE(Math.min(65_535, v), o);
  d.writeUInt32LE(m.m, 0); d.writeUInt32LE(m.r, 4); u16(m.f, 8); u16(m.c, 10); u16(m.stamps, 12); u16(c.filter(([id]) => id.startsWith("card.")).length, 14);
  d.writeUInt32LE(c.reduce((a, [id]) => (MISSION_NO[id] === undefined ? a : (a | (1 << MISSION_NO[id])) >>> 0), 0), 16);
  d.writeUInt32LE(c.reduce((a, [, x]) => { const i = ITEMS.findIndex((t) => t.id === x.item); return i < 0 ? a : (a | (1 << i)) >>> 0; }, 0), 20);
  if (rank && rank.season === 0) { u16(rank.pts, 24); d[26] = rank.best; u16(rank.crowns, 28); u16(rank.matches, 30); }
  d[27] = Math.min(255, c.filter(([, x]) => x.item === "sock").length);
  const a = Buffer.alloc(8), t = m.days[dayOf(now)];
  if (rank?.season === 0 && rank.week === weekOfS(now / 1000)) a.writeInt32LE(rank.gain, 0);
  if (t) { a[4] = Math.min(255, t.m); a[5] = Math.min(255, t.r); a[6] = Math.min(255, t.h); }
  if (rank?.day === dayOf(now)) a[7] = 1;
  return { data: d, a: a.readBigUInt64LE(0) };
}

// ------------------------------------------------------------------ server side: cached cards, views, the claim relay
const ownedItems = (c: Card) => ITEMS.filter((_, i) => (c.owned >>> i) & 1).map((x) => x.id);
/** A card in the shape missions.ts shows. `old` = this server's notes: which surprise came from which week card, what was
 * opened in the chest (only looks), and which matches it has seen. */
export function missionPlayer(c: Card | null, old: MissionPlayer | undefined, now = Date.now()): MissionPlayer {
  const p = newPlayer(); p.last = old?.last ?? [];
  if (!c) return p;
  Object.assign(p, { m: c.matches, r: c.rounds, f: c.finals, c: c.crowns, stamps: c.stamps });
  for (const d of c.days) if (d.day) p.days[dayOf(d.day * DAY * 1000)] = { m: d.m, r: d.r, h: d.h };
  const note = old?.claims ?? {}, at = c.lastAt * 1000 || now;
  const item: Record<string, string> = { first: "title.fresh", round1: "puff.mint", round5: "confetti.star", final: "title.finalist", tumble: "char.tumble" };
  for (const [id, n] of Object.entries(MISSION_NO)) if ((c.claimed >>> n) & 1) p.claims[id] = { at, ...note[id], item: item[id] };
  // surprises: as noted when they were claimed here, else in the order of the list
  const own = ownedItems(c).filter((x) => SURPRISES.includes(x)), taken = new Set<string>();
  const ids = Array.from({ length: c.cardsClaimed }, (_, i) => `card.${i + 1}`);
  for (const id of ids) { const x = note[id]; if (x && (x.item === "sock" || (own.includes(x.item) && !taken.has(x.item)))) { p.claims[id] = { ...x }; taken.add(x.item); } }
  const rest = own.filter((x) => !taken.has(x));
  for (const id of ids) p.claims[id] ??= { at, item: rest.shift() ?? "sock" };
  return p;
}

export class Cards {
  readonly conn: Connection; readonly program: PublicKey; readonly payer: Keypair | null; readonly C: ReturnType<typeof cardsOf>;
  private map = new Map<string, Card>(); private ones = new Map<string, number>(); private at = 0; private busy: Promise<void> | null = null; loaded = false;
  constructor(conn: Connection, program: PublicKey, payer: Keypair | null) { this.conn = conn; this.program = program; this.payer = payer; this.C = cardsOf(program); }
  /** Every card, read again at most every 30 s; an unreachable RPC keeps the last answer. */
  async all(maxAge = 30_000): Promise<Map<string, Card>> {
    if (Date.now() - this.at > maxAge && !this.busy) {
      this.at = Date.now();
      this.busy = this.conn.getProgramAccounts(this.program, { commitment: "confirmed", filters: [{ dataSize: 256 }, { memcmp: { offset: 0, bytes: b58(CARD_DISC) } }] })
        .then((xs) => { const m = new Map<string, Card>(); for (const x of xs) { const c = decodeCard(x.account.data as Buffer), now = this.map.get(c.wallet); m.set(c.wallet, now && now.lastAt > c.lastAt ? now : c); } this.map = m; this.loaded = true; })
        .catch((e) => { console.warn("[cards] read", String(e?.message ?? e).slice(0, 160)); this.at = Date.now() - maxAge + 5000; }).finally(() => { this.busy = null; });
    }
    if (!this.loaded && this.busy) await this.busy;
    return this.map;
  }
  async one(wallet: string, maxAge = 3000): Promise<Card | null> {
    if (Date.now() - (this.ones.get(wallet) ?? 0) > maxAge) {
      const i = await this.conn.getAccountInfo(this.C.card(new PublicKey(wallet)), "confirmed").catch((e) => { if (this.map.has(wallet) && maxAge) return undefined; throw e; });
      if (i === undefined) return this.map.get(wallet)!; // Solana did not answer: what we read last
      if (i?.owner.equals(this.program)) this.map.set(wallet, decodeCard(i.data as Buffer));
      if (this.ones.size > 5000) this.ones.clear();
      this.ones.set(wallet, Date.now());
    }
    return this.map.get(wallet) ?? null;
  }
  forget(wallet?: string) { if (wallet) this.ones.delete(wallet); else this.ones.clear(); }

  /** What a browser needs to build its claim: who pays the fee, and a fresh blockhash. */
  private hash = { at: 0, v: "" };
  async ticket() {
    if (!this.payer) return null;
    if (Date.now() - this.hash.at > 10_000) this.hash = { at: Date.now(), v: (await this.conn.getLatestBlockhash("confirmed")).blockhash };
    return { payer: this.payer.publicKey.toBase58(), blockhash: this.hash.v };
  }
  /** Adds our signature as the fee payer, but only to this exact claim: one CLAIM by `wallet` on its own card. */
  check(raw: string, wallet: string, no: number): Transaction {
    if (typeof raw !== "string" || raw.length > 2000) throw new Error("bad claim");
    const tx = Transaction.from(Buffer.from(raw, "base64")), ix = tx.instructions[0], w = new PublicKey(wallet);
    const want = this.C.ix(w, OP.CLAIM, no, null, [w_(this.C.card(w))]);
    const same = tx.instructions.length === 1 && !!this.payer && tx.feePayer?.equals(this.payer.publicKey) && !w.equals(this.payer.publicKey) && ix.programId.equals(want.programId)
      && ix.data.equals(want.data) && ix.keys.length === 2 && ix.keys.every((k, i) => k.pubkey.equals(want.keys[i].pubkey)) && tx.signatures.length === 2;
    if (!same) throw new Error("bad claim");
    tx.partialSign(this.payer!);
    if (!tx.verifySignatures()) throw new Error("bad signature");
    return tx;
  }
  async relay(tx: Transaction): Promise<string> {
    const raw = tx.serialize(), sig = await this.conn.sendRawTransaction(raw, { maxRetries: 5, preflightCommitment: "confirmed" });
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 400));
      const st = (await this.conn.getSignatureStatuses([sig]).catch(() => null))?.value[0];
      if (st?.err) throw new Error("the claim was refused on Solana");
      if (st && st.confirmationStatus !== "processed") return sig;
    }
    throw new Error("Solana did not confirm the claim in time: try again");
  }
}
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function b58(b: Uint8Array): string {
  let n = BigInt("0x" + Buffer.from(b).toString("hex")), s = "";
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const x of b) { if (x) break; s = "1" + s; }
  return s;
}
