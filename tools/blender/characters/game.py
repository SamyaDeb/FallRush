"""Dino for the game: one light mesh + one painted texture, from the same shapes and formulas as dino.py.
blender -b --factory-startup -P game.py -- <client-unity/Assets/_Game/Resources/FallRush/Characters> [skin, or all]
A skin (skins.py) only writes its own DinoPaint<Skin>.png: same mesh, same texture layout, other paint.
Writes Dino.bytes (mesh) and DinoPaint.png (paint + 10 eye expressions, Characters.cs knows the cells).
Second UV: x = 1 on the crest (it flops with the lid hinge); y = 5 eyes, 6 + 0..0.98 tail (how much it wags), 8 thin outline (teeth, tongue)."""
import math, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
import kit, dino
from kit import INK
from dino import GREEN, ORANGE, CREAM, PINK, TAIL
import skins
ARGS = sys.argv[sys.argv.index("--") + 1:]
if ARGS[1:] == ["all"]:   # one Blender run per skin, the Original first
    import subprocess; from concurrent.futures import ThreadPoolExecutor
    def run(s):
        r = subprocess.run([bpy.app.binary_path, "-b", "--factory-startup", "--python-exit-code", "1", "-P", os.path.abspath(__file__), "--", ARGS[0], s], capture_output=True, text=True); print(next((l for l in r.stdout.splitlines() if l.startswith("GAME")), s + " FAILED " + r.stdout[-900:] + r.stderr[-900:]), flush=True); return r.returncode
    bad = run("Original")   # first: the skins check their mesh against it
    with ThreadPoolExecutor(4) as ex: bad += sum(ex.map(run, skins.SKINS))
    if bad: sys.exit(1)
    sys.exit(0)
NAME = ARGS[1] if len(ARGS) > 1 else "Original"
SKIN = skins.SKINS.get(NAME) if NAME != "Original" else None
if NAME != "Original" and not SKIN: sys.exit("unknown skin " + NAME)
if SKIN: GREEN, ORANGE, CREAM = SKIN["main"], SKIN["accent"], SKIN["light"]; dino.GREEN, dino.ORANGE, dino.CREAM = GREEN, SKIN.get("stripes", ORANGE), CREAM; dino.blush = (dino.blush[0], SKIN.get("blush", dino.BLUSH))

# ------------------------------------------------------------------ the shader formulas, on numpy arrays
class A:
    def __init__(s, v): s.v = v
    def op(s, o, *a):
        b = [q.v if isinstance(q, A) else q for q in a]
        return A({"ADD": lambda: s.v + b[0], "SUBTRACT": lambda: s.v - b[0], "MULTIPLY": lambda: s.v * b[0], "DIVIDE": lambda: s.v / b[0], "ABSOLUTE": lambda: np.abs(s.v), "MINIMUM": lambda: np.minimum(s.v, b[0]), "MAXIMUM": lambda: np.maximum(s.v, b[0]), "SQRT": lambda: np.sqrt(np.maximum(s.v, 0))}[o]())
    __add__, __sub__, __mul__, __truediv__, __neg__ = kit.E.__add__, kit.E.__sub__, kit.E.__mul__, kit.E.__truediv__, kit.E.__neg__
    __rsub__, __radd__, __rmul__ = kit.E.__rsub__, kit.E.__add__, kit.E.__mul__
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
W, H, SS = 1024, 512, 3   # texture size, supersampling
TEX = np.tile(rgb(GREEN), (H, W, 1))
def bake(rect, pos, base, layers):
    """Paints rect (x, y, w, h in pixels, y up) with pos(u, v) → model positions; 3 px of bleed round it."""
    x, y, w, h = rect; b = 3; n = lambda k: (np.arange(-b * SS, (k + b) * SS) + 0.5) / (k * SS); U, V = np.meshgrid(n(w), n(h)); P = pos(np.clip(U, 0, 1), np.clip(V, 0, 1)); col = np.tile(rgb(base), (*U.shape, 1))
    for f, c in layers: d = f(*[A(P[..., i]) for i in range(3)]).v; col[d < 0] = rgb(c)
    col = col.reshape(h + 2 * b, SS, w + 2 * b, SS, 3).mean((1, 3)); y0, x0 = max(0, y - b), max(0, x - b); TEX[y0:y + h + b, x0:x + w + b] = col[y0 - y + b:y0 - y + b + min(H, y + h + b) - y0, x0 - x + b:x0 - x + b + min(W, x + w + b) - x0]

