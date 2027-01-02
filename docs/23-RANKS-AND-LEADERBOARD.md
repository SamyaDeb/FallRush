# 23 · Ranks and leaderboard

**Status: LIVE since 2027-01-01 14:57 UTC** (200 archived matches counted first: 118 entries, 72 players). Pre-season now, Season 1 from 2027-01-11. Points, ranks, seasons and the leaderboard are in `tools/indexer/ranks.ts` (`/api/rank`, `/api/ranks`), the screens in the web lobby (docs/24 §6.1) and the rank bar inside the match (§8).
**Asked by the user:** a PUBG-style ladder (Bronze, Silver, Gold …) where about 400 points move you up a rank, with a proper leaderboard.
**Try it:** [rank-model.html](media/rank/rank-model.html) has a points calculator. Its badges and sample screens are replaced by [doc 24](24-GAME-UI.md).

## 1. The plan in short

- **Seven ranks:** Bronze → Silver → Gold → Platinum → Diamond → Ace → **Unfallen**.
- **400 points per rank**, in four steps of 100 (IV, III, II, I).
- **The further you get in a match, the more points.** Higher ranks ask for better results.
- **Bronze and Silver never lose points.** From Gold up you can lose points, but never a rank you have reached.
- **A season is 4 weeks.** Then everyone keeps half their points and climbs again.
- **Looks only.** No RUSH, no money, no better speed or jump.
- **First fix leaving and idle players** (§2), or the board fills with people who never played.

## 2. What the live game shows

Read from the public match archive on 2027-01-01: 195 matches over about 28 hours (ending 2026-12-31 23:19 UTC), 114 entries by real players, 77 wallets.

| What happened | Entries |
|---|---|
| Left while round 1 was still running | 60 |
| Stayed, but did not move in the first ~27 seconds | 40 (18 of them one browser tab left open) |
| Moved | 14, and 6 of them passed round 1 |
| Reached a Final | 0 |

What this means for ranks:

1. **Round 1 may not be as hard as it looked.** Our earlier "95% go out in round 1" counted people who had left or never moved. 6 of 14 is a small sample, so measure again before making the bots easier.
2. **Showing up must not pay.** Points need proof that you played (§5).
3. **Most matches have one real player.** Only 3 of 195 had two or more. A ladder that needs real opponents would be empty, so matches with bots must count for now.
4. **62 of 77 wallets played once.** The first rank-up has to come fast.
5. **The archive keeps only the newest 200 matches**, about one day at this pace. Rank points need their own saved record from day one.

*How it was counted:* leaving comes from the game server's log (all real players gone for 20 s), compared with the time round 1 ended. Moving comes from the inputs in the recorded match, first 7 MB per match. An entry that moved only later counts as "did not move", and a player whose inputs failed to arrive looks the same as an idle one.

## 3. The ranks

| Rank | Points | Emblem (3D metal medal, doc 24 §8) |
|---|---|---|
| Bronze IV–I | 0–399 | Round medal |
| Silver IV–I | 400–799 | Shield and star |
| Gold IV–I | 800–1,199 | Shield and crossed mallets |
| Platinum IV–I | 1,200–1,599 | Burst and laurel |
| Diamond IV–I | 1,600–1,999 | Crystal and wings |
| Ace | 2,000 and up | Red burst, wings, ribbon |
| **Unfallen** | Ace with 2,400+, **and** top 10 | Crown, wings, laurel, ribbon |

- **Why these names:** everyone knows the metals, so the order needs no explaining. The top one is ours: in a game about falling, the best are *Unfallen*. It replaces PUBG's "Conqueror", a name people link to that game.
- **Unfallen seats** are checked once a day at 00:00 UTC. Start with 10 and grow to 50, then 100, as more people play. PUBG Mobile reserves its top rank for the best 500.
- The step (IV to I) is written beside the name. Emblems follow the character rule: cool and funny, never dangerous.
- This replaces today's hidden Rookie / Contender / Champion tier. Two ladders would confuse people.

## 4. Points

Points you get for one match, by the rank you are in:

