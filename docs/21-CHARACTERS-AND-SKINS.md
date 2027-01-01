# 21 · Characters and full-body skins

**Status:** proposed 2026-12-31, not started. Replaces the same-day "heads" draft at the user's request: whole new characters, not new heads on the same body.
Looks only: no stats, no hitbox change, no change to the motor, bots' skill or odds.

**The Dino is named Tumble** (user, 2027-01-01). Players earn him; see [22 · You Claim](22-MISSIONS-AND-CLAIM.md). File and code names still say `dino`.

## 1. Why

- All 12 Rushlings share one shape, so they look alike in a race.
- A capsule's shell only applies one of the 12 free presets (`ShellCheck.Shells`: index = preset), so a drop gives nothing new. Some names don't match the result (`Lava` → Midnight, `SourApple` → Peach). Read from the code, not tested in a match.
- Rarity is minted on the asset but never shown on the character: the game server reads only `shell`.

## 2. The cast

A player picks a **character**, then a **skin** that covers its whole body.

| Character | Body | Moves like | Special pose (win / emote) |
|---|---|---|---|
| **Rushling** | the capsule we have, drawn like its sketch | today's waddle | proud hero pose |
| **Dino** | spikes, snout, belly, thick feet, tail | heavy stomp, tail swings | big roar |
| **Shark** | fin, tail, flippers, giant jaw | side-to-side wiggle | jaws snap |
| **Astronaut** | glass helmet, puffy suit, jetpack | floaty, slow arms | jetpack puffs, moon hop |
| **Knight** | helmet with plume, armour, cape | proud march, cape flows | salutes |
| **Bee** | stripes, wings, antennae, stinger | quick tiny steps, wings buzz | loop-the-loop on the spot |
| **Ghost** | wavy sheet, no feet, small hat | glides and bobs | fades out and back in |

