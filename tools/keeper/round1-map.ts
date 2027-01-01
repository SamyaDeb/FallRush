// Point delegated arenas at another sealed round 1 map (docs/26); only between matches. The other four maps, the parts
// and the slot time stay as they are.
//   P2_NET=devnet node --experimental-strip-types tools/keeper/round1-map.ts <new | map account> <arena id>...
// new = the account sealed by setup.ts (key map2-BlockPartyDash); its bytes must equal maps/BlockPartyDash.mapblob.
import { PublicKey } from "@solana/web3.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { base, pe, pda, key, sendEr, wallet, sha256, sleep, ROOT, PROGRAM_ID } from "./lib.ts";
const [which, ...ids] = process.argv.slice(2);
if (!which || !ids.length) { console.error("usage: round1-map.ts <new | map account> <arena id>..."); process.exit(2); }
const map = which === "new" ? key("map2-BlockPartyDash").publicKey : new PublicKey(which);
const info = await base.getAccountInfo(map);
if (!info || !info.owner.equals(PROGRAM_ID) || info.data[44] !== 1) throw new Error(`${map.toBase58()} is not a sealed map`);
const have = sha256(info.data.subarray(80)).toString("hex");
if (which === "new" && have !== sha256(readFileSync(join(ROOT, "maps/BlockPartyDash.mapblob"))).toString("hex")) throw new Error("the sealed map differs from maps/BlockPartyDash.mapblob");
for (const id of ids.map(Number)) {
  const arena = pda.arena(id), a: any = await pe.account.arena.fetch(arena);
  if (!a.maps[0].equals(map)) await sendEr([await pe.methods.setArena([map, ...a.maps.slice(1)], a.parts, a.slotMs).accountsPartial({ authority: wallet.publicKey, arena }).instruction()], [wallet], "set_arena");
  let b: any;
  for (let i = 0; i < 20; i++) { b = await pe.account.arena.fetch(arena); if (b.maps[0].equals(map)) break; await sleep(300); }
  if (!b.maps[0].equals(map) || b.parts !== a.parts || b.slotMs !== a.slotMs) throw new Error(`arena ${id}: not switched`);
  console.log(`arena ${id}: round 1 map ${a.maps[0].toBase58()} -> ${map.toBase58()} (${have.slice(0, 12)})`);
}
process.exit(0);
