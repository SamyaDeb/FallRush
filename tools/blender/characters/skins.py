"""Tumble's skins (docs/21 §3): colours and a flat pattern painted round the body and the tail; the snout stays plain so his face
always reads. Mid-bright main colours, never near-black: the ink line, the eyes and the smile must show. Used by game.py."""
import math
import numpy as np

SKINS = {
    "Lava":      dict(main="#C2313F", accent="#FF9A2E", light="#FFC777", blush="#FF8A6B", kind="cracks",   paint=("#FF8A2E", "#FFD95A")),
    "Glacier":   dict(main="#6CC4F2", accent="#F4FCFF", light="#EAFAFF", stripes="#8FD3F5", kind="ice",    paint=("#A9E0FA", "#D9F4FF", "#FFFFFF")),
    "Starlight": dict(main="#5B4BD0", accent="#FFDF70", light="#B9ABFF", blush="#FF8FD0", kind="stars",    paint=("#FFE58A", "#A99BFF")),
    "Bubblegum": dict(main="#FF8CCB", accent="#FFFFFF", light="#FFE3F3", stripes="#FF9BD2", blush="#FF5FA8", kind="bubbles", paint=("#FFC4E4", "#FFFFFF")),
    "SourApple": dict(main="#7ED348", accent="#FFE14D", light="#EEFFC9", blush="#FFA08A", kind="candy",    paint=("#FFE14D",)),
    "Aurora":    dict(main="#3A6BC9", accent="#5BF0B5", light="#C7B2FF", blush="#FF9BC8", kind="ribbons",  paint=("#5BF0B5", "#B79CFF")),
}

def scatter(P, gap, seed, keep=lambda p: True):
    """Points spread over a surface (sample points P), at least gap apart."""
    out = []
    for p in P[np.random.default_rng(seed).permutation(len(P))]:
        if keep(p) and all(np.linalg.norm(p - q) >= gap for q in out): out.append(p)
    return np.array(out)

def pattern(skin, P, A, tail=False):
    """layers for bake(): (formula(x, y, z) → A, colour); the colour shows where the value is < 0."""
    kind, c = skin["kind"], skin["paint"]
    f = lambda g: lambda x, y, z: A(g(np.stack([x.v, y.v, z.v], -1)))
    turn = lambda p: np.arctan2(p[..., 0], p[..., 2])           # round the body, 0 = front
    if kind in ("cracks", "ice"):   # cells round scattered points
        S = scatter(P, 0.1 if tail else 0.17, 7 if kind == "cracks" else 3); memo = {}
        def cells(p):
            k = (p.shape, float(p[0, 0, 0]), float(p[-1, -1, 1]), float(p.sum()))
            if k not in memo:
                one = np.full(p.shape[:-1], 9.0); two = one.copy(); who = np.zeros(one.shape, int)
                for i, s in enumerate(S): d = np.linalg.norm(p - s, axis=-1); near = d < one; two = np.where(near, one, np.minimum(two, d)); one = np.where(near, d, one); who = np.where(near, i, who)
                memo[k] = (two - one, who)
            return memo[k]
        if kind == "cracks": return [(f(lambda p: cells(p)[0] - 0.03), c[0]), (f(lambda p: cells(p)[0] - 0.011), c[1])]
        return [(f(lambda p: np.where(cells(p)[1] % 3 == 0, -1.0, 1.0)), c[0]), (f(lambda p: np.where(cells(p)[1] % 5 == 1, -1.0, 1.0)), c[1]), (f(lambda p: cells(p)[0] - 0.011), c[2])]
    if kind in ("stars", "bubbles"):
        S = scatter(P, 0.1 if tail else 0.155, 5 if kind == "stars" else 2); mid = np.array([0.3, 0.2, -0.25]) if tail else None
        def spots(p, pick, shape):
            best = np.full(p.shape[:-1], 1.0)
            for i, s in enumerate(S):
                if not pick(i): continue
                n = s - (mid if tail else np.array([0, np.clip(s[1], 0.36, 0.72), 0])); n = n / np.linalg.norm(n); r = np.cross([0, 1, 0], n); r = r / (np.linalg.norm(r) + 1e-9); t = np.cross(n, r); d = p - s
                best = np.minimum(best, np.where(np.linalg.norm(d, axis=-1) < 0.13, shape(d @ r, d @ t, i), 1.0))
            return best
        if kind == "stars":
            star = lambda R: lambda u, v, i: (np.sqrt(np.abs(u) + 1e-6) + np.sqrt(np.abs(v) + 1e-6)) ** 2 - R * (0.8 + 0.1 * (i % 5)) * (0.75 if tail else 1)
            return [(f(lambda p: spots(p, lambda i: i % 3 == 2, lambda u, v, i: np.hypot(u, v) - 0.016)), c[1]), (f(lambda p: spots(p, lambda i: i % 3 != 2, star(0.088))), c[0])]
        R = lambda i: (0.062, 0.03, 0.046, 0.022)[i % 4] * (0.7 if tail else 1)
        return [(f(lambda p: spots(p, lambda i: True, lambda u, v, i: np.hypot(u, v) - R(i))), c[0]), (f(lambda p: spots(p, lambda i: R(i) > 0.025, lambda u, v, i: np.hypot(u + R(i) * 0.35, v - R(i) * 0.38) - R(i) * 0.26)), c[1])]
    if kind == "candy":   # a candy-cane twist
        if tail: return [(f(lambda p: np.abs((p[..., 0] * 5.2 + p[..., 1] * 3.2) % 1 - 0.5) - 0.17), c[0])]
        return [(f(lambda p: np.abs((turn(p) * 3 / (2 * math.pi) + p[..., 1] / 0.42) % 1 - 0.5) - 0.17), c[0])]
    if kind == "ribbons":   # northern lights: waves that close round the body
        if tail: return [(f(lambda p: np.abs((p[..., 0] * 3.4 + p[..., 1] * 2.6) % 1 - 0.3) - 0.14), c[0]), (f(lambda p: np.abs((p[..., 0] * 3.4 + p[..., 1] * 2.6) % 1 - 0.68) - 0.1), c[1])]
        w = lambda y0, h, a, k, o: f(lambda p: np.abs(p[..., 1] - y0 - a * np.sin(k * turn(p) + o)) - h * (0.75 + 0.35 * np.sin(2 * turn(p) + o)))
        return [(w(0.46, 0.05, 0.045, 3, 0.4), c[0]), (w(0.33, 0.038, 0.04, 3, 1.1), c[1]), (w(0.16, 0.04, 0.03, 4, 2.0), c[0]), (w(0.93, 0.022, 0.018, 3, 1.5), c[1])]
    raise ValueError(kind)
