# 25. Poster contest

**State: the booth is built (2027-01-01), the contest is not announced.** The lobby has *Make a poster*: seven places, six characters (Tumble when he is yours), five poses, your own words, and Share on X with #FallRushPoster. It says nothing about a contest or a prize. Dates and prize money are suggestions until the user picks them. Code: `web/app/src/lobby/booth.ts`, `LobbyScene.hold`; check: `node tools/ui/lobby/check.mjs <dir> booth`.

**The idea in one line:** players make a Fall Rush poster with their own Rushling in the lobby, post it on X, and the best posters hang in the game.

| Sample: Tumble | Sample: Bolt |
|---|---|
| ![I meant to do that](contest/poster-tumble.jpg) | ![Gravity started it](contest/poster-bolt.jpg) |

Both samples came out of the lobby's own 3D scene. They show what a player could make, not real entries.

## 1. How a player takes part

1. A card in the lobby says **Poster contest** with the days left.
2. It opens the **Poster booth**. The player picks a background, a character they own and a pose, and writes a headline.
3. **Share on X** makes the poster (1080 × 1350), copies it and opens a post with the words ready: `My @FallRushdotfun poster #FallRushPoster`.
4. The player pastes the picture, posts it, and puts the link of the post in a short form. That is the entry.

People can also draw a poster by hand or in any other program. Same hashtag, same form. Nobody needs a wallet, a payment or a rank.

**Why a booth and not only a hashtag:** the last contest asked people to make something from nothing. The booth gives everybody a good picture, and every post shows the real game.

## 2. The Poster booth

| Part | Choices |
|---|---|
| Background | The three lobby colours and the four arenas |
| Character | The Rushlings, and Tumble for players who own him |
| Pose | Jump, cheer, dizzy, run, fall |
| Headline | The player's own words, up to 24 letters, or one of our lines |
| Fixed | The Fall Rush name and the player's name at the bottom |

Headlines we could offer: *I meant to do that*, *Gravity started it*, *The floor and I have met*, *Round 1 and proud*.

**What exists already:** the 3D scene, a picture of any size from it, the fonts, the share window, copy to clipboard, and sharing from a phone. **New work:** the booth screen, the arenas as backgrounds, holding a pose, the headline filter and the lobby card.

## 3. Dates (suggested)

The meme contest ends on 5 January, so this one starts after its winners are out, together with Season 1.

| Day (2027, UTC) | What happens |
|---|---|
| Before 11 Jan | Meme contest winners announced and paid. Booth tested |
| Mon 11 Jan | Season 1 starts. Contest post goes up with our two samples |
| Mon 18 Jan | Halfway post: a few entries we like, with credit |
| Sun 24 Jan, 23:59 | Last entry |
| Thu 28 Jan | Winners announced |

If the new lobby is not live by 11 January, run it without the booth (draw your own) or move the dates. Do not announce a booth that people cannot open.

## 4. Judging

| Points | For |
|---|---|
| 40 | The idea: it makes us smile or stop scrolling |
| 30 | The look: readable at phone size, clear picture |
| 30 | It is Fall Rush: a real moment, arena or character of the game |

**Views, likes and reposts do not count.** X asks contests not to use rules like "whoever reposts this the most wins", because they cause spam ([X contest rules](https://help.x.com/en/rules-and-policies/x-contest-rules)). Counting views also rewards people who buy them. The running meme contest gives 30 % for impressions; this one should not.

Two people score every entry alone, then compare. With the same score, the idea decides.

## 5. Prizes

- **Three winners.** Suggested: $50, $30 and $20, as in the meme contest. **The user decides the amount.**
- **Their posters hang in the lobby** for the rest of the season, with their names.
- **Title "Poster Artist"**, which comes out of the chest like every other special prize. All three winners get it. It is not for sale.

The title needs the player's guest wallet, so the form asks for it as an optional field, with a picture of where to find it (Settings, My matches and wallet).

## 6. Rules to publish

1. Make the poster yourself. AI tools are allowed if you say so in the form. The idea must be yours.
2. Post it on X from your own public account with #FallRushPoster and @FallRushdotfun, then send the link in the form.
3. Up to 3 posters per person, one post per day. One account per person; using more accounts removes you from the contest.
4. No hate, nothing sexual, no real people, no other company's characters or logos.
5. You keep your poster. You allow Fall Rush to show it in the game and in posts, with your name.
6. Under 18: ask a parent first. A parent receives the prize.
7. Entries close on 24 January 2027, 23:59 UTC. Winners are named on 28 January and get a message from @FallRushdotfun only.
8. X does not run or sponsor this contest.

Following and reposting can be a friendly request in the post. They should not be needed to win.

## 7. Keeping it safe

- **Headlines:** the booth blocks a list of bad words. It will miss some, so nothing appears in the game before a person has looked at it.
- **Pictures stay on the player's computer.** We store only what the form asks: X name, link, age check and, if given, wallet.
- **Fake winner messages** are common after contests. The contest post and the winners post both say: we never ask for money, a password or a seed phrase.
- **Local law:** prize contests have different rules in different countries. This contest is judged on skill, not luck, which is simpler, but check the user's own country before money is promised.

## 8. Posts

| When | Post |
|---|---|
| Start | Make a poster of your worst fall. Best three win a prize and hang in the game. Booth: fallrush.fun. Ends 24 January. (2 samples) |
| Halfway | Three posters we keep looking at. Yours can still join them. |
| Last day | Last day for your poster. The booth closes at 23:59 UTC. |
| Winners | These three now hang in Fall Rush. (the posters, with names) |

Style: moving video of the booth making a poster, hard cuts, no cute gags (the user's taste, see the marketing notes).

## 9. Steps

1. The user picks prize money, dates and who judges with them.
2. Build the booth and the lobby card, and test on phone and computer.
3. The new lobby goes live (doc 24 §10). **The booth depends on this.**
4. Form, rules page and contest post ready. The user reads and posts them.
5. Judge, hang the posters, give the titles.

**How we know it worked:** posters made, posts with the hashtag, and new players who came from those posts and finished round 1. Write all three down for the next contest.

## 10. Open, for the user

- Prize money, and how it is paid.
- Are 11 to 24 January right?
- Who is the second judge?
- "Poster taking" could also mean taking photos in the game. This plan reads it as making posters. The pose choice covers a part of both.
