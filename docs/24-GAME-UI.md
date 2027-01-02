# 24 · New in-game UI, lobby scene and no landing page

**Status: LIVE since 2027-01-01 14:58 UTC.** The lobby is the front page of fallrush.fun, with all web screens (§6.1), the match screens in Unity (§9), ranks (doc 23) and the poster booth (doc 25). The old landing is at `/about`. How it was released and how to go back: §6.2.
**Asked by the user:** bring the whole in-game UI and walkthrough to PUBG Mobile's level: START in the left corner, a real match selector, rank icons, a rank page that shows what every result pays, and buttons and cards that look professional and well sized.
**Update, same day:** the user approved the UI and asked for two more things: a crazy lobby background, and no landing page, so visitors see the lobby at once (§5 and §6).
**Try it:** [media/ui/index.html](media/ui/index.html) (14 screens, the live 3D lobby in three colours, the emblems and button sizes). Ranks and points come from [doc 23](23-RANKS-AND-LEADERBOARD.md).

## 1. What we take from PUBG Mobile

We take the layout and the order of things. We do not take its art, icons, logo or fonts.

| PUBG Mobile | What it does well | Ours |
|---|---|---|
| Lobby | Your character stands in a real scene. The UI stays at the edges | Your Rushling, live in 3D, on a stage in a candy tunnel (§5) |
| START, bottom left | One huge yellow button. The mode sits right above it | The same place, size and order |
| Menu, bottom right | A flat row of words | Rank, Leaderboard, Rushlings, Missions, Watch |
| Events, top right | Small picture cards | Tumble mission and Season |
| Rank emblems | One metal medal that gains parts as you climb | Our capsule gains a star, mallets, burst, wings, ribbon and crown |
| Result | Emblem in a ring that fills, with the score change below | The same, plus a list of why you got the points |
| Leaderboard | Leader's character left, table centre, filters right, your row fixed at the bottom | The same |

