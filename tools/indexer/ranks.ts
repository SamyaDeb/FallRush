// Ranks and the leaderboard (docs/23). Pure rules + one small JSON store; no RPC.
// Results come from the on-chain receipt (missions.ts resultsOf), "did they play" from the recorded inputs (played.ts).
//   tests: node --experimental-strip-types --no-warnings --test tools/indexer/ranks.test.ts
import { existsSync, readFileSync, writeFileSync, renameSync, copyFileSync, statSync, appendFileSync } from "node:fs";
import { dayOf, resultsOf } from "./missions.ts";
import { lastPlayed, type Inputs } from "./played.ts";
import type { Card } from "./cards.ts";

export const TIERS = ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Ace"] as const;
export const SIZE = 400, STEP = 100, ACE = 5, UNFALLEN_AT = 2400, UNFALLEN_SEATS = 10;
const ROMAN = ["IV", "III", "II", "I"];
export const tierOf = (pts: number) => Math.min(ACE, Math.floor(pts / SIZE));
export const stepOf = (pts: number) => (pts >= ACE * SIZE ? "" : ROMAN[Math.floor((pts % SIZE) / STEP)]);

export type Out = "r1" | "r2" | "r3" | "third" | "second" | "crown" | "left";
export const RESULT: Record<Exclude<Out, "left">, number> = { r1: 10, r2: 25, r3: 40, third: 60, second: 75, crown: 110 };
export const LABEL: Record<Out, string> = { r1: "Out in round 1", r2: "Out in round 2", r3: "Out in round 3", third: "3rd place", second: "2nd place", crown: "Crown", left: "Left at the start or did not play" };
const COST = [0, 5, 15, 25, 35, 45], LEFT = [0, 0, -15, -25, -35, -45];
export const DEPTH: Out[] = ["r1", "r2", "r3", "third", "second", "crown"];
/** The same totals, round by round: each round you reach pays, then your place in the Final (programs/fall_rush/src/cards.rs, RankClient.cs). */
export function rounds(out: Exclude<Out, "left">, times = 1): Part[] {
  const d = DEPTH.indexOf(out), xs: Part[] = [["Round 1", 10]];
  if (d >= 1) xs.push(["Round 2", 15]);
  if (d >= 2) xs.push(["Round 3", 15]);
  if (d >= 3) xs.push(["The Final", 20]);
  if (out === "second") xs.push(["2nd place", 15]);
  if (out === "crown") xs.push(["Crown", 50]);
  return xs.map(([t, n]) => [t, n * times]);
}
export const DAILY = 20, OUTLAST = 5, OUTLAST_MAX = 25;

/** What one result is worth in a tier, without extras (the table of docs/23 §4). */
export const pay = (tier: number, out: Out) => (out === "left" ? LEFT[tier] : tier === 0 ? 2 * RESULT[out] : RESULT[out] - COST[tier]);
export const payTable = (tier: number) => ([...DEPTH, "left"] as Out[]).map((k) => ({ k, label: LABEL[k], pts: pay(tier, k) }));

export type Part = [label: string, pts: number];
/** Every line of a result, and the new total. `floor` = the tier that cannot be lost this season. */
export function award(pts: number, floor: number, out: Out, x: { firstToday?: boolean; outlasted?: number } = {}) {
  const t = tierOf(pts), parts: Part[] = [];
  if (out === "left") parts.push([LABEL.left, LEFT[t]]);
  else {
    parts.push(...rounds(out, t === 0 ? 2 : 1)); // Bronze pays double
    if (t > 0) parts.push([`${TIERS[t]} match cost`, -COST[t]]);
    if (x.firstToday && t <= 2) parts.push(["First match today", DAILY]);
    const n = Math.min(OUTLAST_MAX, OUTLAST * (x.outlasted ?? 0));
    if (n) parts.push([x.outlasted === 1 ? "Outlasted 1 real player" : `Outlasted ${x.outlasted} real players`, n]);
  }
  const raw = pts + parts.reduce((a, p) => a + p[1], 0), now = Math.max(raw, floor * SIZE);
  if (now > raw) parts.push(["Your rank is safe", now - raw]);
  return { now, delta: now - pts, parts };
}

// ------------------------------------------------------------------ time
const WEEK = 7 * 86_400_000;
/** Season 1 starts on a Monday, 00:00 UTC; matches before it are the pre-season (season 0), which does not carry over. */
export const seasonOf = (at: number, s1: number) => (at < s1 ? 0 : Math.floor((at - s1) / (4 * WEEK)) + 1);
export const seasonEnd = (n: number, s1: number) => s1 + n * 4 * WEEK;
const MONDAY0 = Date.UTC(1970, 0, 5);
export const weekOf = (at: number) => Math.floor((at - MONDAY0) / WEEK);

