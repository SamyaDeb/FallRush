// Counts every archived match into ranks.json once, before the ranks go live, so the small indexer does not have to read
// gigabytes at its first start. Writes only ranks.json and ranks.log.jsonl. Run it while no indexer with ranks is running:
//   ARCHIVE=/archive node --experimental-strip-types --no-warnings tools/indexer/count-ranks.ts
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Ranks } from "./ranks.ts";
import { readInputs } from "./played.ts";
const A = process.env.ARCHIVE ?? "/archive", ranks = new Ranks(join(A, "ranks.json"), Date.parse(`${process.env.RANKS_SEASON1 ?? "2027-01-11"}T00:00:00Z`));
const json = (f: string) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const first = (f: string) => { try { const s = readFileSync(f, "utf8"); return JSON.parse(s.slice(0, s.indexOf("\n"))); } catch { return null; } };
const all = readdirSync(A).map((id) => ({ id, s: json(join(A, id, "summary.json")) })).filter((x) => x.s?.doneAt && x.s.receipt?.status === 5).sort((a, b) => a.s.doneAt - b.s.doneAt);
let n = 0; const t = Date.now();
for (const { id, s } of all) {
  if (ranks.seen(id)) continue;
  const f = join(A, id, "world2.bin"), human = !!s.receipt.humanMask;
  n += ranks.ingest(id, s, human && existsSync(f) ? await readInputs(f).catch(() => null) : null, human ? first(join(A, id, "classic.jsonl")) : null);
}
console.log(`${all.length} matches read, ${n} entries counted, ${Object.keys(ranks.data.players).length} players, ${Math.round((Date.now() - t) / 1000)} s`);
