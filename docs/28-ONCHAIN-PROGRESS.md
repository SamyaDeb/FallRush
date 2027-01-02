# 28 - Ranks, missions and the chest on-chain

**Status:** **live on fallrush.fun since 2027-01-02 11:02 UTC** (program on devnet upgraded 11:00 UTC). What was built is at the end ("As built"). Rules come from docs 22 (missions) and 23 (ranks).

## Goal

A player can claim a prize that the program itself says they earned, and anyone can recompute any rank or prize from public data, without our server.

## Where things stand

| Piece | Who decides today | Checkable by others? |
|---|---|---|
| Round results, champion | `fall_rush` on the rollup, receipt saved on Solana | Yes |
| Weekly matches, rounds, Finals, Crowns | `PlayerSeason` on Solana | Yes, but idle players count |
| "Did they really play?" | Indexer, from a recording kept for 200 matches | Only until the recording is deleted |
| Rank points and boards | `archive/ranks.json` on our server | No |
| Mission progress, chest, prizes | `archive/missions.json` on our server | No |

The `Match` accounts stay on Solana. Our example `Hxf8ae7y...` is still there, although our archive no longer has its recording. They are a sound base for scores.

**The missing fact is "did they really play".** The receipt does not hold it, so no program can apply today's rank rules.

## Design

MagicBlock produces the proof, Solana keeps the record, our server only shows it.

```
rollup: inputs -> match result + play counts -> receipt
                                                  | commit to Solana
Solana: Match -> RECORD (anyone can send it) -> Player card -> CLAIM (player signs)
```

### 1. Play counts in the receipt (rollup)

- `submit_input` counts new movement inputs, in total and for the current round. `InputBuf` has 7 unused bytes; this needs 5. The counts reset when a match starts.
- A small new step copies each player's counts into the receipt, which has 288 unused bytes. `finalize_match` refuses a completed match without them, so our keeper cannot leave them out.
- The live rule is 10 % of the time plus 3 seconds in the last round. On-chain this becomes two fixed counts, chosen so that the archived matches give the same answers.

### 2. Player card (Solana, one small account per wallet)

- **Ranks:** season, points, best rank, this week's gain, Crowns, last day played.
- **Missions:** lifetime matches, rounds and Finals, today's progress, stamps.
- **Prizes:** one "claimed" mark and one "owned" mark per item.

`RECORD` reads the finished `Match` and updates the card with the rules of docs 22 and 23. Anyone can send it. The `Match` marks each player as counted, so a match counts once and nobody can hide a bad one.

### 3. Claim

- `CLAIM(mission)` must be signed by the player's wallet. The program checks the card, then marks the prize as claimed and owned.
- Our server may pay the fee, but it cannot claim for a player. If it is down, a player can still claim with their own SOL.
- The week card's surprise comes from the match's existing VRF seed plus the wallet, so neither we nor the player can choose it.
- Opening the chest stays an animation. The prize is already owned.
- Looks are marks on the card, not NFTs: cheap, and they cannot be sold. Tumble and season rank badges could be minted as NFTs later.

### 4. Boards

- The weekly `Season` account has a top 10 for bettors, unused since betting was removed. New weeks can hold "points gained this week" there. That gives the $100 tournament a public top 10 that freezes at the end of the week.
- Larger boards are read from all player cards. Names and the rude-word filter stay on the server.

### Why the cards are not kept on the rollup

Delegated accounts get 10 sponsored commits. In our fee-vault setup, later commits cost 0.001 SOL per account from commit 26. A Solana transaction costs 0.000005 SOL. Claims are rare and do not need rollup speed.

MagicBlock can still update the card in the transaction that returns the match, as it does for Crowns (Magic Action). Each action has room for only a few accounts, so that comes last, with the keeper as the fallback.

## Cost (devnet)

| Item | SOL |
|---|---|
| New card, about 320 bytes, once per real player | about 0.0012 |
| Record or claim | 0.000005 per signature |
| Program upgrade buffer | about 2.74, returned afterwards |

The upgrade wallet holds 6.33 SOL. A larger program file would also add some permanent rent.

## Steps

1. **Play counts.** Program change, tests, two full test matches on arena 7, then upgrade. **This is the step to finish before Season 1 starts, 11 January 00:00 UTC.** Every match after it can be scored later, so the other steps cannot lose season points.
2. **Cards and RECORD.** Port the rank and mission rules to Rust. Run beside the server and compare every player; the switch needs zero differences.
3. **Claim.** Chest and game server read the card. Retry safely, and keep the server version behind an off switch.
4. **Boards and a check command.** Weekly top 10, a "verify my rank" link, and a script that recomputes any card from Solana.
5. **Magic Action.** Card updates arrive with the match result. Only if it fits the size limit.

**Old progress:** ranks reset to 0 when Season 1 starts, so nothing moves. Missions and owned prizes are imported once and marked "imported", because they cannot be proven the same way.

**Done when:** a new guest plays, claims Tumble and sees him in the next match with our mission file switched off, and the script gives the same rank as the board for every player.

## Tests that matter