// ------------------------------------------------------------------ names
const RUDE = ["fuck", "shit", "cunt", "nigg", "fagg", "bitch", "whore", "slut", "rape", "rapist", "penis", "vagina", "dick", "cock", "pussy", "porn", "hitler", "nazi", "retard", "asshole", "bastard", "wank", "kys", "chutiya", "madarchod", "bhenchod", "behenchod", "randi", "gandu", "bhosdi", "lund", "puta", "mierda", "scheisse", "fotze", "putain", "salope"];
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" };
const SHORT = new Set(["rape", "dick", "cock", "kys", "lund", "puta", "randi", "wank", "nazi"]); // whole words only ("peacock", "Randie")
export function cleanName(raw: unknown, wallet: string): string {
  const s = String(raw ?? "").replace(/[\u0000-\u001f\u007f<>\u200b-\u200f\u202a-\u202e]/g, "").trim().slice(0, 16);
  const low = [...s.toLowerCase()].map((c) => LEET[c] ?? c).join(""), flat = low.replace(/[^a-z]/g, "").replace(/(.)\1{2,}/g, "$1"), words = low.split(/[^a-z]+/);
  const bad = RUDE.some((w) => (SHORT.has(w) ? words.includes(w) || flat === w : flat.includes(w)));
  return !s || bad ? `Player ${wallet.slice(-4)}` : s;
}

// ------------------------------------------------------------------ a finished match
/** What counts for a player: the real result, but never past the first round they did not play. Somebody who leaves in round 3
 * keeps the points of the rounds they reached; somebody who leaves in round 1, or never moved, gets "left". Leaving after
 * you are out changes nothing. `last` = the last round they really played (played.ts lastPlayed). */
export function outOf(real: Exclude<Out, "left">, last: number): Out {
  if (last <= 0) return "left";
  return DEPTH[Math.min(DEPTH.indexOf(real), last >= 4 ? 5 : last)];
}
export type Entry = { wallet: string; name: string; out: Out; share: number; map: number };
/** The real players of an archived match; null = it gives no points (not finished, a judge or private room, or no
 * recording to prove who played). `log` is the first line of classic.jsonl (the roster with the names). */
export function entriesOf(s: any, inputs: Inputs | null, log: any): Entry[] | null {
  const xs = resultsOf(s), rc = s?.receipt;
  if (!xs || !inputs || s.judge || log?.judge || log?.room || !((Number(rc.trust) || 0) & 4) || !inputs.ticks[1]) return null;
  return xs.map((x) => {
    const slots = [...Array(12).keys()].filter((i) => (rc.humanMask >> i) & 1 && rc.wallets[i] === x.wallet);
    const place = Math.min(...slots.map((i) => { const k = (rc.placements ?? []).indexOf(i); return k < 0 ? 9 : k; }));
    const end = Math.min(4, x.rounds + 1), p = slots.map((i) => lastPlayed(inputs, i, end)).sort((a, b) => b.last - a.last || b.share - a.share)[0];
    const real: Exclude<Out, "left"> = x.crown ? "crown" : x.final ? (place === 1 ? "second" : "third") : (["r1", "r2", "r3"] as const)[Math.min(2, x.rounds)];
    return { wallet: x.wallet, name: cleanName(log?.roster?.[slots[0]]?.name, x.wallet), out: outOf(real, p.last), share: p.share, map: end - 1 };
  });
}

// ------------------------------------------------------------------ store
export type Line = { m: string; at: number; out: Out; map: number; from: number; to: number; parts: Part[]; share: number; humans: number; sig?: string; live?: boolean };
export type Past = { s: number; pts: number; best: number; crowns: number; matches: number };
export type Player = { name: string; pts: number; best: number; season: number; crowns: number; matches: number; at: number; day: string; week: number; gain: number; log: Line[]; past: Past[] };
type File = { v: 1; done: Record<string, number>; rooms: Record<string, number>; players: Record<string, Player>; unfallen: { day: string; wallets: string[] } };
const KEEP = 30;