| Your rank | Out in R1 | Out in R2 | Out in R3 | 3rd | 2nd | Crown | Left at the start or idle |
|---|---:|---:|---:|---:|---:|---:|---:|
| Bronze (double) | +20 | +50 | +80 | +120 | +150 | +220 | 0 |
| Silver | +5 | +20 | +35 | +55 | +70 | +105 | 0 |
| Gold | −5 | +10 | +25 | +45 | +60 | +95 | −15 |
| Platinum | −15 | 0 | +15 | +35 | +50 | +85 | −25 |
| Diamond | −25 | −10 | +5 | +25 | +40 | +75 | −35 |
| Ace | −35 | −20 | −5 | +15 | +30 | +65 | −45 |

**The rule behind it:** results are worth 10, 25, 40, 60, 75 and 110. Each rank takes an entry cost: Silver 5, Gold 15, Platinum 25, Diamond 35, Ace 45. Bronze has no cost and doubles the result.

**Round by round** (since 2027-01-02; the totals above did not change):

| You reach | Points | Total |
|---|---:|---:|
| Round 1 | +10 | 10 |
| Round 2 | +15 | 25 |
| Round 3 | +15 | 40 |
| The Final | +20 | 60 |
| 2nd place | +15 | 75 |
| The Crown | +50 (instead of 2nd place) | 110 |

**Extras**
- **First match of the day:** +20 in Bronze, Silver and Gold.
- **Real opponents:** +5 for each real player you outlast, at most +25. Same round = no bonus.

**Safety rules**
- You never drop out of a rank you reached this season.
- You get your points **the moment you are out**. Nobody has to watch to the end.
- **You may leave at any time.** After you are out, leaving changes nothing. Still in: you keep the rounds you reached, and the round you leave in counts as the one you went out in. So passing round 1 and then leaving gives the same as "Out in R2". "Left at the start or idle" means less than about 15 seconds of moving in round 1 (10 % of the round).
- No loss when the match itself fails: stopped, stalled or a server fault.

**Betting, drops and RUSH never give rank points.** Those already have the Predictors and Drop MVPs boards.

### How long it takes

Typical number of matches to reach each rank, from `tools/rank/ladder_sim.py` (1,500 simulated seasons per row). **The skill levels are assumptions, not measured players**, and opponents are assumed to get tougher in higher ranks.

| Player | Silver | Gold | Platinum | Diamond | Ace |
|---|---:|---:|---:|---:|---:|
| Always out in round 1 | 15 | 49 | – | – | – |
| New player | 11 | 34 | 90 | – | – |
| Learning | 8 | 24 | 52 | – | – |
| Evenly matched | 6 | 15 | 31 | 78 | – |
| Good | 4 | 11 | 22 | 44 | – |
| Top player | 3 | 8 | 16 | 29 | 56 |

"–" means fewer than half get there in 120 matches. If higher ranks turn out no harder to play, most good players reach Ace, in about 59 matches. So the bots must really get tougher, or the costs must go up.

## 5. What counts

| Match | Points? |
|---|---|
| Quick Match, recorded on-chain | Yes, also when the others are bots |
| Private room | No. Friends could hand each other Crowns |
| Practice, judge mode, stopped match | No |
| Overflow server (Classic) | No, it is not archived. Tell players **before** it starts |

**Proof that you played:** you gave movement input in at least 10% of the time until you were out, and were still sending it near the end. Checked for each round, from your last one back: the last round that passes is the last one that counts. Players who really played were between 15% and 88% in the sample. Check the limit on more matches first.

**Top places against bots:** with almost no real opponents, the top 10 would reward whoever plays most. Add this rule once 30% of matches have two or more real players: *Unfallen needs 10 matches this season with another real player.*

## 6. Seasons

- **4 weeks**, starting Monday 00:00 UTC. That is four of the weekly on-chain seasons, which stay as they are.
- **At the end your points are halved.** Ace 2,100 starts at Gold II; Silver 600 starts at Bronze I.
- Your **best rank** of each season stays on your profile for good.

**Season rewards** go into the You Claim chest (doc 22), one for each rank reached:

