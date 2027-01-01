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