export class Ranks {
  data: File = { v: 1, done: {}, rooms: {}, players: {}, unfallen: { day: "", wallets: [] } };
  private file: string; readonly s1: number;
  constructor(file: string, s1: number) {
    this.file = file; this.s1 = s1;
    for (const f of [file, file + ".bak"]) {
      if (!existsSync(f)) continue;
      try { const d = JSON.parse(readFileSync(f, "utf8")); if (d?.v === 1 && d.players && d.done) { this.data = { ...this.data, ...d }; return; } throw new Error("bad shape"); }
      catch (e: any) { console.warn("[ranks] unreadable", f, e?.message ?? e); try { renameSync(f, f + ".bad-" + Date.now()); } catch {} }
    }
  }
  private save() {
    try { if (existsSync(this.file) && (!existsSync(this.file + ".bak") || Date.now() - statSync(this.file + ".bak").mtimeMs > 86_400_000)) copyFileSync(this.file, this.file + ".bak"); } catch {}
    writeFileSync(this.file + ".tmp", JSON.stringify(this.data)); renameSync(this.file + ".tmp", this.file);
  }
  /** A private room's match never counts (the indexer knows which server hosts a room while it runs). */
  noteRoom(matchHex: string) { if (matchHex && !this.data.rooms[matchHex]) { this.data.rooms[matchHex] = Date.now(); this.save(); } }
  seen(id: string) { return !!this.data.done[id]; }

  /** docs/28: once set, every number shown comes from the cards on Solana. This store then only adds the names and the
   * line-by-line explanation of each match (the same rules, worked out again here). */
  chain: Map<string, Card> | null = null;
  private players(now: number): Record<string, Player> {
    if (!this.chain) return this.data.players;
    const out: Record<string, Player> = {};
    for (const [w, c] of this.chain) {
      const p = { ...(this.data.players[w] ?? { ...this.fresh(now), name: c.seasonMatches || c.pts ? cleanName("", w) : "" }) };
      if (!c.started) { out[w] = { ...p, pts: 0, best: 0, crowns: 0, matches: 0, gain: 0, season: seasonOf(now, this.s1), week: weekOf(now) }; continue; }
      const wk = c.weeks[0].week >= c.weeks[1].week ? c.weeks[0] : c.weeks[1];
      const past = c.prevSeason < c.season && !p.past.some((x) => x.s === c.prevSeason) && (c.prevPts || c.prevBest) ? [{ s: c.prevSeason, pts: c.prevPts, best: c.prevBest, crowns: 0, matches: 0 }, ...p.past] : p.past;
      out[w] = { ...p, past, pts: c.pts, best: c.best, season: c.season, crowns: c.seasonCrowns, matches: c.seasonMatches, at: c.ptsAt ? c.ptsAt * 1000 : p.at, day: dayOf(c.rankDay * 86_400_000), week: wk.week, gain: wk.gain };
    }
    return out;
  }

  /** Brings a player to the season of `at`: half the points stay (none from the pre-season), the best rank is kept. */
  private roll(p: Player, at: number) {
    const now = seasonOf(at, this.s1);
    while (p.season < now) {
      if (p.matches) p.past = [{ s: p.season, pts: p.pts, best: p.best, crowns: p.crowns, matches: p.matches }, ...p.past].slice(0, 12);
      p.pts = p.season === 0 ? 0 : Math.floor(p.pts / 2);
      p.best = tierOf(p.pts); p.crowns = 0; p.matches = 0; p.season++;
    }
    if (p.week !== weekOf(at)) { p.week = weekOf(at); p.gain = 0; }
    return p;
  }
  private fresh(at: number): Player { return { name: "", pts: 0, best: 0, season: seasonOf(at, this.s1), crowns: 0, matches: 0, at, day: "", week: weekOf(at), gain: 0, log: [], past: [] }; }
  /** Unfallen seats: once a day, after 00:00 UTC, before the day's first match is counted. */
  private seats(at: number) {
    const day = dayOf(at);
    if (this.data.unfallen.day >= day) return false;
    this.data.unfallen = { day, wallets: this.sorted(at).filter(([, p]) => p.pts >= UNFALLEN_AT).slice(0, UNFALLEN_SEATS).map(([w]) => w) };
    return true;
  }

  /** Counts one finished match; once, however often it is seen. Returns the lines written. */
  ingest(id: string, s: any, inputs: Inputs | null, log: any): number {
    if (this.data.done[id] || !resultsOf(s)) return 0;
    const at = Number(s.doneAt) || Date.now(), xs = this.data.rooms[s.matchHex] ? null : entriesOf(s, inputs, log);
    this.seats(at);
    this.data.done[id] = at;
    for (const x of xs ?? []) {
      const p = this.roll((this.data.players[x.wallet] ??= this.fresh(at)), at);
      const real = xs!.filter((o) => o.wallet !== x.wallet && o.out !== "left");
      const outlasted = real.filter((o) => DEPTH.indexOf(o.out) < DEPTH.indexOf(x.out)).length, from = p.pts, sig = s.cards?.cards?.includes(x.wallet) ? s.cards.sigs?.at(-1) : undefined; // the transaction that counted it on the player card
      const a = award(from, p.best, x.out, { firstToday: p.day !== dayOf(at), outlasted });
      if (x.out !== "left") { p.day = dayOf(at); p.matches++; }
      if (x.out === "crown") p.crowns++;
      if (a.now !== p.pts) p.at = at;
      p.pts = a.now; p.best = Math.max(p.best, tierOf(a.now)); p.gain += a.delta; p.name = x.name;
      const line: Line = { m: id, at, out: x.out, map: x.map, from, to: a.now, parts: a.parts, share: x.share, humans: xs!.length, ...(sig ? { sig } : {}) };
      p.log = [line, ...p.log].slice(0, KEEP);
      try { appendFileSync(this.file.replace(/\.json$/, "") + ".log.jsonl", JSON.stringify({ w: x.wallet, ...line }) + "\n"); } catch {}
    }
    for (const m of [this.data.done, this.data.rooms]) for (const [k, t] of Object.entries(m)) if (at - t > 60 * 86_400_000) delete m[k];
    this.save();
    return xs?.length ?? 0;
  }

