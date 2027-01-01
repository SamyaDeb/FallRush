# 26 · An easier first round

**Status: parts A and B are LIVE since 2027-01-01 20:31 UTC (game build `347d9a0ca887`, §6).** Part C is still a plan. §1 to §5 are the plan as written from the live match recordings.
**Asked by the user, after the plan:** "i want little easy map with easy bots".
**Asked by the user:** new players lose to the bots in round 1 (Capsule Run), so make it easier.

## 1. What the live matches show

117 entries by real players, 2026-12-30 23:31 to 2027-01-01 15:24 UTC (the newest 200 matches, without judge matches).

| What happened | Entries |
|---|---:|
| Counted, and never pressed a movement key | 83 |
| Not counted: one tab left open, "Lauren" (10 more of its entries are in the 83) | 19 |
| Barely moved | 1 |
| **Really played** | **14** |
| … and passed round 1 | 5 (36 %) |

Eight of 12 pass the round, so an average racer would pass 67 % of the time. Two separate problems:

1. **People who play lose too often.** Parts A and B.
2. **Most people never move at all.** Part C. Easier bots do nothing for them.

### Where players lose

12 of the 14 real runs were read to the end, tick by tick (8 lost, 4 passed; one of the 8 left early). The other two downloads were cut off and are not in these numbers. One of them shows a ninth loser still on the first slope, with 11 hits and 2 falls.

- **The jumping blocks after the first checkpoint (Hop Field) are the wall.** All 31 falls happened there.
- 4 of the 8 losers never got across. 3 more got across, but needed 53 to 81 seconds. Three of the 4 who passed took 18 to 27 seconds.
- The last one was stuck on the first slope: 31 hits from the rolling balls, 56 seconds.
- Bots almost never fall: 0.4 times per race in the simulator.

### The easy bots are not switched on

- A lobby of new players ("Rookie") should get 60 % easy, 35 % normal and 5 % good bots (`MatchDirector.TierFor`, OC-47).
- Since all four rounds moved on-chain, the program picks the bots itself. `rush_core::deal::bot_tier` always uses 30 / 50 / 20 and never sees the lobby's setting.
- In the recordings checked, the lobby's bots and the program's bots do not match.
- The keeper also gives the lobby's levels, which are the wrong ones, to the code that seeds the betting pools (`daemon.ts`, `mmWatcher`).

## 2. What each change would do

150 simulated races per row with the real `rush-core` and the live map. The number is the chance to pass round 1.

| Bots | Finish in 100 s | Finish in 120 s | Stuck at checkpoint 1 | Stuck at checkpoint 3 |
|---|---:|---:|---:|---:|
| Today (30 / 50 / 20) | 83 % | 57 % | 18 % | 24 % |
| **Rookie mix (60 / 35 / 5)** | **100 %** | **99 %** | **72 %** | **83 %** |
| Only easy bots | 100 % | 100 % | 95 % | 97 % |
| Today's bots, 10 pass instead of 8 | 99 % | 95 % | 76 % | 82 % |

Applied to the 12 runs: about **10 of 12 would pass instead of 4**. This is an estimate. The simulated bots raced without a human among them, and each player is judged at the point they had reached when their round ended.

## 3. The plan

### Part A: switch the easy bots on (first)

1. `rush-core`: `bot_tier` takes the lobby's mix (0 Rookie, 1 today's, 2 Champion), with the same numbers as the C# code. Test both against shared vectors.
2. Program: `start_sim` receives the mix and stores it in a spare byte of the arena, so anyone can check it. Mix 1 must give exactly today's match.
3. Keeper: sends the mix, and the betting seeder reads the bots' real levels from the chain.
4. Kill switch: always send mix 1.

- **Needs:** a devnet program upgrade and a keeper restart. Clients read the bots' levels from the match state, so no new web build is expected; confirm this in the local test.
- **Effect on other rounds:** the same bots play rounds 2 to 4, so those get easier too. No real player has won a Crown yet, so that helps.
- **Fair for stronger players:** the lobby's most common level decides, so Contender and Champion lobbies stay as hard as designed.
- **Cost:** more rounds will run to the full 150 s timer, because easy bots finish later.

### Part B: make the jumping blocks kinder (second)

1. Add a checkpoint halfway (near z 91), so a fall costs half the section instead of all of it. Bots rarely fall, so this helps people almost only.
2. If that is not enough, widen the outer blocks or shrink their 2.2 m gaps.
3. First slope: fewer or slower balls only if part A's numbers still show people stuck there.

