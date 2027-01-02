// docs/28 end to end on this Mac: a local Solana validator with the real program file, finished matches with known results
// (cases.json), the real server with CARDS_ON=1 and the real browser script. Nothing touches devnet or the live site.
//   (the program file is SBPF v3: VALIDATOR = a solana-test-validator of version 4 or newer)
//   VALIDATOR=… SO=programs/target/deploy/fall_rush.so CLAIM_JS=<built fallrush-claim.js> node --experimental-strip-types tools/cards/local-test.ts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, execFile } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, sendAndConfirmTransaction, SystemProgram, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { Recount } from "./check.ts";
import { cardsOf, decodeCard, decodeMatch, scoreMatch, weekOfS, MATCH_DISC, type Card } from "../indexer/cards.ts";

const PROGRAM = new PublicKey("4yehffTS5zxw9vqHpmiAgxoqqUDBVgrCTyH5eyL4Dsk4"), C = cardsOf(PROGRAM), ROOT = new URL("../..", import.meta.url).pathname, t0 = Date.now();
const dir = mkdtempSync(join(tmpdir(), "fr-cards-")), key = (k: Keypair) => JSON.stringify([...k.secretKey]), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const say = (s: string) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s  ${s}`);
const auth = Keypair.generate(), funder = Keypair.generate(), stranger = Keypair.generate(), wallets = Array.from({ length: 9 }, () => Keypair.generate());
// player 8 (the strong one) is a browser: its wallet is made by the real claim script
const kv = new Map<string, string>(), box: any = { TextEncoder, crypto: globalThis.crypto, console, btoa, localStorage: { getItem: (k: string) => kv.get(k) ?? null, setItem: (k: string, v: string) => void kv.set(k, v), removeItem: (k: string) => void kv.delete(k) } };
vm.runInContext(readFileSync(process.env.CLAIM_JS!, "utf8"), vm.createContext(box)); const guest = box.FallRushClaim;
const W = wallets.map((k) => k.publicKey.toBase58()); W[8] = guest.guest();

// ---- accounts the rollup would have left on Solana
const acct = (file: string, k: PublicKey, data: Buffer) => { writeFileSync(join(dir, file), JSON.stringify({ pubkey: k.toBase58(), account: { lamports: 50_000_000, data: [data.toString("base64"), "base64"], owner: PROGRAM.toBase58(), executable: false, rentEpoch: 0, space: data.length } })); return ["--account", k.toBase58(), join(dir, file)]; };
const cfg = Buffer.alloc(8 + 2 + 64 + 2 + 32 + 2 + 32 + 1 + 8); createHash("sha256").update("account:GameConfig").digest().copy(cfg, 0, 0, 8); cfg[8] = 1; cfg[9] = PublicKey.findProgramAddressSync([Buffer.from("config")], PROGRAM)[1];
auth.publicKey.toBuffer().copy(cfg, 10); auth.publicKey.toBuffer().copy(cfg, 42); cfg[74] = 1; cfg[108] = 1;
const cases = (JSON.parse(readFileSync(new URL("./cases.json", import.meta.url), "utf8")) as any[]).filter((c) => c.at < Date.UTC(2027, 0, 11) / 1000).slice(0, 60);
const now = Math.floor(Date.now() / 1000), args: string[] = acct("config.json", C.config, cfg), matches: PublicKey[] = [];
const matchKey = (): [Buffer, PublicKey, number] => { const id = Keypair.generate().publicKey.toBuffer().subarray(0, 16), [k, b] = PublicKey.findProgramAddressSync([Buffer.from("match"), id], PROGRAM); return [id, k, b]; };
cases.forEach((c, i) => {
  const d = Buffer.alloc(1408), [id, k, bump] = matchKey(), R = 295, S = R + 801; MATCH_DISC.copy(d); d[8] = 1; d[9] = bump; id.copy(d, 10); matches.push(k);
  d[26] = 5; d[27] = 0x20 | (c.ranked ? 0 : 1); d[128] = 12; d[129] = 4; d.fill(7, 170, 202); d[294] = c.champion; d[R] = 1;
  let mask = 0; for (let s = 0; s < 12; s++) { const e = c.elim[s]; d[214 + 4 * s] = e ? 3 : 1; d[215 + 4 * s] = e || 4; d[R + 593 + s] = c.placements[s]; if (c.wallets[s] >= 0) { mask |= 1 << s; new PublicKey(W[c.wallets[s]]).toBuffer().copy(d, R + 209 + 32 * s); } for (let r = 0; r < 4; r++) d.writeUInt16LE(c.moved[s][r], S + 16 + 8 * s + 2 * r); }
  d.writeUInt16LE(mask, R + 4); d[S] = 1; for (let r = 0; r < 4; r++) d.writeUInt16LE(c.ticks[r], S + 8 + 2 * r); d.writeBigInt64LE(BigInt(c.at), R + 1089 + 16);
  args.push(...acct(`m${i}.json`, k, d));
});
// a match the keeper finished without play counts (the program before the upgrade)
const [oldId, oldMatch, oldBump] = matchKey(); { const d = Buffer.from(JSON.parse(readFileSync(join(dir, "m0.json"), "utf8")).account.data[0], "base64"); d[295 + 801] = 0; oldId.copy(d, 10); d[9] = oldBump; args.push(...acct("old.json", oldMatch, d)); }

const RPC = 18899, kids: any[] = [], stop = () => { for (const k of kids) k.kill("SIGKILL"); try { rmSync(dir, { recursive: true, force: true }); } catch {} };
process.on("exit", stop); for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => process.exit(1));
kids.push(spawn(process.env.VALIDATOR ?? "solana-test-validator", ["-q", "-r", "--ledger", join(dir, "ledger"), "--rpc-port", String(RPC), "--faucet-port", "18901", "--gossip-port", "18902", "--dynamic-port-range", "18910-18940", "--limit-ledger-size", "10000", "--upgradeable-program", PROGRAM.toBase58(), process.env.SO!, auth.publicKey.toBase58(), ...args], { stdio: "ignore" }));
const conn = new Connection(`http://127.0.0.1:${RPC}`, "confirmed");
for (let i = 0; ; i++) { try { if ((await conn.getSlot()) > 2) break; } catch {} if (i > 120) throw new Error("no validator"); await wait(500); }
for (const k of [auth, funder, stranger]) await conn.confirmTransaction(await conn.requestAirdrop(k.publicKey, 100 * LAMPORTS_PER_SOL));
say(`validator up, ${matches.length} matches`);
const send = (k: Keypair) => (ixs: TransactionInstruction[]) => sendAndConfirmTransaction(conn, new Transaction().add(...ixs), [k]);
/** Like the keeper's sendBase: back as soon as any node has seen it, before "confirmed". */
const sendFast = (k: Keypair) => async (ixs: TransactionInstruction[]) => {
  const t = new Transaction().add(...ixs); t.feePayer = k.publicKey; t.recentBlockhash = (await conn.getLatestBlockhash("confirmed")).blockhash; t.sign(k);
  const sig = await conn.sendRawTransaction(t.serialize());
  for (;;) { const st = (await conn.getSignatureStatuses([sig])).value[0]; if (st) { assert.equal(st.err, null); return sig; } await new Promise((r) => setTimeout(r, 50)); }
};
const card = async (w: string): Promise<Card | null> => { const i = await conn.getAccountInfo(C.card(new PublicKey(w))); return i ? decodeCard(i.data as Buffer) : null; };

