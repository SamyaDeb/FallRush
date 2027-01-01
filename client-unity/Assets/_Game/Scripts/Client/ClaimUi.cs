using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace FallRush.Client
{
    /// <summary>Small UI parts shared by the You Claim room, the play menu's mission card and the bars after a match (docs/22).</summary>
    public static class ClaimUi
    {
        private static Sprite s_Spike, s_Tumble, s_TumbleBlank;
        private static bool s_Loaded;

        public static RectTransform Place(RectTransform rt, Vector2 anchor, Vector2 pivot, Vector2 pos, Vector2 size)
        {
            rt.anchorMin = rt.anchorMax = anchor;
            rt.pivot = pivot;
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            return rt;
        }

        /// <summary>From the top-left corner of the parent (x right, y down).</summary>
        public static RectTransform TopLeft(RectTransform rt, float x, float y, float w, float h) => Place(rt, new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(x, -y), new Vector2(w, h));

        public static TMP_Text Text(Transform parent, string text, int size, Color c, bool bold, float x, float y, float w, float h, TextAlignmentOptions align = TextAlignmentOptions.Left)
        {
            var t = UiKit.Label(parent, text, size, c, bold ? FontStyle.Bold : FontStyle.Normal);
            t.GetComponent<LayoutElement>().ignoreLayout = true;
            t.alignment = align;
            t.textWrappingMode = TextWrappingModes.NoWrap;
            t.overflowMode = TextOverflowModes.Truncate;
            TopLeft((RectTransform)t.transform, x, y, w, h);
            return t;
        }

        /// <summary>A progress bar: an ink line, a white track and a mint fill that runs to <see cref="Meter.To"/>.</summary>
        public static Meter Bar(Transform parent, float x, float y, float w, float h, Color fill)
        {
            var line = UiKit.Shape(parent, "Bar", UiKit.Ink, UiKit.RoundS);
            TopLeft(line.rectTransform, x, y, w, h);
            var track = UiKit.Shape(line.transform, "Track", Color.white, UiKit.RoundS);
            UiKit.Stretch(track.rectTransform, 2f);
            var f = UiKit.Shape(track.transform, "Fill", fill, UiKit.RoundS);
            var m = line.gameObject.AddComponent<Meter>();
            m.Fill = f;
            m.Jump(0f);
            return m;
        }

        public static Sprite Spike => s_Spike != null ? s_Spike : s_Spike = MakeSpike();

        /// <summary>Tumble's face; unpainted while he is not yours.</summary>
        public static Sprite Tumble(bool painted)
        {
            if (!s_Loaded)
            {
                s_Loaded = true;
                s_Tumble = Load("FallRush/Characters/TumbleIcon");
                s_TumbleBlank = Load("FallRush/Characters/TumbleIconBlank");
            }

            return painted ? s_Tumble : s_TumbleBlank;
        }

        private static Sprite Load(string path)
        {
            var t = Resources.Load<Texture2D>(path);
            return t == null ? null : Sprite.Create(t, new Rect(0, 0, t.width, t.height), new Vector2(0.5f, 0.5f), 100f);
        }

        /// <summary>One of his spikes: white with an ink edge, tinted orange once it is yours.</summary>
        private static Sprite MakeSpike()
        {
            const int n = 64;
            var tex = new Texture2D(n, n, TextureFormat.RGBA32, false) { name = "UiSpike", wrapMode = TextureWrapMode.Clamp };
            var px = new Color32[n * n];
            for (var y = 0; y < n; y++)
                for (var x = 0; x < n; x++)
                {
                    // half width of a round-tipped cone at this height
                    float v = (y - 4f) / 54f, half = v < 0f || v > 1f ? -10f : 24f * Mathf.Sqrt(1f - v * v) * Mathf.Lerp(1f, 0.6f, v);
                    var d = half - Mathf.Abs(x - 31.5f);
                    var a = Mathf.Clamp01(d + 0.5f);
                    var inside = Mathf.Clamp01(Mathf.Min(d - 5f, y - 9f) + 0.5f);
                    // the ink edge is a dark tint so one Image colour paints the inside only a little darker at the rim
                    var k = Mathf.Lerp(0.16f, 1f, inside);
                    px[y * n + x] = new Color(k, k, k, a);
                }

            tex.SetPixels32(px);
            tex.Apply(false, true);
            return Sprite.Create(tex, new Rect(0, 0, n, n), new Vector2(0.5f, 0.5f), 100f);
        }

        public static Image Picture(Transform parent, Sprite s, Color c, float x, float y, float size)
        {
            var i = UiKit.Shape(parent, "Pic", c, s);
            i.type = Image.Type.Simple;
            i.preserveAspect = true;
            TopLeft(i.rectTransform, x, y, size, size);
            return i;
        }

        /// <summary>A little picture of a prize (the 3D one is in the capsule).</summary>
        public static RectTransform PrizePicture(Transform parent, string kind, string item, float x, float y, float size)
        {
            var root = new GameObject("Prize", typeof(RectTransform), typeof(LayoutElement)).GetComponent<RectTransform>();
            root.SetParent(parent, false);
            root.GetComponent<LayoutElement>().ignoreLayout = true;
            TopLeft(root, x, y, size, size);
            void Blob(float cx, float cy, float d, Color c, Sprite s = null, float rot = 0f)
            {
                var img = UiKit.Shape(root, "B", c, s != null ? s : UiKit.Circle);
                img.type = Image.Type.Simple;
                img.preserveAspect = true;
                Place(img.rectTransform, new Vector2(0f, 1f), new Vector2(0.5f, 0.5f), new Vector2(cx, -cy) * size, Vector2.one * (d * size));
                img.rectTransform.localRotation = Quaternion.Euler(0f, 0f, rot);
            }

            switch (kind)
            {
                case "puff":
                    var c0 = UiKit.Hex(ClaimShapes.PuffTint(item));
                    foreach (var (g, c) in new[] { (0.07f, UiKit.Ink), (0f, c0) })
                    {
                        Blob(0.27f, 0.6f, 0.4f + g, c);
                        Blob(0.73f, 0.6f, 0.4f + g, c);
                        Blob(0.5f, 0.45f, 0.52f + g, c);
                        Blob(0.5f, 0.66f, 0.38f + g, c);
                    }

                    break;
                case "confetti":
                    Color[] cs = { UiKit.Magenta, UiKit.Sky, UiKit.Mint, UiKit.Grape, UiKit.Amber };
                    for (var i = 0; i < 5; i++)
                    {
                        var a = (90f + i * 72f) * Mathf.Deg2Rad;
                        Blob(0.5f + Mathf.Cos(a) * 0.37f, 0.5f - Mathf.Sin(a) * 0.37f, 0.2f, cs[i], item == "confetti.candy" ? UiKit.Circle : UiKit.RoundS, i * 25f);
                    }

                    Blob(0.5f, 0.5f, 0.34f, UiKit.Ink);
                    Blob(0.5f, 0.5f, 0.27f, UiKit.SunYellow);
                    break;
                case "character":
                    Blob(0.5f, 0.5f, 1f, Color.white, Tumble(true));
                    break;
                case "sock":
                    Blob(0.55f, 0.36f, 0.42f, UiKit.Ink, UiKit.RoundS);
                    Blob(0.42f, 0.68f, 0.5f, UiKit.Ink, UiKit.RoundS);
                    Blob(0.55f, 0.36f, 0.34f, Color.white, UiKit.RoundS);
                    Blob(0.42f, 0.68f, 0.42f, Color.white, UiKit.RoundS);
                    break;
                case "surprise":
                    Blob(0.5f, 0.5f, 0.86f, UiKit.Ink);
                    Blob(0.5f, 0.5f, 0.78f, UiKit.Magenta);
                    var q = Text(root, "?", Mathf.RoundToInt(size * 0.6f), Color.white, true, 0f, 0f, size, size, TextAlignmentOptions.Center);
                    q.font = UiKit.Display;
                    break;
                default: // a title: a medal
                    Blob(0.36f, 0.8f, 0.34f, UiKit.Magenta, UiKit.RoundS, 20f);
                    Blob(0.64f, 0.8f, 0.34f, UiKit.Magenta, UiKit.RoundS, -20f);
                    Blob(0.5f, 0.42f, 0.78f, UiKit.Ink);
                    Blob(0.5f, 0.42f, 0.7f, UiKit.SunYellow);
                    Blob(0.5f, 0.42f, 0.42f, UiKit.Cream);
                    break;
            }

            return root;
        }

        /// <summary>What a prize is and does, in words.</summary>
        public static string KindLine(string kind) => kind switch
        {
            "title" => "Title for your name plate",
            "puff" => "Your landing cloud",
            "confetti" => "Your winner's confetti",
            "character" => "A new character",
            _ => "It has no use. It is yours",
        };

        public static Button SmallButton(Transform parent, string text, Color fill, int fontSize, UnityEngine.Events.UnityAction a)
        {
            var b = UiKit.Button(parent, text, fill, a);
            b.GetComponent<LayoutElement>().ignoreLayout = true;
            var t = b.GetComponentInChildren<TMP_Text>();
            t.fontSize = fontSize;
            t.enableAutoSizing = false;
            t.textWrappingMode = TextWrappingModes.NoWrap;
            return b;
        }
    }

    /// <summary>A bar's fill, eased (at once with reduced motion).</summary>
    public sealed class Meter : MonoBehaviour
    {
        public Image Fill;
        private float _at, _to, _delay;

        public void Jump(float v)
        {
            _at = _to = Mathf.Clamp01(v);
            Apply();
        }

        public void Run(float to, float delay = 0f)
        {
            _to = Mathf.Clamp01(to);
            _delay = delay;
            if (GameSettings.ReducedMotion)
                Jump(to);
        }

        public bool Settled => _delay <= 0f && Mathf.Abs(_at - _to) < 0.004f;

        private void Apply()
        {
            var rt = Fill.rectTransform;
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = new Vector2(_at, 1f);
            rt.offsetMin = rt.offsetMax = Vector2.zero;
            Fill.enabled = _at > 0.01f;
        }

        private void Update()
        {
            if (_delay > 0f)
            {
                _delay -= Time.unscaledDeltaTime;
                return;
            }

            if (_at == _to)
                return;
            _at = Mathf.Abs(_at - _to) < 0.002f ? _to : Mathf.Lerp(_at, _to, 1f - Mathf.Exp(-Time.unscaledDeltaTime * 6f));
            Apply();
        }
    }
}
