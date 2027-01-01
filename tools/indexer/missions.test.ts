// You Claim rules.  node --experimental-strip-types --no-warnings --test tools/indexer/missions.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as M from "./missions.ts";

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const enc = (b: Buffer) => { let n = BigInt("0x" + b.toString("hex")), s = ""; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; } for (const x of b) { if (x) break; s = "1" + s; } return s; };
function guest() {
  const k = generateKeyPairSync("ed25519");
  const w = enc((k.publicKey.export({ format: "der", type: "spki" }) as Buffer).subarray(12));
  return { w, req: (action: string, id: string, t = Date.now(), as = w) => ({ action, id, wallet: as, t, sig: enc(sign(null, Buffer.from(M.claimText(action, id, as, t)), k.privateKey)) }) };
}
const bots = Array.from({ length: 12 }, (_, i) => `bot${i}`);
/** The receipt shape of a real archived match (docs/proof/p6/e2e/p6-web-20261123-210117). */
function match(humans: Record<number, string>, o: { q?: number[]; champion?: number; placements?: number[]; status?: number; trust?: number; judge?: boolean; doneAt?: number; hex?: string } = {}) {
  const wallets = [...bots]; let humanMask = 0;
  for (const [i, w] of Object.entries(humans)) { wallets[+i] = w; humanMask |= 1 << +i; }
  const q = o.q ?? [735, 668, 656];
  return { matchHex: o.hex ?? "aa", doneAt: o.doneAt ?? Date.now(), judge: o.judge, receipt: { status: o.status ?? 5, trust: o.trust ?? 7, humanMask, champion: o.champion ?? 4, wallets, placements: o.placements ?? [4, 7, 9, 255, 255, 255, 255, 255, 255, 255, 255, 255],
    markets: [{ winners: 16, status: 3 }, { winners: 16, status: 3 }, ...q.map((winners) => ({ winners, status: 3 }))] } };
}
const store = () => { const dir = mkdtempSync(join(tmpdir(), "fr-missions-")); return { dir, file: join(dir, "missions.json") }; };

