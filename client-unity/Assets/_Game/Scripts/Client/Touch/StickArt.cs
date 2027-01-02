using UnityEngine;

namespace FallRush.Client
{
    /// <summary>The pictures of the thumb controls, drawn once in code (no files): the stick's base, its thumb cap, the arc that
    /// points where you run, and the shine on JUMP and DIVE. web/app/src/lobby/screens.ts has the same stick for the quick guide.</summary>
    public static class StickArt
    {
        private const int Size = 256;
        private static Sprite s_Base, s_Cap, s_Arc, s_Shine;

        public static Sprite Base => s_Base != null ? s_Base : s_Base = Draw("StickBase", BaseAt);
        public static Sprite Cap => s_Cap != null ? s_Cap : s_Cap = Draw("StickCap", CapAt);
        public static Sprite Arc => s_Arc != null ? s_Arc : s_Arc = Draw("StickArc", ArcAt);
        public static Sprite Shine => s_Shine != null ? s_Shine : s_Shine = Draw("ButtonShine", ShineAt);

        /// <summary>The cap's own edge, as a part of its picture (the rest is its shadow).</summary>
        public const float CapEdge = 0.86f;

        private static readonly Color Plum = new Color(0.05f, 0.024f, 0.125f);

        private static Sprite Draw(string name, System.Func<Vector2, Color> at)
        {
            var tex = new Texture2D(Size, Size, TextureFormat.RGBA32, false) { name = name, filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
            var px = new Color32[Size * Size];
            for (var y = 0; y < Size; y++)
                for (var x = 0; x < Size; x++)
                    px[y * Size + x] = at(new Vector2((x + 0.5f) / Size * 2f - 1f, (y + 0.5f) / Size * 2f - 1f)); // −1 to 1, up is positive
            tex.SetPixels32(px);
            tex.Apply(false, true);
            return Sprite.Create(tex, new Rect(0, 0, Size, Size), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect);
        }

        /// <summary>1 inside, 0 outside, soft over about a pixel and a half.</summary>
        private static float In(float distance) => Mathf.Clamp01(0.5f - distance * Size / 3f);
        private static float Ring(float r, float from, float to) => In(Mathf.Max(from - r, r - to));

        /// <summary>`top` over `under`, both with straight alpha.</summary>
        private static Color Over(Color under, Color top, float a)
        {
            a *= top.a;
            var all = a + under.a * (1f - a);
            if (all <= 0f)
                return Color.clear;
            var c = (top * a + under * (under.a * (1f - a))) / all;
            c.a = all;
            return c;
        }

        private static Color White(float a) => new Color(1f, 1f, 1f, a);

        private static Color BaseAt(Vector2 p)
        {
            var r = p.magnitude;
            var c = new Color(Plum.r, Plum.g, Plum.b, Mathf.Lerp(0.3f, 0.58f, r * r) * In(r - 0.985f));
            c = Over(c, White(0.9f), Ring(r, 0.95f, 0.98f));
            c = Over(c, White(0.16f), Ring(r, 0.6f, 0.615f));
            var side = Mathf.Abs(p.x) > Mathf.Abs(p.y);
            var u = Mathf.Abs(side ? p.x : p.y); // outwards
            var v = Mathf.Abs(side ? p.y : p.x);
            return Over(c, White(0.72f), In(Mathf.Max(Mathf.Abs(u + v - 0.84f) - 0.026f, v - 0.085f)));
        }

        private static Color CapAt(Vector2 p)
        {
            var fall = (p - new Vector2(0f, -0.06f)).magnitude;
            var c = new Color(Plum.r, Plum.g, Plum.b, 0.5f * Mathf.SmoothStep(1f, 0f, Mathf.InverseLerp(0.8f, 0.94f, fall)));
            var r = p.magnitude;
            var up = p.y / CapEdge * 0.5f + 0.5f;
            c = Over(c, Color.Lerp(new Color(0.76f, 0.7f, 0.9f), Color.white, Mathf.SmoothStep(0f, 1f, up)), In(r - CapEdge));
            c = Over(c, new Color(0.56f, 0.48f, 0.76f, 0.55f), Ring(r, CapEdge - 0.035f, CapEdge));
            // a shallow dish for the thumb: dark above, light below
            c = Over(c, Color.Lerp(White(1f), new Color(0.8f, 0.75f, 0.92f), Mathf.SmoothStep(0f, 1f, p.y / 0.5f * 0.5f + 0.5f)), In(r - 0.5f));
            return Over(c, new Color(0.56f, 0.48f, 0.76f, 0.4f), Ring(r, 0.49f, 0.51f));
        }

        /// <summary>Points up; the controls turn it.</summary>
        private static Color ArcAt(Vector2 p)
        {
            var off = Mathf.Abs(Mathf.Atan2(p.x, p.y)) * Mathf.Rad2Deg;
            return White(Ring(p.magnitude, 0.925f, 0.985f) * Mathf.SmoothStep(1f, 0f, Mathf.InverseLerp(22f, 46f, off)));
        }

        private static Color ShineAt(Vector2 p)
        {
            var r = p.magnitude;
            var c = p.y > 0f ? White(0.3f * p.y) : new Color(Plum.r, Plum.g, Plum.b, -0.3f * p.y);
            c.a *= In(r - 0.985f);
            return Over(c, White(0.6f), Ring(r, 0.91f, 0.945f));
        }
    }
}
