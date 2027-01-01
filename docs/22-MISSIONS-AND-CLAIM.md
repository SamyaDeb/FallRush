# 22 · You Claim: missions, the chest and Tumble

**Status:** built and live on fallrush.fun since 2026-12-31 22:20 UTC (web build `bcc01583830f`). What was built: §9. §1–§8 are the plan it came from.
**Asked by the user:** a place where players do missions, claim rewards from a chest with big in-game animations, and get **Tumble** after one Crown win.
**Try it:** [claim-model.html](media/claim/claim-model.html) is a clickable model of the screens (open it in a browser). It is not the game.

## 1. The idea in one line

Play a match → a mission fills up → drop its prize in the chest → tap the chest open → something silly jumps out.

## 2. Where it goes

| Place | What the player sees | What a click does |
|---|---|---|
| **Play menu, right** (free space beside your character) | A 3D chest named **You Claim**. It hops and shows a number when something is ready, and stands still when nothing is. | Opens the You Claim room |
| **Play menu, bottom left** (free space under Join room) | **Next mission** with its bar | **See all** opens the room |
| **After every match, also when out in round 1** | The bars fill up in front of you; a finished one jumps and says **Ready** | **Go to the chest** |
| **You Claim room** (new page in the game, not a website) | Missions on the left, the big chest on a turntable on the right | Claim, tap, open, equip |
| **Choose your character** | Tumble stands in the ring as a dark shape with "Win 1 Crown" until he is yours | Jumps to his mission |

The website's `/me` page can show the same list later. The game comes first: opening a website breaks the fun.

## 3. How it feels

### Claiming a mission
1. Press **Claim**. The prize flies in an arc into the chest.
2. The lid snaps like a mouth, the chest squashes and burps a small cloud. Its number goes up.

### Opening the chest (3 taps)
1. **Tap 1:** the chest squashes, the lock cracks.
2. **Tap 2:** a bigger crack, the lid lifts, light and noise come out.
3. **Tap 3:** the chest shakes hard, the lid flies off, confetti, and capsules shoot out. Tap each capsule to open it.

An **Open all** button and **Skip** are always there. After the first time nobody has to wait.

### Tumble's entrance (first Crown)
| Beat | Picture | Sound |
|---|---|---|
| Tap 1 | Two eyes blink in the dark gap under the lid. "Something is in there…" | small giggle |
| Tap 2 | His orange spikes push up. "It has spikes!" | creak, sniff |
| Tap 3 | The lid blows off | pop, boing |
| Then | He rolls out over the whole screen, bounces three times and lands flat | rolling drum, slide whistle |
| Then | He sways with stars round his head, shakes it off, jumps up, **winks** | cartoon birds, ding |
| End | **TUMBLE** slams onto the screen, everything shakes, confetti | hit, crowd cheer |
| Choice | **Play as Tumble** or **Later** | |

About 5 seconds, can be skipped, and can be watched again from his page. In the real game he is the 3D Tumble with his own moves (roll, dizzy, wink and dance exist already).

### Small jokes that keep it alive
- Tap an empty chest: it shakes its lid "no".
- Leave the room for a while: the chest falls asleep and snores.
- A capsule sometimes holds a sock before the real prize drops out.
- After a round-1 knock-out your character sits beside the chest and pats it.

## 4. Missions

Use only what the game already records: matches played, rounds survived, Finals reached and Crowns.

**First road (once each)**

| Mission | Prize |
|---|---|
| Play your first match | Title "Fresh Toy" |
| Survive 1 round | Landing puff "Mint cloud" |
| Survive 5 rounds in total | Win confetti "Star burst" |
| Reach a Final | Title "Finalist" |
| **Win 1 Crown** | **Tumble** |

**Today (new every day, 00:00 UTC):** play 2 matches · survive 1 round · play with a friend in a room (needs new counting). Each gives **1 stamp**.
**Week card:** 5 stamps = 1 surprise capsule with a title, puff or confetti you do not own yet. Missed days cost nothing; there is no streak to lose.

