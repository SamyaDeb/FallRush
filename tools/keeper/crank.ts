// fullchain: the keeper's tick crank. Streams `crank(budget)` transactions (1.4M CU, permissionless, never fail on the
// program side) at a target rate next to the timed tasks. A heavy Capsule Run tick can need more than a task
// execution's 400k CU (one player's step up to ~866k, docs/proof/fullchain/RESEARCH.md §7); the crank runs it.
// The slice size never changes the simulation (RESEARCH §1), so the budget adapts freely: when the World makes no
// progress for STUCK_MS (a slice over 1.4M CU fails at the same point every time), the budget halves (floor 1,000 =
// the timed task's slice, one player always fits); after UP_MS of progress it doubles back (cap 9,000).
// followups (CRANK_GATE): an optional `gate` (policy.gateStep in daemon.ts) closes the crank while the World keeps up
// with real time on the timed tasks alone; a closed gate sends nothing (no burst when it reopens, and the pause never
// reads as "stuck"). It only changes which transactions land, never the simulation.
// 2027-01-02: the rollup's shared task scheduler stopped running our timed tasks, so the crank was alone: 50 sends/s and
// two slices per Capsule Run tick = 25 ticks/s. The World fell up to 22 s behind and the players' inputs were refused.
// Now `behind` raises the rate to `boostRate` until the World has caught up, and transactions are signed from a prebuilt
// message (0.03 ms instead of ~12 ms each on the server), so the faster crank costs less CPU than the slow one did.
import { createPrivateKey, sign as edSign } from "node:crypto";
import { Transaction, Connection, Keypair, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { cu, sleep } from "./lib.ts";

export const BUDGETS = [6000, 4500, 2250, 1000]; // LiteSVM Capsule Run 12p max per execution: 6000 → 1.43M (rare), 4500 → 1.38M

export type CrankStats = { sent: number; ok: number; err: number; skipped: number; down: number; up: number; msAt: Record<number, number>;
  /** sends not made because the gate was closed (CRANK_GATE=1; 0 otherwise) */
  gated: number; gate?: object;
  /** ms spent at boostRate, times it was switched on, and the most ticks the World was behind */
  boostMs: number; boosts: number; maxBehind: number };
export const MAX_INFLIGHT = Number(process.env.CRANK_MAX_INFLIGHT ?? 64);

/**
 * A signer for one instruction whose transactions differ only in blockhash and compute limit: the message is compiled
 * once, then both are patched in place. The first result is checked against web3.js byte for byte (throws if not equal).
 */
export function fastSigner(wallet: Keypair, ix: TransactionInstruction): (blockhash: string, units: number) => Buffer {
  const build = (bh: string, units: number) => {
    const tx = new Transaction().add(cu(units), ix);
    tx.feePayer = wallet.publicKey; tx.recentBlockhash = bh;
    return tx;
  };
  const a = new PublicKey(Buffer.alloc(32, 0xa5)).toBase58(), b = new PublicKey(Buffer.alloc(32, 0x5a)).toBase58();
  const msg = Buffer.from(build(a, 0x01010101).serializeMessage());
  const firstDiff = (other: Buffer, n: number) => {
    if (other.length !== msg.length) throw new Error("crank message length changed");
    const d: number[] = [];
    for (let i = 0; i < msg.length; i++) if (msg[i] !== other[i]) d.push(i);
    if (d.length !== n || d[n - 1] - d[0] !== n - 1) throw new Error("crank message layout");
    return d[0];
  };
  const bhAt = firstDiff(Buffer.from(build(b, 0x01010101).serializeMessage()), 32);
  const cuAt = firstDiff(Buffer.from(build(a, 0x02020202).serializeMessage()), 4);
  const key = createPrivateKey({ key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), Buffer.from(wallet.secretKey.subarray(0, 32))]), format: "der", type: "pkcs8" });
  let bhStr = "";
  const make = (blockhash: string, units: number) => {
    if (blockhash !== bhStr) { new PublicKey(blockhash).toBuffer().copy(msg, bhAt); bhStr = blockhash; }
    msg.writeUInt32LE(units, cuAt);
    return Buffer.concat([Buffer.from([1]), edSign(null, msg, key), msg]);
  };
  const ref = build(b, 1_399_999); ref.sign(wallet);
  if (!make(b, 1_399_999).equals(ref.serialize())) throw new Error("crank fast signer differs from web3.js");
  return make;
}

