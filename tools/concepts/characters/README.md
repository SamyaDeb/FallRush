# Character concepts

The 2026-12-31 look study for [docs/21](../../../docs/21-CHARACTERS-AND-SKINS.md): seven characters sculpted in code (`cast.js`), one toy material with the capsule-skin patterns (`skin.js`). Concept only, not used by the game.

- `SITE_MODULES=<checkout>/web/site/node_modules node build.mjs` → `out/fall-rush-characters.html` (turn it with the mouse, pick a character and a skin).
- `node shot.mjs <dir> cast skins dino one:Shark:Lava` → pictures (needs Chrome and the local playwright-core that `shot.mjs` points to).