// 1. a stranger counts every match; each card must be what the server's own rules say
assert.match((await scoreMatch(conn, PROGRAM, oldMatch, stranger.publicKey, send(stranger))).skip!, /no play counts/);
await assert.rejects(send(stranger)([C.score(stranger.publicKey, oldMatch, 0, [])]), "the program refuses it too");
const want = new Map<number, any>();
for (let i = 0; i < matches.length; i++) {
  const sig = (await scoreMatch(conn, PROGRAM, matches[i], stranger.publicKey, sendFast(stranger))).sigs.at(-1);
  while (sig && (i % 7 === 0 || i === matches.length - 1) && (await conn.getSignatureStatuses([sig])).value[0]?.confirmationStatus === "processed") await new Promise((r) => setTimeout(r, 100));
  if (i % 7 === 0) assert.equal((await scoreMatch(conn, PROGRAM, matches[i], auth.publicKey, send(auth))).sigs.length, decodeMatch((await conn.getAccountInfo(matches[i]))!.data as Buffer).humanMask && 0, "a second time: nothing to do");
  for (const w of cases[i].want) want.set(w.w, w);
}
for (const [i, w] of want) { const c = await card(W[i]); if (!c) { assert.equal(w.m, 0); continue; }
  assert.deepEqual([c.matches, c.rounds, c.finals, c.crowns, c.stamps, c.pts, c.best, c.seasonCrowns, c.seasonMatches], [w.m, w.r, w.f, w.c, w.stamps, w.pts, w.best, w.crowns, w.played], `player ${i}`); }
