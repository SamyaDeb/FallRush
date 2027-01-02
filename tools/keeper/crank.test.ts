// the crank's rate and its fast signer (no RPC, no keys on disk)
//   node --experimental-strip-types --no-warnings --test tools/keeper/crank.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { ComputeBudgetInstruction, Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { fastSigner, startCrank } from "./crank.ts";

const key = (n: number) => new PublicKey(Buffer.alloc(32, n));
const ix = (budget: number) => { const data = Buffer.alloc(12, 7); data.writeUInt32LE(budget, 8); return new TransactionInstruction({ programId: key(9), keys: Array.from({ length: 22 }, (_, i) => ({ pubkey: key(20 + i), isSigner: false, isWritable: i < 3 })), data }); };
const wallet = Keypair.generate();

test("fastSigner: valid signatures, the blockhash, compute limit and instruction asked for", () => {
  const f = fastSigner(wallet, ix(6000));
  for (const [bh, units] of [[key(200), 1_400_000], [key(201), 1_395_905], [key(200), 1_399_999]] as [PublicKey, number][]) {
    const tx = Transaction.from(f(bh.toBase58(), units));
    assert.ok(tx.verifySignatures());
    assert.equal(tx.recentBlockhash, bh.toBase58());
    assert.equal(ComputeBudgetInstruction.decodeSetComputeUnitLimit(tx.instructions[0]).units, units);
    assert.deepEqual(tx.instructions[1].data, ix(6000).data);
    assert.ok(tx.feePayer!.equals(wallet.publicKey));
  }
});

/** a World that needs `slices` cranks per tick, driven only by this crank, in real time for `ms` */
async function race(slices: number, boostRate: number, ms: number) {
  let execs = 0; const t0 = Date.now(), seen = new Set<string>();
  const ticks = () => Math.floor(execs / slices), due = () => Math.floor(((Date.now() - t0) * 30) / 1000) + 1;
  const er: any = {
    getLatestBlockhash: async () => ({ blockhash: key(200).toBase58() }),
    sendRawTransaction: async (raw: Buffer) => { seen.add(raw.subarray(1, 65).toString("hex")); await new Promise((r) => setTimeout(r, 40)); if (execs % slices || ticks() < due()) execs++; return "sig"; },
  };
  const c = startCrank({ er, wallet, ix: async (b) => ix(b), progress: () => String(execs), behind: () => due() - ticks(), rate: 50, boostRate });
  await new Promise((r) => setTimeout(r, ms));
  const lag = due() - ticks(), st = await c.stop();
  return { lag, st, unique: seen.size };
}

test("two slices per tick: the fixed 50/s falls behind, the boost keeps up", async () => {
  const [old, now, light] = await Promise.all([race(2, 50, 4000), race(2, 100, 4000), race(1, 100, 4000)]);
  assert.ok(old.lag >= 15, `50/s lag ${old.lag}`);
  assert.ok(now.lag <= 6, `boost lag ${now.lag}`);
  assert.ok(now.st.boosts >= 1 && now.st.boostMs > 1000);
  assert.ok(light.lag <= 4 && light.st.sent < 260, `light round: lag ${light.lag}, sent ${light.st.sent}`);
  assert.equal(now.unique, now.st.sent, "every transaction is different (the rollup drops duplicates)");
});
