// You Claim (docs/22): missions, the week card, Tumble's spikes and claims. Pure rules + one small JSON store; no RPC.
// Progress is counted here from the archived, finalized matches (summary.json: the on-chain receipt), never from the
// player's browser. A claim is a message signed by the guest wallet (ed25519), not a transaction: it costs no gas.
//   tests: node --experimental-strip-types --no-warnings --test tools/indexer/missions.test.ts
import { createHash, createPublicKey, verify } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, renameSync, copyFileSync, statSync } from "node:fs";

export type Item = { id: string; kind: "title" | "puff" | "confetti" | "character" | "sock"; name: string };
export const ITEMS: Item[] = [
  { id: "title.fresh", kind: "title", name: "Fresh Toy" },
  { id: "title.finalist", kind: "title", name: "Finalist" },
  { id: "title.floor", kind: "title", name: "Floor Inspector" },
  { id: "title.goo", kind: "title", name: "Goo Magnet" },
  { id: "title.faller", kind: "title", name: "Professional Faller" },
  { id: "title.lid", kind: "title", name: "Lid Sniffer" },
  { id: "puff.mint", kind: "puff", name: "Mint Cloud" },
  { id: "puff.grape", kind: "puff", name: "Grape Fizz" },
  { id: "puff.sunny", kind: "puff", name: "Sunny Puff" },
  { id: "confetti.star", kind: "confetti", name: "Star Burst" },
  { id: "confetti.candy", kind: "confetti", name: "Candy Rain" },
  { id: "char.tumble", kind: "character", name: "Tumble" },
  { id: "sock", kind: "sock", name: "A lonely sock" },
];
export const itemOf = (id: string) => ITEMS.find((x) => x.id === id) ?? null;
/** What a full week card can hold (a prize you do not own yet; when you own them all: the sock). */
export const SURPRISES = ["title.floor", "title.goo", "title.faller", "title.lid", "puff.grape", "puff.sunny", "confetti.candy"];
export const TUMBLE = "char.tumble";

/** m matches, r rounds survived, f Finals, c Crowns. */
export type Day = { m: number; r: number; h: number }; // h = matches with another human
export type Claim = { at: number; item: string; opened?: number };
export type Player = { m: number; r: number; f: number; c: number; stamps: number; days: Record<string, Day>; claims: Record<string, Claim>; last: string[] };
export const newPlayer = (): Player => ({ m: 0, r: 0, f: 0, c: 0, stamps: 0, days: {}, claims: {}, last: [] });

export const ROAD = [
  { id: "first", title: "Play your first match", key: "m", goal: 1, item: "title.fresh" },
  { id: "round1", title: "Survive a round", key: "r", goal: 1, item: "puff.mint" },
  { id: "round5", title: "Survive 5 rounds in total", key: "r", goal: 5, item: "confetti.star" },
  { id: "final", title: "Reach a Final", key: "f", goal: 1, item: "title.finalist" },
] as const;
export const DAILY = [
  { id: "d.play2", title: "Play 2 matches", key: "m", goal: 2 },
  { id: "d.round", title: "Survive a round", key: "r", goal: 1 },
  { id: "d.friend", title: "Play with another person", key: "h", goal: 1 },
] as const;
export const STAMPS_PER_CARD = 5;
export const cardsOf = (p: Player) => Math.floor(p.stamps / STAMPS_PER_CARD);

/** Tumble's five orange spikes: the long way to him for players who never win a Crown. */
export function spikesOf(p: Player) {
  const cards = cardsOf(p);
  const s = (title: string, have: number, goal: number) => ({ title, have: Math.min(have, goal), goal, done: have >= goal });
  return [
    s("Play 5 matches", p.m, 5),
    s("Survive 3 rounds in total", p.r, 3),
    s("Survive 10 rounds in total", p.r, 10),
    s("Fill a week card", cards, 1),
    p.f >= 1 || cards < 1 ? s("Reach a Final, or fill 2 week cards", p.f, 1) : s("Reach a Final, or fill 2 week cards", cards, 2),
  ];
}
export const tumbleReady = (p: Player) => p.c >= 1 || spikesOf(p).every((x) => x.done);

export const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export type Result = { wallet: string; rounds: number; final: boolean; crown: boolean; friends: boolean };

/** Every human's result in an archived match, from the on-chain receipt (null = this match does not count: not completed,
 * or a judge room whose first three rounds were skipped). Rounds: the settled "who qualifies" markets of rounds 1–3 hold
 * the slots still in after each round; the champion survived all four. */