# ------------------------------------------------------------------ mesh
V, N, UV, FL, T = [], [], [], [], []   # position, normal, uv, (hinge, flag), triangles
SWATCH = {}; SW = [0]
def swatch(c, role):   # by role, so the layout is the same for every skin
    if role not in SWATCH: x = 584 + 24 * SW[0]; SW[0] += 1; TEX[480:500, x:x + 20] = rgb(c); SWATCH[role] = ((x + 10) / W, 490 / H)
    return SWATCH[role]
def rings_of(f, *a, **k):
    keep, kit.grid = kit.grid, lambda r, close_ends=True: r
    try: return np.array(f(*a, **k), float)
    finally: kit.grid = keep
def part(R, rect=None, base=GREEN, layers=(), flag=0.0, hinge=0.0, start=True, end=True, sway=None, role=None):
    """R: rings × segments × 3. Adds the seam and pole vertices it needs and bakes its paint."""
    nr, ns = R.shape[:2]; pole = lambda r: np.tile(r.mean(0), (ns, 1))[None]
    if start: R = np.concatenate([pole(R[0]), R])
    if end: R = np.concatenate([R, pole(R[-1])])
    nr = len(R); C = np.concatenate([R, R[:, :1]], 1); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=2).max(1))]; v = d / d[-1]
    q = [(i * (ns + 1) + j, (i + 1) * (ns + 1) + j, (i + 1) * (ns + 1) + j + 1, i * (ns + 1) + j + 1) for i in range(nr - 1) for j in range(ns)]; P = C.reshape(-1, 3); F = []
    for a, b, c, e in q:
        for t in ((a, b, c), (a, c, e)):
            if np.linalg.norm(np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]])) > 1e-9: F.append(t)
    F = np.array(F); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); mid = R.reshape(-1, 3).mean(0)
    if (fn * (P[F].mean(1) - mid)).sum() < 0: F = F[:, ::-1]; fn = -fn   # outwards
    key = {}; idx = [key.setdefault(tuple(np.round(p, 5)), len(key)) for p in P]; acc = np.zeros((len(key), 3))
    for t, k in zip(F, fn):
        for i in t: acc[idx[i]] += k
    nn = acc[idx]; nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12
    if rect:
        x, y, w, h = rect
        def pos(u, t): i = np.clip(np.searchsorted(v, t, "right") - 1, 0, nr - 2); f = ((t - v[i]) / (v[i + 1] - v[i]))[..., None]; s = u * ns; j = np.clip(s.astype(int), 0, ns - 1); g = (s - j)[..., None]; return (C[i, j] * (1 - g) + C[i, j + 1] * g) * (1 - f) + (C[i + 1, j] * (1 - g) + C[i + 1, j + 1] * g) * f
        bake(rect, pos, base, layers); uv = [((x + w * j / ns) / W, (y + h * v[i]) / H) for i in range(nr) for j in range(ns + 1)]
    else: uv = [swatch(base, role)] * len(P)
    o = len(V); used = sorted(set(F.ravel())); m = {k: o + i for i, k in enumerate(used)}
    for k in used: V.append(P[k]); N.append(nn[k]); UV.append(uv[k]); FL.append((hinge, flag + (sway(P[k]) if sway else 0)))
    T.extend(tuple(m[i] for i in t) for t in F); return len(F)

