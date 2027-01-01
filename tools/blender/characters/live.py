"""Builds a character step by step inside the open Blender app, so you can watch.
open -a Blender --args --python tools/blender/characters/live.py -- <job folder>
The app runs <job folder>/job.py whenever that file changes and logs to <job folder>/log.txt. It stops when Blender closes."""
import os, sys, time, traceback
import bpy
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
folder = sys.argv[sys.argv.index("--") + 1]; job, log = os.path.join(folder, "job.py"), os.path.join(folder, "log.txt")
S = {"t": 0, "gen": None, "pause": 0.7}
def say(*a):
    with open(log, "a") as f: f.write(" ".join(map(str, a)) + "\n")
def tidy_view():
    """Camera view, final colours, no overlays."""
    for w in bpy.context.window_manager.windows:
        for a in w.screen.areas:
            if a.type == "VIEW_3D": sp = a.spaces.active; sp.shading.type = "RENDERED"; sp.overlay.show_overlays = False; sp.show_gizmo = False; sp.region_3d.view_perspective = "CAMERA"
def tick():
    try:
        if S["gen"]:
            try: say("step", next(S["gen"])); return S["pause"]
            except StopIteration: S["gen"] = None; say("DONE")
        elif os.path.exists(job) and os.path.getmtime(job) != S["t"]:
            S["t"] = os.path.getmtime(job); g = {"S": S, "say": say, "tidy_view": tidy_view, "here": here, "folder": folder}; exec(compile(open(job).read(), job, "exec"), g); S["gen"] = g["run"]()
    except Exception: S["gen"] = None; say("ERROR", traceback.format_exc())
    return 0.4
V = bpy.context.preferences.view; splash = V.show_splash; V.show_splash = False  # keep the welcome window out of the way this once
bpy.app.timers.register(lambda: setattr(V, 'show_splash', splash), first_interval=6)
bpy.app.timers.register(tick, first_interval=1.0, persistent=True); say("live", bpy.app.version_string)
