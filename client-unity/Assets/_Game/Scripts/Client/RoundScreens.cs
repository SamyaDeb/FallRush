using System.Collections.Generic;
using FallRush.Shared;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace FallRush.Client
{
    /// <summary>The new look's own match pieces (docs/24 §4): the full-screen round intro, your live place, who fell.</summary>
    public sealed class RoundScreens
    {
        private readonly RectTransform _intro, _placeRoot, _placePlate, _feed;
        private readonly Image[] _ticks = new Image[4];
        private readonly TMP_Text[] _tickNames = new TMP_Text[4];
        private readonly TMP_Text _mode, _name, _goal, _tip, _place, _placeLine, _count;
        private readonly List<(RectTransform Root, float Until, string Who)> _rows = new List<(RectTransform, float, string)>();
        private float _countAt = -10f, _nextPlace;
        private int _shownPlace;

        public RoundScreens(RectTransform canvas)
        {
            _intro = Group(canvas, "RoundIntro");
            UiKit.Stretch(_intro);
            var shade = UiKit.Shape(_intro, "Shade", new Color(UiKit.Plum.r, UiKit.Plum.g, UiKit.Plum.b, 1f), UiKit.FadeUp);
            shade.type = Image.Type.Simple;
            shade.rectTransform.anchorMin = Vector2.zero;
            shade.rectTransform.anchorMax = new Vector2(1f, 0.85f);
            shade.rectTransform.offsetMin = shade.rectTransform.offsetMax = Vector2.zero;
            for (var i = 0; i < 4; i++)
            {
                _ticks[i] = UiKit.Shape(_intro, "Tick", Color.white, UiKit.Flat);
                Place(_ticks[i].rectTransform, new Vector2(0f, 1f), new Vector2(48f + i * 92f, -36f), new Vector2(86f, 6f));
                _tickNames[i] = Text(_intro, $"Round {i + 1}", 15, Color.white);
                Place((RectTransform)_tickNames[i].transform, new Vector2(0f, 1f), new Vector2(48f + i * 92f, -47f), new Vector2(86f, 22f));
            }

            _mode = Text(_intro, string.Empty, 24, UiKit.SunYellow, true);
            Place((RectTransform)_mode.transform, Vector2.zero, new Vector2(48f, 232f), new Vector2(700f, 32f));
            _name = UiKit.Big(_intro, string.Empty, 104, Color.white);
            Place((RectTransform)_name.transform, Vector2.zero, new Vector2(46f, 134f), new Vector2(1100f, 100f));
            _goal = Text(_intro, string.Empty, 28, Color.white, true);
            Place((RectTransform)_goal.transform, Vector2.zero, new Vector2(48f, 98f), new Vector2(900f, 36f));
            var keys = UiKit.Row(_intro, 34f, 7f);
            keys.GetComponent<LayoutElement>().ignoreLayout = true;
            keys.GetComponent<HorizontalLayoutGroup>().childForceExpandHeight = false;
            Place(keys, Vector2.zero, new Vector2(48f, 50f), new Vector2(900f, 34f));
            foreach (var k in TouchDevice.On ? new[] { "Left thumb", "*Move", "Right thumb", "*Look", "JUMP", "*", "DIVE", "*Dive further" } : new[] { "W", "A", "S", "D", "*Move", "Space", "*Jump", "Shift", "*Dive further" })
                if (k[0] == '*')
                {
                    var t = Text(keys, k.Substring(1), 17, Color.white);
                    t.GetComponent<LayoutElement>().ignoreLayout = false;
                    t.margin = new Vector4(3f, 0f, 14f, 0f);
                }
                else
                    UiKit.Keycap(keys, k, 16, 32f);
            _tip = Text(_intro, string.Empty, 17, UiKit.Mute);
            _tip.alignment = TextAlignmentOptions.BottomRight;
            Place((RectTransform)_tip.transform, new Vector2(1f, 0f), new Vector2(-48f, 54f), new Vector2(520f, 50f));
            _intro.gameObject.SetActive(false);
            IntroUp = false;

            _count = UiKit.Big(canvas, string.Empty, 210, UiKit.SunYellow, TextAlignmentOptions.Center);
            Place((RectTransform)_count.transform, new Vector2(0.5f, 0.5f), new Vector2(0f, 120f), new Vector2(900f, 230f));
            _count.gameObject.SetActive(false);

            _placeRoot = Group(canvas, "Place");
            Place(_placeRoot, TouchDevice.On ? new Vector2(0f, 1f) : Vector2.zero, TouchDevice.On ? new Vector2(24f, -104f) : new Vector2(24f, 66f), new Vector2(420f, 126f)); // on a phone the left thumb is down there
            _place = UiKit.Big(_placeRoot, string.Empty, 88, Color.white, TextAlignmentOptions.BottomLeft);
            Place((RectTransform)_place.transform, Vector2.zero, new Vector2(2f, 30f), new Vector2(420f, 92f));
            _placeLine = Text(_placeRoot, string.Empty, 20, UiKit.Mint, true);
            _placePlate = Group(_placeRoot, "Line");
            Place(_placePlate, Vector2.zero, Vector2.zero, new Vector2(200f, 32f));
            UiKit.Plate(_placePlate);
            _placeLine.transform.SetParent(_placePlate, false);
            UiKit.Stretch((RectTransform)_placeLine.transform);
            _placeLine.margin = new Vector4(12f, 0f, 16f, 0f);
            _placeRoot.gameObject.SetActive(false);

            _feed = Group(canvas, "Feed");
            Place(_feed, Vector2.one, new Vector2(-20f, -20f), new Vector2(420f, 200f));
            var v = _feed.gameObject.AddComponent<VerticalLayoutGroup>();
            v.spacing = 4;
            v.childAlignment = TextAnchor.UpperRight;
            v.childControlWidth = v.childControlHeight = true;
            v.childForceExpandWidth = v.childForceExpandHeight = false;
        }

        private static RectTransform Group(Transform parent, string name)
        {
            var rt = new GameObject(name, typeof(RectTransform)).GetComponent<RectTransform>();
            rt.SetParent(parent, false);
            return rt;
        }

        private static void Place(RectTransform r, Vector2 anchor, Vector2 pos, Vector2 size)
        {
            r.anchorMin = r.anchorMax = r.pivot = anchor;
            r.anchoredPosition = pos;
            r.sizeDelta = size;
        }

        private static TMP_Text Text(Transform parent, string s, int size, Color c, bool bold = false)
        {
            var t = UiKit.Label(parent, s, size, c, bold ? FontStyle.Bold : FontStyle.Normal);
            t.alignment = TextAlignmentOptions.Left;
            t.textWrappingMode = TextWrappingModes.NoWrap;
            t.GetComponent<LayoutElement>().ignoreLayout = true;
            return t;
        }

        public bool IntroOpen => _intro.gameObject.activeSelf;

        /// <summary>The round's title screen covers the bottom left, where the stick rests (<see cref="TouchControls"/>).</summary>
        public static bool IntroUp { get; private set; }

        /// <summary>The full-screen intro; <paramref name="map"/> null closes it.</summary>
        public void Intro(string map, string mode, string goal, string tip, int round)
        {
            var on = map != null;
            if (_intro.gameObject.activeSelf != on)
                _intro.gameObject.SetActive(on);
            IntroUp = on;
            if (!on || _name.text == map.ToUpperInvariant() && _goal.text == goal)
                return;
            _name.text = map.ToUpperInvariant();
            _mode.text = mode;
            _goal.text = goal;
            _tip.text = tip;
            for (var i = 0; i < 4; i++)
            {
                _ticks[i].color = i < round ? UiKit.SunYellow : new Color(1f, 1f, 1f, 0.45f);
                _tickNames[i].color = new Color(1f, 1f, 1f, i == round - 1 ? 1f : 0.7f);
            }

            if (!GameSettings.ReducedMotion)
                UiMotion.SlideFrom((RectTransform)_name.transform, new Vector2(-60f, 0f));
        }

        /// <summary>3, 2, 1, then GO: big and quick.</summary>
        public void Count(string s)
        {
            _count.text = s;
            _count.color = s.Length > 1 ? UiKit.Mint : UiKit.SunYellow;
            _countAt = Time.unscaledTime;
            _count.gameObject.SetActive(true);
        }

        public void HideCount() => _count.gameObject.SetActive(false);

        public void Place_(int place, int through)
        {
            var on = place > 0;
            if (_placeRoot.gameObject.activeSelf != on)
                _placeRoot.gameObject.SetActive(on);
            if (!on || Time.unscaledTime < _nextPlace && _shownPlace > 0)
                return;
            _nextPlace = Time.unscaledTime + 0.35f; // two players side by side would make it flicker
            var inside = place <= through;
            if (place != _shownPlace)
                _place.text = $"{place}<size=42%>{Suffix(place)}</size>";
            _shownPlace = place;
            _placeLine.text = inside ? $"You are in the top {through}" : $"The top {through} go through";
            _placeLine.color = inside ? UiKit.Mint : UiKit.Hex(0xFF8FBE);
            _placePlate.sizeDelta = new Vector2(Mathf.Ceil(_placeLine.preferredWidth + 30f), 32f);
        }

        private static string Suffix(int n) => n % 100 is 11 or 12 or 13 ? "th" : (n % 10) switch { 1 => "st", 2 => "nd", 3 => "rd", _ => "th" };

        /// <summary>Is this player's line still on screen? (falling and being out arrive as two events)</summary>
        public bool Said(string who) => _rows.Exists(r => r.Who == who);

        public void Say(string who, string what, bool good)
        {
            while (_rows.Count >= 4)
            {
                Object.Destroy(_rows[0].Root.gameObject);
                _rows.RemoveAt(0);
            }

            var row = UiKit.Row(_feed, 32f, 6f, TextAnchor.MiddleRight);
            row.GetComponent<HorizontalLayoutGroup>().padding = new RectOffset(12, 12, 0, 0);
            var bg = UiKit.Shape(row, "Bg", UiKit.Plum, UiKit.Flat);
            UiKit.Stretch(bg.rectTransform);
            var a = UiKit.Label(row, who.Replace("<", string.Empty), 16, good ? UiKit.Mint : Color.white, FontStyle.Bold, 30);
            var b = UiKit.Label(row, what, 16, UiKit.Mute, FontStyle.Normal, 30);
            a.textWrappingMode = b.textWrappingMode = TextWrappingModes.NoWrap;
            _rows.Add((row, Time.unscaledTime + 5f, who));
        }

        public void ClearFeed()
        {
            foreach (var r in _rows)
                Object.Destroy(r.Root.gameObject);
            _rows.Clear();
        }

        public void Tick()
        {
            while (_rows.Count > 0 && Time.unscaledTime > _rows[0].Until)
            {
                Object.Destroy(_rows[0].Root.gameObject);
                _rows.RemoveAt(0);
            }

            if (!_count.gameObject.activeSelf)
                return;
            var t = Time.unscaledTime - _countAt;
            _count.transform.localScale = Vector3.one * (GameSettings.ReducedMotion ? 1f : 1f + 0.55f * Mathf.Pow(1f - Mathf.Clamp01(t / 0.22f), 2f));
            _count.alpha = Mathf.Clamp01((1f - t) / 0.25f);
            if (t > 1f)
                HideCount();
        }

        // ------------------------------------------------------------------ where everybody is

        /// <summary>Metres along the course line of the nearest point to <paramref name="p"/>.</summary>
        public static float Along(Vector3[] line, Vector3 p)
        {
            float best = float.MaxValue, at = 0f, run = 0f;
            for (var i = 1; i < line.Length; i++)
            {
                var d = line[i] - line[i - 1];
                var len = d.magnitude;
                if (len < 0.001f)
                    continue;
                var t = Mathf.Clamp01(Vector3.Dot(p - line[i - 1], d) / (len * len));
                var gap = (p - (line[i - 1] + d * t)).sqrMagnitude;
                if (gap < best)
                {
                    best = gap;
                    at = run + t * len;
                }

                run += len;
            }

            return at;
        }
    }
}
