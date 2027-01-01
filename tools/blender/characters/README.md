# Characters in Blender

`kit.py` = light meshes, flat two-tone paint, ink outline, bones, face shapes. `dino.py` = the Dino. `game.py` = the light game version of the same shapes. `live.py` = builds step by step inside the open app.

- Headless: `blender -b --factory-startup -P dino.py -- <file.blend> [pictures dir]`
- Game: `blender -b --factory-startup -P game.py -- ../../../client-unity/Assets/_Game/Resources/FallRush/Characters` (writes `Dino.bytes` + `DinoPaint.png`; numbers such as arm size and pivots are in `Characters.cs`)
- Skins: the same command with `all` (or one name, like `Lava`) at the end writes `DinoPaint<Skin>.png`. Colours and patterns are in `skins.py`; the mesh never changes. Arms and feet take their colour from `Characters.cs`.
- Live: `open -a Blender --args --python <abs path>/live.py -- <job folder>`, where the folder's `job.py` has a `run()` generator that calls `dino.build()`.

Editing the .blend by hand is fine, but running `dino.py` again makes a fresh file without those edits.
