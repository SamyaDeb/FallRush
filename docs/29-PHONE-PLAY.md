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

A computer never runs any of it. Phones start on Low graphics and at most 1.75 pixels per point; the player's own choice stays.

## Going live

**The game build goes first or together with the page.** The page lets phones press START; the old game build has no stick. Game servers, keepers and the program do not change.

## Checks

- `node tools/ui/lobby/check.mjs <out> phone`: five phone shapes, turning, full screen, no download before a tap.
- EditMode `TouchTests`.
- Needs real phones: speed, heat, memory (an 8 GB Mac held about 620 MB in a match), iPhone Safari and the browsers inside X and Telegram.
- `node tools/ui/lobby/touch.mjs <out> android|iphone`: a match played with real multi-finger touches; look at the pictures.

## Live

Since 2027-01-02 11:35 UTC (game build `7256b8c3904a`), together with the match endings and the player cards page. Undo of page and game together: `bash scripts/mb-vps-deploy.sh rollback` (back to the page and game of 11:02 UTC; it touches no keeper, indexer or game server). Played on the live site at phone size in Chrome; real phones still to be tried.
