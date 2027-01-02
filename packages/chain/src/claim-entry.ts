// fallrush-claim.js: globalThis.FallRushClaim for the Unity menu (FallRushClaim.jslib). Built by scripts/build-claim.mjs.
import { claimTx, guestAddress, signMission } from './missions.ts';
import { browserKV } from './storage.ts';

const { kv, persistent } = browserKV();
(globalThis as unknown as { FallRushClaim: unknown }).FallRushClaim = {
  /** The guest wallet's address; '' when this browser keeps no storage (progress could not be found again). */
  guest: () => (persistent ? guestAddress(kv) : ''),
  /** The signed body of a claim, as JSON. */
  sign: (action: string, id: string) => JSON.stringify(signMission(kv, Date.now(), action, id)),
  /** docs/28: a claim as a signed Solana transaction; `ticket` = who pays the fee + a fresh blockhash (/api/missions/ticket). */
  claim: (id: string, ticket: { payer?: string; blockhash: string }) => {
    const { wallet, tx } = claimTx(kv, id, ticket.blockhash, ticket.payer);
    return JSON.stringify({ action: 'claim', id, wallet, tx: btoa(String.fromCharCode(...tx)) });
  },
};
