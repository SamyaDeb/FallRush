"""Drawn-style character kit for Blender: clean light meshes, flat two-tone paint, thick ink outline, bones, face shapes.
Model space: x right, y up, z front, feet on y = 0 (as in tools/concepts/drawn); B() turns it into Blender's z-up space."""
import math
import bpy
from mathutils import Vector, Quaternion

INK, LINE = "#2A1250", 0.021
COLL = None
def B(p): return Vector((p[0], -p[2], p[1]))
def lin(h): h = h.lstrip("#"); return tuple((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))) + (1.0,)

# ------------------------------------------------------------------ paint: formulas on the rest position, so edges stay crisp on light meshes
class E:
    """A shader value: normal Python maths on it builds Math nodes."""
    def __init__(s, nt, sock): s.nt, s.s = nt, sock
    def op(s, o, *a):
        n = s.nt.nodes.new("ShaderNodeMath"); n.operation = o
        for i, v in enumerate((s,) + a):
            if isinstance(v, E): s.nt.links.new(v.s, n.inputs[i])
            else: n.inputs[i].default_value = v
        return E(s.nt, n.outputs[0])
    def __add__(s, o): return s.op("ADD", o)
    def __sub__(s, o): return s.op("SUBTRACT", o)
    def __mul__(s, o): return s.op("MULTIPLY", o)
    def __truediv__(s, o): return s.op("DIVIDE", o)
    def __neg__(s): return s.op("MULTIPLY", -1.0)
    def __rsub__(s, o): return (s * -1.0) + o
    __radd__, __rmul__ = __add__, __mul__
def eabs(a): return a.op("ABSOLUTE")
def emin(a, *b):
    for q in b: a = a.op("MINIMUM", q)
    return a
def emax(a, *b):
    for q in b: a = a.op("MAXIMUM", q)
    return a
def elen(*v):
    t = v[0] * v[0]
    for q in v[1:]: t = t + q * q
    return t.op("SQRT")

