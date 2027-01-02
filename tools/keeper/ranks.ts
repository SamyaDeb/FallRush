// Ranks on Solana (docs/23 §9, programs/fall_rush/src/rank.rs): after a match is finalized the keeper writes every real
// player's points into their own account (PDA ["rank", wallet]). The program reads the result from the finished match and
// does the sums; the keeper only says which round each player really played last (from the match's recording).
// The same checks as the server's own count (tools/indexer/ranks.ts entriesOf): judge and private rooms give no points.
import { PublicKey, SystemProgram } from "@solana/web3.js";
import type { AccountMeta, TransactionInstruction } from "@solana/web3.js";
import { existsSync, readFileSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { entriesOf, seasonOf, type OnChain, type Player } from "../indexer/ranks.ts";
import { lastPlayed, readInputs, type Inputs } from "../indexer/played.ts";
import { base, wallet, pda, PROGRAM_ID, sendBase, cu, log } from "./lib.ts";
import { p6Ix } from "./p6.ts";

export const OP_INIT_RANK = 17, OP_RECORD_RANK = 18, LINES = 8;
/** New accounts cost about 0.0045 SOL each: below this balance only players who already have one are written. */
const MIN_LAMPORTS = Number(process.env.RANKS_MIN_LAMPORTS ?? 300_000_000);
const SEASON1 = Date.parse(`${process.env.RANKS_SEASON1 ?? "2027-01-11"}T00:00:00Z`);
const DAY = 86_400_000;
export const rankPda = (w: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("rank"), w.toBuffer()], PROGRAM_ID)[0];

export type RankAcc = { wallet: string; points: number; best: number; season: number; crowns: number; matches: number; lines: { match: string; at: number; from: number; to: number; out: number; outlasted: number }[] };
/** PlayerRank (8 B discriminator, then `#[repr(C)]`). */
export function decodeRank(d: Buffer): RankAcc {
  const o = 8, key = (at: number) => new PublicKey(d.subarray(at, at + 32)).toBase58();
  const lines = Array.from({ length: LINES }, (_, i) => o + 56 + 56 * i).filter((x) => d.readBigInt64LE(x + 32) > 0n)
    .map((x) => ({ match: key(x), at: Number(d.readBigInt64LE(x + 32)) * 1000, from: d.readUInt32LE(x + 40), to: d.readUInt32LE(x + 44), out: d[x + 48], outlasted: d[x + 49] }));
  return { wallet: key(o), points: d.readUInt32LE(o + 32), season: d.readUInt16LE(o + 44), crowns: d.readUInt16LE(o + 46), matches: d.readUInt16LE(o + 48), best: d[o + 50], lines };
}
/** What a player brings along when their account is made: the points the server counted so far (this season's). */
export function startOf(p: Player | undefined, now: number): { points: number; b: bigint } {
  if (!p) return { points: 0, b: 0n };
  let { pts, season } = p; const n = seasonOf(now, SEASON1), same = season === n;
  while (season < n) { pts = season === 0 ? 0 : Math.floor(pts / 2); season++; }
  const day = Math.floor((Date.parse(`${p.day}T00:00:00Z`) || 0) / DAY);
  return { points: pts, b: BigInt(day) | (BigInt(same ? p.crowns : 0) << 32n) | (BigInt(same ? p.matches : 0) << 48n) };
}
/** The last round each human slot really played, 0 = none (RECORD_RANK data[0..12]). */
export function lastRounds(rc: any, inputs: Inputs, slots: { state: number; round: number }[]): number[] {
  return Array.from({ length: 12 }, (_, s) => ((rc.humanMask >> s) & 1 ? lastPlayed(inputs, s, slots[s].state === 3 ? Math.max(1, Math.min(4, slots[s].round)) : 4).last : 0));
}

const readJson = (f: string) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const firstLine = (f: string) => { try { const s = readFileSync(f, "utf8"); return JSON.parse(s.slice(0, s.indexOf("\n"))); } catch { return null; } };
const TODO = "rank-todo.json";

/** The lines this match wrote. The public RPC is many nodes: the one that answers may not have the transaction yet, so ask
 * again for up to ~20 s (seen 2027-01-02: written, confirmed, and read back as "no account"). */
export async function readBack(id: string, pdas: PublicKey[], get: (k: PublicKey[]) => Promise<({ data: any } | null)[]>, wait = 1000): Promise<OnChain["rows"]> {
  const rows: OnChain["rows"] = {};
  for (let i = 0, left = pdas; left.length; i++) {
    const got = await get(left), missing: PublicKey[] = [];
    left.forEach((k, j) => {
      const r = got[j] ? decodeRank(got[j]!.data as Buffer) : null, l = r?.lines.find((x) => x.match === id);
      if (r && l) rows[r.wallet] = { pda: k.toBase58(), from: l.from, to: l.to }; else missing.push(k);
    });
    left = missing;
    if (!left.length) break;
    if (i >= 20) throw new Error(`the ranks were sent, but ${left.length} cannot be read back`);
    await new Promise((r) => setTimeout(r, wait));
  }
  return rows;
}

