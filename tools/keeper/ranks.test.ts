// What the keeper sends for the rank record (docs/23 §9). The program's own sums: programs/fall_rush/tests/rank_parity.rs
// and crates/rush-core-sbf-check/tests/p6.rs (ranks_recorded_from_the_match).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@solana/web3.js";
import { decodeRank, lastRounds, readBack, startOf } from "./ranks.ts";

const day = (s: string) => Date.parse(s + "T12:00:00Z");
test("a new account starts with the points the server counted", () => {
  const p: any = { pts: 415, season: 0, day: "2027-01-02", crowns: 2, matches: 9 };
  assert.deepEqual(startOf(undefined, day("2027-01-02")), { points: 0, b: 0n });
  const a = startOf(p, day("2027-01-02"));
  assert.equal(a.points, 415); assert.equal(Number(a.b & 0xffffffffn), Math.floor(day("2027-01-02") / 86_400_000));
  assert.equal(Number((a.b >> 32n) & 0xffffn), 2); assert.equal(Number(a.b >> 48n), 9);
  assert.equal(startOf(p, day("2027-01-12")).points, 0, "the pre-season does not carry over");
  const q = startOf({ ...p, season: 1 }, day("2027-02-09"));
  assert.equal(q.points, 207, "half of Season 1 stays"); assert.equal(q.b >> 32n, 0n, "Crowns and matches start again");
});
test("the last round each player really played", () => {
  const moved = Array.from({ length: 5 }, () => Array(12).fill(0)), x = { ticks: [0, 1000, 1000, 1000, 1000], moved };
  for (const r of [1, 2, 3, 4]) moved[r][0] = 500;
  moved[1][1] = 500; moved[2][1] = 500;
  moved[1][2] = 500;
  const slots = Array.from({ length: 12 }, () => ({ state: 2, round: 4 })); slots[1] = { state: 3, round: 3 }; slots[2] = { state: 3, round: 1 };
  assert.deepEqual(lastRounds({ humanMask: 0b1111 }, x, slots).slice(0, 5), [4, 2, 1, 0, 0]);
});
test("the account's layout", () => {
  const d = Buffer.alloc(8 + 56 + 56 * 8), w = Keypair.generate().publicKey, m = Keypair.generate().publicKey;
  w.toBuffer().copy(d, 8); d.writeUInt32LE(580, 40); d.writeUInt16LE(1, 52); d.writeUInt16LE(3, 54); d.writeUInt16LE(7, 56); d[58] = 1;
  m.toBuffer().copy(d, 64); d.writeBigInt64LE(1_799_000_000n, 96); d.writeUInt32LE(500, 104); d.writeUInt32LE(580, 108); d[112] = 4; d[113] = 2;
  assert.deepEqual(decodeRank(d), { wallet: w.toBase58(), points: 580, season: 1, crowns: 3, matches: 7, best: 1, lines: [{ match: m.toBase58(), at: 1_799_000_000_000, from: 500, to: 580, out: 4, outlasted: 2 }] });
});
test("a Solana node that is behind is asked again", async () => {
  const d = (m: any, w: any) => { const b = Buffer.alloc(8 + 56 + 56 * 8); w.toBuffer().copy(b, 8); m.toBuffer().copy(b, 64); b.writeBigInt64LE(1_799_000_000n, 96); b.writeUInt32LE(0, 104); b.writeUInt32LE(40, 108); return { data: b }; };
  const [m, old, a, b, ka, kb] = Array.from({ length: 6 }, () => Keypair.generate().publicKey), asked: number[] = [];
  const answers = [[null, d(old, b)], [d(m, a), d(old, b)], [d(m, b)]];
  const rows = await readBack(m.toBase58(), [ka, kb], async (k) => { asked.push(k.length); return answers.shift()!; }, 1);
  assert.deepEqual(rows, { [a.toBase58()]: { pda: ka.toBase58(), from: 0, to: 40 }, [b.toBase58()]: { pda: kb.toBase58(), from: 0, to: 40 } });
  assert.deepEqual(asked, [2, 2, 1]);
  assert.deepEqual(await readBack("x", [], async () => { throw new Error("nothing to ask"); }, 1), {});
  await assert.rejects(readBack(m.toBase58(), [ka], async () => [null], 1), /cannot be read back/);
});
