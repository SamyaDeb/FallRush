using System.Collections;
using System.Collections.Generic;
using FallRush.Net;
using TMPro;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace FallRush.Client
{
    /// <summary>
    /// docs/23 §8: your match is over. The place you reached, the points of every round, and your rank going up or down; then
    /// back to the lobby or keep watching. It outlives the round's scene, and closes by itself before the next match starts.
    /// </summary>
    public sealed class OutScreen : MonoBehaviour
    {
        public struct Info
        {
            public string Title, Sub, Note, Watch;
            public bool Won;
            /// <summary>Null: this match has no points, or they are not known yet (<see cref="Note"/> says so).</summary>
            public List<RankClient.Part> Parts;
            public int From, To, Tier;
        }

        private const float RingSize = 300f, EmblemSize = 196f, RingX = 830f, RingY = 236f;
        private static readonly Color Down = UiKit.Hex(0xFF8FBE);
        private static OutScreen s_I;
        private static Sprite s_Ring;

        private Info _x;
        private RectTransform _root, _stage;
        private Image _ring, _emblem;
        private TMP_Text _banner, _name, _points, _next;
        private int _base;
        private bool _skip;

        public static bool IsOpen => s_I != null;
        /// <summary>The mission bars stand on this screen while it is open.</summary>
        public static Transform Root => s_I != null ? s_I._root : null;

        public static void Show(Info x)
        {
            Close();
            var canvas = UiKit.CreateCanvas("OutScreen", 40);
            DontDestroyOnLoad(canvas.gameObject);
            s_I = canvas.gameObject.AddComponent<OutScreen>();
            s_I._root = canvas;
            s_I._x = x;
            s_I.Build();
            CursorPolicy.SetOpen("out", true);
            PageEvents.Send("out");
            s_I.StartCoroutine(s_I.Play());
#if UNITY_EDITOR || FALLRUSH_DEV_SERVER
            s_I.StartCoroutine(s_I.Shots());
#endif
        }

#if UNITY_EDITOR || FALLRUSH_DEV_SERVER
        /// <summary>Pictures on this computer (<c>-fallrushShotDir</c>), then <c>-fallrushOutThen leave|watch</c> presses a button.</summary>
        private IEnumerator Shots()
        {
            var a = System.Environment.GetCommandLineArgs();
            string Arg(string n) { var i = System.Array.IndexOf(a, n); return i >= 0 && i + 1 < a.Length ? a[i + 1] : null; }
            var dir = Arg("-fallrushShotDir");
            if (dir == null)
                yield break;
            for (var k = 1; k <= 9; k++)
            {
                yield return new WaitForSecondsRealtime(1f);
                ScreenCapture.CaptureScreenshot(System.IO.Path.Combine(dir, $"out-{_x.Title.Replace(' ', '-')}-{k}s.png"));
            }

            yield return new WaitForSecondsRealtime(0.5f);
            var then = Arg("-fallrushOutThen");
            Debug.Log($"[out] {_x.Title} | {_x.Sub} | {_x.Note} | {_x.From} -> {_x.To} | then {then}");
            if (then == "leave")
                Leave();
            else if (then == "watch")
                Watch();
        }
#endif

        public static void Close()
        {
            if (s_I == null)
                return;
            CursorPolicy.SetOpen("out", false);
            foreach (var c in s_I._hidden)
                if (c != null)
                    c.enabled = true;
            Destroy(s_I.gameObject);
            s_I = null;
        }

        /// <summary>Out of the match or the waiting room, at once. The seat is given up: the next START is a new match.</summary>
        public static void Leave()
        {
            Close();
            NetBootstrap.Instance?.Disconnect();
            SessionToken.Clear();
            PageEvents.Send("menu");
            SceneManager.LoadScene(NetBootstrap.MenuScene);
        }

        private static void Watch()
        {
            Close();
            PageEvents.Send("watch");
        }

        private readonly List<Canvas> _hidden = new List<Canvas>();
        private float _hideAt;

        /// <summary>Only the world stays behind this screen: the round tables and plates would show through.</summary>
        private void HideOthers()
        {
            _hideAt = Time.unscaledTime + 0.2f; // a new round brings new ones
            foreach (var c in FindObjectsByType<Canvas>(FindObjectsSortMode.None))
                if (c.enabled && c.isRootCanvas && c.transform != _root && c.renderMode == RenderMode.ScreenSpaceOverlay)
                {
                    c.enabled = false;
                    _hidden.Add(c);
                }
        }

        private void Update()
        {
            if (Time.unscaledTime >= _hideAt)
                HideOthers();
            CursorPolicy.SetOpen("out", true); // a new round's scene clears the flags
            if (Keyboard.current != null && Keyboard.current.escapeKey.wasPressedThisFrame)
                Watch();
        }

        private void OnDestroy()
        {
            if (s_I == this)
                s_I = null;
        }

        // ------------------------------------------------------------------ parts

        private void Build()
        {
            var veil = UiKit.Shape(_root, "Veil", new Color(UiKit.Plum.r, UiKit.Plum.g, UiKit.Plum.b, 0.95f), UiKit.Flat, false, true);
            UiKit.Stretch(veil.rectTransform);
            var tap = veil.gameObject.AddComponent<Button>();
            tap.transition = Selectable.Transition.None;
            tap.onClick.AddListener(() => _skip = true);
            _stage = new GameObject("Stage", typeof(RectTransform)).GetComponent<RectTransform>();
            _stage.SetParent(_root, false);
            var mid = new Vector2(0.5f, 0.5f);
            ClaimUi.Place(_stage, mid, mid, Vector2.zero, new Vector2(1120f, 640f));
            if (TouchDevice.On) // a phone is lower than 640 units (docs/29)
                _stage.localScale = Vector3.one * Mathf.Min(1f, (TouchDevice.Design(Screen.width, Screen.height).y - 20f) / 640f);

            var title = UiKit.Big(_stage, _x.Title, 96, _x.Won ? UiKit.SunYellow : Color.white);
            ClaimUi.TopLeft((RectTransform)title.transform, 0f, 14f, 640f, 112f);
            ClaimUi.Text(_stage, _x.Sub, 24, UiKit.Mute, false, 4f, 126f, 620f, 34f);
            if (_x.Parts != null)
                BuildRank();
            if (!string.IsNullOrEmpty(_x.Note))
                ClaimUi.Text(_stage, _x.Note, 20, Color.white, false, 4f, _x.Parts == null ? 184f : 528f, 640f, 30f);

            var back = UiKit.Button(_stage, "BACK TO LOBBY", UiKit.SunYellow, Leave);
            back.GetComponent<LayoutElement>().ignoreLayout = true;
            ClaimUi.TopLeft((RectTransform)back.transform, 0f, 570f, 300f, 64f);
            var watch = UiKit.Button(_stage, _x.Watch, UiKit.SkyLight, Watch);
            watch.GetComponent<LayoutElement>().ignoreLayout = true;
            ClaimUi.TopLeft((RectTransform)watch.transform, 316f, 570f, 250f, 64f);
        }

        private readonly List<RectTransform> _rows = new List<RectTransform>();

        private void BuildRank()
        {
            var n = _x.Parts.Count;
            var list = new GameObject("Points", typeof(RectTransform)).GetComponent<RectTransform>();
            list.SetParent(_stage, false);
            ClaimUi.TopLeft(list, 0f, 176f, 470f, 62f + n * 31f);
            UiKit.Plate(list, UiKit.Veil(0.07f));
            for (var i = 0; i <= n; i++)
            {
                var total = i == n;
                var pts = total ? _x.To - _x.From : _x.Parts[i].Points;
                var row = new GameObject("Row", typeof(RectTransform)).GetComponent<RectTransform>();
                row.SetParent(list, false);
                ClaimUi.TopLeft(row, 18f, 8f + i * 31f + (total ? 8f : 0f), 434f, total ? 38f : 30f);
                ClaimUi.Text(row, total ? "Total" : _x.Parts[i].Label, total ? 24 : 19, total ? Color.white : UiKit.Mute, total, 0f, 0f, 320f, total ? 38f : 30f);
                ClaimUi.Text(row, Signed(pts), total ? 28 : 20, Tone(pts), true, 314f, 0f, 120f, total ? 38f : 30f, TextAlignmentOptions.Right);
                row.gameObject.SetActive(false);
                _rows.Add(row);
            }

            var c = new Vector2(0.5f, 0.5f);
            Image Round(string name, Color col, Sprite s, float size)
            {
                var i = UiKit.Shape(_stage, name, col, s);
                i.type = Image.Type.Simple;
                i.preserveAspect = true;
                ClaimUi.Place(i.rectTransform, new Vector2(0f, 1f), c, new Vector2(RingX, -RingY), new Vector2(size, size));
                return i;
            }

            Round("Track", UiKit.Track(0f), Ring(), RingSize);
            _ring = Round("Ring", UiKit.SunYellow, Ring(), RingSize);
            _ring.type = Image.Type.Filled;
            _ring.fillMethod = Image.FillMethod.Radial360;
            _ring.fillOrigin = (int)Image.Origin360.Top;
            _ring.fillClockwise = true;
            _emblem = Round("Emblem", Color.white, RankClient.Emblem(_x.Tier), EmblemSize);
            _banner = UiKit.Big(_stage, string.Empty, 44, UiKit.SunYellow, TextAlignmentOptions.Center);
            ClaimUi.TopLeft((RectTransform)_banner.transform, RingX - 220f, 26f, 440f, 54f);
            _name = UiKit.Big(_stage, string.Empty, 46, Color.white, TextAlignmentOptions.Center);
            ClaimUi.TopLeft((RectTransform)_name.transform, RingX - 220f, 394f, 440f, 54f);
            _points = ClaimUi.Text(_stage, string.Empty, 28, Color.white, true, RingX - 220f, 446f, 440f, 38f, TextAlignmentOptions.Center);
            _next = ClaimUi.Text(_stage, string.Empty, 18, UiKit.Mute, false, RingX - 220f, 486f, 440f, 28f, TextAlignmentOptions.Center);
            _base = BaseOf(_x.From);
            _name.text = _x.Tier == 6 ? RankClient.Names[6] : RankClient.Name(_x.From);
            _next.text = RankClient.ToNext(_x.From);
            At(_x.From);
        }

        private static string Signed(int n) => n > 0 ? $"+{n}" : n < 0 ? $"-{-n}" : "0";
        private static Color Tone(int n) => n > 0 ? UiKit.Mint : n < 0 ? Down : UiKit.Mute;

        /// <summary>Where a step starts. Ace has no steps.</summary>
        public static int BaseOf(int pts) => pts >= 2000 ? 2000 : pts - pts % 100;

        private void At(float pts)
        {
            _ring.fillAmount = Mathf.Clamp01((pts - _base) / (_base >= 2000 ? 400f : 100f));
            _points.text = $"{Mathf.RoundToInt(pts):N0}";
        }

        // ------------------------------------------------------------------ the show (a click ends it)

        private IEnumerator Wait(float s)
        {
            for (var t = 0f; t < s && !_skip; t += Time.unscaledDeltaTime)
                yield return null;
        }

        private IEnumerator Play()
        {
            _skip = GameSettings.ReducedMotion;
#if UNITY_EDITOR || FALLRUSH_DEV_SERVER
            _skip |= System.Array.IndexOf(System.Environment.GetCommandLineArgs(), "-fallrushCalm") >= 0;
#endif
            GameAudio.Ui(GameAudio.UiCue.Whoosh);
            if (_x.Parts == null)
                yield break;
            yield return Wait(0.5f);
            for (var i = 0; i < _rows.Count; i++)
            {
                _rows[i].gameObject.SetActive(true);
                if (!_skip)
                {
                    UiMotion.SlideIn(_rows[i], new Vector2(-50f, 0f));
                    GameAudio.Ui(i == _rows.Count - 1 && _x.To > _x.From ? GameAudio.UiCue.Coin : GameAudio.UiCue.Tick);
                }

                yield return Wait(i == _rows.Count - 2 ? 0.4f : 0.24f);
            }

            yield return Wait(0.3f);
            yield return Climb();
            _next.text = _x.To == _x.From && _x.To == RankClient.TierOf(_x.To) * 400 && _x.To > 0 ? "Your rank is safe" : RankClient.ToNext(_x.To);
        }

        private IEnumerator Climb()
        {
            float at = _x.From;
            var up = _x.To > _x.From;
            while (Mathf.RoundToInt(at) != _x.To)
            {
                // one step at a time: fill (or empty) this ring, then the next one
                var edge = up ? _base >= 2000 ? int.MaxValue : _base + 100 : _base;
                var end = up ? Mathf.Min(_x.To, edge) : Mathf.Max(_x.To, edge);
                float a = at, s = Mathf.Clamp(Mathf.Abs(end - a) / 70f, 0.25f, 1.1f);
                for (var t = 0f; t < s && !_skip; t += Time.unscaledDeltaTime)
                {
                    At(Mathf.Lerp(a, end, UiMotion.EaseOut(t / s)));
                    yield return null;
                }

                at = end;
                At(at);
                if (end != edge || !up && _x.To == edge)
                    break;
                yield return Wait(0.18f);
                var was = RankClient.TierOf(up ? _base : edge);
                _base = BaseOf(up ? edge : edge - 1);
                Step(up, RankClient.TierOf(_base) != was);
                At(at);
                yield return Wait(0.5f);
            }
        }

        private void Step(bool up, bool tier)
        {
            _name.text = RankClient.Name(_base);
            _banner.color = up ? UiKit.SunYellow : Down;
            _banner.text = tier && up ? "NEW RANK" : up ? "RANK UP" : "RANK DOWN";
            _ring.color = up ? UiKit.SunYellow : Down;
            if (tier)
                _emblem.sprite = RankClient.Emblem(RankClient.TierOf(_base));
            if (_skip)
                return;
            UiMotion.Bump((RectTransform)_banner.transform);
            UiMotion.Bump((RectTransform)_name.transform);
            if (up)
            {
                UiMotion.Bump(_emblem.rectTransform);
                GameAudio.Ui(GameAudio.UiCue.Pop);
                StartCoroutine(Burst(tier ? 26 : 12));
                if (tier)
                    GameAudio.Play2D(GameAudio.Sfx.Confetti);
            }
            else
            {
                UiMotion.Shake(_emblem.rectTransform);
                GameAudio.Ui(GameAudio.UiCue.Whoosh);
            }
        }

        private IEnumerator Burst(int n)
        {
            Color[] cs = { UiKit.SunYellow, UiKit.Mint, UiKit.Magenta, UiKit.Sky };
            var bits = new RectTransform[n];
            for (var i = 0; i < n; i++)
            {
                var b = UiKit.Shape(_stage, "Bit", cs[i % cs.Length], UiKit.Flat);
                bits[i] = ClaimUi.Place(b.rectTransform, new Vector2(0f, 1f), new Vector2(0.5f, 0.5f), new Vector2(RingX, -RingY), new Vector2(9f, 16f));
            }

            _emblem.transform.SetAsLastSibling();
            for (var t = 0f; t < 1f && !_skip; t += Time.unscaledDeltaTime)
            {
                for (var i = 0; i < n; i++)
                {
                    var a = (i * 360f / n + i * 7f) * Mathf.Deg2Rad;
                    var d = (150f + 26f * (i % 4)) * UiMotion.EaseOut(t);
                    bits[i].anchoredPosition = new Vector2(RingX + Mathf.Cos(a) * d, -RingY + Mathf.Sin(a) * d - 90f * t * t);
                    bits[i].localRotation = Quaternion.Euler(0f, 0f, i * 40f + t * 320f);
                    bits[i].localScale = Vector3.one * (1f - t * t);
                }

                yield return null;
            }

            foreach (var b in bits)
                Destroy(b.gameObject);
        }

        private static Sprite Ring()
        {
            if (s_Ring != null)
                return s_Ring;
            const int size = 256;
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, false) { name = "UiRankRing", filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
            var px = new Color32[size * size];
            for (var y = 0; y < size; y++)
                for (var x = 0; x < size; x++)
                {
                    var d = Vector2.Distance(new Vector2(x + 0.5f, y + 0.5f), new Vector2(size / 2f, size / 2f));
                    px[y * size + x] = new Color32(255, 255, 255, (byte)(Mathf.Clamp01(126f - d + 0.5f) * Mathf.Clamp01(d - 113f + 0.5f) * 255f));
                }

            tex.SetPixels32(px);
            tex.Apply(false, true);
            return s_Ring = Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f);
        }
    }

#if UNITY_EDITOR || FALLRUSH_DEV_SERVER
    /// <summary>Local tests: presses a button after 4 s, as a click does.</summary>
    public sealed class TestPress : MonoBehaviour
    {
        public Button On;
        private float _t;

        private void Update()
        {
            _t += Time.unscaledDeltaTime;
            if (_t < 4f || On == null)
                return;
            Debug.Log("[test] pressing " + On.name);
            var b = On;
            On = null;
            b.onClick.Invoke();
        }
    }
#endif
}