test("rounds, Final and Crown are read from the receipt of a real match", () => {
  const r = M.resultsOf(match({ 0: "a", 2: "b", 4: "c", 5: "d", 7: "e" }))!;
  assert.deepEqual(r.map((x) => [x.wallet, x.rounds, x.final, x.crown]), [["a", 1, false, false], ["b", 2, false, false], ["c", 4, true, true], ["d", 0, false, false], ["e", 3, true, false]]);
});
test("stopped matches and judge rooms with skipped rounds do not count; a full on-chain judge room does", () => {
  assert.equal(M.resultsOf(match({ 0: "a" }, { status: 6 })), null);
  assert.equal(M.resultsOf(match({ 0: "a" }, { judge: true, trust: 3 })), null);
  assert.equal(M.resultsOf(match({ 0: "a" }, { judge: true, trust: 7 }))!.length, 1);
  assert.equal(M.resultsOf({}), null);
});
test("a match counts once, also after a restart", () => {
  const { file } = store(), m = { x: match({ 5: "a" }) } as any;
  const a = new M.Missions(file);
  assert.equal(a.ingest(["x"], (i) => m[i]), 1);
  assert.equal(a.ingest(["x"], (i) => m[i]), 0);
  const b = new M.Missions(file);
  assert.equal(b.ingest(["x"], (i) => m[i]), 0);
  assert.equal(b.data.players.a.m, 1);
  assert.equal(b.view("a").missions.find((x) => x.id === "first")!.state, "ready");
  assert.equal(b.view("nobody").missions.find((x) => x.id === "first")!.state, "open");
});
test("claim, then open; twice is safe and gives nothing extra", () => {
  const { file } = store(), g = guest(), s = new M.Missions(file);
  s.ingest(["x"], () => match({ 5: g.w }));
  assert.equal(s.act(g.req("open", "first")).code, 409);
  const c = s.act(g.req("claim", "first"));
  assert.equal(c.code, 200); assert.deepEqual(c.body.chest.map((x: any) => x.item), ["title.fresh"]);
  assert.equal(s.act(g.req("claim", "first")).body.chest.length, 1);
  assert.deepEqual(s.act(g.req("open", "first")).body.owned.map((x: any) => x.name), ["Fresh Toy"]);
  assert.equal(s.act(g.req("claim", "first")).body.chest.length, 0);
  assert.equal(new M.Missions(file).view(g.w).owned.length, 1);
});
test("fake claims: wrong wallet, changed text, old request, unfinished mission, daily, junk", () => {
  const { file } = store(), g = guest(), thief = guest(), s = new M.Missions(file);
  s.ingest(["x"], () => match({ 5: g.w }));
  assert.equal(s.act(thief.req("claim", "first", Date.now(), g.w)).body.error, "bad signature");
  assert.equal(s.act({ ...g.req("claim", "first"), id: "tumble" }).body.error, "bad signature");
  assert.match(s.act(g.req("claim", "first", Date.now() - 3_600_000)).body.error, /too old/);
  assert.equal(s.act(g.req("claim", "tumble")).code, 409);
  assert.equal(s.act(g.req("claim", "round1")).code, 409);
  assert.equal(s.act(g.req("claim", "d.play2")).code, 409);
  assert.equal(s.act(g.req("claim", "card.1")).code, 409);
  assert.equal(s.act(thief.req("claim", "first")).code, 409);
  for (const j of [{}, { action: "claim" }, { ...g.req("claim", "first"), sig: "0OIl" }, { ...g.req("claim", "first"), t: "x" }]) assert.equal(s.act(j).code, 400);
  assert.equal(s.view(g.w).chest.length, 0);
});
test("one Crown gives Tumble; without a claim nobody owns him", () => {
  const { file } = store(), g = guest(), s = new M.Missions(file);
  s.ingest(["x"], () => match({ 4: g.w }));
  assert.equal(s.owns(g.w, M.TUMBLE), false);
  assert.equal(s.act(g.req("claim", "tumble")).code, 200);
  assert.equal(s.owns(g.w, M.TUMBLE), true);
});
test("five spikes give Tumble without a Crown or a Final", () => {
  const p = M.newPlayer(), t0 = Date.parse("2027-01-01T12:00:00Z");
  const res = { wallet: "a", rounds: 1, final: false, crown: false, friends: false };
  for (let d = 0; d < 5; d++) for (let i = 0; i < 2; i++) M.addResult(p, res, t0 + d * 86_400_000, "");
  assert.equal(p.stamps, 10); // 2 stamps a day: play 2, survive 1
  assert.deepEqual(M.spikesOf(p).map((x) => x.done), [true, true, true, true, true]);
  assert.equal(p.c, 0); assert.equal(M.tumbleReady(p), true);
  p.stamps = 9; assert.equal(M.tumbleReady(p), false);
});
test("a new day starts the daily missions again and keeps the stamps", () => {
  const p = M.newPlayer(), t = Date.parse("2027-01-01T23:59:00Z"), x = { wallet: "a", rounds: 1, final: false, crown: false, friends: true };
  M.addResult(p, x, t, "h1");
  const day = (at: number) => M.missionsOf(p, at).filter((r) => r.group === "day").map((r) => r.have);
  assert.deepEqual(day(t), [1, 1, 1]); assert.deepEqual(day(t + 120_000), [0, 0, 0]);
  assert.equal(p.stamps, 2); assert.deepEqual(p.last, ["h1"]);
});
test("week cards: one surprise each, never twice the same, a sock when you own everything", () => {
  const { file } = store(), g = guest(), s = new M.Missions(file);
  s.ingest(["x"], () => match({ 5: g.w }));
  s.data.players[g.w].stamps = 5 * 9 + 2;
  const got: string[] = [];
  for (let n = 1; n <= 9; n++) { const r = s.act(g.req("claim", `card.${n}`)); assert.equal(r.code, 200); got.push(r.body.chest.at(-1).item); }
  assert.equal(new Set(got.slice(0, 7)).size, 7); assert.deepEqual(got.slice(7), ["sock", "sock"]);
  assert.equal(s.act(g.req("claim", "card.10")).code, 409);
  assert.equal(s.act(g.req("claim", "card.12")).code, 409);
  assert.equal(s.view(g.w).missions.at(-1)!.have, 2);
});
test("a broken file falls back to the last good copy", () => {
  const { file } = store(), s = new M.Missions(file);
  s.ingest(["x"], () => match({ 5: "a" })); s.ingest(["x", "y"], () => match({ 5: "a" }));
  assert.ok(readFileSync(file + ".bak", "utf8").length > 10);
  writeFileSync(file, '{"v":1,"pla');
  assert.equal(new M.Missions(file).data.players.a.m, 1);
});
