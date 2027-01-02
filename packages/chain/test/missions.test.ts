// You Claim: what the browser signs is what the server accepts, with the wallet the on-chain session uses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { BURNER_KEY, guestAddress, signMission } from '../src/missions.ts';
import { DEFAULTS } from '../src/config.ts';
import { Wallet } from '../src/wallet.ts';
import { verifyClaim } from '../../../tools/indexer/missions.ts';
import { memKV } from './helpers/fake.ts';

test('a claim signed in the browser passes the server check, a changed one does not', () => {
  const kv = memKV(), now = Date.now(), b = signMission(kv, now, 'claim', 'card.3');
  assert.equal(b.wallet, guestAddress(kv)); // kept, not made again
  assert.equal(verifyClaim(b, now + 1000), null);
  assert.equal(verifyClaim({ ...b, id: 'tumble' }, now), 'bad signature');
  assert.throws(() => signMission(kv, now, 'send', 'card.3'));
  assert.throws(() => signMission(kv, now, 'claim', 'x\nwallet'));
});
test('the menu and the on-chain session share one wallet, whoever makes it first', () => {
  assert.equal(BURNER_KEY, DEFAULTS.burnerKey);
  const a = memKV(), w = guestAddress(a);
  const s = new Wallet(a, DEFAULTS.burnerKey, DEFAULTS.sessionKey, () => 0);
  assert.equal(s.burnerCreated, false); assert.equal(s.burner.publicKey.toBase58(), w);
  const b = memKV(), s2 = new Wallet(b, DEFAULTS.burnerKey, DEFAULTS.sessionKey, () => 0);
  assert.equal(guestAddress(b), s2.burner.publicKey.toBase58());
});
const built = new URL('../../../client-unity/Assets/StreamingAssets/fallrush-claim.js', import.meta.url);
test('the built script works in a bare browser context', { skip: existsSync(built) ? false : 'not built' }, () => {
  const kv = memKV(), box: Record<string, unknown> = { TextEncoder, crypto: globalThis.crypto, localStorage: kv, console };
  const ctx = vm.createContext(box); vm.runInContext(readFileSync(built, 'utf8'), ctx);
  const C = box.FallRushClaim as { guest(): string; sign(a: string, i: string): string };
  const b = JSON.parse(C.sign('open', 'first'));
  assert.equal(b.wallet, C.guest()); assert.equal(verifyClaim(b, Date.now()), null);
});
test('a claim on Solana is exactly one CLAIM on the own card, and only our fee payer can complete it', async () => {
  const { Keypair, PublicKey, Connection } = await import('@solana/web3.js');
  const { Cards, missionNo } = await import('../../../tools/indexer/cards.ts'), { claimTx, cardAddress, PROGRAM } = await import('../src/missions.ts');
  const payer = Keypair.generate(), cards = new Cards(new Connection('http://127.0.0.1:1'), new PublicKey(PROGRAM), payer), hash = Keypair.generate().publicKey.toBase58();
  for (let i = 0; i < 40; i++) { const k = Keypair.generate().publicKey; assert.equal(new PublicKey(cardAddress(k.toBytes())).toBase58(), cards.C.card(k).toBase58()); }
  const kv = memKV(), b64 = (x: Uint8Array) => Buffer.from(x).toString('base64');
  for (const id of ['first', 'tumble', 'card.12']) {
    const { wallet, tx } = claimTx(kv, id, hash, payer.publicKey.toBase58()), done = cards.check(b64(tx), wallet, missionNo(id));
    assert.equal(wallet, guestAddress(kv)); assert.ok(done.verifySignatures());
    assert.throws(() => cards.check(b64(tx), wallet, 3)); // another mission than the one asked for
    assert.throws(() => cards.check(b64(tx), guestAddress(memKV()), missionNo(id))); // another player's card
    const bent = tx.slice(); bent[bent.length - 1] ^= 1; assert.throws(() => cards.check(b64(bent), wallet, missionNo(id)));
    const forged = tx.slice(); forged[70] ^= 1; assert.throws(() => cards.check(b64(forged), wallet, missionNo(id)), /signature/);
  }
  const self = claimTx(kv, 'first', hash); // without our server: the wallet pays itself
  assert.throws(() => cards.check(b64(self.tx), self.wallet, 0));
  const { Transaction } = await import('@solana/web3.js'); assert.ok(Transaction.from(self.tx).verifySignatures());
  assert.throws(() => claimTx(kv, 'drain', hash)); assert.equal(missionNo('d.play2'), -1);
});
