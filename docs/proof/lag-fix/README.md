# Lag in live matches, 2027-01-02

**Report:** every match starts with a high ping and the character lags.

## Causes (measured on the live site, 11:50–12:25 UTC)

| # | Cause | Evidence |
|---|---|---|
| 1 | MagicBlock's shared devnet scheduler accepts `schedule_ticks` but no longer runs our tasks. Our crank alone (50 tx/s, 2 slices per tick in Capsule Run) gives about 25 ticks/s, and the arena needs 30. | arena 3: 50.0 tx/s for 3 minutes, every sampled one signed by our keeper; lag up to 658 ticks (22 s) in one match. Started between 05:05 and 06:11 UTC on 2027-01-02, without a deploy of ours. |
| 2 | The game's clock assumed 30 ticks/s and could go back by only 1 %. It ran up to 100 ticks ahead; the arena accepts inputs only 13 ticks ahead. | two live test matches: 0–23 % of the inputs applied, 64-tick replays, hundreds of resends. |
| 3 | The ping display counted loading freezes (0.8–5 s frames while the map loads) as network time, for about 30 s. | p50 80 ms next to p95 3,104 ms; server ping 41–72 ms, rollup about 90 ms. |

Not the cause: the player's network, the VPS (55–63 % CPU in two matches), the game servers (30 Hz, < 1 ms of work).

## Fix

- `tools/keeper/crank.ts`, `daemon.ts`: the crank sends up to `CRANK_BOOST` = 100 tx/s while the World is behind, 50 tx/s otherwise. Transactions are signed from a prebuilt message (12.5 ms → 0.03 ms each on the VPS).
- `OnChainClock.cs`: in a dense, steady stream of Worlds the clock follows the arena's own pace, both ways.
- `PingService.cs`: samples taken across a long frame are left out.

Release and undo: `scripts/lf-vps-deploy.sh`. Keepers only, without a new image: `CRANK_BOOST=50` in `/opt/fallrush/.env`.

## Checks

- EditMode: 552 tests, 551 passed, 0 failed, 1 skipped. New test `TheClockFollowsASlowArenaAndItsCatchUp`: at most 4.9 ticks off (the old rule reached about 100 in a model of the same match).
- Keeper: `policy.test.ts` 32/32, `crank.test.ts` 2/2.
- Dev arena 7, one full match of bots from a heavily loaded Mac: 18,751 crank transactions, 0 errors, replay = on-chain; 22 short stalls and one of about 10 s that the live keepers do not show.
- Live match `8FqLa13Q…` on the new keeper (2027-01-02 12:33 UTC): 30 ticks/s in Capsule Run, never more than 4 ticks behind, 22,214 transactions, 0 errors, 0 stalls, keeper CPU 16 %.
- Live matches as a guest, 60 fps in the race, inputs applied in every 10 s window of round 1: old game on the new keeper 100 %; new game before the release (files swapped in the test browser only) 100 %; new game live 100 %. Before the fix: 0–23 %.
- Ping panel on the new game after entering: p50 81 ms, p95 98 ms (before: 80 / 3,104 ms); the clock 12 ticks ahead (before: 100).
- One of two first loads after the release did not start within 120 s in the test browser; the live files were complete and equal to the build, and the next load took 14 s. See "Open".

## Live

- Keepers `fallrush-node:lagfix` since 2027-01-02 12:31 UTC, game `4496826dba72` since 13:40 UTC (before: `7256b8c3904a`). The other projects on the server unchanged after every step.

## Open

- MagicBlock's scheduler still does not run our tasks; the crank carries the matches alone.
- The map still loads with a freeze of about 1 s.
- A game download that hangs may leave the loading screen waiting; seen once, cause not proven.
