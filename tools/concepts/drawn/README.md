# Drawn characters in 3D

The style the user picked (docs/21): the flat sketch with a thick ink line, rebuilt as 3D. `ink.js` = two-tone flat colour + ink outline; `dino.js` = the Dino, on the sketch's own coordinates. Not used by the game yet.

- `SITE_MODULES=<checkout>/web/site/node_modules node build.mjs` → `out/dino.html` (viewer)
- `node shot.mjs <dir> front hero turn` → pictures
- `node glb.mjs <file.glb> [quality]` → model file for Blender (no ink line: that is drawn by the shader)
