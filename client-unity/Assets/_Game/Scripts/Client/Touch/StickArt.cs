using UnityEngine;

namespace FallRush.Client
{
    /// <summary>
    /// The pictures of the thumb controls in the manner of a phone shooter: dark see-through circles, thin white lines, white figures.
    /// Our own drawings, made once in code (no files). web/app/src/lobby/screens.ts `pad` has the same ones for the quick guide, in the
    /// same units: a control's picture goes from −112 to 112, its edge is at 108.
    /// </summary>
    public static class StickArt
    {
        private const int Size = 256;
        private const float Half = 112f;

        /// <summary>The direction picture reaches past the rim: it is this much larger than the base.</summary>
        public const float WayGrow = 132f / Half;

        private static Sprite s_Base, s_Cap, s_Way, s_Disc, s_Rim, s_Jump, s_Dive;

        public static Sprite Base => s_Base != null ? s_Base : s_Base = Draw("StickBase", Half, BaseAt);
        public static Sprite Cap => s_Cap != null ? s_Cap : s_Cap = Draw("StickCap", 50f, CapAt);
        public static Sprite Way => s_Way != null ? s_Way : s_Way = Draw("StickWay", Half * WayGrow, WayAt);
        public static Sprite Disc => s_Disc != null ? s_Disc : s_Disc = Draw("ButtonDisc", Half, (p, px) => White(In(p.magnitude - 108f, px)));
        public static Sprite Rim => s_Rim != null ? s_Rim : s_Rim = Draw("ButtonRim", Half, (p, px) => Over(White(0.85f * Ring(p.magnitude, 106f, 3.5f, px)), White(0.2f), Ring(p.magnitude, 97f, 1.6f, px)));
        public static Sprite Jump => s_Jump != null ? s_Jump : s_Jump = Draw("IconJump", Half, (p, px) => Figure(p, px, JumpHead, JumpLines));
        public static Sprite Dive => s_Dive != null ? s_Dive : s_Dive = Draw("IconDive", Half, (p, px) => Figure(p, px, DiveHead, DiveLines));

        // the figures: a head (x, y, radius) and round-ended lines (width, x, y, x, y, …), y down as in the SVG
        private static readonly Vector3 JumpHead = new Vector3(14f, -55f, 14.5f), DiveHead = new Vector3(43f, -14f, 15f);
        private static readonly float[][] JumpLines =
        {
            new[] { 24f, 5f, -28f, -5f, 7f }, new[] { 11f, 10f, -32f, 35f, -37f, 48f, -62f }, new[] { 11f, 1f, -31f, -26f, -26f, -40f, -48f },
            new[] { 14f, -2f, 11f, 29f, 13f, 26f, 44f }, new[] { 14f, -7f, 11f, -20f, 40f, -48f, 48f }, new[] { 5f, -18f, 72f, 18f, 72f },
        };
        private static readonly float[][] DiveLines =
        {
            new[] { 25f, 16f, -7f, -18f, -2f }, new[] { 11f, 21f, 0f, 46f, 16f, 76f, 12f }, new[] { 15f, -21f, -5f, -51f, -18f, -78f, -14f },
            new[] { 15f, -21f, 0f, -48f, 9f, -76f, 14f }, new[] { 5f, -39f, -46f, -71f, -46f }, new[] { 5f, -16f, -55f, -39f, -55f }, new[] { 5f, -12f, 50f, 53f, 50f },
        };