| Rank | Reward |
|---|---|
| Silver | Title |
| Gold | Gold landing cloud |
| Platinum | Winner's confetti |
| Diamond | Name frame other players see |
| Ace | Skin for your character |
| Unfallen | Animated name frame and an on-chain trophy (top 10) |

All are new drawings. Start with Silver to Platinum; the chest already handles titles, clouds and confetti.

## 7. The leaderboard

Three views, in the game and on the website's Season page:

1. **Season:** the top 100 by points, with your own row always visible.
2. **This week:** points gained since Monday. A new player can lead this one.
3. **Near you:** two places above and two below, with the gap in points. This is the one most players care about.

- Each row: place, badge, name, points, Crowns. Ties: more Crowns first, then who got there first.
- Show names with a short wallet ending. Many players are called "Player 1", and names are not unique.
- Names become more public here, so filter rude words first.
- Bots never appear.

## 8. Where players see their rank

| Place | What they see |
|---|---|
| Waiting room of a match | Badge, rank, bar and "35 points to Silver II". Replaces "Your tier: Rookie" |
| The moment you are out | The out screen (`OutScreen.cs`): your place ("TOP 8"), the points of each round one by one, then the ring around your emblem fills or empties. In a climb or the Final it opens when you fall, not when the round ends. BACK TO LOBBY or WATCH THE MATCH; it closes by itself before the next match |
| New step, or one lost | "RANK UP" with a small burst, or "RANK DOWN" in pink: the ring runs over into the next step |
| New rank | In the match: the bar changes badge and says so. Back in the lobby: full-screen emblem and the new rank name, can be skipped |
| Losing points | Small and calm, with "your rank is safe" when it applies |
| Lobby and Final | Small badge beside each real player's name. **Not built:** the match messages do not carry other players' ranks yet |
| Website `/me` and `/season` | Rank, season history, full board |

Everything needs a short, calm version for the reduced-motion setting.

## 9. How it works

| Part | Plan |
|---|---|
| Points | New `tools/indexer/ranks.ts`, next to `missions.ts` and using its `resultsOf`. Pure rules with tests |
| Saved record | `archive/ranks.json`: totals, plus one line per counted match (result, points before and after, extras), so any score can be explained |
| Who you are | The wallet in the on-chain receipt, never what the browser says |
| Proof of playing | The indexer reads each player's inputs from the saved match files itself (`tools/indexer/played.ts`), so the keeper needs no change |
| API | `GET /api/rank?wallet=` and `GET /api/ranks?board=season\|week\|near&wallet=` |
| Off switch | `RANKS_ON=0` hides it everywhere, as with missions |
| Opponents | Bronze and Silver get today's easy bot mix, Gold and Platinum the normal one, Diamond and up the hard one. The three mixes exist already |
| Matchmaking | `/api/mm` puts nearby ranks together, but a lobby with people in it still beats an empty one |
| On screen | The web lobby (`web/app/src/pages/lobby.ts`, `lobby/screens.ts`): rank card, rank, leaderboard, points after a match, new rank |
| In the match | `RankClient.cs` and `OutScreen.cs` (`RankBar.cs` is the strip in the waiting room). The screen works the points out at once, with the same rules as the server; the server's own count follows when the match is on file. 392 cases written by the server's code keep the two the same (`rank-cases.txt`) |

### On Solana

Each player has their own record: `PlayerRank`, the account at `["rank", wallet]` (`programs/fall_rush/src/rank.rs`). It holds the points, best rank, Crowns, matches, and the last 8 matches with the points before and after.

1. The match ends and is back on Solana. The keeper (`tools/keeper/ranks.ts`) sends `RECORD_RANK`.
2. The program reads who went out in which round, the places and the Crown **from the match account itself**, and works out the points. The same 392 cases run against the program, the server and the game (`rank_parity.rs`).
3. A match counts once. A stopped match, or one whose rounds the program did not run, is refused.
4. The server takes the number from Solana when there is one. The website links it (result screen, profile).