- **Needs:** a new map file on-chain, a new web build and a new game server build. The bots' routes are numbered by checkpoint, so they must be renumbered and the map tests re-run.

### Part C: find out why people never move (together with B)

1. Record three facts per entry: game loaded, tab in front, first key pressed.
2. Show a large "W A S D to run, SPACE to jump" card in round 1 until the first key press.
3. Put the finished idle kick live (built 2027-01-01, not deployed), so open tabs stop filling matches.

What is known: of 13 motionless players checked, 4 had a working connection and pressed nothing, and 9 had few or no inputs arriving. That fits a tab in the background or a game still loading, but does not prove it. Since 2027-01-01 14:58 UTC phones no longer enter matches (the game has no touch controls), which may already have removed some.

### Not recommended

- **More places (10 of 12):** it helps as much, but changes the targets of every later round and the betting pools.
- **Slower bots:** in the simulator they time the jumps badly and most never finish. It looks broken.
- **A longer timer:** rounds already last up to 150 seconds.

## 4. How we know it worked

- Measure only people who really played (the rule from doc 23 §5).
- **Goal:** 70 to 80 % of new players pass round 1 (36 % today).
- Check after 30 real runs. Under 60 %: do part B at once. Over 90 %: make the mix a little harder.

## 5. Order and safety

1. Build A, run the unit tests, then full matches on the dev arena with replay check.
2. Upgrade the devnet program and restart the keepers between matches. Keep the previous program file for rollback.
3. Measure. Then B and C in one web release.

## 6. As built (2027-01-01)

### Easy bots

- **Program:** a new instruction `start_sim_mix(mix)`, next to `start_sim`, which stays exactly as it was. The mix used is public in the arena account (`Arena.bot_mix`).
- **Keeper:** sends the lobby's mix when `BOT_MIX=1`. The default is 0, so a new keeper also works with the old program.
- **Game server:** writes `botMix` into its match log for the keeper.
- **Betting seeder:** now weighs the bots that really play, not the ones from the Classic roster.

### The map: only the jumping blocks changed

| | Before | Now |
|---|---|---|
| Halfway point (z 89 to 93) | mallets over blocks | solid rest deck with a checkpoint |
| Middle lane | 15 moving blocks, 2.2 m long, 1.56 m gaps | 7 + 7 moving blocks, 2.4 m long, 1.28 m gaps |
| Side lanes | 13 blocks, 2 m wide, 2 to 2.2 m long, 2.2 m gaps | 5 + 5 blocks, 2.4 m wide, 3.24 m long, 1.8 m gaps |
| Mallets | z 91 | z 106.5, second half only |

The course length, rolling balls, doors, sweepers, mallet run and belt are unchanged.

### Two things the tests corrected

1. **Fewer rolling balls makes the round harder.** Bots lose most of their time on the first slope. With a quarter fewer balls the typical bot race was 13 s shorter (92 to 79 s), and with easy bots a player who needs 120 s passed 23 % of the time instead of 99 %. So the balls stay as they were.
2. **Short gaps are not easier.** With 2 m blocks and 1.6 m gaps a running jump overshot the block, and a careful player fell 5.5 times per try instead of 1.3. Long blocks fixed it.

### Measured

Chance to get across the jumping blocks within 100 s. A simulated clumsy player with no bots around, 200 tries per cell:

| How well jumps are timed | Side lanes before | Side lanes now | Middle before | Middle now |
|---|---:|---:|---:|---:|
| Careful (±0.1 m) | 96 % | 98 % | 46 % | 98 % |
| Average (±0.3 m) | 64 % | 96 % | 40 % | 98 % |
| Poor (±0.5 m) | 12 % | 86 % | 14 % | 78 % |

Chance to pass round 1 (150 simulated races per row, top 8 pass):

| Map and bots | Finish in 100 s | Finish in 120 s | Stuck at checkpoint 1 |
|---|---:|---:|---:|
| Before, today's bots | 83 % | 57 % | 18 % |
| New map, today's bots | 82 % | 51 % | 15 % |
| **New map, easy bots** | **100 %** | **99 %** | **71 %** |

The new map alone does not slow the bots, so it helps only by getting people across sooner. Both parts belong together. The clumsy player is a model, not a recording of a person: the live goal in §4 decides.

### Checks