        private static Sprite Draw(string name, float half, System.Func<Vector2, float, Color> at)
        {
            var tex = new Texture2D(Size, Size, TextureFormat.RGBA32, false) { name = name, filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
            var all = new Color32[Size * Size];
            var px = 2f * half / Size; // one pixel in units
            for (var y = 0; y < Size; y++)
                for (var x = 0; x < Size; x++)
                    all[y * Size + x] = at(new Vector2((x + 0.5f) * px - half, half - (y + 0.5f) * px), px); // y down, as in the SVG
            tex.SetPixels32(all);
            tex.Apply(false, true);
            return Sprite.Create(tex, new Rect(0, 0, Size, Size), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect);
        }

        /// <summary>1 inside, 0 outside, soft over a pixel and a half.</summary>
        private static float In(float distance, float px) => Mathf.Clamp01(0.5f - distance / (px * 1.5f));
        private static float Ring(float r, float at, float wide, float px) => In(Mathf.Abs(r - at) - wide * 0.5f, px);
        private static Color White(float a) => new Color(1f, 1f, 1f, a);

        /// <summary>`top` over `under`, both with straight alpha.</summary>
        private static Color Over(Color under, Color top, float a)
        {
            a *= top.a;
            var all = a + under.a * (1f - a);
            if (all <= 0f)
                return White(0f);
            var c = (top * a + under * (under.a * (1f - a))) / all;
            c.a = all;
            return c;
        }

        /// <summary>Distance to an arrow head: its tip at −tip, `high` tall, `half` wide to each side (p.y down).</summary>
        private static float Tip(float side, float y, float tip, float high, float half)
        {
            var slope = (Mathf.Abs(side) * high - (y + tip) * half) / Mathf.Sqrt(high * high + half * half);
            return Mathf.Max(slope, y + tip - high);
        }

        private static Color BaseAt(Vector2 p, float px)
        {
            var r = p.magnitude;
            var c = new Color(0.043f, 0.027f, 0.094f, 0.34f * In(r - 108f, px));
            c = Over(c, White(0.85f), Ring(r, 106.5f, 3.5f, px));
            c = Over(c, White(0.2f), Ring(r, 62f, 1.6f, px));
            var wide = Mathf.Abs(p.x) > Mathf.Abs(p.y);
            return Over(c, White(0.7f), In(Tip(wide ? p.y : p.x, -Mathf.Abs(wide ? p.x : p.y), 96f, 13f, 9f), px));
        }

        private static Color CapAt(Vector2 p, float px)
        {
            var r = p.magnitude;
            var c = White(0.72f * In(r - 46f, px));
            c = Over(c, White(1f), Ring(r, 45f, 3f, px));
            return Over(c, new Color(0.043f, 0.027f, 0.094f, 0.2f), Ring(r, 30f, 2f, px));
        }

        /// <summary>Points up; the controls turn it: a light that grows towards the rim, and a yellow arrow head outside.</summary>
        private static Color WayAt(Vector2 p, float px)
        {
            var r = p.magnitude;
            var off = Mathf.Abs(Mathf.Atan2(p.x, -p.y)) * Mathf.Rad2Deg;
            var c = White(0.5f * Mathf.InverseLerp(32f, 108f, r) * In(r - 105f, px) * In((off - 35f) * Mathf.Deg2Rad * r, px));
            return Over(c, new Color(1f, 0.824f, 0.122f), In(Tip(p.x, p.y, 129f, 15f, 13f), px));
        }

        private static Color Figure(Vector2 p, float px, Vector3 head, float[][] lines)
        {
            var body = (p - new Vector2(head.x, head.y)).magnitude - head.z;
            var thin = float.MaxValue;
            foreach (var l in lines)
                for (var i = 1; i + 3 < l.Length; i += 2)
                {
                    var a = new Vector2(l[i], l[i + 1]);
                    var ab = new Vector2(l[i + 2], l[i + 3]) - a;
                    var d = (p - a - ab * Mathf.Clamp01(Vector2.Dot(p - a, ab) / ab.sqrMagnitude)).magnitude - l[0] * 0.5f;
                    if (l[0] <= 5f)
                        thin = Mathf.Min(thin, d); // the ground and the speed lines are fainter
                    else
                        body = Mathf.Min(body, d);
                }
            return White(Mathf.Max(In(body, px), 0.7f * In(thin, px)));
        }
    }
}