Titles, puffs and confetti are new things to draw. Numbers are first guesses, to be changed after watching real players.

### The big problem: nobody has a Crown yet
In the 2026-12-31 check of the live data, 81 human entries gave 0 Crowns, and 77 of them were out in round 1 (this may include our own tests). With "win 1 Crown" as the only way, almost nobody would ever meet Tumble.

**Suggestion: two ways to the same Tumble.**
- **Fast way:** win 1 Crown. He comes at once, and Crown winners wear a small gold crown on him.
- **Long way:** collect his **5 orange spikes**. One each for: 5 matches · 3 rounds survived · 10 rounds survived · a Final · a full week card. Each spike appears on his dark shape in the room, so you see him grow. Players who never reach a Final can fill that spike with a second week card.

**Needs the user's decision.**

### What we don't give
- No RUSH chips as prizes: everybody already gets 1,000 free per day, so they feel like nothing.
- No mission for betting.
- No money, no selling, no better speed or jump. Looks only.
- Capsules that players already get after a match stay as they are. Later they can wait in this chest too, so all opening happens in one place.

## 5. How it works behind the scenes

| Part | Plan |
|---|---|
| Who you are | The guest wallet the game already makes. No sign-up, no wallet popup, no fee. |
| Progress | The server counts it from the matches it saves, never from the player's browser. New address `/api/missions?wallet=`. |
| Claim | The game signs a short message with the guest wallet; the server checks it and marks the prize as claimed once. No Solana transaction, so an empty gas wallet cannot block a claim. |
| Tumble by Crown | Your lifetime Crown count is already stored on Solana (`PlayerProfile.crowns`). The game server can check it itself. No change to the on-chain program. |
| Tumble by spikes | The server's list decides. Moving it on-chain can come later. |
| Other players see him | Needs the **character byte** in the match data (doc 21, step 3). The server checks you own him before it shows him. |
| Test mode and rooms | Practice and stopped matches do not count. A Crown from a private room counts if Solana recorded the match: it is looks only, so nobody is harmed. |
| Doing nothing | A match counts for missions only if you really moved. |
| No connection | Show the last known progress and "Try again". Never lose a prize: unclaimed ones wait forever. |
| Lost browser | The guest wallet lives in one browser. Right after Tumble arrives, offer the key backup the `/me` page already has. |
| Off switch | `MISSIONS_ON=0` hides the chest and the mission card, like the switches for rooms. |

Known risks:
- Match history from before the server move on 2026-12-30 is lost, so old matches cannot count.
- Lifetime Crowns are written by the season recording, which can pause. The server then falls back to its saved match and tries again.

## 6. What we already have, and what is new

| Ready to use | New |
|---|---|
| Tumble's model, moves and ten faces | 3D chest with lid, lock, eyes (drawn like Tumble: flat colour, thick ink line) |
| Turntable, cards, buttons, bouncing bars | You Claim page and mission rows |
| Capsule machine, capsule pop, confetti, sparkles, screen shake | Prize flying into the chest, lid snap, 3-tap opening |
| Sounds: coin, crank, pop, whoosh, dizzy birds, slide whistle | Giggle, creak, burp, snore, big hit |
| Reduced-motion setting | Short, calm version of every animation |

## 7. Steps

1. **Try the model** and decide the open questions (§8). Change the feel here, where it is cheap.
2. **The chest in the game, with pretend data.** Hub chest, room, 3-tap opening, Tumble's entrance, in a local browser build. **Stop for the user's OK: is it crazy enough?**
3. **Real missions.** Server counting, signed claims, tests (claim twice, fake wallet, fake progress, server restart, day change).
4. **After the match.** Bars that fill, also after round 1.
5. **Everybody sees Tumble.** Character byte, ownership check, dark shape in the ring.
6. **Release,** only when the user says so: game, server and client together, with the off switch and the old build kept ready.
7. **Watch the numbers for a week:** how many open the room, claim, play a second match, and get Tumble. Then tune the missions.