export function resultsOf(s: any): Result[] | null {
  const rc = s?.receipt;
  if (!rc || rc.status !== 5 || !Array.isArray(rc.wallets)) return null;
  if (s.judge && !((Number(rc.trust) || 0) & 4)) return null;
  const mask = Number(rc.humanMask) || 0;
  const q = [2, 3, 4].map((k) => { const m = rc.markets?.[k]; return m && m.status === 3 ? Number(m.winners) || 0 : 0; });
  const finalists: number[] = (rc.placements ?? []).filter((x: number) => x < 12);
  const humans = [...Array(12).keys()].filter((i) => (mask >> i) & 1);
  // one wallet in two slots (it cannot happen in a normal lobby) counts once, with its best result
  const best = new Map<string, Result>();
  const others = new Set(humans.map((i) => rc.wallets[i])).size > 1;
  for (const i of humans) {
    const crown = rc.champion === i;
    const final = crown || finalists.includes(i) || !!((q[2] >> i) & 1);
    let rounds = 0;
    for (const w of q) { if (!((w >> i) & 1)) break; rounds++; }
    if (final) rounds = Math.max(rounds, 3);
    if (crown) rounds = 4;
    const x = { wallet: rc.wallets[i], rounds, final, crown, friends: others };
    const b = best.get(x.wallet);
    if (!b || x.rounds > b.rounds) best.set(x.wallet, x);
  }
  return [...best.values()];
}

/** Adds one finished match to a player (stamps are given the moment a daily mission fills up). */
export function addResult(p: Player, x: Result, at: number, matchHex: string) {
  p.m++; p.r += x.rounds; if (x.final) p.f++; if (x.crown) p.c++;
  const k = dayOf(at), d = (p.days[k] ??= { m: 0, r: 0, h: 0 }), before = { ...d };
  d.m++; d.r += x.rounds; if (x.friends) d.h++;
  for (const q of DAILY) if (before[q.key] < q.goal && d[q.key] >= q.goal) p.stamps++;
  for (const old of Object.keys(p.days).sort().slice(0, -8)) delete p.days[old];
  if (matchHex) p.last = [matchHex, ...p.last].slice(0, 5);
}

/** The surprise in week card n: fixed per wallet, never something you own already. */
export function surprise(wallet: string, n: number, p: Player) {
  const own = new Set(Object.values(p.claims).map((c) => c.item));
  const left = SURPRISES.filter((x) => !own.has(x));
  return left.length ? left[createHash("sha256").update(`${wallet}:${n}`).digest().readUInt32LE(0) % left.length] : "sock";
}

export type Row = { id: string; group: "road" | "tumble" | "day" | "card"; title: string; have: number; goal: number; state: "open" | "ready" | "claimed"; item: string; prize: string };
export function missionsOf(p: Player, now: number): Row[] {
  const d = p.days[dayOf(now)] ?? { m: 0, r: 0, h: 0 };
  const st = (id: string, ready: boolean) => (p.claims[id] ? "claimed" : ready ? "ready" : "open") as Row["state"];
  const rows: Row[] = ROAD.map((q) => ({ id: q.id, group: "road", title: q.title, have: Math.min(p[q.key], q.goal), goal: q.goal, state: st(q.id, p[q.key] >= q.goal), item: q.item, prize: itemOf(q.item)!.name }));
  rows.push({ id: "tumble", group: "tumble", title: "Win 1 Crown", have: Math.min(p.c, 1), goal: 1, state: st("tumble", tumbleReady(p)), item: TUMBLE, prize: "Tumble" });
  for (const q of DAILY) rows.push({ id: q.id, group: "day", title: q.title, have: Math.min(d[q.key], q.goal), goal: q.goal, state: d[q.key] >= q.goal ? "claimed" : "open", item: "", prize: "1 stamp" });
  // the oldest full card not claimed yet, else the one being filled
  let n = 1;
  while (p.claims[`card.${n}`]) n++;
  const have = Math.min(STAMPS_PER_CARD, Math.max(0, p.stamps - (n - 1) * STAMPS_PER_CARD));
  rows.push({ id: `card.${n}`, group: "card", title: "Fill the week card", have, goal: STAMPS_PER_CARD, state: st(`card.${n}`, have >= STAMPS_PER_CARD), item: "", prize: "Surprise" });
  return rows;
}

export function viewOf(p: Player, now: number) {
  const claims = Object.entries(p.claims).sort((a, b) => a[1].at - b[1].at);
  const show = ([id, c]: [string, Claim]) => ({ id, item: c.item, kind: itemOf(c.item)?.kind ?? "sock", name: itemOf(c.item)?.name ?? c.item });
  return {
    missions: missionsOf(p, now), spikes: spikesOf(p), stamps: p.stamps, crowned: p.c > 0,
    chest: claims.filter(([, c]) => !c.opened).map(show), owned: claims.filter(([, c]) => c.opened).map(show),
    counted: p.last, dayEndsAt: Date.parse(dayOf(now) + "T00:00:00Z") + 86_400_000,
  };
}