say(`${want.size} players: every card is right`);
const wk = weekOfS(cases[0].at), bd = (await conn.getAccountInfo(C.week(wk)))!.data as Buffer, top: [string, number][] = [];
for (let i = 0; i < 20; i++) { const o = 32 + 40 * i; if (bd.subarray(o, o + 32).some(Boolean)) top.push([new PublicKey(bd.subarray(o, o + 32)).toBase58(), Number(bd.readBigInt64LE(o + 32))]); }
const gains = (await Promise.all(W.map(async (w) => [w, (await card(w))?.weeks.find((x) => x.week === wk)?.gain ?? 0] as [string, number]))).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
assert.deepEqual(top.map((x) => x[1]), gains.map((x) => x[1])); assert.deepEqual(new Set(top.map((x) => x[0])), new Set(gains.map((x) => x[0]))); say(`week board: ${top.length} players, right order`);

// 2. the server and the browser
const ar = join(dir, "archive"); mkdirSync(ar); writeFileSync(join(dir, "funder.json"), key(funder)); writeFileSync(join(dir, "auth.json"), key(auth)); writeFileSync(join(dir, "stranger.json"), key(stranger));
const newcomer = Keypair.generate().publicKey.toBase58();
writeFileSync(join(ar, "missions.json"), JSON.stringify({ v: 1, done: {}, players: { [newcomer]: { m: 9, r: 4, f: 1, c: 0, stamps: 12, days: {}, last: [], claims: { first: { at: 1, item: "title.fresh", opened: 2 }, tumble: { at: 2, item: "char.tumble", opened: 3 }, "card.1": { at: 3, item: "puff.grape", opened: 4 } } } } }));
writeFileSync(join(ar, "ranks.json"), JSON.stringify({ v: 1, done: {}, rooms: {}, unfallen: { day: "", wallets: [] }, players: { [newcomer]: { name: "Old Hand", pts: 520, best: 1, season: 0, crowns: 0, matches: 9, at: 1, day: "", week: 0, gain: 0, log: [], past: [] } } }));
const env = { ...process.env, SOLANA_RPC_URL: `http://127.0.0.1:${RPC}`, ER_RPC_URL: `http://127.0.0.1:${RPC}` }, node = ["--experimental-strip-types", "--no-warnings"];
const run = (a: string[], e: Record<string, string> = {}) => new Promise<{ code: number; out: string }>((r) => execFile(process.execPath, [...node, ...a], { cwd: ROOT, env: { ...env, ...e } }, (err: any, so, se) => r({ code: err?.code ?? 0, out: so + se })));
kids.push(spawn(process.execPath, [...node, "tools/indexer/server.ts"], { cwd: ROOT, env: { ...env, PORT: "18950", ARCHIVE: ar, FUNDER_KEYPAIR: join(dir, "funder.json"), CARDS_ON: "1" }, stdio: ["ignore", "ignore", "inherit"] }));
const api = async (p: string, body?: any) => { const r = await fetch("http://127.0.0.1:18950/api" + p, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}); return { code: r.status, ...(await r.json() as any) }; };
for (let i = 0; ; i++) { try { if ((await api("/features")).cards) break; } catch {} if (i > 60) throw new Error("no server"); await wait(250); }
const me = W[8], mis = await api("/missions?wallet=" + me), rk = await api("/rank?wallet=" + me), mine = (await card(me))!;
assert.equal(rk.pts, mine.pts); assert.equal(rk.chain.pda, C.card(new PublicKey(me)).toBase58()); assert.equal(mis.card, C.card(new PublicKey(me)).toBase58());
const brd = await api("/ranks?board=season&wallet=" + me); assert.equal(brd.me.pts, mine.pts); assert.equal(brd.rows[0].pts, Math.max(...(await Promise.all(W.map(card))).map((c) => c?.pts ?? 0)));
const ready = mis.missions.filter((x: any) => x.state === "ready").map((x: any) => x.id); say(`server shows the cards; ready to claim: ${ready.join(", ")}`); assert.ok(ready.includes("tumble") && ready.includes("card.1"));
assert.equal((await api("/missions/owns?item=char.tumble&wallet=" + me)).owns, false);
const ticket = await api("/missions/ticket"); assert.equal(ticket.payer, funder.publicKey.toBase58());
// refused: an old-style claim, somebody else's wallet, the wrong mission, an unfinished one
assert.equal((await api("/missions", JSON.parse(guest.sign("claim", "tumble")))).code, 409);
const good = JSON.parse(guest.claim("tumble", ticket));
assert.equal((await api("/missions", { ...good, wallet: W[7] })).ok, false); assert.equal((await api("/missions", { ...good, id: "first" })).ok, false);
assert.equal((await api("/missions", JSON.parse(guest.claim("card.9", ticket)))).code, 409); assert.equal((await api("/missions", JSON.parse(guest.sign("open", "tumble")))).code, 409);
const t1 = Date.now(), [a, b] = await Promise.all([api("/missions", good), api("/missions", good)]); assert.ok(a.ok && b.ok, JSON.stringify([a, b])); say(`Tumble claimed on Solana in ${Date.now() - t1} ms (pressed twice: one claim)`);
assert.deepEqual(a.chest.map((x: any) => x.item), ["char.tumble"]); assert.equal((await api("/missions/owns?item=char.tumble&wallet=" + me)).owns, true);
const op = await api("/missions", JSON.parse(guest.sign("open", "tumble"))); assert.ok(op.ok && op.owned.length === 1 && !op.chest.length);
for (;;) { const v = await api("/missions?wallet=" + me), x = v.missions.find((y: any) => y.state === "ready"); if (!x) break; const r = await api("/missions", JSON.parse(guest.claim(x.id, await api("/missions/ticket")))); assert.ok(r.ok, x.id + " " + r.error); await wait(50); }
const end = await api("/missions?wallet=" + me), done = (await card(me))!; assert.equal(end.chest.length + end.owned.length, 5 + done.cardsClaimed); assert.equal(done.cardsClaimed, Math.floor(done.stamps / 5)); say(`all ${5 + done.cardsClaimed} prizes claimed: ${[...end.owned, ...end.chest].map((x: any) => x.name).join(", ")}`);
// without our server: the player's own wallet pays and sends
// (player 8 has no SOL; a little is sent first)
await send(stranger)([SystemProgram.transfer({ fromPubkey: stranger.publicKey, toPubkey: new PublicKey(me), lamports: 5_000_000 })]);
const own = JSON.parse(guest.claim("tumble", { blockhash: (await conn.getLatestBlockhash()).blockhash })); await assert.rejects(conn.sendRawTransaction(Buffer.from(own.tx, "base64")), /custom program error/);

