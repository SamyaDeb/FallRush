// Counts a finished match on the cards of its players (docs/28), if our own server did not. Anybody can run it; the
// program decides every number and counts a match once.   PAYER=<keypair.json> node --experimental-strip-types tools/cards/score.ts <match address>…
import { readFileSync } from "node:fs";
import { Connection, Keypair, PublicKey, sendAndConfirmTransaction, Transaction } from "@solana/web3.js";
import { scoreMatch } from "../indexer/cards.ts";
const conn = new Connection(process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com", "confirmed"), program = new PublicKey(process.env.FALL_RUSH_PROGRAM_ID ?? "4yehffTS5zxw9vqHpmiAgxoqqUDBVgrCTyH5eyL4Dsk4");
if (!process.env.PAYER || process.argv.length < 3) { console.error("usage: PAYER=<keypair.json> node --experimental-strip-types tools/cards/score.ts <match address>…"); process.exit(2); }
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(process.env.PAYER, "utf8"))));
for (const m of process.argv.slice(2)) console.log(m, JSON.stringify(await scoreMatch(conn, program, new PublicKey(m), payer.publicKey, (ixs) => sendAndConfirmTransaction(conn, new Transaction().add(...ixs), [payer]))));