- A player's record is made in their first match and starts with the points they already had. It costs about 0.0017 SOL (measured on devnet 2027-01-02); below 0.3 SOL in the keeper's wallet no new ones are made.
- If Solana does not answer, the server's own count is shown, and the keeper tries again after the next match.
- The public Solana nodes are not all equally fast, so the keeper reads its own record back for up to 20 s before it gives up.
- Live since 2027-01-02 10:30 UTC. Off switch: `bash scripts/ro-vps-deploy.sh chain-off` (`RANKS_CHAIN=0` on the keepers). Undo everything: `rollback`; points already given stay.
- Since 2027-01-02 10:39 UTC the keepers and the indexer run the player cards release (docs/28) on top. It writes ranks in its own way after its program upgrade, so `ro-vps-deploy.sh` must not be used any more.

**Honest limits**
- The program cannot see whether somebody really played. The game authority says which round each player played last (from the recording), so it must sign. It cannot choose the points, but it could wrongly say that somebody did not play. The recording is deleted after 200 matches.
- The points a player had before their record was made were counted by the server (`seeded` in the account).
- The guest wallet lives in one browser. Offer the key backup at Gold, when there is something to lose.
- The badge other players see uses the wallet a player names, which someone could copy. It is looks only; the board itself cannot be faked that way.
- A script that plays could climb. Look at the top 10 by hand before giving the season trophies.

## 10. Steps

1. **Clean up who counts.** Send a player with no input for two matches back to the menu (also stops matches that run for nobody and use up gas), record "time played", and find out why 60 people left in round 1.
2. **Points on the server, hidden.** Run `ranks.ts` for a week and compare with §4. Tests: same match twice, leaver, idle, restart, season end, two real players, failed match.
3. **Rank in the game.** Menu card, points after a match, new-rank moment. **Stop for the user's OK on the look.**
4. **Leaderboard.** Three views in the game and on the website, with the name filter.
5. **Season 1.** Starts on a Monday, everyone at 0. Chest rewards up to Platinum.
6. **After season 1.** Adjust the points, then name frames, skins and the on-chain trophy.

**Doc 22's code** is in `main` since 2027-01-01 (`45eec01`). This branch was built on a copy of it and must be merged with `main` before it can go live.

**Watch each week:** how many play a second match, how many leave in round 1, players per rank, matches with two or more real players. If over half the active players sit in one rank by the end of week 2, the points need changing.

**Done when:** a new player sees points after the first match, a player who leaves in round 1 gets none, the board shows the same score as the saved record, and the off switch hides it all.

## 11. Decisions for the user

1. **Top rank name:** Unfallen (suggested), or Conqueror as in PUBG.
2. **Losing points from Gold up:** yes, but never a whole rank (suggested), or no losing at all. Without it, playing a lot beats playing well.
3. **Season length:** 4 weeks (suggested) or 8.

## 12. What other games do

| Game | What we take | What we change |
|---|---|---|
| **PUBG Mobile** | Metal ranks, 100 points per step, a top rank for the best few, a partial reset | Going out early costs points. Too harsh for new players here, so our first two ranks never lose any |
| **Fall Guys** | No falling in the lower ranks; from Gold up you can lose a step but not a rank; more points the closer you get to the Final | Its full reset every 8 weeks; we keep half |
| **Stumble Guys** | No losing a rank during a season; 12-player ranked matches | Its full reset every season |

None of these pages gives points per placement, so the numbers in §4 are ours. PUBG guides disagree on exact rank limits.

Sources: [Fall Guys ranked](https://www.fallguys.com/en-US/news/fall-guys-ranked-knockout) · [PUBG Mobile ranks, esports.net](https://www.esports.net/wiki/guides/pubg-mobile-ranks/) · [PUBG Mobile support](https://pubgmobile.helpshift.com/hc/en/3-pubg-mobile/faq/126-is-there-a-rule-in-your-season-tier) · [Stumble Guys support](https://stumbleguys.helpshift.com/hc/faq/162-how-does-ranked-mode-work) and [season 11](https://www.stumbleguys.com/news/ranked-season-11) (these two read only as search summaries)
