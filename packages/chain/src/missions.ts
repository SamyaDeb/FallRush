// You Claim (docs/22): the guest wallet on the menu, where no session runs. A claim is one signed message to our own
// server (tools/indexer/missions.ts), never a Solana transaction. Its own small script (fallrush-claim.js) so the menu
// does not load the whole chain bundle. The secret stays in this browser; it is never logged, returned or sent.
import { ed25519 } from '@noble/curves/ed25519';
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