Each also gets its own voice chirp, landing puff and hit reaction (the Rushling's lid pop becomes a helmet pop, a jaw drop and so on).

- Tumble (the Dino) is **earned** (doc 22). The others are free in the first release, and skins are earned too.
- Original toy designs only, no look-alikes of characters from other games, films or shows.
- Later candidates: Ninja, Penguin, Octopus, Cupcake, and a champion-only Dragon.

![The six sketches still to build](media/characters/drawn/cast-sketches.png)

### Style: the drawn sketch, in 3D (user's pick, 2026-12-31)

The user picked the flat sketch of the **Dino in the Original skin**. Two other directions were turned down: realistic toys (`tools/concepts/characters/`) and glossy big-eyed cartoons (`tools/concepts/cartoon/`).

![The drawing and the 3D model](media/characters/drawn/dino-drawing-vs-3d.jpg)
![Dino in 3D](media/characters/drawn/dino.jpg)
![Dino from three sides](media/characters/drawn/dino-turnaround.jpg)

**Blender model (2026-12-31):** [dino.blend](media/characters/drawn/dino.blend), built by `tools/blender/characters/`: 14,872 triangles plus the ink line, 13 bones, face shapes Blink / Happy / Scared / Wink, a 96-frame wave.

**Mood (user, 2026-12-31): cool and funny, never dangerous.** Face 3 (user, 2027-01-01: "blink one eyes with funny smile"): he winks with one eye and grins with a big crooked open mouth, two round buck teeth and the tongue out. Eyes are round, dark and glossy with two white lights, and sit clear of the nose (cut by the nose they read as evil). No side teeth (they read as fangs). Spikes stay tall with round ends. In the game he winks when he stands still instead of getting sleepy. No angry face for any character: tired eyes droop, they never slant inwards.

![Dino in Blender](media/characters/drawn/dino-in-blender.jpg)

**Game version (2026-12-31, local test only):** 2,450 triangles with arms and feet (limit 2,500), one 1024 × 512 texture, one extra outline draw for arms and feet when he is near the camera. He uses the Rushling's own moves (`RushlingVisuals`), so the hitbox, speed and simulation are the same. Extras: ten drawn eye expressions (hearts when dancing, spirals when hit, sunglasses for the winner), a tail that wags, a crest that flops when hit.

![Dino's moves in the game](media/characters/drawn/dino-moves.jpg)
![Dino with Rushlings](media/characters/drawn/dino-with-rushlings.jpg)
![Dino in the browser menu](media/characters/drawn/dino-browser-menu.jpg)

Film: [dino-in-game.mp4](media/characters/drawn/dino-in-game.mp4) (scripted moves on the Block Party Dash start, not a match). Switch it on: `?char=dino` in the address, or the Editor menu **Fall Rush → Local test: play as Tumble**. That switch shows it only to you. Since 2027-01-01 the Dino is **Tumble**, a prize in You Claim (docs/22), and other players see him when the server confirms you own him. Code: `Characters.cs`, `Toon.shader` (`_Drawn`), pictures by `CharacterShots.cs`, tests in `CharacterTests.cs`.

Checked 2026-12-31 / 2027-01-01: EditMode tests 523 passed, 0 failed, 1 skipped; WebGL release build 23.0 MB, no errors; in the browser he shows on the menu, runs, jumps and is knocked by the balls in practice mode. Not checked: a real online match, frame rate (the test browser was throttled) and 12 characters at once. After the wink face (2027-01-01): tests run again with the same result, and in the rebuilt browser version he winks on the menu and runs and jumps in practice mode; ball hits were not replayed there. The older web files (`dino.glb`, `dino-viewer.html`, `dino-drawing-vs-3d.jpg`) still have the first, sharp teeth.

First 3D study: [dino-viewer.html](media/characters/drawn/dino-viewer.html). Model file: [dino.glb](media/characters/drawn/dino.glb). Source: `tools/concepts/drawn/`.

Rules for every character:

1. **From the front it matches its sketch**: same shapes, same colours, same face.
2. **Thick dark ink line** (`#2A1250`) round every part, also where parts meet.
3. **Flat colour in two tones**, no gloss, no surface texture, three main colours plus ink.
4. **Same capsule body** for all, so the hitbox stays the same; the character comes from the head, tail, wings and so on.
5. **Something to see from behind**, because players mostly see backs (Dino: back spikes and tail).

Order: Dino (Blender model made) → Shark → Astronaut → Knight → Bee → Ghost → Rushling. For each: **3D from the sketch → user's OK → Blender (clean mesh, bones, faces) → light game version**.

### Fairness rules

- Every character has the same collision capsule (0.31 m × 1.0 m), speed, jump and dive. The torso keeps that size; tails, fins, wings, plumes and capes are visual only and never collide.
- Movement styles change only the drawing. Position, timing and landing point stay exactly the same, and the Ghost's fade never happens during a race.
- Every character must be told apart in black silhouette at 20 m. This replaces the "capsule + noodle arms + key" test in doc 17 §2.1, which now applies only to the Rushling.

## 3. Skins

Each character has an **Original** look (the Rushling keeps its 12 free presets). A capsule skin recolours the whole body, on **any** character: Lava Dino, Glacier Knight, Starlight Shark.

Skins are the 12 shells the capsules already drop: Bolt (lightning), Bubblegum (bubbles), Tangerine and Lemon (fruit slices), SodaBlue (fizz), GrapeFizz (grapes), SourApple (candy stripes), Mint (waves), Starlight (stars), Lava (cracks), Glacier (ice facets), Aurora (ribbons).

| Rarity | Chance | Look |
|---|---|---|
| Common | 70% | full-body colours |
| Rare | 22% | + pattern |
| Epic | 7% | + metallic shine |
| Legendary | 1% | + moving shimmer, gold details, its own landing puff and podium effect |

7 characters × 48 skins = 336 earned looks from 7 models and 12 patterns. One particular Legendary is 1 in 1,200 capsules. Moving effects stay subtle during races so hazards and players stay readable.

### Tumble's skins (built 2027-01-01)

![Tumble's seven skins in the game](media/characters/drawn/tumble-skins.jpg)
![From every side and on the run](media/characters/drawn/tumble-skins-sheet.jpg)

Original, Lava, Glacier, Starlight, Bubblegum, SourApple and Aurora. Same body, same wink and smile; only the paint changes. The main colours are brighter than in the first sketches, so the dark ink line, eyes and smile always show.

- **How players get them (chosen by Claude, easy to change):** all seven come with Tumble. Who earns him picks a skin with the colour dots on "Choose your Rushling".
- **Paint:** `tools/blender/characters/skins.py` (colours + pattern) → `game.py -- <Characters folder> all` writes `DinoPaint<Skin>.png`. It stops if the mesh would change.
- **Names and order:** `CharacterCheck.Skins`. The order is on the wire: only add at the end.
- **Others see the skin:** hello item `char.tumble.lava`; the server still checks only that you own Tumble. In the match data the preset byte holds character + skin, so the protocol stays v7. Switch the game servers before the web build: an old server does not know the new items and shows a Rushling.
- **Try one:** `?char=dino-lava` on localhost, or the Editor menu **Fall Rush → Local test: play as Tumble**.
- **Checked on this Mac, 2027-01-01:** EditMode tests 530 passed, 0 failed, 1 skipped; release browser build 23.4 MB; all seven picked in the browser, the choice stays after a reload; a second player saw [Starlight in the lobby](proof/claim/other-player-sees-starlight.jpg) and [in the race](proof/claim/starlight-in-a-race.jpg). Not checked: phones, frame rate, an on-chain match with a skin.
- **Live since 2027-01-01 11:11 UTC** (web build `3b00ab722281`, game servers `fallrush-gameserver:skins`; indexer and keepers unchanged). All seven skins come with Tumble, and Tumble comes with the first match since 12:07 UTC (docs/22 §9). Newest undo: `bash scripts/fm-vps-deploy.sh rollback`, back to this release; `scripts/sk-vps-deploy.sh rollback` goes one further, to the You Claim release, build `6cf5d01ed662`, and only after that one. The server deletes unused Docker images every night, so the old image is also kept there as a file, which the undo loads by itself. Log: [deploy.log](proof/skins/deploy.log).
- **Not drawn yet:** Bolt, Tangerine, Lemon, SodaBlue, GrapeFizz, Mint, and the rarity looks.

## 4. Where players show it off

Most humans left in round 1 in the 2026-12-31 audit (77 of 81 entries, possibly including our own tests), so the first moments matter more than the podium.

1. **Character select** on the menu: the turntable shows the cast; then the skins, with those not owned shown locked.
2. **Lobby:** each capsule drops in the skin's colours and the character jumps out with its pose; the name tag carries a rarity chip.
3. **After the match, also when knocked out in round 1:** the capsule opens on the player's own character, with **Equip now**.
4. **Podium:** the champion's special pose.
5. **Web:** `/me`, the receipt and the share image draw the real character and skin.

## 5. How it is built

| Area | Change |
|---|---|
| Arms and feet | **Built (Dino).** The Rushling's arm and foot mesh in the character's colour, size and outline, so every pose works at once. |
| Movement | **Built (Dino).** Today's procedural poses drive the whole body; the tail and crest move in the shader. No bones in the game. Still to add: settings per character (bounce, sway, step size). |
| Faces | **Built (Dino).** Ten drawn eye expressions in the character's texture, mapped from the Rushling's 16 LED faces. |
| Skins | Colours by part (main, accent, light) plus patterns and finish in `Toon.shader`, from the object position, no textures. |
| Look | **Built (Dino).** `_Drawn` in `Toon.shader`: flat paint, one crisp shade, ink outline; the ink where parts meet is in the texture. |
| Models | **Built (Dino).** `game.py` writes one light mesh and one texture from the same shapes as the Blender model (about 90 KB together before compression). The Blender file keeps its bones for films and pictures. |
| Budget | Today's limit is 2,500 triangles (`LookTests`). Dino fits in 2,450, with one extra outline draw near the camera. Measure 12 mixed characters in WebGL against the current build before fixing the limit. |
| Look data | Add a **character byte** to `hello` and to the `match` slot row (protocol v7 → v8, match format v2 → v3). Skins use free preset ids 12–59; an unknown id falls back to the Original look. |
| Ownership | `ShellCheck` also reads `rarity` and returns the skin id. A client may only send the free ids itself; 12–59 come from the ownership check. |
| Wallet gap | `/me` lists only capsules held by the in-browser wallet, so one claimed to Phantom can't be equipped there. List both wallets. |
| Bots | Mixed characters in free looks, never capsule skins. |
| On-chain program | **No change**: capsules already store `shell` and `rarity`. Existing capsules get the new looks. |

## 6. Steps

1. **Dino, all the way.** 3D from the sketch (done) → Blender model (done) → light version running in the game locally (done). **Stop for the user's verdict:** does it feel like a special character?
2. **The other six, one at a time**, in the order of the style table: prototype, OK, Blender, game. Then all 12 skins and 4 rarities. **Gallery for the user's pick.**
3. **Data.** Character byte, skin ids, ownership and rarity check, bots, tests (unknown ids, faked capsule, wrong owner).
4. **Show it off.** Character select, lobby entrance, capsule opening with Equip now, podium.
5. **Web.** `/me`, receipt, share image; the cast on the landing page and guide.
6. **Release.** Game server, client and web together because the protocol changes; keep the previous build for rollback. Check the looks in the WebGL build, not only in the Editor.

If time is short, release with Rushling, Dino, Astronaut and Knight, and add the others as later drops.

**Done when:** a player picks a character, opens a capsule, equips the skin, and every other player sees the right character, shell and rarity in the live WebGL build, with the frame rate no worse than the build before.

## 7. Not in this plan

Abilities or stats, selling capsules or skins, trading, characters of a different size.