def ink():
    m = bpy.data.materials.get("Ink")
    if m: return m
    m = bpy.data.materials.new("Ink"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    e, o = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial"); e.inputs[0].default_value = lin(INK); nt.links.new(e.outputs[0], o.inputs[0])
    m.use_backface_culling = True; m.diffuse_color = lin(INK); return m

def paint(name, base, layers=(), unlit=False):
    """layers: (formula(x, y, z) → value, colour); where the value is < 0 that colour shows."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N, L = nt.nodes, nt.links; m.diffuse_color = lin(base)
    at = N.new("ShaderNodeAttribute"); at.attribute_name = "rest"; sp = N.new("ShaderNodeSeparateXYZ"); L.new(at.outputs["Vector"], sp.inputs[0]); xyz = [E(nt, sp.outputs[i]) for i in range(3)]
    c = N.new("ShaderNodeRGB"); c.outputs[0].default_value = lin(base); col = c.outputs[0]
    def mix(fac, a, b, blend="MIX"):
        x = N.new("ShaderNodeMix"); x.data_type = "RGBA"; x.blend_type = blend; L.new(a, x.inputs[6])
        if isinstance(b, tuple): x.inputs[7].default_value = b
        else: L.new(b, x.inputs[7])
        if isinstance(fac, E): L.new(fac.s, x.inputs[0])
        else: x.inputs[0].default_value = fac
        return x.outputs[2]
    for f, k in layers: col = mix(f(*xyz).op("LESS_THAN", 0.0), col, lin(k))
    if not unlit:  # two flat tones, light from the upper left front
        g = N.new("ShaderNodeNewGeometry"); d = N.new("ShaderNodeVectorMath"); d.operation = "DOT_PRODUCT"; d.inputs[1].default_value = Vector((-0.45, -0.6, 0.75)).normalized(); L.new(g.outputs["Normal"], d.inputs[0])
        col = mix(E(nt, d.outputs["Value"]).op("LESS_THAN", -0.03), col, mix(1.0, col, (0.66, 0.70, 0.86, 1.0), "MULTIPLY"))
    e, o = N.new("ShaderNodeEmission"), N.new("ShaderNodeOutputMaterial"); L.new(col, e.inputs[0]); L.new(e.outputs[0], o.inputs[0]); return m

# ------------------------------------------------------------------ meshes (vertices in model space)
def grid(rings, close_ends=True):
    """rings: list of equal-length closed loops → quads, with a cap at each end."""
    n = len(rings[0]); V = [v for r in rings for v in r]; F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)]
    if close_ends:
        for r, flip in ((0, True), (len(rings) - 1, False)):
            c = len(V); V.append(tuple(sum(v[k] for v in rings[r]) / n for k in range(3))); F += [((r * n + (j + 1) % n, r * n + j, c) if flip else (r * n + j, r * n + (j + 1) % n, c)) for j in range(n)]
    return V, F
def tube(pts, seg=16, caps=4, squash=(1, 1, 1)):
    """Smooth tube through (x, y, z, r) with round ends. squash flattens the cross-section along x / y / z."""
    P = [Vector(p[:3]) for p in pts]; R = [p[3] for p in pts]; T = [(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized() for i in range(len(P))]
    path = [(P[0] - T[0] * R[0] * math.cos(a), R[0] * math.sin(a), T[0]) for a in [math.pi / 2 * (i + 0.35) / caps for i in range(caps)]] + list(zip(P, R, T)) + [(P[-1] + T[-1] * R[-1] * math.sin(a), R[-1] * math.cos(a), T[-1]) for a in [math.pi / 2 * (i + 0.65) / caps for i in range(caps)]]
    u = T[0].orthogonal().normalized(); rings = []
    for i, (c, r, t) in enumerate(path):
        if i: u = (path[i - 1][2].rotation_difference(t) @ u)
        u = (u - t * u.dot(t)).normalized(); w = t.cross(u); rings.append([tuple(c[k] + (u[k] * math.cos(a) + w[k] * math.sin(a)) * r * squash[k] for k in range(3)) for a in [2 * math.pi * j / seg for j in range(seg)]])
    return grid(rings)
def horn(a, b, r, tip=0.013, squash=(1, 1, 1), seg=16, n=5): return tube([(*[a[k] + (b[k] - a[k]) * t for k in range(3)], r + (tip - r) * t) for t in [i / n for i in range(n + 1)]], seg, 3, squash)
def ball(c, r, seg=32, rings=16, core=(0, 0, 0)):
    """Ellipsoid; core pulls the halves apart into a rounded box."""
    f = lambda v: max(-1, min(1, v * 6)); R = []
    for i in range(rings):
        t = math.pi * (i + 0.5) / rings; R.append([tuple(c[k] + core[k] * f(d[k]) + r[k] * d[k] for k in range(3)) for d in [(math.sin(t) * math.cos(a), -math.cos(t), -math.sin(t) * math.sin(a)) for a in [2 * math.pi * j / seg for j in range(seg)]]])
    return grid(R)
def join(*parts):
    V, F = [], []
    for v, f in parts: F += [tuple(i + len(V) for i in q) for q in f]; V += v
    return V, F

def add(name, geo, mat, line=LINE):
    V, F = geo; me = bpy.data.meshes.new(name); me.from_pydata([B(v) for v in V], [], F); me.update()
    import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    a = me.attributes.new("rest", "FLOAT_VECTOR", "POINT"); a.data.foreach_set("vector", [c for v in V for c in v])
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.materials.append(mat); o = bpy.data.objects.new(name, me); COLL.objects.link(o); o["rest"] = 1
    if line:
        me.materials.append(ink()); s = o.modifiers.new("Ink line", "SOLIDIFY"); s.thickness = line; s.offset = 1; s.use_flip_normals = True; s.use_rim = False; s.material_offset = 1; s.show_in_editmode = False
    return o

# ------------------------------------------------------------------ rig
def armature(name, bones):
    """bones: (name, head, tail, parent) in model space."""
    ar = bpy.data.armatures.new(name); o = bpy.data.objects.new(name, ar); COLL.objects.link(o); ar.display_type = "STICK"; o.show_in_front = True
    vl = bpy.context.view_layer; w = bpy.context.window_manager.windows
    ctx = {"window": w[0]} if len(w) else {}
    with bpy.context.temp_override(**ctx):
        vl = bpy.context.view_layer; vl.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode="EDIT")
        for n, h, t, p in bones: b = ar.edit_bones.new(n); b.head, b.tail = B(h), B(t); b.parent = ar.edit_bones[p] if p else None
        bpy.ops.object.mode_set(mode="OBJECT"); o.select_set(False)
    return o
def bind(o, rig, weights):
    """weights(x, y, z) → {bone: weight}."""
    G = {}; at = o.data.attributes["rest"].data
    for i, d in enumerate(at):
        for b, w in weights(*d.vector).items():
            if w > 0.001: G.setdefault(b, []).append((i, w))
    for b, L in G.items():
        g = o.vertex_groups.new(name=b)
        for i, w in L: g.add([i], w, "REPLACE")
    m = o.modifiers.new("Bones", "ARMATURE"); m.object = rig; o.modifiers.move(len(o.modifiers) - 1, 0); o.parent = rig
def turn(rig, bone, frame, rolls=(), scale=None, move=None):
    """Key a bone: rolls = (model-space axis, degrees)…, all relative to the rest pose."""
    p = rig.pose.bones[bone]; p.rotation_mode = "QUATERNION"; r = p.bone.matrix_local.to_quaternion(); q = Quaternion()
    for ax, deg in rolls: q = Quaternion(B(ax), math.radians(deg)) @ q
    p.rotation_quaternion = r.inverted() @ q @ r; p.keyframe_insert("rotation_quaternion", frame=frame)
    if scale: p.scale = scale; p.keyframe_insert("scale", frame=frame)
    if move: p.location = r.inverted() @ B(move); p.keyframe_insert("location", frame=frame)
def tris(): dg = bpy.context.evaluated_depsgraph_get(); return {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in COLL.objects if o.type == "MESH" and o.get("rest")}