  /** Every player with a counted match this season, best first: points, then Crowns, then who got there first. */
  private sorted(now: number, week = false): [string, Player][] {
    const key = (p: Player) => (week ? p.gain : p.pts);
    return Object.entries(this.players(now)).map(([w, p]) => [w, this.roll({ ...p, past: [...p.past] }, now)] as [string, Player])
      .filter(([, p]) => (week ? p.gain > 0 : p.matches > 0 || p.pts > 0))
      .sort(([, a], [, b]) => key(b) - key(a) || b.crowns - a.crowns || a.at - b.at);
  }
  private badge(w: string, pts: number) { const top = this.data.unfallen.wallets.includes(w) && pts >= UNFALLEN_AT; return { tier: top ? 6 : tierOf(pts), rank: top ? "Unfallen" : TIERS[tierOf(pts)], step: top ? "" : stepOf(pts) }; }

  season(now: number) {
    const n = seasonOf(now, this.s1);
    return { n, name: n ? `Season ${n}` : "Pre-season", endsAt: n ? seasonEnd(n, this.s1) : this.s1 };
  }
  /** What a next match starts from: the recorded points (live.ts adds the matches that still run). */
  now(wallet: string, now = Date.now()) { const p0 = this.players(now)[wallet], p = this.roll(p0 ? { ...p0, past: [...p0.past] } : this.fresh(now), now); return { pts: p.pts, best: p.best, firstToday: p.day !== dayOf(now) }; }
  /** `live` = results of matches that still run, newest first (live.ts). They show as points now; the record follows. */
  view(wallet: string, now = Date.now(), live: (Line & { best: number })[] = []) {
    if (this.seats(now)) this.save();
    const p0 = this.players(now)[wallet], p = this.roll(p0 ? { ...p0, past: [...p0.past] } : this.fresh(now), now);
    const fresh = live.filter((l) => !p.log.some((x) => x.m === l.m));
    if (fresh.length) { p.pts = fresh[0].to; p.best = Math.max(p.best, fresh[0].best); p.log = [...fresh.map(({ best: _, ...l }) => l), ...p.log]; if (fresh.some((l) => l.out !== "left" && dayOf(l.at) === dayOf(now))) p.day = dayOf(now); }
    const all = this.sorted(now), i = all.findIndex(([w]) => w === wallet), t = tierOf(p.pts);
    return {
      wallet, name: p.name, season: this.season(now), pts: p.pts, ...this.badge(wallet, p.pts), best: p.best, crowns: p.crowns, matches: p.matches, gain: p.gain,
      place: i < 0 ? null : i + 1, of: all.length,
      toStep: t === ACE ? null : STEP - (p.pts % STEP), toTier: t === ACE ? null : (t + 1) * SIZE - p.pts, nextTier: t === ACE ? null : TIERS[t + 1],
      pay: payTable(t), firstToday: p.day !== dayOf(now) && t <= 2, log: p.log.slice(0, 10), past: p.past, counted: p.log.map((l) => l.m),
    };
  }
  board(kind: "season" | "week" | "near", wallet: string, now = Date.now()) {
    if (this.seats(now)) this.save();
    const all = this.sorted(now, kind === "week");
    const row = ([w, p]: [string, Player], k: number) => ({ place: k + 1, name: p.name, tail: w.slice(-4), ...this.badge(w, p.pts), pts: kind === "week" ? p.gain : p.pts, crowns: p.crowns, me: w === wallet });
    const rows = all.map(row), me = rows.find((r) => r.me) ?? null;
    const near = () => { if (!me) return []; const a = Math.max(0, Math.min(me.place - 3, rows.length - 5)); return rows.slice(a, a + 5); };
    return { board: kind, season: this.season(now), of: rows.length, me, rows: kind === "near" ? near() : rows.slice(0, 100) };
  }
}
