# Points at once, and the star counter (2027-01-02)

Reported by the user after a live match (`3pVBty2NekLAGaGVABsf5EbRqs8vjKmgzLZwiEf47CdN`): out in round 3, the +80 did not
go up in the animation; stars were collected but not counted; the score should be on record in real time.

## What was wrong

| What the player saw | Cause | Since |
|---|---|---|
| Out screen: "You did not play", 0 points | In an on-chain match `ClientSim` samples no input (jump fix), so `LastSentCmd` never changed. The out screen asked it "did you move?" and got no. The chain counted right: +100 for that match. | match endings, 2027-01-02 |
| Star counter stays at 0 in Star Fountain, no star sound | `OnChainMatchFeed` never sent the Scored / Dropped events or the score list. The chain counted 12 stars for the user. | rounds 1 to 3 on-chain, 2026-11-25 |
| Lobby keeps the old points for minutes | Points were read only after the whole match was over and counted on the player card (98 s after the user was back in the lobby). | ranks, 2027-01-01 |

Seen again on the live game before the fix: a test player who moved in both rounds, out in round 2, got "You did not play, 0".

## What changed

- **Game:** the on-chain session reports each command (`ClientSim.NoteCommand`). Stars come from the World (`WorldView.Score`), as events and as the list for the counter, your place and the result. A match you did not play keeps today's bonus.
- **Server:** `tools/indexer/live.ts` reads each running match from the rollup every 2 s. As soon as a player is out, `/api/rank` shows their points, worked out with the same rules. Nothing is written.
- **Page:** the result opens as soon as the server knows it, and says "Saved on Solana when this match ends". The link to the transaction follows.

## What is on Solana, and when

| What | When |
|---|---|
| Every position, star and knock-out | on the rollup, 30 times per second |
| Each round's result (`commit_round`) | on Solana, right after the round |
| Rank points on the player card | on Solana, after the match ends |

The card waits because the program only accepts a finished match. Writing it earlier needs a program upgrade.

## Undo

`scripts/lp-vps-deploy.sh web-undo` and `api-undo`. `LIVE_POINTS=0` in the server's `.env` turns off only the early points.

## Checks

- Game tests: 554 run, 553 passed, 0 failed, 1 skipped (`builds.txt`). Server tests (live, ranks, missions, policy): 40 of 40.
- Live match `ACWjSeunRL8i7YQUefpoK89qGE5DGXUiLkeQtZehLpNZ`, read by the new server code from this Mac: +70 known right after the knock-out in round 2, recorded on Solana 167 s later with the same numbers, counted once. A second visitor who never moved got 0, as the chain says.
- Result page with a running match, then with the same match recorded: `result-live-then-saved.jpg` (the answer of `/api/rank` was simulated, the page is the real build).
- New game build `01c29faa4a6e` in a live match, only in the test browser: the out screen climbs 0 → 40 (`out-screen-after.jpg`); in round 3 the counter of the watched player goes 0 → 2 → 5 (`star-counter-after.jpg`). The player's own counter reads the same list; a game test covers it.

## Live (2027-01-02 17:29 UTC)

Server `fallrush-node:live`, game `4e68d027e0d6` and its page are live on fallrush.fun, on top of the phone release. Checked with one guest match on the live site: +40 shown by `/api/rank` with `live: true` at the knock-out in round 1, all inputs applied. Still to see: a player's own star counter in a live round 3.