def lathe(seg, a, m, b):
    r = [(0.36 - 0.28 * math.cos(t), 0.28 * math.sin(t)) for t in [math.pi / 2 * (i + 1) / a for i in range(a)]] + [(0.36 + 0.36 * (i + 1) / m, 0.28) for i in range(m)] + [(0.72 + 0.28 * math.sin(t), 0.28 * math.cos(t)) for t in [math.pi / 2 * (i + 1) / b for i in range(b - 1)]]
    # start the seam at the back, where nobody sees it
    return np.array([[(q * math.sin(2 * math.pi * j / seg + math.pi), y, q * math.cos(2 * math.pi * j / seg + math.pi)) for j in range(seg)] for y, q in r])
LAY = dino.layers()
if SKIN: body = lathe(48, 8, 12, 10).reshape(-1, 3); LAY["body"] = skins.pattern(SKIN, body, A) + LAY["body"]; TAILP = skins.pattern(SKIN, np.array(rings_of(kit.tube, TAIL, 16, 2)).reshape(-1, 3), A, tail=True)
else: TAILP = []
COUNT = {}
COUNT["body"] = part(lathe(24, 4, 1, 5), (4, 4, 568, 300), GREEN, LAY["body"])
COUNT["snout"] = part(rings_of(kit.ball, (0, dino.M, 0.2), (0.245, 0.118, 0.235), 20, 7), (4, 314, 330, 190), GREEN, LAY["snout"])
for k, t in enumerate(dino.CREST): COUNT[f"horn{k}"] = part(rings_of(kit.tube, dino.horn_path(*t, 1), 7, 2, (1, 1, 0.8)), (344 + 46 * k, 314, 38, 60), ORANGE, [dino.near()], hinge=1.0, start=False)
for k, (a, b, r, tip) in enumerate(dino.BACK): COUNT[f"spike{k}"] = part(rings_of(kit.tube, [(*a, r), (*b, tip)], 6, 2, (0.66, 1, 1)), (344 + 46 * k, 384, 38, 60), ORANGE, [dino.near()], start=False)
pick = [0, 3, 6, 9, 12, 15, 18, 22]; L = np.r_[0, np.cumsum([math.dist(TAIL[i][:3], TAIL[i + 1][:3]) for i in range(len(TAIL) - 1)])]; L /= L[-1]
def wag(p): return 0.98 * float(L[min(range(len(TAIL)), key=lambda i: math.dist(p, TAIL[i][:3]))])   # 0 at the body … 1 at the tip
COUNT["tail"] = part(rings_of(kit.tube, [TAIL[i] for i in pick], 8, 2), (344, 452, 140, 52), GREEN, TAILP + [dino.near()], flag=6.0, start=False, sway=wag)
for k, (a, b, r, tip) in enumerate(dino.FINS): COUNT[f"fin{k}"] = part(rings_of(kit.tube, [(*a, r), (*b, tip)], 6, 1, (1, 1, 0.7)), None, ORANGE, flag=6.0, start=False, sway=lambda p, a=a: wag(a), role="fin")
for k, r in enumerate(np.split(rings_of(dino.teeth, 8, 3, joined=False), len(dino.TEETH))): COUNT[f"tooth{k}"] = part(r.reshape(-1, 8, 3)[[1, 3, 4, 5, 6, 7, 8]], None, "#FFFFFF", flag=8.0, start=False, role="tooth")
COUNT["tongue"] = part(rings_of(dino.tongue, 7, 2, 2)[1:], None, PINK, flag=8.0, start=False, role="tongue")

# ------------------------------------------------------------------ eyes: one strip round the head; the texture holds ten expressions (2 x 5 cells)
CW, CH, CX, CY, HW, HH = 168, 72, 584, 8, 0.24, 0.1   # cell size and corner in pixels; half width / height of the strip in metres along the head
def head(u, w):
    """Strip coordinates (metres) → a point on the head and its normal."""
    y = dino.EYE + w; dy = np.maximum(0, y - 0.72); q = np.sqrt(0.28 ** 2 - dy * dy); th = u / 0.265; n = np.stack([q * np.sin(th), dy, q * np.cos(th)], -1) / 0.28; return np.stack([q * np.sin(th), y, q * np.cos(th)], -1), n
