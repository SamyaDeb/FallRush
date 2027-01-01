using System.Collections.Generic;
using UnityEngine;

namespace FallRush.Client
{
    /// <summary>
    /// You Claim (docs/22 §6): the chest and the prizes, built in code in the drawn style of the characters (flat colour, one
    /// crisp shade, a thick ink line). Round-edged shapes with smooth normals, so the outline has no gaps at the corners.
    /// </summary>
    public static class ClaimShapes
    {
        private const float Plain = RushlingParts.FlagNone, NoHull = RushlingParts.FlagNoHull, Bright = 8f; // 8 = never shaded (Toon.shader)
        private static readonly Dictionary<string, Mesh> Cache = new Dictionary<string, Mesh>();

        /// <summary>Vertex colours are linear (the drawn look shows them as they are).</summary>
        private static Color Lin(int rgb) => UiKit.Hex(rgb).linear;

        public const float HalfW = 0.65f, HalfD = 0.42f, SeamY = 0.56f, LidH = 0.44f;
        private const int Purple = 0x7B2FF7, Lilac = 0xA678FF, Yellow = 0xFFD21F, Pink = 0xFF3EA5, InkDark = 0x1C0B38, Orange = 0xFF8A2A;

        // ------------------------------------------------------------------ outlines (z, y) + normals

        private struct Outline { public List<Vector2> P, N; }

        private static Outline RoundRect(float z0, float z1, float y0, float y1, float r)
        {
            var o = new Outline { P = new List<Vector2>(), N = new List<Vector2>() };
            void Corner(float cz, float cy, float from)
            {
                for (var i = 0; i <= 4; i++)
                {
                    var a = (from + i * 22.5f) * Mathf.Deg2Rad;
                    var d = new Vector2(Mathf.Cos(a), Mathf.Sin(a));
                    o.P.Add(new Vector2(cz, cy) + d * r);
                    o.N.Add(d);
                }
            }

            Corner(z1 - r, y1 - r, 0f);
            Corner(z0 + r, y1 - r, 90f);
            Corner(z0 + r, y0 + r, 180f);
            Corner(z1 - r, y0 + r, 270f);
            return o;
        }

        /// <summary>The lid from the side: flat below with rounded corners, a barrel on top. Hinge at the back of the seam = (0, 0).</summary>
        private static Outline Barrel(float depth, float height, float grow)
        {
            var o = new Outline { P = new List<Vector2>(), N = new List<Vector2>() };
            float rz = depth * 0.5f + grow, ry = height - 0.1f + grow;
            for (var i = 0; i <= 14; i++)
            {
                var a = i / 14f * Mathf.PI;
                var d = new Vector2(Mathf.Cos(a), Mathf.Sin(a));
                o.P.Add(new Vector2(depth * 0.5f + d.x * rz, 0.1f + d.y * ry));
                o.N.Add(new Vector2(d.x / rz, d.y / ry).normalized);
            }

            const float r = 0.05f;
            for (var k = 0; k < 2; k++)
                for (var i = 0; i <= 4; i++)
                {
                    var a = (180f + k * 90f + i * 22.5f) * Mathf.Deg2Rad;
                    var d = new Vector2(Mathf.Cos(a), Mathf.Sin(a));
                    o.P.Add(new Vector2(k == 0 ? -grow + r : depth + grow - r, -grow + r) + d * r);
                    o.N.Add(d);
                }

            return o;
        }

