# 29 · Playing on a phone

**Asked by the user (2027-01-02):** play in a phone's browser like a full screen video: the page suggests turning the phone, then full screen, then a joystick and buttons. Based on the touch controls of the Android app (AppFallRush).

## What a player sees

1. **Turn your phone.** An upright phone shows a turning phone. Android and iPad also get **PLAY FULL SCREEN**: one tap fills the screen, and Android turns by itself. "Not now" closes it; during a match it stays until the phone is turned.
2. **The lobby on its side**, with START, rooms and practice. START fills the screen too. The game (21 MB) downloads only after the first tap on PLAY FULL SCREEN or START, never just for looking.
3. **The match.** Left half: a stick that appears under the thumb. Right half: drag to look. JUMP and DIVE bottom right, LEAVE and the settings at the top right, four emotes when the match allows them. A thumb that pushes forward before GO runs at GO. Out of the round, a drag anywhere turns the camera.

**iPhone:** Safari does not let a page fill the screen (only videos). The full screen button explains Share, Add to Home Screen: opened from there, the game has no browser bars. That copy starts as a new guest, so the page says to copy the key first.

## Where it is

| Part | File |
|---|---|
| Turning, full screen, Home Screen, screen stays on | `web/app/src/lib/phone.ts`, `phone.css`, `manifest.json` |
| Lobby on a phone (`l-wide`) | `web/app/src/pages/lobby.ts`, `lobby.css` |
| Stick, buttons, camera drag | `client-unity/Assets/_Game/Scripts/Client/Touch/` |
| Is it a phone? | `FallRushTouch.jslib` (`window.__frTouch`), `TouchDevice.On` |

A computer never runs any of it. Phones start on Low graphics; the player's own choice stays.

## Going live

**The game build goes first or together with the page.** The page lets phones press START; the old game build has no stick. Game servers, keepers and the program do not change.

## Checks

- `node tools/ui/lobby/check.mjs <out> phone`: five phone shapes, turning, full screen, no download before a tap.
- EditMode `TouchTests`.
- Needs real phones: speed, heat, memory (an 8 GB Mac held about 620 MB in a match), iPhone Safari and the browsers inside X and Telegram.
- `node tools/ui/lobby/touch.mjs <out> android|iphone`: a match played with real multi-finger touches; look at the pictures.

## Full screen, turning and the quick guide (2027-01-02, second round)

**Asked by the user:** no bars beside the game, the turning fixed, a clear picture that fits every phone from the first moment, and a quick guide.

| What | How |
|---|---|
| No bars beside the game | The page used to make the canvas narrower by the notch on both sides. Now the picture runs under the notch. The page tells the game how wide it is (`__frSafe`), and `TouchEdges.cs` moves only what hangs on the left and right sides. In the lobby the backgrounds run under it too. |
| The phone turns, the browser does not (rotation lock, browsers inside X and Telegram) | The page lays itself on its side (`web/app/src/lib/turn.ts`). The motion sensor says which way. An iPhone gives the sensor only after a question, which is not asked: there PLAY SIDEWAYS turns the page, with the top of the phone to the left. Unity gets every touch again with the turned place. |
| A clear picture | `judge()` in `phone.ts` looks at the chip, memory and screen before anything loads: up to 2.5, 2 or 1.5 pixels per point, 3D at 1, 0.9 or 0.8. `TouchQuality.cs` lowers the 3D by 0.1 (not under 0.6) while frames take over 27 ms, and goes back when that does not help (Low Power Mode). |
| Quick guide | The first START on a phone: run, jump, dive, look, with the thumbs, in the walkthrough's own 3D, while the game downloads. Skip at any time. "How to play" opens it again. |
| Joystick | Stays in its place at the bottom left (it no longer jumps under the thumb or drifts along). A thumb in that corner holds it; a drag anywhere else turns the camera. The look is that of a phone shooter: dark see-through circles, thin white lines, white figures on JUMP and DIVE, yellow while held, an arrow head outside the rim that points where you run. Our own drawings, in code: `StickArt.cs`, the same ones in the quick guide (`screens.ts` `pad`). |
| Opened from the Home Screen | An iPhone takes its status bar off the page's size there (59 points: a dark strip at the bottom, the right side cut short). `turn.ts` `page()` uses the phone's own size instead. `tools/ui/lobby/phonesizes.mjs` checks 14 kinds of phone page for bars and cut-off buttons. |
| Tilt to look | Turning the phone turns the camera, on top of the thumb drag. Off at first. The switch is at the end of the quick guide, in the lobby's settings and in the game's settings (there also the speed, ×0.5 to ×4). `web/app/src/lib/tilt.ts` reads the sensor; an iPhone asks the player for it once the switch is on. |
| Lobby screens on a phone | Nothing is cut off: long ones scroll, names on the leaderboard are whole. |

What stays: Safari on an iPhone keeps its own bars. Only Add to Home Screen takes them away.

Checks: `node tools/ui/lobby/phonefull.mjs <out> guide` and `... game` (a notch, rotation lock, both ways round, real touches), EditMode `TouchTests`. The page works with the old game build; only the HUD then sits under the notch, so **page and game go live together**.

## Live

Since 2027-01-02 11:35 UTC (game build `7256b8c3904a`), together with the match endings and the player cards page. Undo of page and game together: `bash scripts/mb-vps-deploy.sh rollback` (back to the page and game of 11:02 UTC; it touches no keeper, indexer or game server). Played on the live site at phone size in Chrome; real phones still to be tried.

Second round: since 2027-01-02 16:06 UTC (game build `5d3d51886991`). Undo of page and game together: `bash scripts/pf-vps-deploy.sh undo`. Checked on the live site at phone size in Chrome (waiting room, settings, tilt); a full match and real phones still to be tried. Known: in the waiting room a thin strip of the scene shows to the right of the player list on phones with a notch.

Third round (fixed joystick, new JUMP and DIVE, Home Screen app without a strip, waiting room card to the edge): live since 2027-01-02 17:41 UTC, game build `1db09d2c6b2b`, on top of live points `4e68d027e0d6`. Undo: `bash scripts/pf-vps-deploy.sh undo` goes back to `4e68d027e0d6`; older undo scripts would remove live points. Checked on the live site at phone size in Chrome (14 page shapes, practice arena); real phones and a full match still to be tried.