/** Writes one finalized match. Safe to repeat. `late` = a retry of an older match: only accounts that existed before it
 * (a newer account already starts with that match's points). Returns null when the match gives no points. */
export async function recordRanks(archive: string, matchPda: PublicKey, summary: any, mlog?: string, late = false): Promise<OnChain | null> {
  const mdir = join(archive, matchPda.toBase58()), rec = join(mdir, "world2.bin"), rc = summary.receipt;
  if (rc?.status !== 5 || !rc.humanMask || !existsSync(rec)) return null;
  const store = readJson(join(archive, "ranks.json"));
  if (store?.rooms?.[summary.matchHex]) return null;
  const inputs = await readInputs(rec), xs = entriesOf(summary, inputs, firstLine(join(mdir, "classic.jsonl")));
  if (!xs?.length) return null;
  const mi = await base.getAccountInfo(matchPda, "confirmed");
  if (!mi || !mi.owner.equals(PROGRAM_ID)) throw new Error("the match is not back on Solana");
  const d = mi.data as Buffer, slots = Array.from({ length: 12 }, (_, s) => ({ state: d[214 + 4 * s], round: d[215 + 4 * s] }));
  const last = lastRounds(rc, inputs, slots), id = matchPda.toBase58();
  const keys = xs.map((x) => new PublicKey(x.wallet)), pdas = keys.map(rankPda), have = await base.getMultipleAccountsInfo(pdas, "confirmed");
  const rich = (await base.getBalance(wallet.publicKey, "confirmed")) > MIN_LAMPORTS, at = d.readBigInt64LE(295 + 1089 + 16);
  const r_ = (pubkey: PublicKey): AccountMeta => ({ pubkey, isSigner: false, isWritable: false }), w_ = (pubkey: PublicKey): AccountMeta => ({ pubkey, isSigner: false, isWritable: true });
  const old: PublicKey[] = [], fresh: { pda: PublicKey; ix: TransactionInstruction }[] = [];
  for (let i = 0; i < xs.length; i++) {
    const h = have[i] ? decodeRank(have[i]!.data as Buffer) : null;
    if (h) { if (!late || h.lines.some((l) => l.match === id || l.at < Number(at) * 1000)) old.push(pdas[i]); continue; }
    const st = startOf(store?.players?.[xs[i].wallet], Date.now());
    if (late || !rich || (xs[i].out === "left" && !st.points)) continue; // nothing to write for a guest who never played
    fresh.push({ pda: pdas[i], ix: await p6Ix(wallet.publicKey, OP_INIT_RANK, st.points, st.b, [], [r_(pda.config()), w_(pdas[i]), r_(keys[i]), r_(SystemProgram.programId)], false) });
  }
  // an account is made and written in one transaction, so it never exists without the match it was made for
  const groups: { ixs: TransactionInstruction[]; who: PublicKey[] }[] = [];
  for (let i = 0; i < fresh.length; i += 3) groups.push({ ixs: fresh.slice(i, i + 3).map((x) => x.ix), who: fresh.slice(i, i + 3).map((x) => x.pda) });
  for (let i = 0; i < old.length; i += 12) groups.push({ ixs: [], who: old.slice(i, i + 12) });
  let sig = "";
  const sent: PublicKey[] = [];
  for (const g of groups) {
    sig = await sendBase([cu(300_000), ...g.ixs, await p6Ix(wallet.publicKey, OP_RECORD_RANK, 0, 0, last, [r_(pda.config()), r_(matchPda), ...g.who.map(w_)], false)], [wallet], "record_rank");
    sent.push(...g.who);
    if (mlog) log(mlog, { act: "record_rank", players: g.who.length, made: g.ixs.length, sig });
  }
  return { sig, rows: await readBack(id, sent, (k) => base.getMultipleAccountsInfo(k, "confirmed")) };
}

/** After each match: first older matches that could not be written, then this one. A failure never stops the keeper. */
export async function ranksAfterMatch(archive: string, arenaId: number, matchPda: PublicKey, summary: any, mlog?: string): Promise<OnChain | null> {
  for (const m of readdirSync(archive).filter((x) => existsSync(join(archive, x, TODO))).slice(0, 3)) {
    const f = join(archive, m, TODO), t = readJson(f), s = readJson(join(archive, m, "summary.json"));
    if (m === matchPda.toBase58() || (t && t.arena !== arenaId)) continue;
    if (!s || (t?.tries ?? 0) >= 5) { rmSync(f, { force: true }); continue; }
    try { await recordRanks(archive, new PublicKey(m), s, mlog, true); rmSync(f, { force: true }); }
    catch (e: any) { writeFileSync(f, JSON.stringify({ arena: arenaId, tries: (t?.tries ?? 0) + 1, err: String(e?.message ?? e).slice(0, 200) })); }
  }
  try { const r = await recordRanks(archive, matchPda, summary, mlog); rmSync(join(archive, matchPda.toBase58(), TODO), { force: true }); return r; }
  catch (e) { try { writeFileSync(join(archive, matchPda.toBase58(), TODO), JSON.stringify({ arena: arenaId, tries: 0 })); } catch {} throw e; }
}