export function startCrank(o: {
  er: Connection;
  wallet: Keypair;
  /** the crank instruction for a budget */
  ix: (budget: number) => Promise<TransactionInstruction>;
  /** the World's current progress key (tick:part), updated by the caller's account subscription */
  progress: () => string;
  /** sends per second (the rollup lands ~108/s from one sender, RESEARCH §9) */
  rate?: number;
  /** ticks the World is behind real time (policy.tickDebt), null = unknown: over 2 → boostRate until it is ≤ 1 */
  behind?: () => number | null;
  boostRate?: number;
  stuckMs?: number;
  upMs?: number;
  log?: (o: object) => void;
  /** CRANK_GATE: true = send (the World is behind real time / stalled); absent = always send (today's behaviour) */
  gate?: () => boolean;
  /** the gate's own counters (opens / closes / open ms), merged into the stats as `gate` on stop */
  gateStats?: () => object;
}) {
  const rate = o.rate ?? 50, stuckMs = o.stuckMs ?? 250, upMs = o.upMs ?? 1000, boostRate = Math.max(rate, o.boostRate ?? rate);
  const st: CrankStats = { sent: 0, ok: 0, err: 0, skipped: 0, down: 0, up: 0, msAt: {}, gated: 0, boostMs: 0, boosts: 0, maxBehind: 0 };
  let inflight = 0;
  let run = true;
  const done = (async () => {
    const ixs: Record<number, TransactionInstruction> = {};
    for (const b of BUDGETS) ixs[b] = await o.ix(b);
    const fast: Record<number, ReturnType<typeof fastSigner> | null> = {};
    for (const b of BUDGETS) try { fast[b] = fastSigner(o.wallet, ixs[b]); } catch (e: any) { fast[b] = null; o.log?.({ ev: "crank_slow_signer", budget: b, err: String(e?.message ?? e).slice(0, 120) }); }
    let level = 0, levelAt = Date.now();
    let bh = (await o.er.getLatestBlockhash("processed")).blockhash, bhAt = Date.now(), nonce = 0;
    let lastProg = o.progress(), lastProgAt = Date.now(), t0 = Date.now(), credit = 0, boosted = false, wasOpen = true, closedAt = 0;
    while (run) {
      const now = Date.now();
      if (now - bhAt > 1500) { o.er.getLatestBlockhash("processed").then((x) => { bh = x.blockhash; }).catch(() => {}); bhAt = now; }
      const p = o.progress();
      if (p !== lastProg) { lastProg = p; lastProgAt = now; }
      if (o.gate) {
        let open = true;
        try { open = o.gate(); } catch { open = true; } // fail open
        if (!open) {
          // closed: no sends; on reopen the rate clock restarts (no catch-up burst) and the budget level and its stuck
          // detector resume as if the pause never happened. `gated` = the sends the closed time would have made
          if (wasOpen) {
            st.msAt[BUDGETS[level]] = (st.msAt[BUDGETS[level]] ?? 0) + (now - levelAt); // msAt = sending time
            closedAt = now; wasOpen = false;
          }
          await sleep(3);
          continue;
        }
        if (!wasOpen) { st.gated += Math.floor(((now - closedAt) / 1000) * rate); wasOpen = true; lastProgAt = now; levelAt = now; t0 = now; credit = 0; }
      }
      const debt = o.behind?.() ?? null;
      if (debt !== null) { if (debt > st.maxBehind) st.maxBehind = debt; if (!boosted && debt > 2) { boosted = true; st.boosts++; } else if (boosted && debt <= 1) boosted = false; }
      if (now - lastProgAt > stuckMs && level < BUDGETS.length - 1) {
        st.msAt[BUDGETS[level]] = (st.msAt[BUDGETS[level]] ?? 0) + (now - levelAt);
        level++; levelAt = now; lastProgAt = now; st.down++;
        o.log?.({ ev: "crank_budget", budget: BUDGETS[level], why: "stuck", at: p });
      } else if (level > 0 && now - levelAt > upMs && now - lastProgAt < stuckMs) {
        st.msAt[BUDGETS[level]] = (st.msAt[BUDGETS[level]] ?? 0) + (now - levelAt);
        level--; levelAt = now; st.up++;
      }
      // at most 250 ms of sends at once after a pause of this process: the same catch-up the in-flight cap allowed
      credit = Math.min(boostRate / 4, credit + ((now - t0) / 1000) * (boosted ? boostRate : rate));
      if (boosted) st.boostMs += now - t0;
      t0 = now;
      while (credit >= 1) {
        credit--;
        // production canary: unbounded fire-and-forget sends starved a 0.25-CPU keeper (0.2x real time); at most
        // MAX_INFLIGHT sends are open, the rest of this slot's budget is skipped (the next sends catch up)
        if (inflight >= MAX_INFLIGHT) { st.skipped++; continue; }
        const units = 1_400_000 - (nonce++ % 4096), f = fast[BUDGETS[level]];
        let raw: Buffer;
        if (f) raw = f(bh, units);
        else {
          const tx = new Transaction().add(cu(units), ixs[BUDGETS[level]]);
          tx.feePayer = o.wallet.publicKey; tx.recentBlockhash = bh; tx.sign(o.wallet);
          raw = tx.serialize();
        }
        inflight++;
        o.er.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 }).then(() => st.ok++).catch(() => st.err++).finally(() => inflight--);
        st.sent++;
      }
      await sleep(3);
    }
    if (wasOpen) st.msAt[BUDGETS[level]] = (st.msAt[BUDGETS[level]] ?? 0) + (Date.now() - levelAt);
    else st.gated += Math.floor(((Date.now() - closedAt) / 1000) * rate);
  })();
  return { stats: st, stop: async () => { run = false; await done; if (o.gateStats) { try { st.gate = o.gateStats(); } catch {} } return st; } };
}