def eye_paint(name):
    """(u, v) in metres on the strip → list of (mask, colour)."""
    e = lambda u, v, a, b, x=0.0, y=0.0: ((u - x) / a) ** 2 + ((v - y) / b) ** 2 < 1
    ring = lambda u, v: [(e(u, v, 0.086, 0.086), INK)]
    dot = lambda u, v, s, y=0.0: ring(u, v) + [(e(u, v, r, r, a - 0.007 * s, b + y), "#FFFFFF") for a, b, r in dino.SHINES]
    stroke = lambda u, d, w, l: np.hypot(np.maximum(np.abs(u) - l, 0), d) < w   # a line with round ends
    arc = lambda u, v: [(stroke(u, (v - 0.03 + 9 * np.minimum(np.abs(u), 0.066) ** 2) * 0.74, 0.0125, 0.066), INK)]
    lid = lambda u, v, s, y, k: dot(u, v, s, -0.016) + [((v > y - k * u * s) & (np.hypot(u, v) < 0.092), GREEN), (stroke(u, (v - y + k * u * s) * 0.95, 0.0105, 0.08), INK)]   # k > 0: the outer corner droops (sleepy, never angry)
    def both(f):
        def g(u, v): # u right and v up from the middle of each eye, measured on the round head: circles stay round
            P = (head(u, v)[0] - np.array([0, 0.72, 0])) / 0.28; out = []
            for s in (-1, 1): c, r, t = [np.array(q) for q in dino.eye_axes(s)]; a = np.arccos(np.clip(P @ c, -1, 1)); k = 0.28 * a / np.maximum(np.sin(a), 1e-6); out += [(m & (u * s > 0), q) for m, q in f(P @ r * k, P @ t * k, s)]
            return out
        return g
    if name == "Open": return both(dot)
    if name == "Blink": return both(lambda u, v, s: [(stroke(u, v + 0.02 - 3 * np.minimum(np.abs(u), 0.066) ** 2, 0.0115, 0.066), INK)])
    if name == "Happy": return both(lambda u, v, s: arc(u, v))
    if name == "Wide": return both(lambda u, v, s: [(e(u, v, 0.092, 0.094), INK), (e(u, v, 0.079, 0.081), "#FFFFFF"), (e(u, v, 0.03, 0.032), INK), (e(u, v, 0.011, 0.011, 0.01, 0.013), "#FFFFFF")])
    if name == "Dizzy":
        def f(u, v, s): a, q = np.arctan2(v, u) * s, np.hypot(u, v); return [(q < 0.088, "#FFFFFF"), ((q < 0.088) & (np.abs(((q / 0.03 - a / (2 * np.pi)) % 1) - 0.5) < 0.24), INK), (np.abs(q - 0.084) < 0.008, INK)]
        return both(f)
    if name == "Sleepy": return both(lambda u, v, s: lid(u, v, s, 0.022, 0.34))
    if name == "Sad": return both(lambda u, v, s: dot(u, v, s, 0.004) + [((v > 0.052 - 0.4 * u * s) & (np.hypot(u, v) < 0.092), GREEN), (stroke(u, (v - 0.052 + 0.4 * u * s) * 0.93, 0.0095, 0.066), INK), (e(u, v, 0.017, 0.024, 0.062 * s, -0.062), "#7CD3FF")])
    if name == "Wink": return both(lambda u, v, s: arc(u, v) if s < 0 else dot(u, v, s))
    if name == "Love": return both(lambda u, v, s: [((np.abs(u) / 0.078) ** 2 + ((v + 0.004) / 0.078 - 0.62 * np.sqrt(np.abs(u) / 0.078)) ** 2 < 1, "#FF4F86"), (e(u, v, 0.014, 0.018, -0.032, 0.034), "#FFFFFF")])
    if name == "Cool":   # sunglasses
        def f(u, v, s): t = np.clip((0.055 - v) / 0.115, 0, 1); lens = (v < 0.055) & (np.abs(u - 0.004 * s) < 0.088 * np.sqrt(np.maximum(0, 1 - t ** 2.6))); k = u + v * 0.55; return [(lens, INK), (lens & (np.abs(k + 0.022) < 0.0115) & (v < 0.04), "#FFFFFF"), (lens & (np.abs(k - 0.006) < 0.005) & (v < 0.04), "#FFFFFF")]
        return lambda u, v: [((v < 0.057) & (v > 0.03), INK)] + both(f)(u, v)
