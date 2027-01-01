using System;
using FallRush.Net;
using FallRush.Shared;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace FallRush.Client
{
    /// <summary>
    /// The new look (docs/24 §3): dark plum panels with one cut corner, Barlow Condensed, one yellow button per screen. It
    /// lives behind the same calls as the candy kit, so every match screen changes at once: dark text and pastel fills that
    /// were made for light cards are turned into their counterparts here. <c>?ui=old</c> (or <c>-fallrushUi old</c>) keeps
    /// the candy look; the game's own menu keeps it too (<see cref="Classic"/>): its job moved to the web lobby.
    /// </summary>
    public static partial class UiKit
    {
        private static bool? s_New;

        public static bool New => s_New ??= (Arg("-fallrushUi") ?? NetTargets.GetQueryParam(Application.absoluteURL, "ui")) != "old";

        /// <summary>Set by the game's own menu while it is open.</summary>
        public static bool Classic;

        public static bool Sharp => New && !Classic;

        private static string Arg(string name)
        {
            var a = Environment.GetCommandLineArgs();
            var i = Array.IndexOf(a, name);
            return i >= 0 && i + 1 < a.Length ? a[i + 1] : null;
        }

        public static readonly Color Plum = new Color(0x15 / 255f, 0x0A / 255f, 0x2B / 255f, 0.965f); // the game blends in linear light: this looks like the 86 % of the web lobby
        public static readonly Color PlumSolid = Hex(0x1E1038);
        public static readonly Color Selected = Hex(0x4B2C8C);
        public static readonly Color Mute = Hex(0xCFC4E8);
        private static readonly Color Line = Veil(0.55f);

        /// <summary>White at the strength a web page would show on plum: linear blending makes thin white veils far too bright.</summary>
        public static Color Veil(float a) => new Color(1f, 1f, 1f, Mathf.GammaToLinearSpace(0.08f + 0.92f * a) - Mathf.GammaToLinearSpace(0.08f));

        private static TMP_FontAsset s_Cond, s_CondBold, s_CondItalic;
        private static Material s_BoldShadow, s_ItalicShadow, s_CondOutline;

        private static TMP_FontAsset Cond => s_Cond != null ? s_Cond : s_Cond = Resources.Load<TMP_FontAsset>("FallRush/Fonts/FR_Cond");
        private static TMP_FontAsset CondBold => s_CondBold != null ? s_CondBold : s_CondBold = Resources.Load<TMP_FontAsset>("FallRush/Fonts/FR_CondBold");
        private static TMP_FontAsset CondItalic => s_CondItalic != null ? s_CondItalic : s_CondItalic = Resources.Load<TMP_FontAsset>("FallRush/Fonts/FR_CondItalic");

        /// <summary>Type straight over the world: a soft dark shadow, no outline.</summary>
        private static Material Shadow(ref Material m, TMP_FontAsset f)
        {
            if (m != null || f == null)
                return m;
            m = new Material(f.material) { name = f.name + " Shadow (UI)" };
            m.EnableKeyword("UNDERLAY_ON");
            m.SetColor("_UnderlayColor", new Color(Plum.r, Plum.g, Plum.b, 0.8f));
            m.SetFloat("_UnderlayOffsetY", -0.5f);
            m.SetFloat("_UnderlayDilate", 0.6f);
            m.SetFloat("_UnderlaySoftness", 0.3f);
            return m;
        }

        private static Material CondOutlined()
        {
            if (s_CondOutline != null || Cond == null)
                return s_CondOutline;
            s_CondOutline = new Material(Cond.material) { name = "FR_Cond Outlined (UI)" };
            s_CondOutline.EnableKeyword("OUTLINE_ON");
            s_CondOutline.SetFloat("_OutlineWidth", 0.22f);
            s_CondOutline.SetColor("_OutlineColor", Hex(0x1E1038));
            s_CondOutline.SetFloat("_FaceDilate", 0.15f);
            return s_CondOutline;
        }

        private static Sprite s_Cut;

        /// <summary>A white rectangle with the top right corner cut off (14 px), 9-sliced.</summary>
        public static Sprite Cut
        {
            get
            {
                if (s_Cut != null)
                    return s_Cut;
                const int size = 48, cut = 14;
                var tex = new Texture2D(size, size, TextureFormat.RGBA32, false) { name = "UiCut", filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
                var px = new Color32[size * size];
                for (var y = 0; y < size; y++)
                    for (var x = 0; x < size; x++)
                    {
                        // distance to the cut line x + y = 2·size − cut, in pixels
                        var d = (2f * size - cut - (x + 0.5f) - (y + 0.5f)) / 1.41421f;
                        px[y * size + x] = new Color32(255, 255, 255, (byte)(Mathf.Clamp01(d + 0.5f) * 255f));
                    }

                tex.SetPixels32(px);
                tex.Apply(false, true);
                return s_Cut = Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect, new Vector4(2f, 2f, cut + 2f, cut + 2f));
            }
        }

        private static Sprite s_Flat;

        /// <summary>A plain white rectangle.</summary>
        public static Sprite Flat => s_Flat != null ? s_Flat : s_Flat = Sprite.Create(Texture2D.whiteTexture, new Rect(0, 0, Texture2D.whiteTexture.width, Texture2D.whiteTexture.height), new Vector2(0.5f, 0.5f), 100f);

        // ------------------------------------------------------------------ colours made for light cards

        private static float Luma(Color c) => c.r * 0.3f + c.g * 0.59f + c.b * 0.11f;

        private static float Chroma(Color c) => Mathf.Max(c.r, Mathf.Max(c.g, c.b)) - Mathf.Min(c.r, Mathf.Min(c.g, c.b));

        /// <summary>A text colour: the dark inks become white or soft lilac on the dark panels; accents stay.</summary>
        public static Color TextOn(Color c) => !Sharp || Luma(c) > 0.42f || Chroma(c) > 0.62f && c != Grape ? c : c == Ink ? new Color(1f, 1f, 1f, c.a) : new Color(Mute.r, Mute.g, Mute.b, c.a);

        /// <summary>A panel or button fill: cream, white and pastels become plum; yellow, pink and mint stay.</summary>
        public static Color Surface(Color c) => !Sharp || c.a < 0.01f || Luma(c) < 0.5f || Chroma(c) > 0.5f ? c : Plum;

        public static readonly Color RowLine = Veil(0.07f);

        /// <summary>A row's plain fill on a card, and an empty bar or track.</summary>
        public static Color RowFill => Sharp ? RowLine : Color.white;
        public static Color Track(float a) => Sharp ? Veil(0.16f) : new Color(Ink.r, Ink.g, Ink.b, a);

        /// <summary>Rich text written for light cards (&lt;color=#7B2FF7&gt; …) in colours that read on plum.</summary>
        private sealed class Recolour : ITextPreprocessor
        {
            private static readonly (string, string)[] Map = { ("#7B2FF7", "#CFC4E8"), ("#8C88A6", "#CFC4E8"), ("#9B5CFF", "#CBB2FF"), ("#1FA36A", "#5BE3B5"), ("#FF3EA5", "#FF8FBE") };

            public string PreprocessText(string text)
            {
                if (!Sharp || string.IsNullOrEmpty(text) || text.IndexOf("<color=#", StringComparison.Ordinal) < 0)
                    return text;
                foreach (var (a, b) in Map)
                    if (text.IndexOf(a, StringComparison.Ordinal) >= 0)
                        text = text.Replace(a, b);
                return text;
            }
        }

        private static readonly Recolour s_Recolour = new Recolour();

        // ------------------------------------------------------------------ parts

        /// <summary>A plum plate with the cut corner behind a rect.</summary>
        public static Image Plate(RectTransform rt, Color? fill = null)
        {
            var p = Shape(rt, "Plate", fill ?? Plum, Cut);
            Stretch(p.rectTransform);
            p.transform.SetAsFirstSibling();
            return p;
        }

        /// <summary>Big italic type over the world or on a full screen.</summary>
        public static TMP_Text Big(Transform parent, string text, int size, Color c, TextAlignmentOptions align = TextAlignmentOptions.Left)
        {
            var t = Label(parent, text, 20, c, FontStyle.Bold);
            t.font = CondItalic;
            t.fontSharedMaterial = Shadow(ref s_ItalicShadow, CondItalic);
            t.fontSize = size;
            t.alignment = align;
            t.textWrappingMode = TextWrappingModes.NoWrap;
            t.GetComponent<LayoutElement>().ignoreLayout = true;
            return t;
        }

        /// <summary>The main button: yellow with a darker lower edge and italic type. Every other button is an outline.</summary>
        private static Image SharpFace(RectTransform frt, bool main)
        {
            if (main)
            {
                var b = Shape(frt, "Border", Hex(0xD98E00), Cut);
                Stretch(b.rectTransform);
                var f = Shape(frt, "Fill", Hex(0xFFD02A), Cut);
                Stretch(f.rectTransform);
                f.rectTransform.offsetMin = new Vector2(0f, 5f);
                return f;
            }

            var line = Shape(frt, "Border", Line, Flat);
            Stretch(line.rectTransform);
            var fill = Shape(frt, "Fill", PlumSolid, Flat);
            Stretch(fill.rectTransform, 2f);
            return fill;
        }

        private static Card SharpCard(Transform parent, CardSize size, CardHue hue, string title, Vector2 dims, UiIcon icon)
        {
            var rt = new GameObject("Card", typeof(RectTransform)).GetComponent<RectTransform>();
            rt.SetParent(parent, false);
            rt.sizeDelta = dims;
            var c = new Card { Root = rt, Hue = hue };
            c.Shadow = Shape(rt, "Shadow", new Color(0f, 0f, 0f, 0f), Flat);
            c.Rim = Shape(rt, "Rim", new Color(0f, 0f, 0f, 0f), Cut); // only a picked or winning card shows it
            Stretch(c.Rim.rectTransform, -3f);
            c.Fill = Shape(rt, "Fill", Plum, Cut);
            Stretch(c.Fill.rectTransform);
            var h = CardRibbon(size);
            var rib = new GameObject("Ribbon", typeof(RectTransform)).GetComponent<RectTransform>();
            rib.SetParent(c.Fill.transform, false);
            rib.anchorMin = new Vector2(0f, 1f);
            rib.anchorMax = Vector2.one;
            rib.pivot = new Vector2(0.5f, 1f);
            rib.offsetMin = new Vector2(0f, -h);
            rib.offsetMax = Vector2.zero;
            c.Ribbon = rib;
            // small cards carry their colour as a thin line on top (the kind of round); big ones have none
            c.RibbonFill = Shape(rib, "RibbonFill", size == CardSize.S ? CardRim(hue) : new Color(0f, 0f, 0f, 0f), Flat);
            var line = c.RibbonFill.rectTransform;
            line.anchorMin = new Vector2(0f, 1f);
            line.anchorMax = Vector2.one;
            line.offsetMin = new Vector2(0f, -4f);
            line.offsetMax = new Vector2(-14f, 0f);
            c.Small = size == CardSize.S;
            c.Icon = Shape(rib, "Icon", Color.white, icon != UiIcon.None ? UiIcons.Get(icon) : Flat);
            c.Icon.enabled = false; // the title says it
            c.Title = Label(rib, title, size == CardSize.S ? 17 : size == CardSize.M ? 24 : 28, Color.white, FontStyle.Bold);
            c.Title.font = CondBold;
            c.Title.alignment = size == CardSize.S ? TextAlignmentOptions.Left : TextAlignmentOptions.BottomLeft;
            c.Title.textWrappingMode = TextWrappingModes.NoWrap;
            c.Title.overflowMode = TextOverflowModes.Ellipsis;
            c.Title.GetComponent<LayoutElement>().ignoreLayout = true;
            Stretch((RectTransform)c.Title.transform);
            ((RectTransform)c.Title.transform).offsetMin = new Vector2(CardPad(size) + 4f, 0f);
            ((RectTransform)c.Title.transform).offsetMax = new Vector2(-CardPad(size) - 4f, 0f);
            var body = new GameObject("Body", typeof(RectTransform), typeof(VerticalLayoutGroup)).GetComponent<RectTransform>();
            body.SetParent(c.Fill.transform, false);
            body.anchorMin = Vector2.zero;
            body.anchorMax = Vector2.one;
            body.offsetMin = new Vector2(0f, size == CardSize.S ? 4f : 8f);
            body.offsetMax = new Vector2(0f, -h);
            var pad = CardPad(size);
            var v = body.GetComponent<VerticalLayoutGroup>();
            v.padding = new RectOffset(pad, pad, pad / 2 + 2, pad / 2 + 2);
            v.spacing = size == CardSize.S ? 2 : 6;
            v.childAlignment = TextAnchor.UpperCenter;
            v.childControlHeight = v.childControlWidth = true;
            v.childForceExpandHeight = false;
            v.childForceExpandWidth = true;
            c.Body = body;
            return c;
        }
    }
}
