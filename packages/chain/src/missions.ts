// You Claim (docs/22, docs/28): the guest wallet on the menu, where no session runs. A claim is a Solana transaction
// signed here (our server only pays its fee); opening a prize is a signed message. Its own small script (fallrush-claim.js) so the menu
// does not load the whole chain bundle. The secret stays in this browser; it is never logged, returned or sent.
import { ed25519 } from '@noble/curves/ed25519';
import { sha256 } from '@noble/hashes/sha2';
import { b58decode, b58encode } from './b58.ts';
import type { KV } from './storage.ts';

/** The same place the on-chain session keeps its burner (config.ts DEFAULTS.burnerKey): one player, one wallet. */
export const BURNER_KEY = 'fallrush.burner.v1';

/** The exact text the server checks (tools/indexer/missions.ts claimText). */
export const claimText = (action: string, id: string, wallet: string, t: number) => `Fall Rush: ${action} ${id}\nwallet ${wallet}\ntime ${t}`;

/** The guest wallet: 64 bytes, base58 (seed + public key: a Solana keypair). Made on the first visit, then kept. */
function secret(kv: KV): Uint8Array {
  const raw = kv.getItem(BURNER_KEY);
  if (raw) {
    try { const k = b58decode(raw); if (k.length === 64) return k; } catch { /* unreadable: a new one, as wallet.ts does */ }
  }
  const seed = ed25519.utils.randomPrivateKey(), k = new Uint8Array(64);
  k.set(seed); k.set(ed25519.getPublicKey(seed), 32);
  kv.setItem(BURNER_KEY, b58encode(k));
  return k;
}
export const guestAddress = (kv: KV) => b58encode(secret(kv).subarray(32));

/** The body of POST /api/missions, signed. Only "claim" / "open" of a plain mission id: never free text. */
export function signMission(kv: KV, now: number, action: string, id: string) {
  if (action !== 'claim' && action !== 'open') throw new Error('bad action');
  if (!/^[a-z0-9.]{1,24}$/.test(id)) throw new Error('bad mission');
  const k = secret(kv), wallet = b58encode(k.subarray(32)), t = Math.round(now);
  return { action, id, wallet, t, sig: b58encode(ed25519.sign(new TextEncoder().encode(claimText(action, id, wallet, t)), k.subarray(0, 32))) };
}

// ------------------------------------------------------------------ claims on Solana (docs/28)
/** The Fall Rush program: fixed here, so a server answer can never make this wallet sign anything else. */
export const PROGRAM = '4yehffTS5zxw9vqHpmiAgxoqqUDBVgrCTyH5eyL4Dsk4';
const MISSION_NO: Record<string, number> = { first: 0, round1: 1, round5: 2, final: 3, tumble: 4 };
const P6 = sha256(new TextEncoder().encode('global:p6')).subarray(0, 8), CLAIM = 24;

/** The player's card: PDA ["card", wallet] (the first bump whose hash is not a point on the curve). */
export function cardAddress(wallet: Uint8Array): Uint8Array {
  const program = b58decode(PROGRAM), te = new TextEncoder();
  for (let bump = 255; bump > 0; bump--) {
    const h = sha256(concat(te.encode('card'), wallet, Uint8Array.of(bump), program, te.encode('ProgramDerivedAddress')));
    try { ed25519.ExtendedPoint.fromHex(h); } catch { return h; }
  }
  throw new Error('no address');
}
const concat = (...xs: Uint8Array[]) => { const o = new Uint8Array(xs.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of xs) { o.set(x, i); i += x.length; } return o; };

/** The claim of one mission, signed: a transaction with exactly one instruction (CLAIM on this wallet's own card).
 * `payer` pays the fee and still has to sign; without it this wallet pays and the transaction is complete. */
export function claimTx(kv: KV, id: string, blockhash: string, payer?: string): { wallet: string; tx: Uint8Array } {
  const no = MISSION_NO[id] ?? (/^card\.\d{1,5}$/.test(id) ? 16 : -1);
  if (no < 0) throw new Error('bad mission');
  const k = secret(kv), me = k.subarray(32), pay = payer ? b58decode(payer) : me, hash = b58decode(blockhash);
  if (pay.length !== 32 || hash.length !== 32) throw new Error('bad ticket');
  const own = b58encode(pay) === b58encode(me), signers = own ? [me] : [pay, me], i = own ? 0 : 1;
  const data = new Uint8Array(57); data.set(P6); data[8] = CLAIM; data[9] = no; // a = the mission, b and data = 0
  const msg = concat(Uint8Array.of(signers.length, 0, 1, signers.length + 2), ...signers, cardAddress(me), b58decode(PROGRAM), hash,
    Uint8Array.of(1, i + 2, 2, i, i + 1, data.length), data);
  const sig = ed25519.sign(msg, k.subarray(0, 32));
  return { wallet: b58encode(me), tx: concat(Uint8Array.of(signers.length), ...(own ? [] : [new Uint8Array(64)]), sig, msg) };
}