Same match recorded twice; matches recorded out of order or after the week ends; idle player; leaver; two wallets in one match; someone else's claim; a claim before it is earned; double claim; day, week and season change; keeper stopped halfway; old game tabs still open during the upgrade.

## What this does not solve

- **Bots and second accounts.** The chain proves that inputs were sent, not that a human sent them. Before paying out money, look at the top 10 by hand.
- **Trust in us.** We hold the key that can upgrade the program. For prize seasons, announce a freeze or move the key to a multisig.
- **Lost browsers.** The guest wallet lives in one browser. Ask players to save the key when they claim something valuable.

## Not measured yet

Compute cost of the new steps, the final program size, and how many cards fit in one Magic Action.

## Decisions for the user

1. **Prizes as marks on the card** (suggested), or every prize as an NFT?
2. **Import old missions and prizes** (suggested), or start everyone fresh?
3. **Is the $100 tournament per week or in total, and how is it split?** Needed before the board is used for payouts, not before step 1.

## As built (2027-01-02)

| Part | Where |
|---|---|
| Move counter, play counts, cards, claims, import, week board | `programs/fall_rush/src/cards.rs` (ops 20-27 of `p6`), hooks in `sim.rs` and `lib.rs` |
| Shared reading and sending code, server view, claim check | `tools/indexer/cards.ts`, `server.ts` (`CARDS_ON=1`; anything else = as before) |
| Keeper | `tools/keeper/daemon.ts`: `write_play` before finalize, then `countCards` (tried again after the next match if Solana did not answer) |
| Claim in the browser | `packages/chain/src/missions.ts` `claimTx`, `web/app/src/lobby/data.ts`. No Unity change |
| Anybody can use | `tools/cards/check.ts` (is a card right?), `tools/cards/score.ts` (count a match we did not) |
| Once | `tools/cards/import.ts` |

**What changed against the plan**

- Prizes are marks on the card, not NFTs.
- The week board is its own account with the top 20, one per Monday-to-Sunday week. It can only change through matches that were completed in that week.
- Missions now need a match you really played. Before, a match counted for missions even if you never moved. "Play with a friend" needs a friend who really played too.
- Leaving early keeps the rounds you reached (the rule of the new match endings, docs/23).
- The week card's surprise is drawn from the random number of the match that filled the card.
- The program grew past its space on Solana. `program-upgrade.ts` extends it first (26,128 more bytes).

**Who has to be trusted.** Points, missions and prizes: nobody. Our key can still do two things: mark a match as unranked before it starts (judge rooms), and import old progress once per player until 2027-01-18. Both can be seen on Solana.

**Joined with the new match endings (docs/23).** Its screens and its leaving rule are in. Its own rank account (`PlayerRank`, ops 17 and 18) is out: the cards do that job, and nobody has to vouch for who played.

**Players keep what they have.** The import copies every wallet's points, rank, place, Crowns, matches, this week's points, today's missions, stamps, prizes and chest. `import.ts` then compares what each player sees before and after, and fails on any difference. On the live record, 116 players, 2027-01-02 11:01 UTC: no difference.

**Tested on this Mac**

- 900 made-up matches: the program and the server's own code give the same points, missions and week gains.
- The real program file in a Solana test machine: a whole match, costs, and refusal to finalize without play counts.
- Local Solana: count, claim through the real web server and browser file, import, and the check script.
- The upgrade tool: from the program that is live now to this one, with the extra space.
- A whole match on a local MagicBlock rollup with the real keeper. The random draws were replaced there (the local randomness program refuses requests), so they are not part of this test.

**Checked live, 2027-01-02**

- A real match on fallrush.fun: 40 points and the missions arrived on a new card, the chest opened, Tumble was claimed with a Solana transaction. `check.ts` confirms the card from public data.
- A wallet that joined but did not play got no points and no card.

**Going live, in this order** (`scripts/cd-vps-deploy.sh`, log in `docs/proof/cards/deploy.log`)

1. `stage`, then `nodes`: keepers and indexer from this version, `CARDS_ON=0`. The keepers' `write_play` fails on the old program; that is harmless.
2. Upload the program to a buffer (20 minutes, changes nothing): `program-upgrade.ts <file> upload`.
3. When no match runs: `program-upgrade.ts <file> upgrade`, then at once `import`. From here on never run an older keeper: its matches could not be finalized.
4. `cards-on`, then the page. (The page now comes from the phone release, built on this one; `page` is retired in the script.)

Undo: `CARDS_ON=0` shows the server's own count again (it goes on counting). Claims made on Solana in between stay on the cards and are not in the server's file.

**Corrections by hand:** editing `archive/ranks.json` no longer changes what players see. `import.ts --compare` is only meaningful before the switch: afterwards the two counts differ for people who did not play.

## Points while the match still runs (2027-01-02)

The card can only be written from a finished match, so the lobby used to show the old points until the Final was over. `tools/indexer/live.ts` now reads the running match from the rollup and `/api/rank` shows the result as soon as a player is out (`log[0].live`). It writes nothing; the card stays the record and replaces the line when the match is counted. Switch: `LIVE_POINTS=0`. Details: [docs/proof/live-points](proof/live-points/README.md).
