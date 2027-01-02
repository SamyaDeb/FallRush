// Upgrade the fall_rush program on devnet with an SBPF v3 file (the local solana CLI 3.0.0 cannot read v3; devnet takes
// nothing else since SIMD-0500). Same steps as `solana program deploy`: buffer, chunks, byte check, simulation, upgrade.
// SAME program id (it is a constant). The buffer key is kept in tools/keeper/.keys, so a broken run goes on where it
// stopped; `close` gives the buffer's SOL back. Payer + authority: ~/.config/solana/id.json (3 SOL for the buffer, returned).
// A file bigger than the live one is fine: the space is extended just before the upgrade.
//   node --experimental-strip-types tools/keeper/program-upgrade.ts <file.so> [upload | upgrade | close]     default: upload + upgrade
import { Connection, ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
const [file, mode = "all"] = process.argv.slice(2);
const so = readFileSync(file);
if (so.readUInt32LE(48) !== 3) throw new Error("not an SBPF v3 file: devnet would refuse it");
// LOCAL_RPC=http://127.0.0.1:<port> + UPGRADE_KEYPAIR: a rehearsal on a local validator only; otherwise always devnet
const LOCAL = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.LOCAL_RPC ?? "") ? process.env.LOCAL_RPC! : null;
const c = new Connection(LOCAL ?? "https://api.devnet.solana.com", { commitment: "confirmed", disableRetryOnRateLimit: true });
const LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111"), PROGRAM = new PublicKey("4yehffTS5zxw9vqHpmiAgxoqqUDBVgrCTyH5eyL4Dsk4");
const PDATA = PublicKey.findProgramAddressSync([PROGRAM.toBuffer()], LOADER)[0];
const load = (p: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8"))));
const auth = load(LOCAL ? process.env.UPGRADE_KEYPAIR! : join(homedir(), ".config/solana/id.json"));
const keys = new URL("./.keys/", import.meta.url).pathname; mkdirSync(keys, { recursive: true });
const kf = join(keys, `devnet-buffer-${createHash("sha256").update(so).digest("hex").slice(0, 12)}.json`);
if (!existsSync(kf)) writeFileSync(kf, JSON.stringify([...Keypair.generate().secretKey]), { mode: 0o600 });
const buf = load(kf), HDR = 37, CHUNK = 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function rpc<T>(f: () => Promise<T>): Promise<T> { for (let i = 0; ; i++) { try { return await f(); } catch (e: any) { if (i > 12 || !/429|fetch failed|timeout|ECONN|50\d/i.test(String(e))) throw e; await sleep(Math.min(8000, 500 * 2 ** i)); } } }
const w = (pubkey: PublicKey, isSigner = false, isWritable = true) => ({ pubkey, isSigner, isWritable });
const ix = (tag: number, ks: any[], rest = Buffer.alloc(0)) => { const t = Buffer.alloc(4); t.writeUInt32LE(tag); return new TransactionInstruction({ programId: LOADER, keys: ks, data: Buffer.concat([t, rest]) }); };
let bh = "", bhAt = 0;
async function tx(ixs: TransactionInstruction[], signers: Keypair[]) {
  if (Date.now() - bhAt > 20_000) { bh = (await rpc(() => c.getLatestBlockhash())).blockhash; bhAt = Date.now(); }
  const t = new VersionedTransaction(new TransactionMessage({ payerKey: auth.publicKey, recentBlockhash: bh, instructions: ixs }).compileToV0Message()); t.sign(signers); return t;
}
async function confirmed(sig: string, what: string) { for (let i = 0; i < 60; i++) { const s = (await rpc(() => c.getSignatureStatuses([sig]))).value[0]; if (s?.err) throw new Error(`${what}: ${JSON.stringify(s.err)}`); if (s && s.confirmationStatus !== "processed") { console.log(what, sig); return; } await sleep(1000); } throw new Error(`${what}: not confirmed`); }
const bal = async () => (await rpc(() => c.getBalance(auth.publicKey))) / 1e9;
const upgradeIx = ix(3, [w(PDATA), w(PROGRAM), w(buf.publicKey), w(auth.publicKey), w(new PublicKey("SysvarRent111111111111111111111111111111111"), false, false), w(new PublicKey("SysvarC1ock11111111111111111111111111111111"), false, false), w(auth.publicKey, true, false)]);

// A file bigger than the program's space on Solana: the space is extended first (rent for the extra bytes stays there).
// ExtendProgramChecked (9) asks for the upgrade authority; ExtendProgram (6) is what older clusters have.
async function extend() {
  const size = (await rpc(() => c.getAccountInfo(PDATA)))!.data.length - 45, more = so.length - size;
  if (more <= 0) return console.log(`space ${size} B: enough`);
  const n = Buffer.alloc(4); n.writeUInt32LE(Math.max(more, 10_240)); // the loader's minimum step
  const ks = (signs: boolean) => [w(PDATA), w(PROGRAM), ...(signs ? [w(auth.publicKey, true, false)] : []), w(SystemProgram.programId, false, false), w(auth.publicKey, true)];
  for (const [tag, signs] of [[9, true], [6, false]] as const) {
    bhAt = 0; const t = await tx([ix(tag, ks(signs), n)], [auth]), sim = (await rpc(() => c.simulateTransaction(t))).value;
    if (sim.err) { console.log(`extend (${tag}) not accepted: ${JSON.stringify(sim.err)}`); continue; }
    await confirmed(await c.sendTransaction(t), `space ${size} B + ${n.readUInt32LE(0)} B`); await sleep(2000); return; // not in the same slot as the upgrade
  }
  throw new Error("the program space could not be extended");
}

console.log(`file ${so.length} B, buffer ${buf.publicKey.toBase58()}, payer ${await bal()} SOL`);
if (mode === "close") {
  await confirmed(await c.sendTransaction(await tx([ix(5, [w(buf.publicKey), w(auth.publicKey), w(auth.publicKey, true, false)])], [auth])), "close");
  console.log("payer", await bal(), "SOL"); process.exit(0);
}
if (mode === "all" || mode === "upload") {
  const pd = (await rpc(() => c.getAccountInfo(PDATA, { dataSlice: { offset: 0, length: 45 } })))!;
  if (!new PublicKey(pd.data.subarray(13, 45)).equals(auth.publicKey)) throw new Error("not the upgrade authority");
  if (!(await rpc(() => c.getAccountInfo(buf.publicKey, { dataSlice: { offset: 0, length: 4 } })))) {
    const space = HDR + so.length, lamports = await rpc(() => c.getMinimumBalanceForRentExemption(space));
    await confirmed(await c.sendTransaction(await tx([SystemProgram.createAccount({ fromPubkey: auth.publicKey, newAccountPubkey: buf.publicKey, lamports, space, programId: LOADER }), ix(0, [w(buf.publicKey), w(auth.publicKey, false, false)])], [auth, buf])), "buffer created");
  }
  for (let pass = 1; ; pass++) {
    const have = (await rpc(() => c.getAccountInfo(buf.publicKey)))!.data.subarray(HDR);
    const todo: number[] = []; for (let o = 0; o < so.length; o += CHUNK) if (!have.subarray(o, o + CHUNK).equals(so.subarray(o, o + CHUNK))) todo.push(o);
    console.log(new Date().toISOString(), `pass ${pass}: ${todo.length} of ${Math.ceil(so.length / CHUNK)} pieces to write`);
    if (!todo.length) break;
    if (pass > 12) throw new Error("still incomplete; run it again");
    // 4 in flight, ≤ 4 a second (the public RPC allows 40 sends per 10 s)
    const send = async (o: number) => {
      const d = so.subarray(o, o + CHUNK), h = Buffer.alloc(12); h.writeUInt32LE(o, 0); h.writeBigUInt64LE(BigInt(d.length), 4);
      const raw = (await tx([ix(1, [w(buf.publicKey), w(auth.publicKey, true, false)], Buffer.concat([h, d]))], [auth])).serialize();
      await rpc(() => c.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 3 }));
    };
    await Promise.all([0, 1, 2, 3].map(async (k) => { await sleep(k * 260); while (todo.length) { const t0 = Date.now(); await send(todo.shift()!); await sleep(Math.max(0, (LOCAL ? 20 : 1040) - (Date.now() - t0))); } }));
    await sleep(5000);
  }
}
if (mode === "all" || mode === "upgrade") {
  const have = (await rpc(() => c.getAccountInfo(buf.publicKey)))!.data.subarray(HDR);
  if (!have.subarray(0, so.length).equals(so)) throw new Error("the buffer differs from the file");
  await extend();
  bhAt = 0; const ixs = [ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000 }), upgradeIx], t = await tx(ixs, [auth]);
  const sim = (await rpc(() => c.simulateTransaction(t))).value; if (sim.err) { console.error(sim.logs); throw new Error(`simulation: ${JSON.stringify(sim.err)}`); }
  console.log("simulation ok"); await confirmed(await c.sendTransaction(t), "upgraded");
  await sleep(3000); const live = (await rpc(() => c.getAccountInfo(PDATA)))!.data.subarray(45);
  console.log("on chain = file:", live.subarray(0, so.length).equals(so) && live.subarray(so.length).every((x) => x === 0), "payer", await bal(), "SOL");
}
process.exit(0);