Sources: [lobby shots](https://www.sportskeeda.com/esports/pubg-mobile-new-era-1-0-character-improvements-upgraded-graphics-new-lobby-ui) (version 1.0, 2020), [rank, result and leaderboard shots](https://www.esports.net/wiki/guides/pubg-mobile-ranks/) (2026). The live PUBG Mobile app was not opened, so its newest lobby may differ. Its 4.3 update changed the lobby to a bright white look and [players asked for the old one back](https://vpesports.com/games/pubg/pubg-mobile-4-3-update-analysis), so we use dark panels.

## 2. What is wrong today

- **No clear first step.** PLAY is bottom right, while the mode cards are top left. Five coloured cards compete with it.
- **Everything shouts.** Every card has its own bright colour, thick border and shine, so nothing stands out.
- **The player is small.** The Rushling is a small figure on an empty sky.
- **Tables are loose.** The round table uses small grey text on lilac. "Next: round 2" overlaps its own title (`docs/proof/p7/ux2/after/aft-S-095331-Intermission1.jpg`).
- **Rank is one line of text** on a card.

## 3. The look

| Part | Rule |
|---|---|
| Panels | Dark plum `#150A2B` at 85 %. One corner cut at 14 px. No border, no shine |
| Yellow `#FFD21F` | The next step, and "you". One big yellow button on each screen |
| Purple `#4B2C8C` | The selected tab or row |
| Mint `#5BE3B5` | Good news: got through, points won |
| Pink | Alerts and points lost |
| Titles and buttons | Barlow Condensed Bold. Italic only on big action words |
| Long text | Barlow. Both fonts are free to use in games (OFL) |
| Logo | Lilita One stays in the logo only |
| Background | The lobby has its own live 3D scene. Other screens show a real arena. Never an empty sky |

**Sizes on the 1280 × 720 canvas** (the one `UiKit` already uses):

| Part | Size |
|---|---|
| START | 308 × 88, text 56 |
| Main button on other screens | 220–240 wide, 60–64 high, text 32–38 |
| Second button | 52 high, text 22 |
| Smallest button | 44 high (40 for the top chips) |
| Screen edge | 24 |
| Text | Title 44, heading 22–30, normal 18–20, smallest 16 |

**Motion:** panels slide up in 0.25 s, emblems pop in 0.5 s, a pressed button moves 3 px down. All of it is off in reduced motion.

## 4. Screens

| Screen | What changes |
|---|---|
| Arriving | The website opens here. The lobby is there at once and the game loads behind it (§6) |
| Lobby | Player card with rank top left, friends and practice below it, mode and START bottom left, menu bottom right |
| Match select | Modes left, the four arenas in order with "12 → 8 players", and what each result pays at your rank |
| Finding a match | Stays in the lobby. START turns into a player count with Cancel, so there is no extra page |
| Round intro | Full-screen arena, one goal line, the keys, a 3-2-1 count |
| In the match | Only what you need: how many are through, time, your place. Who fell shows top right |
| Result | Place, emblem ring, points line by line, missions. PLAY AGAIN is the main button |
| Rank up | Full-screen emblem and the new rank. Can be skipped |
| Rank | Emblem, points, what each result pays, last matches, all seven ranks |
| Leaderboard | Season, This week, Near you. Your row is always visible |
| Rushlings | Big preview, grid, tabs for titles, landing puffs and confetti |
| Missions | List with one CLAIM button, big picture of the prize |
| Profile | The card at the top left opens it. See §4.1 |
| Watch live | The eye icon in the menu opens it. See §4.2 |
| Spectate | Previous and next player, Chaos Drops bottom right in the Final |
| First time | See §7 |

**Kept, restyled, not in the prototype:** settings, room lobby with its code, round table, Chaos Drops, champion podium, on-chain receipt, profile link, wallet button (dev only). "You Claim" is called Missions, and its prizes come out of the chest (§7.1).

### 4.1 The profile (replaces the Me page)

The card at the top left opens it. Left: your Rushling, your name, your rank. Right, four tabs:

| Tab | What is in it |
|---|---|
| Overview | Crowns, matches, Finals this week, capsules, badges |
| Capsules | The Crown and every capsule. Wear a shell, or send one to Phantom |
| Wallet | What the guest wallet is, connecting Phantom, its address. Old test RUSH shows only to somebody who has some |
| Save your key | Show the secret key (two presses, hidden again when you leave), or bring a saved key back |

- **Looking makes no wallet.** Somebody who never played sees "Play your first match". Gas is used only when a button needs it.
- **The old address still works.** `/me` opens the profile and `/me?backup=1` its key tab, because the game links to both.
- Code: `web/app/src/lobby/profile.ts`.

### 4.2 Watch live (the /live page)

**Betting was removed on 2027-01-01** (in 200 live matches, none of the 73 wallets that played ever placed a bet, and it took attention from the game). This page used to be called Live bets. Live since 2027-01-01 20:53 UTC (game build `e0ab230c9f76`, on top of the easier round 1), with the market maker and sealed bets off on both keepers (`MM=0`, `SEALED=0`). Release and undo: `scripts/nb-vps-deploy.sh` (`rollback` keeps the easier round 1).

- **One screen on a computer:** the map and the order on the left, the players on the right, chaos drops under the map. On a phone it is one column.
- **Follow a player.** Press one on the map, in the order or in the list. They glow, the map keeps them in view, and the page says when they get through or fall. Press again to stop.
- **Watching is free and asks for nothing.** A guest wallet is made only when somebody presses a chaos drop.
- **Chaos drops show no price.** The program still takes test chips for one; the page collects the free daily ones by itself.
- **The map** has the game's colours (`dark` in `lib/board.ts`); the replay page keeps the light ones.
- **The lobby icon** has a pink dot while a match is running. The lobby asks for that every 20 seconds.
- **Two faults a real match showed, both fixed.** One empty answer from the rollup made all bets and chips vanish for 3 seconds: the page now keeps what it has. And the map's connection could go quiet without closing, so the map stayed on round 2 until the match was over: the page now notices after 6 seconds and connects again.
- **The proof** (match, world account, program) is in "Proof on Solana" at the bottom right.

**The Season page is gone.** `/season` opens the lobby's leaderboard. The weekly on-chain boards (champions, drop MVPs) still show on `/arenas`, with a link to the Season account.

## 5. The lobby scene: The Big Drop, live in 3D

The first version was a busy still picture with six colours and about 120 objects. The user found it static and asked for 3D animation that is minimal, clear and crisp.

**What other games do**

| Game | What we saw | What we take |
|---|---|---|
| [Brawl Stars](https://ixd.prattsi.org/2025/02/design-critique-brawl-stars/) | All blue. Empty floor, one light shape behind the character, a pattern you barely see | One colour family. The character is the only strong thing |
| [Stumble Guys, menu redesign of June 2026](https://communityhub.stumbleguys.com/news/upcoming-changes-coming-to-ability-progression-and-main-menu) | Large character, one landmark behind it, plain floor. They call it cleaner and more modern | A large character and one big shape |
| [Stumble Guys waiting area](https://www.theclick.gg/stumble-guys-matchmaking-area/) | The still loading picture became a 3D place to play in while you wait | Waiting for players must be alive too |
| PUBG Mobile (§1) | The UI stays at the edges | The same |

Pictures were seen for Brawl Stars and Stumble Guys. Fall Guys' lobby pictures could not be opened, so it is not used here.

**The scene**

| Part | Design |
|---|---|
| Tunnel | A slow two-tone swirl of one colour. Its soft light sits right behind the head, like a halo |
| Rings | Four thin rings come towards you. They give the depth and the feeling of falling |
| Others | At most three Rushlings fall past, beside yours, and shrink into the light |
| Stage | One plain round stage with a yellow rim and a hatch in the middle |
| Colours | Violet, Ocean or Sunset. A new season changes the colour, not the scene |

**What moves, and why**

| Moment | Animation |
|---|---|
| You arrive | Your Rushling drops in and lands with a squash. The stage dips |
| Waiting | It breathes, blinks, looks around, hops now and then, and follows the cursor |
| You click it | It hops with star eyes |
| START | It warms up on the spot and the tunnel speeds up |
| The match is full | The hatch opens and it falls into the round |
| WEAR on another Rushling | The new one drops in |

**Rules:** no glow haze, no more than three others, nothing bright behind the character except the light, and nothing crosses START.

**Speed:** one frame takes about 3 ms at 2560 × 1440 on a MacBook Air M2 (60 frames a second allows 16). The whole scene is one 160 KB compressed file. Slow machines get fewer pixels, other screens stop it, reduced motion shows it still, and without WebGL a picture takes its place. Phones were not measured.

Source: `web/app/src/lobby/scene.ts`, one copy for the real page (§6.1) and the prototype. Rebuild the prototype's file with `SITE=<web/site folder> node tools/ui/lobby/build.mjs`.

## 6. No landing page: open straight in the lobby

**The problem to solve:** the game is a 21.0 MB download (live build `6cf5d01ed662`). If `/` simply opened the game, the first thing people see would be a loading bar.

**The answer: a lobby made of normal web page parts, shown at once.**

1. `/` shows the lobby scene, the Rushling, the rank card and START. Target: visible within 2 seconds on a normal connection.
2. The game downloads behind it. A thin green line on START shows progress.
3. START works from the first second. Press it early and you are put in the queue; the match opens when the game is ready.
4. **The fall through the hatch is the hand-over.** When the match is ready, the Rushling falls out of the web lobby and the game shows the round. No loading screen in between.
5. **Build the lobby once, as a web page, and not again in Unity.** It already runs there. It passes your choice to the game through the links that exist today (`?quickplay=1`, `?room=`). Test first that both fit in memory on a small laptop: the lobby frees its 3D view when the round starts and comes back after the match.

**What must change with it**

| Today | New |
|---|---|
| `/` is the landing (`web/site`) | `/` is the lobby, the landing moved to `/about`. A plain `/play` opens the lobby; links with options (`?judge=1`, `?room=`) keep their page |
| `/play` sets up a guest wallet, gas and chips for every visitor | Only after START. Otherwise every visitor and every crawler uses up devnet SOL and the daily limit per network |
| `/join` and the waitlist | `/join` goes to `/`. **The saved emails stay where they are** |
| `waitlist.fallrush.fun` (a copy of the landing on Cloudflare) | Goes to `fallrush.fun` |
| `/guide`, `/privacy` | Stay. They use files from the landing project, so that project is not deleted |
| `/me`, `/season` | Open the profile and the leaderboard in the lobby (§4.1, §4.2) |
| `/live` | Rebuilt in the lobby's look (§4.2) |
| `/replay`, `/receipt`, `/arenas` | Stay as they are |
| The landing's explanation of the on-chain part | One "How it works" link in Settings, to `/arenas` and a receipt. Judges and investors still need it |
| Page title, text and picture for shared links | Rewritten, no more "Join the waitlist". The new picture is the lobby scene |

**Phones.** *Since docs/29 phones can play; this was the rule before.* The game had no touch controls, so a phone visitor could not play. On a phone the lobby shows, but the yellow button becomes **WATCH LIVE**, with "Copy link for my computer" next to it, and the 21 MB download does not start. Touch controls are a separate job.

**If the download fails or the browser has no WebGL 2:** the lobby stays, START says what is wrong, and WATCH LIVE still works.

### 6.1 The lobby page

`/` and `/lobby` in `web/app`, in Violet, Ocean and Sunset (three dots at the top right, remembered). **It only exists when the app is started or built with `LOBBY=1`.** **A live build needs `LOBBY=1`:** without it the front page is "Not found". Use `bash scripts/lb-vps-deploy.sh build`.

- **Run it:** `cd web/app && npm install && npm run lobby`, then open `http://localhost:5180/lobby`. START joins a real match on the live servers.
- **Run it without the live servers:** start the Mac dev server on port 7777, run `node tools/ui/lobby/local.mjs`, then `API=http://127.0.0.1:3112 UNITY=http://127.0.0.1:3112 npm run lobby`.
- **All in one:** `npm run lobby:all` starts the lobby, real players' ranks and this branch's own game build (when `client-unity/Builds/WebGL` holds one).
- **Check it:** `node tools/ui/lobby/check.mjs <out folder>`, and `match`, `reload`, `lost` with a local game server.
- **Every screen of §4 is in it:** rank, leaderboard, Rushlings, missions, play with friends, practice, settings, match result, rank up and the walkthrough.
- **See it with real players' ranks:** `LIVE=1 node --experimental-strip-types tools/ui/lobby/local.mjs`. Everything comes from the live site, except the ranks: they are counted on your computer, by the server's own code, from the public recordings.
- **With the live game build the lobby still works,** but the match itself has the old look and Practice is hidden. A new game build brings both.
- **Hand-over:** the hatch opens when the game has heard from its server, so the Rushling falls into the waiting room and not onto Unity's splash picture.
- **Way back** (since 2027-01-02): anyone can leave at any time. The game tells the page where the player is (`PageEvents`: `wait`, `in`, `out`, `watch`).
  - Waiting room: a Leave button in the game's own card, one press. The match has not started, so there is nothing to lose.
  - Out of the match: BACK TO LOBBY on the out screen (docs/23 §8), and the same button on the page while watching. One press. Nothing says "you left".
  - Still in: the page's LEAVE button asks once: "LEAVE? YOU KEEP THE ROUNDS YOU REACHED".
  - Every way gives the seat up and loads a fresh lobby, which gives the game's memory back. START is then a new match; only a reload in the middle of a match goes back into it.
- **Measured on an 8 GB MacBook Air M2, local server:** START to waiting room 6 to 7 seconds once the files are there, about 3 of them Unity's splash. The browser tab holds about 280 MB with the lobby and the downloaded game, and about 610 to 630 MB when the match opens.
- **Still open:** `pages/play.ts` has its own copy of the download code; the in-game room link still points to `/play?room=`; the lobby has not been measured on a real phone; visits and STARTs are not counted.

### 6.2 The release, and the way back

`scripts/lb-vps-deploy.sh`, log in [proof/lobby/deploy.log](proof/lobby/deploy.log). Order: ranks counted from 200 archived matches, indexer, game servers 1 to 3 between matches, web. Keepers were not touched.

| To undo | Run |
|---|---|
| Only the front page: `/` shows the landing again, the lobby stays at `/lobby` | `bash scripts/lb-vps-deploy.sh landing-front` |
| Only the last small page update | `bash scripts/lb-vps-deploy.sh page-undo` |
| All web files and the game | `bash scripts/lb-vps-deploy.sh rollback-web` |
| Everything, with the servers | `bash scripts/lb-vps-deploy.sh rollback` |
| Only ranks | `RANKS_ON=0` in the server's `.env`, then start the indexer again |

Small updates: `page` (lobby page and scripts) or `game` (game files), after a build; `node` (indexer files). Live check: `node tools/ui/lobby/live.mjs <folder>` (pages, a real match, a second visit), and `loop` for a whole match with points and the chest.

**Found by testing live, and fixed the same day**

- Leaving a page while it was still loading gave a script error. Each page now has its own element, so a late answer cannot reach the next page.
- The poster card moved down when the season card arrived. It now appears together with it.
- In a match on the rollup, the RUSH chips had no panel and the "got through" lines were printed over them. Both are on panels now, one below the other. A local server has no chips, so only the live site showed it.
- After LEAVE, START could send you to the server whose arena was still playing the match you left: a 60-second wait, then a match without the chain. Quick match now takes a server with a free arena first.

## 7. First-time walkthrough

Today's new player gets a title, a character picker and a menu, and 60 of 114 live entries left during round 1 (doc 23 §2). The new one is done, not read:

1. **Move.** You walk to a gate. The keys light up when pressed.
2. **Jump.** Over one gap.
3. **Dive.** Over a wider gap.
4. **Watch out.** One ball knocks you over, so the first hit is not a surprise.
5. **Lobby.** Two pointers only: START, then your rank.

About 30 seconds, with Skip on every step. It uses the practice arena code that exists (`PracticeMode.cs`). In the game the steps are real movement; the prototype shows them as pictures. It is shown once, and can be played again from How to play.

**The guide stays in the lobby (built, asked by the user).** A "How to play" row is always there, and says "New? Start here" until you have played. It opens one screen: the keys, the four rounds, how ranks work, a button to play the walkthrough again, and a link to the full guide with pictures at `/guide`.

### 7.1 Built: the chest

Everything special comes out of one chest: Tumble, titles, landing clouds, confetti and the week card's surprise. A new rank has its own show (§7.3). Stamps, points and normal progress do not, so the chest stays special.

| Moment | What you see |
|---|---|
| Something waits | The lobby card says "Your chest is ready". After a match the yellow button is OPEN CHEST |
| It arrives | The chest falls onto the stage in place of your Rushling. It has a small screen face, blinks and hops |
| Press 1 and 2 | It squashes, the lid lifts a little, light comes out |
| Press 3 | It shakes and the camera moves in |
| Open | The lid flies back, confetti, and the prize jumps out. Tumble rolls twice, lands dizzy, then winks and waves |
| After | The name lands on screen. PUT IT ON, Share on X, or the next chest |

- **Honest:** the third press asks the server, and only its answer shows a prize. If it fails, the chest shakes its head and can be pressed again. Leaving early loses nothing.
- **Controls:** the button, the chest itself, Enter or Space. Skip is always there. Sound is made in the page (no files) and has an off button.
- **Tumble is now real 3D** in the lobby too: the game's own model and paint, 245 KB zipped, loaded only when he is shown.
- With reduced motion it opens without movement. Without 3D it uses pictures.
- Try it without playing, on localhost only: `/lobby?chest=demo` shows one of each prize. Nothing becomes yours.
- Files: `web/app/src/lobby/chest.ts`, `tumble.ts`, `sound.ts`, and the chest part of `scene.ts`.

### 7.2 Built: share on X

After a prize, **Share on X** makes a picture (1200 × 675) from the 3D scene with the prize, your name and fallrush.fun. X cannot take a picture from a web page, so on a computer the page copies it, opens X with the words ready, and says to paste. On a phone the picture goes along through the phone's own share window. Nothing is posted without the player. File: `web/app/src/lobby/share.ts`. The poster contest (doc 25) uses the same parts.

### 7.3 Built: the rank-up and its poster

Live since 2027-01-01 22:28 UTC (page files only). `bash scripts/lb-vps-deploy.sh page-undo` takes back only the newest page release; for an older one, revert its commit (the rank-up is e6dbb80), then `build` and `page`.

A new rank does not come out of the chest. After a match the result shows the old rank with its bar full, and about 2.5 seconds later the rank-up starts by itself (NEW RANK starts it at once). The old emblem shakes and breaks, the lobby shoots up into the new rank's colours, and the real 3D emblem puts itself together. Every rank does that in its own way:

| Rank | How it arrives |
|---|---|
| Silver | Stamped: three plates slam in from the front, one after the other |
| Gold | Smashed: two mallets hit each other and the shield bursts out |
| Platinum | Blooms: the plates turn open, then the laurel grows leaf by leaf |
| Diamond | Crystals: the pieces hang in the air, then snap together, and the wings unfold |
| Ace | A comet: it falls from the sky, and the blow throws the wings and the ribbon open |
| Unfallen | The hatch opens under you and you stay up. The emblem rises, the crown drops last |

Then a flash, and the photo is the poster (1080 × 1350): your Rushling in front of the emblem, the rank, your name, your points and the season. On the same screen:

- **The caption is ready.** It names the rank, how the match went and @FallRushdotfun, and the link follows. Example: "I won the Crown and ranked up to Gold IV in @FallRushdotfun! Come and race me: fallrush.fun".
- **POST ON X** opens X with the caption, and the poster shows under the post by itself. X takes no picture from a page, but it shows the picture of the page behind a link, so every rank has a link for each Rushling: `fallrush.fun/rank/gold-iv-bolt/`. Its picture is a wide poster (1200 × 630) with the rank and the Rushling, without the player's name and points. People who press it come to the lobby.
- The poster with the name and points is copied too (not on phones). A player who pastes it in gets that one in the post.
- The 108 pictures are in `web/app/public/rank` (18 rank names × 6 Rushlings). New Rushling or new look: run the lobby, then `URL=http://localhost:5180 node tools/ui/lobby/rankcards.mjs`. `web/app/vite.config.ts` makes the pages in the build. Check: `rank` in `tools/ui/lobby/live.mjs`.
- **Save poster** downloads it. **Continue** goes back to the result, where the chest still waits.
- Skip and Escape go straight to the end. Reduced motion and computers without 3D get the poster too.
- It shows for a new rank (Bronze to Silver), not for a step (Silver IV to III). Unfallen is given at 00:00 UTC, so its show plays after the next counted match.
- Try it on localhost without playing: `/lobby?rankup=1` (Silver) to `6` (Unfallen), with made-up points.
- Files: `web/app/src/lobby/rankup.ts` (the shows), `emblems.ts` (the pieces), `rankcard.ts` (poster and caption). Checks: `rankup` and `rankup2` in `tools/ui/lobby/check.mjs`.

## 8. Rank emblems

3D metal medals, rendered from our own parts. They replace the flat badges in the first rank mock-up.

| Rank | Shape | Colour |
|---|---|---|
| Bronze | Round medal | Copper |
| Silver | Shield and star | Steel blue |
| Gold | Smaller shield, crossed mallets | Gold |
| Platinum | Eight-point burst and laurel | Teal |
| Diamond | Crystal and wings | Blue-violet |
| Ace | Red burst, wings, ribbon | Red and gold |
| Unfallen | Crown, wings, laurel, ribbon | Purple and gold |

- The mallets are our toy mallets, not weapons.
- The step (IV to I) is written next to the name, not drawn on the medal.
- They still read at 32 px beside a name.
- Source: `web/app/src/lobby/emblems.ts`. `SITE=<web/site folder with node_modules> node tools/ui/art/render.mjs <out folder> emblems` makes new PNGs.

## 9. How it goes into Unity

- **One kit.** Cards and buttons are all made in `UiKit.cs`, used by 10 files. Changing `MakeCard`, `Button` and the fonts there restyles most of the game at once. Layouts are then changed screen by screen.
- **New kit parts:** cut-corner panel, main and second button, tab row, table row, rank chip, emblem ring.
- **Assets:** 7 emblems at 512 px, 4 arena pictures, 2 fonts. The lobby scene stays on the web page (§6).
- **Built (2027-01-01):** `UiKit.Sharp.cs` holds the new kit behind the same calls, so cards, buttons and text changed everywhere at once. `RoundScreens.cs` holds the new pieces: round intro, countdown, your live place, and the feed of who fell or got through. `RankBar.cs` (and since 2027-01-02 `OutScreen.cs`) shows your rank in the waiting room and the points when you are out (doc 23 §8). `MatchHud.cs` puts one plate at the top centre (how many are through, and the time) and the watch bar at the bottom.
- **Linear light:** Unity blends transparency in linear light, so 86 % plum needs an alpha of 0.965, and white veils go through `UiKit.Veil`. Copying a web alpha gives grey, see-through panels.
- **The game's own menu keeps the candy look** (`UiKit.Classic`). The web lobby replaces it.
- **What the lobby hands over in the address:** server, room, name, Rushling, and `wear=` (title, cloud, confetti, Tumble). The game server checks a character again.
- **What the game tells the page:** a `fallrush` event with `menu` or `practice` (`PageEvents.cs`).
- **Practice is open to everybody.** It is offline and counts for nothing. The tuning panel stays on local pages.
- **Switch:** `?ui=old` keeps today's UI for one release, so we can go back quickly.
- **Check in a real browser build**, not only in the Editor. Editor pictures have hidden browser-only faults before.

## 10. Steps

1. **Put the live You Claim code in `main`.** It changes `MenuScreen.cs` and `MatchHud.cs`, the same files this work needs, and is live but not committed.
2. **Web lobby. Built as a test page, see §6.1.** The lobby, match select and finding a match as a web page at a test address, with the game loading behind it, the guest wallet only after START, the hatch hand-over and the phone version. Live as `/` since 2027-01-01, on the user's request.
3. **Kit. Built.** New `UiKit` in Unity, for everything inside a match.
4. **Match screens. Built.** Round intro, in-match, result, round table, spectate.
5. **Walkthrough. Built.** In the web lobby, on the first START.
6. **Rank screens. Built.** Rank, leaderboard, rank up. They show only where the server has ranks (doc 23); the live server has them.
7. **The rest. Built.** Rushlings, missions, settings, receipt.
8. **Check.** All screens at 1280 × 720, 1920 × 1080 and a small laptop window, frame rate before and after, then one real match from START to PLAY AGAIN.

Steps 2 to 5 do not wait for the rank system.

**How we know it worked:** more new players reach the end of round 1, and more press PLAY AGAIN. Record both for a week before the switch.

## 11. Open

- Lobby colour for Season 1 (Violet suggested).
- Dark panels are a clear change from the candy cards. If they feel too serious in the real game, make the panels a lighter plum and keep the layout.
