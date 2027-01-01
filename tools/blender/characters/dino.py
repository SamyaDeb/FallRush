"""The drawn Dino in Blender. In the open app: live.py runs build() step by step. Headless: blender -b --factory-startup -P dino.py -- <file.blend> [pictures dir]"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import kit
from kit import *

GREEN, ORANGE, CREAM, PINK, BLUSH = "#5CC95A", "#FF8A3D", "#E9FFC9", "#FF6F91", "#FF9FA8"
bez = lambda a, b, c, r0, r1, n: [(*[(1 - t) ** 2 * a[k] + 2 * (1 - t) * t * b[k] + t * t * c[k] for k in range(3)], r0 + (r1 - r0) * t) for t in [i / n for i in range(n + 1)]]
TAIL = bez((0.04, 0.2, -0.17), (0.34, 0.1, -0.3), (0.49, 0.29, -0.23), 0.15, 0.075, 14) + bez((0.49, 0.29, -0.23), (0.55, 0.38, -0.2), (0.545, 0.55, -0.16), 0.075, 0.012, 9)[1:]
ARM = lambda s: bez((s * 0.255, 0.53, 0.01), (s * 0.45, 0.45, 0.02), (s * 0.39, 0.245, 0.09), 0.043, 0.047, 14)
capsule = lambda x, y, z: elen(x, y - emin(emax(y, 0.36), 0.72), z) - 0.28   # the body's surface, as a formula
near = lambda w=0.024: (lambda x, y, z: capsule(x, y, z) - w, INK)           # ink where a part grows out of the body

M = 0.61              # height of the snout's centre
EYE, EX = 0.848, 0.118 # height of the eyes, and half the distance between them round the head
# the goofy face: a smile line across the snout, smooth round teeth hanging from it, a tongue peeking out
lip = lambda x: M - 0.03 - 0.15 * x + 1.9 * x * x   # crooked: higher on the winking side
def on_snout(a, y, r=0.0): # a point on the snout at angle a (0 = front) and height y
    q = math.sqrt(max(0.0, 1 - ((y - M) / 0.118) ** 2)); return ((0.245 * q + r) * math.sin(a), y, 0.2 + (0.235 * q + r) * math.cos(a))
TEETH = [(-0.158, 0.036, 0.04), (0.158, 0.036, 0.04)]  # angle, half width, drop: two round buck teeth, nothing that looks like a fang
def teeth(seg=16, caps=4, joined=True):
    out = []
    for a, r, drop in TEETH:
        x = 0.24 * math.sin(a); y = lip(x); p, q = on_snout(a, y, -0.012), on_snout(a, y, -0.006); out.append(tube([(p[0], y + 0.004, p[2], r), (q[0], y - drop * 0.55, q[2], r), (q[0], y - drop, q[2], r * 0.93)], seg, caps, (1, 1, 1)))
    return join(*out) if joined else [r for t in out for r in t]
def tongue(seg=16, caps=4, n=5): return tube([(0.1 + 0.012 * t, M - 0.078 - 0.07 * t * t, 0.366 + 0.072 * math.sin(t * 1.9), 0.033) for t in [i / n for i in range(n + 1)]], seg, caps, (1, 0.62, 1))
LIP = lambda x: x * x * 1.9 - x * 0.15 + (M - 0.03)
smile = (lambda x, y, z: emax(eabs(y - LIP(x)) - 0.0085, eabs(x) - 0.186, 0.04 - z), INK)
gape = lambda e: lambda x, y, z: emax(y - LIP(x), LIP(x) - 0.078 + x * x * 2.5 - e - y, 0.04 - z)   # the open, laughing mouth under the smile line
maw = [(gape(0.0), INK), (gape(-0.011), '#8E2450')]
dimple = (lambda x, y, z: emax(emin(elen(x + 0.19, (y - (M + 0.066)) * 0.55), elen(x - 0.19, (y - (M + 0.01)) * 0.55)) - 0.0125, 0.04 - z), INK)
nostril = (lambda x, y, z: emax(elen(eabs(x) - 0.06, y - (M + 0.054)) - 0.019, 0.2 - z), INK)
blush = (lambda x, y, z: emax(emin(elen((x + 0.15) / 0.034, (y - (M + 0.088)) / 0.018), elen((x - 0.17) / 0.034, (y - (M + 0.05)) / 0.022)) - 1.0, 0.1 - z), BLUSH)

def eye_axes(s): # the middle of an eye seen from the centre of the round head (0, 0.72, 0), and its right and up directions
    y = (EYE - 0.72) / 0.28; q = math.sqrt(1 - y * y); t = s * EX / 0.265; a, b = math.sin(t), math.cos(t); return (q * a, y, q * b), (b, 0.0, -a), (-y * a, q, -y * b)
def on_head(s, u, v, h=0.0): # a point u right and v up from the middle of an eye, h off the head: circles stay round
    c, r, t = eye_axes(s); d = math.hypot(u, v); a = d / 0.28; k = math.sin(a) / d if d > 1e-9 else 0.0; return tuple(o + (0.28 + h) * (math.cos(a) * c[i] + k * (u * r[i] + v * t[i])) for i, o in enumerate((0.0, 0.72, 0.0)))
def spot(u, v, r): # a round spot painted at the same place on both eyes
    ps = [on_head(s, u - s * 0.007, v, 0.016) for s in (-1, 1)]; return lambda x, y, z: emin(*[elen(x - p[0], y - p[1], z - p[2]) - r for p in ps])
SHINES = ((0.02, 0.026, 0.031), (-0.026, -0.032, 0.014))   # two white lights in a round dark eye keep it friendly
shine = (lambda x, y, z: emin(*[spot(*q)(x, y, z) for q in SHINES]), "#FFFFFF")

def layers():
    """What is painted on each part, in order."""
    belly = lambda x, y, z: emax(elen(x / 0.17, (y - 0.3) / 0.18) - 1.0, -z)
    stripes = lambda x, y, z: emax(emin(*[elen(emax(eabs(x) - w, 0.0), y - Y) - 0.0105 for Y, w in ((0.36, 0.14), (0.27, 0.16), (0.18, 0.12))]), -z)
    mouth = lambda x, y, z: emax(elen(x / 0.268, (y - M) / 0.141, (z - 0.2) / 0.258) - 1.0, -z)
    return {"body": [(belly, CREAM), (stripes, ORANGE), (mouth, INK)], "snout": [blush, nostril, *maw, smile, dimple]}
CREST = [(-0.18, 0.825, -0.345, 0.92, 0.106), (-0.11, 0.89, -0.226, 1.09, 0.118), (0, 0.92, 0, 1.19, 0.122), (0.11, 0.89, 0.226, 1.09, 0.118), (0.18, 0.825, 0.345, 0.92, 0.106)]
def horn_path(a, b, e, f, r, n=5): return [(a + (e - a) * t, b + (f - b) * t, -0.05 - 0.065 * t, r + (0.04 - r) * t) for t in [i / n for i in range(n + 1)]]
BACK = [((0, 0.76, -0.23), (0, 0.84, -0.4), 0.1, 0.05), ((0, 0.55, -0.24), (0, 0.6, -0.41), 0.095, 0.05), ((0, 0.36, -0.24), (0, 0.39, -0.385), 0.084, 0.046)]
FINS = [((0.55, 0.385, -0.21), (0.635, 0.44, -0.22), 0.046, 0.032), ((0.49, 0.232, -0.245), (0.605, 0.225, -0.26), 0.06, 0.036), ((0.37, 0.125, -0.285), (0.465, 0.072, -0.35), 0.054, 0.034)]

def scene():
    s = bpy.context.scene; s.name = "Dino"
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for blk in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.actions, bpy.data.cameras, bpy.data.lights):
        for d in list(blk): blk.remove(d)
    for c in list(bpy.data.collections): bpy.data.collections.remove(c)
    kit.COLL = bpy.data.collections.new("Dino"); s.collection.children.link(kit.COLL)
    s.view_settings.view_transform = "Standard"; s.view_settings.look = "None"; s.render.fps = 30; s.frame_start, s.frame_end = 1, 96
    e = [i.identifier for i in s.render.bl_rna.properties["engine"].enum_items]; s.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in e or "BLENDER_EEVEE_NEXT" not in e else "BLENDER_EEVEE_NEXT"
    w = bpy.data.worlds.get("World") or bpy.data.worlds.new("World"); s.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = lin("#DDEEFA"); bg.inputs[1].default_value = 1
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera")); s.collection.objects.link(cam); s.camera = cam; look(0, 0)
    s.render.resolution_x, s.render.resolution_y = 1100, 1100
    n = 48; g = ([(0.36 * math.cos(2 * math.pi * i / n) + 0.03, -0.024, -0.3 * math.sin(2 * math.pi * i / n)) for i in range(n)], [tuple(range(n))]); f = add("Ground shadow", g, paint("Ground shadow", "#B9D3E6", unlit=True), 0); f["rest"] = 0
def look(yaw, up=12, d=5.0, at=(0.04, 0.585, 0), lens=100):
    c = bpy.context.scene.camera; a, b = math.radians(yaw), math.radians(up); t = B(at); c.location = t + Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))) * d; c.rotation_euler = (t - c.location).to_track_quat("-Z", "Y").to_euler(); c.data.lens = lens

def build():
    """A generator: each step adds one part, so the open app shows Dino growing."""
    scene(); yield "scene"
    P = {}
    rings = [(0.36 - 0.28 * math.cos(a), 0.28 * math.sin(a)) for a in [math.pi / 2 * (i + 0.4) / 9 for i in range(9)]] + [(0.36 + 0.36 * i / 8, 0.28) for i in range(9)] + [(0.72 + 0.28 * math.sin(a), 0.28 * math.cos(a)) for a in [math.pi / 2 * (i + 0.6) / 9 for i in range(9)]]
    torso = grid([[(r * math.cos(t), y, -r * math.sin(t)) for t in [2 * math.pi * j / 40 for j in range(40)]] for y, r in rings])
    P["body"] = add("body", torso, paint("Body", GREEN, layers()["body"])); yield "body"
    P["feet"] = add("feet", join(*[ball((s * 0.165, 0.076, 0.035), (0.0745,) * 3, 24, 14, (0.0135, 0.0015, 0.0505)) for s in (-1, 1)]), paint("Feet", GREEN, [near()])); yield "feet"
    P["arms"] = add("arms", join(tube(ARM(1), 14), tube(ARM(-1), 14)), paint("Arms", GREEN, [near()])); yield "arms"
    P["tail"] = add("tail", tube(TAIL, 20), paint("Tail", GREEN, [near()])); yield "tail"
    P["tail fins"] = add("tail fins", join(*[horn(a, b, r, t, (1, 1, 0.7)) for a, b, r, t in FINS]), paint("Tail fins", ORANGE)); yield "tail fins"
    for i in range(5): # the crest grows horn by horn
        if "crest" in P: bpy.data.objects.remove(P["crest"])
        P["crest"] = add("crest", join(*[tube(horn_path(*h), 20, 3, (1, 1, 0.8)) for h in CREST[:i + 1]]), bpy.data.materials.get("Orange") or paint("Orange", ORANGE, [near()])); P["crest"].name = "crest"; yield "crest"
    P["back"] = add("back spikes", join(*[horn(a, b, r, t, (0.66, 1, 1)) for a, b, r, t in BACK]), bpy.data.materials["Orange"]); yield "back spikes"
    P["snout"] = add("snout", ball((0, M, 0.2), (0.245, 0.118, 0.235), 40, 20), paint("Snout", GREEN, layers()["snout"])); yield "snout"
    P["teeth"] = add("teeth", teeth(), paint("Teeth", "#FFFFFF", unlit=True), 0.011); yield "teeth"
    P["tongue"] = add("tongue", tongue(), paint("Tongue", PINK, unlit=True), 0.011); yield "tongue"
    def eye(warp=lambda u, v: (u, v), size=0.086, lift=0.0): # a round disc wrapped on the head; warp(u, v) makes the face shapes
        out = []
        for s in (-1, 1):
            R = []
            for q, h in ((1.0, -0.012), (1.0, 0.004), (0.93, 0.009), (0.7, 0.011), (0.35, 0.012), (0.08, 0.012)):
                ring = []
                for a in [2 * math.pi * j / 28 for j in range(28)]: u, v = warp(math.cos(a) * size * q, math.sin(a) * size * q); ring.append(on_head(s, u, v, h + lift))
                R.append(ring)
            out.append(grid(R))
        return join(*out)
    e = P["eyes"] = add("eyes", eye(), paint("Eyes", INK, unlit=True), 0); g = P["glints"] = add("eye shine", eye(size=0.073, lift=0.004), paint("Eye shine", INK, [shine], unlit=True), 0); yield "eyes"
    def stroke(k, y, w=0.0145, r=0.086): # a closed eye: one even line, bent by k
        def f(u, v):
            m = math.sqrt(max(1e-9, r * r - u * u)); h = max(-1, min(1, v / m)) * w * (1 - (abs(u) / r) ** 5 * 0.55); d = 2 * k * u * 0.92; q = math.hypot(1, d); return u * 0.92 - h * d / q, y + k * (u * 0.92) ** 2 + h / q
        return f
    e.shape_key_add(name="Basis")
    for n_, w in (("Blink", stroke(3.0, -0.02)), ("Happy", stroke(-7.0, 0.03)), ("Scared", lambda u, v: (u * 1.16, v * 1.22 + 0.008))):
        k = e.shape_key_add(name=n_, from_mix=False)
        for d, v in zip(k.data, eye(w)[0]): d.co = B(v)
    k = e.shape_key_add(name="Wink", from_mix=False)
    for d, v, o in zip(k.data, eye(stroke(-7.0, 0.026, 0.0165))[0], eye()[0]): d.co = B(v if v[0] < 0 else o)
    g.shape_key_add(name="Basis"); k = g.shape_key_add(name="Hide", from_mix=False)
    for d, v in zip(k.data, eye(lambda u, v: (u * 0.05, v * 0.05 - 0.01), 0.073, -0.06)[0]): d.co = B(v)
    k = g.shape_key_add(name="Wink", from_mix=False)
    for d, v, o in zip(k.data, eye(lambda u, v: (u * 0.05, v * 0.05 - 0.01), 0.073, -0.06)[0], eye(size=0.073, lift=0.004)[0]): d.co = B(v if v[0] < 0 else o)
    for o in (e, g):
        for k in o.data.shape_keys.key_blocks[1:]: k.value = 0.0   # new keys start switched on
    yield "face shapes"
    # ---------------------------------------------------------------- bones
    t = [TAIL[i][:3] for i in (0, 6, 12, 18, len(TAIL) - 1)]; arm = {s: [ARM(s)[i][:3] for i in (0, 7, 14)] for s in (1, -1)}
    bones = [("root", (0, 0, 0), (0, 0, 0.15), None), ("body", (0, 0.1, 0), (0, 0.55, 0), "root"), ("head", (0, 0.55, 0), (0, 1.0, 0), "body")]
    for s, S in ((1, "L"), (-1, "R")): bones += [(f"arm.{S}", arm[s][0], arm[s][1], "body"), (f"hand.{S}", arm[s][1], arm[s][2], f"arm.{S}"), (f"foot.{S}", (s * 0.165, 0.14, 0), (s * 0.165, 0.03, 0.12), "root")]
    bones += [(f"tail.{i + 1}", t[i], t[i + 1], f"tail.{i}" if i else "body") for i in range(4)]
    rig = armature("Dino rig", bones); yield "bones"
    st = lambda a, b, v: (lambda q: q * q * (3 - 2 * q))(max(0, min(1, (v - a) / (b - a)))); side = lambda x: "L" if x > 0 else "R"
    trunk = lambda x, y, z: {"head": st(0.4, 0.68, y), "body": 1 - st(0.4, 0.68, y)}
    def on_arm(x, y, z): L = ARM(1); k = min(range(15), key=lambda i: (abs(x) - L[i][0]) ** 2 + (y - L[i][1]) ** 2 + (z - L[i][2]) ** 2) / 14; w = st(0.3, 0.7, k); return {f"arm.{side(x)}": 1 - w, f"hand.{side(x)}": w}
    def on_tail(x, y, z):
        k = min(range(len(TAIL)), key=lambda i: (x - TAIL[i][0]) ** 2 + (y - TAIL[i][1]) ** 2 + (z - TAIL[i][2]) ** 2) / 6 - 0.5; i = max(0, min(3, math.floor(k))); f = max(0, min(1, k - i)) if k > 0 else 0; j = min(3, i + 1); return {f"tail.{i + 1}": 1.0} if i == j else {f"tail.{i + 1}": 1 - f, f"tail.{j + 1}": f}
    head = lambda *p: {"head": 1.0}; back = lambda x, y, z: trunk(0, 0.8 if y > 0.67 else 0.56 if y > 0.46 else 0.3, 0)
    for n_, w in (("body", trunk), ("feet", lambda x, y, z: {f"foot.{side(x)}": 1.0}), ("arms", on_arm), ("tail", on_tail), ("tail fins", on_tail), ("crest", head), ("back", back), ("snout", head), ("teeth", head), ("tongue", head), ("eyes", head), ("glints", head)): bind(P[n_], rig, w)
    yield "skin to bones"
    # ---------------------------------------------------------------- a friendly wave, 96 frames, loops
    F, U, X = (0, 0, 1), (0, 1, 0), (1, 0, 0)  # front, up, side axes
    for f, q in ((1, 0), (12, 1), (24, 0), (36, 1), (48, 0), (60, 1), (72, 0), (84, 1), (96, 0)): turn(rig, "body", f, [(F, 2 - 4 * ((f // 24) % 2))] if 1 < f < 96 else [], (1 + 0.025 * q, 1 - 0.035 * q, 1 + 0.025 * q))
    for f, r in ((1, 0), (16, -7), (72, -7), (96, 0)): turn(rig, "head", f, [(F, r)])
    for f, r in ((1, 0), (8, 12), (20, -62), (74, -62), (90, 6), (96, 0)): turn(rig, "arm.R", f, [(F, r)])
    for f, r in ((1, 0), (20, -105), (28, -78), (36, -132), (44, -78), (52, -132), (60, -78), (68, -105), (88, 0), (96, 0)): turn(rig, "hand.R", f, [(F, r)])
    for f, r in ((1, 0), (24, 9), (48, 0), (72, 9), (96, 0)): turn(rig, "arm.L", f, [(F, r)])
    for i in range(4):
        for f, r in ((1, 0), (24, 11), (48, 0), (72, 11), (96, 0)): turn(rig, f"tail.{i + 1}", f if f in (1, 96) else f + i * 3, [(U, r)])
    def face(o, name, L):
        k = o.data.shape_keys.key_blocks[name]
        for f, v in L: k.value = v; k.keyframe_insert("value", frame=f)
    face(e, "Blink", ((1, 0), (6, 0), (9, 1), (12, 0), (82, 0), (85, 1), (88, 0))); face(e, "Wink", ((18, 0), (22, 1), (70, 1), (74, 0))); face(g, "Wink", ((18, 0), (21, 1), (71, 1), (74, 0)))
    face(g, "Hide", ((1, 0), (6, 0), (8, 1), (10, 1), (12, 0), (82, 0), (84, 1), (86, 1), (88, 0)))
    bpy.context.scene.frame_set(1); yield "wave"

def pictures(out):
    s = bpy.context.scene; os.makedirs(out, exist_ok=True)
    for n, f, y, up in (("front", 1, 0, 3), ("hero", 1, 28, 12), ("side", 1, 90, 8), ("back", 1, 207, 10), ("wave1", 28, 12, 8), ("wave2", 36, 12, 8), ("blink", 9, 0, 3)): s.frame_set(f); look(y, up); s.render.filepath = os.path.join(out, n + ".png"); bpy.ops.render.render(write_still=True)
    s.frame_set(1); look(20, 9)
if __name__ == "__main__" and "--" in sys.argv:
    a = sys.argv[sys.argv.index("--") + 1:]
    for n in build(): print("·", n)
    t = tris(); print("TRIS", sum(t.values()), t)
    if len(a) > 1: pictures(a[1])
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a[0]))