        /// <summary>Pulls a side outline along X with round ends (<paramref name="round"/>).</summary>
        private static Mesh Loft(Outline o, float halfW, float round, float x = 0f)
        {
            var v = new List<Vector3>();
            var n = new List<Vector3>();
            var t = new List<int>();
            var m = o.P.Count;
            const int steps = 4;
            var rings = 0;
            void Ring(float side, float a)
            {
                float s = Mathf.Sin(a), c = Mathf.Cos(a);
                for (var i = 0; i < m; i++)
                {
                    var p = o.P[i] - o.N[i] * (round * (1f - c));
                    v.Add(new Vector3(x + side * (halfW - round + round * s), p.y, p.x));
                    n.Add(new Vector3(side * s, o.N[i].y * c, o.N[i].x * c).normalized);
                }

                rings++;
            }

            for (var k = steps; k >= 0; k--)
                Ring(-1f, k / (float)steps * Mathf.PI * 0.5f);
            for (var k = 0; k <= steps; k++)
                Ring(1f, k / (float)steps * Mathf.PI * 0.5f);
            for (var r = 0; r < rings - 1; r++)
                for (var i = 0; i < m; i++)
                {
                    int a = r * m + i, b = r * m + (i + 1) % m;
                    t.Add(a); t.Add(b); t.Add(a + m);
                    t.Add(b); t.Add(b + m); t.Add(a + m);
                }

            for (var end = 0; end < 2; end++)
            {
                var from = end == 0 ? 0 : (rings - 1) * m;
                var mid = Vector3.zero;
                for (var i = 0; i < m; i++)
                    mid += v[from + i] / m;
                v.Add(mid);
                n.Add(end == 0 ? Vector3.left : Vector3.right);
                for (var i = 0; i < m; i++)
                {
                    t.Add(v.Count - 1); t.Add(from + i); t.Add(from + (i + 1) % m);
                }
            }

            return Solid("Loft", v, n, t);
        }

        /// <summary>Turns every triangle to face the way its normals point.</summary>
        private static Mesh Solid(string name, List<Vector3> v, List<Vector3> n, List<int> t)
        {
            for (var i = 0; i < t.Count; i += 3)
            {
                Vector3 a = v[t[i]], b = v[t[i + 1]], c = v[t[i + 2]];
                if (Vector3.Dot(Vector3.Cross(b - a, c - a), n[t[i]] + n[t[i + 1]] + n[t[i + 2]]) < 0f)
                    (t[i + 1], t[i + 2]) = (t[i + 2], t[i + 1]);
            }

            var mesh = new Mesh { name = name };
            mesh.SetVertices(v);
            mesh.SetNormals(n);
            mesh.SetTriangles(t, 0);
            return mesh;
        }

        /// <summary>A cone with a round tip, standing on y = 0 (a spike like Tumble's).</summary>
        private static Mesh Cone(float r, float h)
        {
            var v = new List<Vector3>();
            var n = new List<Vector3>();
            var t = new List<int>();
            const int sides = 12, rows = 7;
            for (var k = 0; k <= rows; k++)
            {
                var u = k / (float)rows;
                var rad = r * Mathf.Sqrt(1f - u * u * 0.999f) * Mathf.Lerp(1f, 0.55f, u);
                for (var s = 0; s <= sides; s++)
                {
                    var a = s / (float)sides * Mathf.PI * 2f;
                    var d = new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a));
                    v.Add(d * rad + Vector3.up * (h * u));
                    n.Add((d * (1f - u * 0.75f) + Vector3.up * (0.25f + u)).normalized);
                }
            }

            for (var k = 0; k < rows; k++)
                for (var s = 0; s < sides; s++)
                {
                    int a = k * (sides + 1) + s, b = a + sides + 1;
                    t.Add(a); t.Add(b); t.Add(a + 1);
                    t.Add(a + 1); t.Add(b); t.Add(b + 1);
                }