- Unity EditMode: 540 passed, 0 failed, 1 skipped (it needs the chain emulator, which is not built here).
- `rush-core`: 76 passed, 2 ignored. Keeper decisions: 32 passed. Program on LiteSVM: 14 passed, one of them new (`start_sim_mix_sets_the_bot_tiers`). Deal parity: 5 passed.
- 100 bot races on the new map: all valid and deterministic, 8 of 12 pass every time, no soft-locks, median 93 s (92 before). Work per tick is the same as before.
- Bots fall a little more: 3.2 times per race with 12 Normal bots, 2.4 before.
- **Devnet takes only SBPF v3 programs now** (SIMD-0500, found at the first upgrade try on 2027-01-01: "Detected sbpf_version required by the executable which are not enabled"). Programs that already run keep running, but every new upgrade must be v3. So:
  - Build: `cd programs && cargo build-sbf --arch v3 --tools-version v1.57 --manifest-path fall_rush/Cargo.toml`. `anchor build` still makes v0 (fine for the IDL).
  - Upgrade: `node --experimental-strip-types tools/keeper/program-upgrade.ts <file.so>`. The solana CLI 3.0.0 cannot read v3 files.
  - The old rollback files in `~/.config/fall-rush/rollback/` are v0 and can no longer be deployed. The undo file is `fall_rush-v3-of-75d7597b-a30f7237.so`: the program from before this change, rebuilt as v3.
  - v3 needs a stack frame of at most 4,096 B, and the v3 compiler gave `skill_tick` (Star Fountain) 4,352 B. It is now split into smaller functions: 40 full matches and 480 single races give the same result as before. The warnings left are about `drops_case` (a test helper) and `crypto_common` serializers, which the program never calls.
  - LiteSVM 0.9.1 cannot load v3. The program tests (17 of 17) and the compute benchmark were run on the v3 file with LiteSVM 0.18.6 in a scratch copy. v3 costs the same compute as v0 (round 1 p95 957,548 against 958,153 CU).

**Full matches on dev arena 7 (2027-01-01), upgraded program, new map, this branch's keeper, server and game:**

- **Browser player, new profile (Rookie lobby):** match `48VbuhBMWAZ6CYzMtPWd2BrCZbrD1DqUGXNG1XMbierF`. All 4 rounds on-chain at 1.000x speed, receipt written, replay equal to the chain. The bot levels were exactly the Rookie deal for its seed: 6 easy, 3 normal, 2 good. Round 1 ran its full 150 s, with 5 of the 8 places taken 14 s before the end.
- Found while checking, both harmless: the game server logs "abort" when the only player leaves before the Final ends (most live matches do that, the chain finishes the match), and the keeper's plain mode retries a mint that is a moment too early (live uses the other mode).
- **Bots only (normal mix):** match `EBHBb6kc9VxpWBaSURYm6QMyrXWvgsn3R6ac9KbtQMn3`. All 4 rounds at 1.000x, no failed transactions, replay equal to the chain, bot levels exactly the normal deal.
- **Live matches on the upgraded program, still with the old map and bots:** normal receipts at 1.0001x speed.

**Played by a person:** the user played it locally on 2027-01-01 (`scripts/er-play-local.sh`, http://localhost:5197) and said "feels good". A second match started there while arena 7 still ran the first one was played by the server itself (Classic fallback): one arena runs one match at a time.

Pictures: `docs/proof/easier-r1/`.

### How it goes live

The web build, the game servers and the on-chain map must switch together, because each of them holds a copy of the map. `scripts/er-vps-deploy.sh` does that, and only while nobody plays:

1. `tools/keeper/program-upgrade.ts` upgrades the devnet program. Done 2027-01-01 19:16 UTC: `065172d6`.
2. `scripts/er-match-test.sh` plays full matches on dev arena 7 first.
3. `er-vps-deploy.sh stage` uploads and makes the backups, `switch` (done 20:31 UTC, log in `docs/proof/easier-r1/deploy.log`) changes map accounts, game files, game servers and keepers (`BOT_MIX=1`) in one go.

**Undo:**

- Only the bots: `bash scripts/er-vps-deploy.sh mix-off`.
- Map, game, servers and keepers: `bash scripts/er-vps-deploy.sh rollback`. The old map account `86hLenUHLLULngacRGesYdVUaLhTVQtMSgx2UsF9ZKuv` stays on chain. The upgraded program also runs the old map and bots, so it can stay.
- The program itself, if ever needed: `program-upgrade.ts` with the undo file named above.

**After the switch:** a tab with the old game still open is told to reload the page. Receipts of older matches keep verifying, because they read their maps from Solana; `replay-check.mjs` needs `--sealed` for them.