**Done when:** a new player finishes a mission in the first match, opens the chest, and a Tumble owner is seen as Tumble by all other players in the live game, with the game as smooth as before.

## 8. Decisions for the user

1. **How do players get Tumble?** Crown only, or Crown **or** 5 spikes (suggested).
2. **Name of the place:** "You Claim" (used here) or another.
3. **Changed by this plan:** doc 21 said all characters are free in the first release. Tumble is now earned.

## 9. As built (2027-01-01)

**Tumble's rule (the user, 2027-01-01): play your first match and get Tumble.** The match must finish and be recorded; falling in round 1 counts. Everyone who already played one gets him at once. This replaces "1 Crown or 5 spikes" in the plan above; the spikes are gone from the page, and the Fresh Toy badge is now for 3 matches. It lives in `tumbleReady` in `tools/indexer/missions.ts`.

**Game files stay on the device (2027-01-01):** `/play` keeps the two big files (~21 MB) in the browser's Cache Storage after the game has started (`web/app/src/lib/buildcache.ts`), so a return visit downloads about 0.2 MB. A new build version (`build.json` `v`, now a hash of the contents) drops the old files. Measured on this Mac in a clean tab: 1.5 s to the title screen with nothing big downloaded. Release and undo: `scripts/fm-vps-deploy.sh`. **Live since 2027-01-01 12:07 UTC** (web build `1269c057e071`, indexer `fallrush-node:first`); on the live site a guest claimed Tumble, put on Lava and joined an on-chain match. Log: [deploy.log](proof/first-match/deploy.log).

| Part | Where |
|---|---|
| Counting from the archived receipts, claims, the chest | `tools/indexer/missions.ts`, saved in `archive/missions.json`; API `/api/missions`, `/api/missions/owns`; off switch `MISSIONS_ON=0` |
| Signed claims (guest wallet, no transaction) | `packages/chain/src/missions.ts` → `StreamingAssets/fallrush-claim.js`, `FallRushClaim.jslib`, `MissionsClient.cs` |
| The room, the chest on the play menu, Tumble's entrance | `ClaimRoom.cs`, `ClaimChest.cs`, `ClaimShapes.cs`, `ClaimUi.cs` |
| Tumble in the ring (13th place, unpainted until he is yours) | `RushlingRing.cs`, `MenuScreen.cs` |
| Bars after a match | `MissionBars.cs`, called from `MatchHud.Missions` when you are out, or at the end |
| Your landing cloud and winner's confetti (only you see them) | `Fx.OwnDust`, `Fx.OwnConfetti` |
| Others see Tumble | hello `ShellAsset=char.tumble` + the guest wallet → `CharacterCheck.cs` asks `/api/missions/owns` (`GAMESERVER_MISSIONS_URL`; no answer = the Rushling) → high 4 bits of the slot row's preset byte. Protocol stays v7 |
| Try it on this Mac | `node tools/local/claim-local.mjs`, then `/dev/match?wallet=…&crown=1` fakes a finished match |
| Release | `scripts/yc-vps-deploy.sh check, stage, indexer, gs1, gs2, gs3, web, rollback`; a game server is switched only between two matches. Log: `docs/proof/claim/deploy.log` |

**Limits.** The bars after a match are this browser's own count; the server counts a match when the keeper has archived it, a few minutes later. "A match counts only if you really moved" is not possible (the receipt does not say so). Classic overflow matches do not count (they are not archived). The game server does not check that a player controls the wallet they name: someone who copies an owner's address can look like Tumble. It is looks only; claims themselves need the wallet's signature. Prizes live in the guest wallet of one browser: **Save the key** opens `/me`.

**Checked live (2026-12-31).** One full on-chain match on fallrush.fun as a new guest: the bars filled at the knock-out, the server counted the match when it ended, the claim, the chest and the prize worked. All 190 older matches were counted at the first start, so returning players may find finished missions. Found there and fixed: an on-chain match kept an all-zero id in the browser (it joins before the deal), so "still being counted" stayed up to 20 minutes and a second match in the same visit showed no bars (`OnChainMatchFeed.CopyMatchId`).