// 3. the import, once
const imp = ["tools/cards/import.ts", ar], dry = await run(imp); assert.match(dry.out, /1 to do \(1 new cards/); assert.equal(await card(newcomer), null);
if (now < 1_799_625_600 + 7 * 86_400) { const i1 = await run([...imp, "--send"], { PAYER: join(dir, "auth.json") }); assert.match(i1.out, /imported 1 of 1/); assert.match((await run([...imp, "--send"], { PAYER: join(dir, "auth.json") })).out, /1 already imported, 0 to do/);
  const v = await api("/missions?wallet=" + newcomer), rr = await api("/rank?wallet=" + newcomer); assert.deepEqual(v.owned.map((x: any) => x.item).sort(), ["char.tumble", "puff.grape", "title.fresh"]); assert.equal(v.missions.find((x: any) => x.id === "card.2").state, "ready"); assert.equal(rr.pts, now * 1000 < Date.UTC(2027, 0, 11) ? 520 : 0); assert.equal(rr.name, "Old Hand"); say("import: shown as before, only once"); }

// a copy of the live record (REAL_DIR=<dir with missions.json and ranks.json>): everybody must see what they saw before
if (process.env.REAL_DIR) { const r = await run(["tools/cards/import.ts", process.env.REAL_DIR, "--send"], { PAYER: join(dir, "auth.json") }); console.log(r.out.split("\n").slice(-16).map((l) => "      " + l).join("\n")); assert.equal(r.code, 0); say("the live record: nobody loses anything"); }

// 4. the public check finds nothing wrong, and finds a wrong card
for (const w of [me, W[0], newcomer]) { const r = await run(["tools/cards/check.ts", w, ...(w === me ? ["--missed"] : [])]); assert.equal(r.code, 0, r.out); assert.match(r.out, /OK: every number|has no card/); if (w === me) console.log(r.out.split("\n").filter((l, i, all) => i < 3 || i > all.length - 5).map((l) => "      " + l).join("\n")); }
assert.ok(new Recount().diff(done).length > 5); assert.deepEqual(new Recount().diff({ ...done, matches: 0, rounds: 0, finals: 0, crowns: 1, stamps: 0, started: false, weeks: [], claimed: 0, cardsClaimed: 0, owned: 1 << 11 }), ["Crowns: the card says 1, the matches say 0", "1 prizes without a claim"]);
say("check script: OK"); process.exit(0);