// ------------------------------------------------------------------ signed requests
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function b58decode(s: string): Buffer {
  if (s.length > 100) throw new Error("too long");
  let n = 0n;
  for (const c of s) { const i = B58.indexOf(c); if (i < 0) throw new Error("bad base58"); n = n * 58n + BigInt(i); }
  const out: number[] = [];
  while (n > 0n) { out.unshift(Number(n & 255n)); n >>= 8n; }
  for (const c of s) { if (c !== "1") break; out.unshift(0); }
  return Buffer.from(out);
}
/** The exact text the guest wallet signs (packages/chain missions.ts builds the same one). */
export const claimText = (action: string, id: string, wallet: string, t: number) => `Fall Rush: ${action} ${id}\nwallet ${wallet}\ntime ${t}`;
export const CLAIM_WINDOW_MS = 10 * 60_000;
export function verifyClaim(b: { action?: string; id?: string; wallet?: string; t?: number; sig?: string }, now: number): string | null {
  if (b.action !== "claim" && b.action !== "open") return "bad action";
  if (typeof b.id !== "string" || !/^[a-z0-9.]{1,24}$/.test(b.id)) return "bad mission";
  if (typeof b.wallet !== "string" || typeof b.sig !== "string" || typeof b.t !== "number") return "bad request";
  if (!(Math.abs(now - b.t) < CLAIM_WINDOW_MS)) return "this request is too old: check the clock of your computer";
  try {
    const pk = b58decode(b.wallet), sig = b58decode(b.sig);
    if (pk.length !== 32 || sig.length !== 64) return "bad signature";
    const key = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), pk]), format: "der", type: "spki" });
    return verify(null, Buffer.from(claimText(b.action, b.id, b.wallet, b.t)), key, sig) ? null : "bad signature";
  } catch { return "bad signature"; }
}

// ------------------------------------------------------------------ store
type File = { v: 1; done: Record<string, number>; players: Record<string, Player> };
export class Missions {
  data: File = { v: 1, done: {}, players: {} };
  private file: string;
  constructor(file: string) {
    this.file = file;
    // progress must survive a half-written file: the last good copy (.bak, at most a day old) is the second try
    for (const f of [file, file + ".bak"]) {
      if (!existsSync(f)) continue;
      try { const d = JSON.parse(readFileSync(f, "utf8")); if (d?.v === 1 && d.players && d.done) { this.data = d; return; } throw new Error("bad shape"); }
      catch (e: any) { console.warn("[missions] unreadable", f, e?.message ?? e); try { renameSync(f, f + ".bad-" + Date.now()); } catch {} }
    }
  }
  private save() {
    const s = JSON.stringify(this.data);
    try { if (existsSync(this.file) && (!existsSync(this.file + ".bak") || Date.now() - statSync(this.file + ".bak").mtimeMs > 86_400_000)) copyFileSync(this.file, this.file + ".bak"); } catch {}
    writeFileSync(this.file + ".tmp", s); renameSync(this.file + ".tmp", this.file);
  }
  /** Counts the archived matches not counted yet; each match once, however often it is seen. */
  ingest(ids: string[], read: (id: string) => any) {
    let n = 0;
    for (const id of ids) {
      if (this.data.done[id]) continue;
      const s = read(id), xs = resultsOf(s);
      if (!xs) continue; // not finished yet (or never counts): looked at again next time
      const at = Number(s.doneAt) || Date.now();
      for (const x of xs) addResult((this.data.players[x.wallet] ??= newPlayer()), x, at, s.matchHex ?? "");
      this.data.done[id] = at; n++;
    }
    if (!n) return 0;
    const seen = new Set(ids);
    for (const [id, at] of Object.entries(this.data.done)) if (!seen.has(id) && Date.now() - at > 30 * 86_400_000) delete this.data.done[id];
    this.save();
    return n;
  }
  view(wallet: string, now = Date.now()) { return { wallet, ...viewOf(this.data.players[wallet] ?? newPlayer(), now) }; }
  owns(wallet: string, item: string) { return Object.values(this.data.players[wallet]?.claims ?? {}).some((c) => c.item === item); }
  /** claim: a ready mission's prize drops into the chest. open: the prize leaves the chest. Both can be repeated safely. */
  act(b: any, now = Date.now()): { code: number; body: any } {
    const bad = verifyClaim(b, now);
    if (bad) return { code: 400, body: { ok: false, error: bad } };
    const p = this.data.players[b.wallet];
    if (!p) return { code: 409, body: { ok: false, error: "play a match first" } };
    const have = p.claims[b.id];
    if (b.action === "claim" && !have) {
      const row = missionsOf(p, now).find((x) => x.id === b.id && x.group !== "day");
      if (!row || row.state !== "ready") return { code: 409, body: { ok: false, error: "this mission is not finished yet" } };
      p.claims[b.id] = { at: now, item: row.item || surprise(b.wallet, Number(b.id.slice(5)), p) };
      this.save();
    } else if (b.action === "open") {
      if (!have) return { code: 409, body: { ok: false, error: "nothing to open" } };
      if (!have.opened) { have.opened = now; this.save(); }
    }
    return { code: 200, body: { ok: true, ...this.view(b.wallet, now) } };
  }
}