FACES = ["Open", "Blink", "Happy", "Wide", "Dizzy", "Cool", "Sleepy", "Wink", "Love", "Sad"]
for i, n in enumerate(FACES):
    bake((CX + (CW + 4) * (i % 2), CY + (CH + 4) * (i // 2), CW, CH), lambda U, V: head(U * 2 * HW - HW, V * 2 * HH - HH)[0], GREEN, LAY["body"])
    x0, y0 = CX + (CW + 4) * (i % 2), CY + (CH + 4) * (i // 2); u, v = np.meshgrid((np.arange(CW * 4) + 0.5) / (CW * 4) * 2 * HW - HW, (np.arange(CH * 4) + 0.5) / (CH * 4) * 2 * HH - HH)
    col = np.tile(rgb(GREEN), (*u.shape, 1)); P = head(u, v)[0]
    for f, k in LAY["body"]: col[f(*[A(P[..., a]) for a in range(3)]).v < 0] = rgb(k)
    for m, k in eye_paint(n)(u, v): col[m] = rgb(k)
    TEX[y0:y0 + CH, x0:x0 + CW] = col.reshape(CH, 4, CW, 4, 3).mean((1, 3))
GX, GY = 10, 4; m0 = len(T); o = len(V)
for j in range(GY + 1):
    for i in range(GX + 1): p, n = head(-HW + 2 * HW * i / GX, -HH + 2 * HH * j / GY); V.append(p + n * 0.006); N.append(n); FL.append((0.0, 5.0)); UV.append(((CX + CW * i / GX) / W, (CY + CH * j / GY) / H))
T += [t for j in range(GY) for i in range(GX) for a in [o + j * (GX + 1) + i] for t in ((a, a + 1, a + GX + 2), (a, a + GX + 2, a + GX + 1))]
COUNT["eyes"] = len(T) - m0

out = ARGS; os.makedirs(out[0], exist_ok=True)
V, N, UV, FL = [np.array(q, np.float32) for q in (V, N, UV, FL)]; T = np.array(T, np.uint16)
fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); assert ((fn * N[T].mean(1)).sum(1) > 0).mean() > 0.97, "faces point outwards"
# model space is right-handed, Unity left-handed: mirror x (he looks the same) and turn the triangles round again
M = np.array([-1, 1, 1], np.float32); V *= M; N *= M; T = T[:, ::-1]
mesh = struct.pack("<4sHH", b"FRC1", len(V), len(T)) + b"".join(a.astype("<f4").tobytes() for a in (V, N, UV, FL)) + T.astype("<u2").tobytes()
if SKIN: assert open(os.path.join(out[0], "Dino.bytes"), "rb").read() == mesh, "a skin may only change the paint"
else: open(os.path.join(out[0], "Dino.bytes"), "wb").write(mesh)
def png(path, img):
    import zlib; h, w = img.shape[:2]; raw = np.zeros((h, w * 3 + 1), np.uint8); raw[:, 1:] = np.clip(np.round(img[::-1]), 0, 255).astype(np.uint8).reshape(h, -1); ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw.tobytes(), 9)) + ch(b"IEND", b""))
PNG = "DinoPaint%s.png" % (NAME if SKIN else "")
png(os.path.join(out[0], PNG), TEX); print("GAME", NAME, len(T), "triangles,", len(V), "vertices", "" if SKIN else COUNT, {f: os.path.getsize(os.path.join(out[0], f)) for f in ("Dino.bytes", PNG)})