            return Solid("Cone", v, n, t);
        }

        private static Mesh Get(string key, System.Action<RushlingParts.Combiner> build)
        {
            if (Cache.TryGetValue(key, out var m) && m != null)
                return m;
            var c = new RushlingParts.Combiner();
            build(c);
            return Cache[key] = c.Build(key);
        }

        private static Matrix4x4 At(float x, float y, float z, float sx, float sy, float sz, Quaternion? r = null) => Matrix4x4.TRS(new Vector3(x, y, z), r ?? Quaternion.identity, new Vector3(sx, sy, sz));
        private static Mesh Ball => RushlingParts.Shapes.Sphere(18, 12);

        // ------------------------------------------------------------------ the chest

        /// <summary>The box: purple, two yellow straps, dark inside.</summary>
        public static Mesh Box => Get("ChestBox", c =>
        {
            c.Add(Loft(RoundRect(-HalfD, HalfD, 0f, SeamY, 0.1f), HalfW, 0.1f), Matrix4x4.identity, Lin(Purple), Plain);
            for (var s = -1; s <= 1; s += 2)
                c.Add(Loft(RoundRect(-HalfD - 0.025f, HalfD + 0.025f, -0.01f, SeamY + 0.005f, 0.1f), 0.085f, 0.02f, s * 0.38f), Matrix4x4.identity, Lin(Yellow), Plain);
            c.Add(Loft(RoundRect(-HalfD + 0.08f, HalfD - 0.08f, SeamY - 0.1f, SeamY + 0.012f, 0.05f), HalfW - 0.08f, 0.05f), Matrix4x4.identity, Lin(InkDark), NoHull);
            c.Add(Loft(RoundRect(HalfD - 0.02f, HalfD + 0.006f, 0.1f, 0.4f, 0.012f), 0.022f, 0.01f, 0.56f), Matrix4x4.identity, Lin(0xB79BFF), NoHull);
        });

        /// <summary>The lid, hinged at (0, 0, 0) = the back of the seam.</summary>
        public static Mesh Lid => Get("ChestLid", c =>
        {
            const float d = HalfD * 2f;
            c.Add(Loft(Barrel(d, LidH, 0f), HalfW, 0.1f), Matrix4x4.identity, Lin(Lilac), Plain);
            for (var s = -1; s <= 1; s += 2)
                c.Add(Loft(Barrel(d, LidH, 0.025f), 0.085f, 0.02f, s * 0.38f), Matrix4x4.identity, Lin(Yellow), Plain);
            c.Add(Loft(RoundRect(0.09f, d - 0.09f, -0.008f, 0.1f, 0.05f), HalfW - 0.09f, 0.05f), Matrix4x4.identity, Lin(InkDark), NoHull);
            // the shine: a short white streak along the front of the barrel
            for (var i = 0; i < 18; i++)
            {
                var a = Mathf.Lerp(0.5f, 0.95f, i / 17f);
                var p = new Vector3(0.2f, 0.1f + Mathf.Sin(a) * (LidH - 0.1f), HalfD + Mathf.Cos(a) * HalfD);
                c.Add(Ball, Matrix4x4.TRS(p, Quaternion.identity, new Vector3(0.05f, 0.05f, 0.05f)), Color.white, NoHull);
            }
        });

        /// <summary>The padlock on the front (its own piece: it cracks, wobbles and drops).</summary>
        public static Mesh Lock => Get("ChestLock", c =>
        {
            c.Add(Loft(RoundRect(-0.05f, 0.07f, -0.17f, 0.17f, 0.045f), 0.16f, 0.045f), Matrix4x4.identity, Lin(Pink), Plain);
            c.Add(Ball, At(0f, 0.035f, 0.07f, 0.1f, 0.1f, 0.02f), Lin(InkDark), NoHull);
            c.Add(Loft(RoundRect(0.06f, 0.08f, -0.11f, 0.03f, 0.009f), 0.022f, 0.009f), Matrix4x4.identity, Lin(InkDark), NoHull);
        });

        /// <summary>Cracks over the lock: 1 = a small one, 2 = all over.</summary>
        public static Mesh Crack(int stage) => Get("ChestCrack" + stage, c =>
        {
            void Line(params float[] p)
            {
                for (var i = 0; i + 3 < p.Length; i += 2)
                {
                    var a = new Vector3(p[i], p[i + 1], 0.082f);
                    var b = new Vector3(p[i + 2], p[i + 3], 0.082f);
                    var d = b - a;
                    c.Add(RushlingParts.Shapes.Box, Matrix4x4.TRS((a + b) * 0.5f, Quaternion.LookRotation(Vector3.forward, d), new Vector3(0.018f, d.magnitude + 0.012f, 0.012f)), Color.white, Bright);
                }
            }

            Line(0.15f, 0.14f, 0.08f, 0.09f, 0.11f, 0.04f, 0.05f, 0f);
            if (stage < 2)
                return;
            Line(-0.15f, 0.11f, -0.08f, 0.08f, -0.1f, 0.01f, -0.04f, -0.03f);
            Line(-0.12f, -0.15f, -0.06f, -0.09f, -0.02f, -0.12f, 0.03f, -0.05f);
            Line(0.14f, -0.12f, 0.08f, -0.06f, 0.05f, -0.1f);
        });

        /// <summary>One eye in the dark (the pupil is part of it).</summary>
        public static Mesh Eye => Get("ChestEye", c =>
        {
            c.Add(Ball, At(0f, 0f, 0f, 0.17f, 0.2f, 0.1f), Color.white, Bright);
            c.Add(Ball, At(0f, -0.005f, 0.042f, 0.09f, 0.11f, 0.05f), Lin(InkDark), NoHull);
            c.Add(Ball, At(0.02f, 0.03f, 0.066f, 0.03f, 0.03f, 0.02f), Color.white, NoHull);
        });

        public static Mesh SpikeCone => Get("ChestSpike", c => c.Add(Cone(0.1f, 0.42f), Matrix4x4.identity, Lin(Orange), Plain));

        /// <summary>The round stand in the You Claim room.</summary>
        public static Mesh Stand => Get("ClaimStand", c =>
        {
            c.Add(RushlingParts.Shapes.Cylinder(40), At(0f, -0.05f, 0f, 2.5f, 0.05f, 1.9f), Lin(0xFBEFC8), Plain);
            c.Add(RushlingParts.Shapes.Cylinder(40), At(0f, -0.13f, 0f, 2.62f, 0.05f, 2f), Lin(0x2FD9A2), Plain);
        });

        // ------------------------------------------------------------------ the prize capsules and what is in them

        private static readonly int[] CapsuleHues = { 0xFF5DB1, 0x3FC1FF, 0xFFC21F, 0x4FD98A, 0xA678FF, 0xFF8A4A };

        /// <summary>The lower half of a round toy capsule (radius 0.5, centre 0).</summary>
        public static Mesh CapsuleBottom(int hue) => Get("CapB" + hue % 6, c =>
        {
            c.Add(Half(-1f), Matrix4x4.identity, Lin(CapsuleHues[hue % 6]), Plain);
            c.Add(RushlingParts.Shapes.ThinTorus, At(0f, 0f, 0f, 0.5f, 1f, 0.5f), Color.white, NoHull);
        });

        public static Mesh CapsuleTop => Get("CapT", c =>
        {
            c.Add(Half(1f), Matrix4x4.identity, Lin(0xF4F6FF), Plain);
            c.Add(Ball, At(0.2f, 0.28f, 0.33f, 0.09f, 0.15f, 0.05f, Quaternion.Euler(-32f, 30f, 25f)), Color.white, NoHull);
        });

        private static Mesh Half(float up)
        {
            var v = new List<Vector3>();
            var n = new List<Vector3>();
            var t = new List<int>();
            const int seg = 24, rows = 8;
            for (var y = 0; y <= rows; y++)
                for (var x = 0; x <= seg; x++)
                {
                    float p = y / (float)rows * Mathf.PI * 0.5f, a = x / (float)seg * Mathf.PI * 2f;
                    var d = new Vector3(Mathf.Cos(p) * Mathf.Cos(a), up * Mathf.Sin(p), Mathf.Cos(p) * Mathf.Sin(a));
                    v.Add(d * 0.5f);
                    n.Add(d);
                }

            for (var y = 0; y < rows; y++)
                for (var x = 0; x < seg; x++)
                {
                    int a = y * (seg + 1) + x, b = a + seg + 1;
                    t.Add(a); t.Add(a + 1); t.Add(b);
                    t.Add(a + 1); t.Add(b + 1); t.Add(b);
                }

            return Solid("Half", v, n, t);
        }

        public static int PuffTint(string id) => id switch { "puff.mint" => 0x5BE3B5, "puff.grape" => 0xB98CFF, "puff.sunny" => 0xFFD84A, _ => 0xF4F0FF };

        /// <summary>The thing in the capsule, about 1 unit big, centre 0.</summary>
        public static Mesh PrizeMesh(string kind, string id) => Get("Prize_" + (kind == "title" ? kind : id), c =>
        {
            switch (kind)
            {
                case "puff":
                {
                    var col = Lin(PuffTint(id));
                    foreach (var p in new[] { new Vector4(-0.26f, -0.06f, 0f, 0.46f), new Vector4(0.27f, -0.08f, 0f, 0.42f), new Vector4(0f, 0.12f, -0.02f, 0.56f), new Vector4(0f, -0.13f, 0.1f, 0.42f) })
                        c.Add(Ball, At(p.x, p.y, p.z, p.w, p.w * 0.9f, p.w * 0.8f), col, Plain);
                    break;
                }
                case "confetti":
                {
                    int[] hues = { 0xFF5DB1, 0x3FC1FF, 0xFFC21F, 0x4FD98A, 0xA678FF };
                    if (id == "confetti.star")
                        c.Add(RushlingParts.Shapes.Star5, At(0f, 0f, 0.04f, 5.2f, 5.2f, 4f), Lin(Yellow), Plain);
                    for (var i = 0; i < 10; i++)
                    {
                        var a = i * 36f * Mathf.Deg2Rad;
                        var r = 0.4f + (i % 3) * 0.07f;
                        if (id == "confetti.star")
                            c.Add(RushlingParts.Shapes.Star5, At(Mathf.Cos(a) * r, Mathf.Sin(a) * r, 0f, 1.3f, 1.3f, 2f, Quaternion.Euler(0f, 0f, i * 23f)), Lin(hues[i % 5]), NoHull);
                        else
                            c.Add(RushlingParts.Shapes.Sphere(12, 8), At(Mathf.Cos(a) * r * (i % 2 == 0 ? 1f : 0.5f), Mathf.Sin(a) * r * (i % 2 == 0 ? 1f : 0.5f), 0f, 0.2f, 0.2f, 0.2f), Lin(hues[i % 5]), Plain);
                    }

                    break;
                }
                case "sock":
                {
                    var w = Lin(0xF4F6FF);
                    c.Add(Loft(RoundRect(-0.16f, 0.14f, -0.3f, 0.42f, 0.1f), 0.13f, 0.08f), Matrix4x4.Rotate(Quaternion.Euler(0f, 90f, 0f)), w, Plain);
                    c.Add(Loft(RoundRect(-0.16f, 0.4f, -0.42f, -0.12f, 0.13f), 0.13f, 0.08f), Matrix4x4.Rotate(Quaternion.Euler(0f, 90f, 0f)), w, Plain);
                    c.Add(Loft(RoundRect(-0.175f, 0.155f, 0.2f, 0.28f, 0.03f), 0.145f, 0.03f), Matrix4x4.Rotate(Quaternion.Euler(0f, 90f, 0f)), Lin(Pink), NoHull);
                    c.Add(Loft(RoundRect(-0.175f, 0.155f, 0.06f, 0.14f, 0.03f), 0.145f, 0.03f), Matrix4x4.Rotate(Quaternion.Euler(0f, 90f, 0f)), Lin(0x3FC1FF), NoHull);
                    break;
                }
                default: // a title: a ribbon medal
                {
                    for (var s = -1; s <= 1; s += 2)
                        c.Add(RushlingParts.Shapes.Box, At(s * 0.14f, -0.3f, -0.05f, 0.2f, 0.42f, 0.05f, Quaternion.Euler(0f, 0f, s * 18f)), Lin(Pink), Plain);
                    c.Add(RushlingParts.Shapes.Cylinder(24), At(0f, 0.1f, 0f, 0.68f, 0.06f, 0.68f, Quaternion.Euler(90f, 0f, 0f)), Lin(Yellow), Plain);
                    c.Add(RushlingParts.Shapes.Cylinder(24), At(0f, 0.1f, 0.02f, 0.5f, 0.06f, 0.5f, Quaternion.Euler(90f, 0f, 0f)), Lin(0xFFF6C8), NoHull);
                    c.Add(RushlingParts.Shapes.Star5, At(0f, 0.1f, 0.1f, 3f, 3f, 1f), Lin(Purple), NoHull);
                    break;
                }
            }
        });
    }
}
