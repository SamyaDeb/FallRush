using System.Collections;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace FallRush.Client
{
    /// <summary>Your rank inside the match (docs/23 §8): a strip in the waiting room, and the points flying into the bar when you are out.</summary>
    public sealed class RankBar : MonoBehaviour
    {
        private Image _emblem;
        private TMP_Text _name, _points, _next;
        private Meter _bar;
        private int _shown = int.MinValue;

        private static RankBar Build(Transform parent, Vector2 size, float em, bool big)
        {
            var rt = new GameObject("RankBar", typeof(RectTransform)).GetComponent<RectTransform>();
            rt.SetParent(parent, false);
            rt.sizeDelta = size;
            var c = rt.gameObject.AddComponent<RankBar>();
            c._emblem = ClaimUi.Picture(rt, RankClient.Emblem(0), Color.white, 10f, (size.y - em) * 0.5f, em);
            var x = em + 22f;
            var w = size.x - x - 16f;
            c._name = ClaimUi.Text(rt, string.Empty, big ? 22 : 20, Color.white, true, x, 7f, w * 0.6f, 24f);
            c._name.font = UiKit.Display;
            c._points = ClaimUi.Text(rt, string.Empty, big ? 28 : 17, UiKit.SunYellow, true, x + w * 0.5f, big ? 1f : 8f, w * 0.5f, big ? 32f : 24f);
            c._points.alignment = TextAlignmentOptions.TopRight;
            c._points.font = UiKit.Display;
            c._bar = ClaimUi.Bar(rt, x, big ? 37f : 34f, w, big ? 10f : 8f, UiKit.SunYellow);
            c._next = ClaimUi.Text(rt, string.Empty, big ? 15 : 14, UiKit.Mute, false, x, big ? 49f : 44f, w, 22f);
            return c;
        }

        private void Put(int pts, int tier)
        {
            _emblem.sprite = RankClient.Emblem(tier);
            _name.text = tier == 6 ? RankClient.Names[6] : RankClient.Name(pts);
            _next.text = RankClient.ToNext(pts);
        }

        // ------------------------------------------------------------------ the waiting room

        public static RankBar Strip(Transform body)
        {
            var c = Build(body, new Vector2(376f, 70f), 58f, false);
            UiKit.Stretch(UiKit.Shape(c.transform, "Bg", UiKit.RowFill, UiKit.Flat).rectTransform);
            c.transform.GetChild(c.transform.childCount - 1).SetAsFirstSibling();
            var le = c.gameObject.AddComponent<LayoutElement>();
            le.minHeight = le.preferredHeight = 70f;
            c.gameObject.SetActive(false);
            return c;
        }

        /// <summary>Shows your rank; hides itself where ranks are off or the match gives none (a private room).</summary>
        public void Draw(bool counts)
        {
            var v = counts ? RankClient.Now : null;
            if (gameObject.activeSelf != (v != null))
                gameObject.SetActive(v != null);
            if (v == null || _shown == v.pts)
                return;
            _shown = v.pts;
            Put(v.pts, v.tier);
            _points.text = $"{v.pts:N0}";
            _bar.Jump(RankClient.Fill(v.pts));
        }

        // ------------------------------------------------------------------ the moment you are out

        public static void Show(Transform canvas, string matchHex, string result, int outlasted, bool played)
        {
            var v = RankClient.Now;
            int from = v.pts, to = played ? RankClient.After(v, result, outlasted) : v.pts, tier = v.tier;
            RankClient.Moved(matchHex, to);
            var c = Build(canvas, new Vector2(520f, 74f), 62f, true);
            UiKit.Plate((RectTransform)c.transform);
            ClaimUi.Place((RectTransform)c.transform, new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0f, -8f), new Vector2(520f, 74f)); // free here: the cards start at 85
            c.Put(from, tier);
            c._bar.Jump(RankClient.Fill(from));
            c._points.text = string.Empty;
            c.transform.SetAsLastSibling();
            UiMotion.SlideIn((RectTransform)c.transform, new Vector2(0f, 140f));
            c.StartCoroutine(c.Fly(from, to, played));
        }

        private IEnumerator Fly(int from, int to, bool played)
        {
            yield return new WaitForSecondsRealtime(0.7f);
            var d = to - from;
            _points.text = d > 0 ? $"+{d}" : d < 0 ? $"-{-d}" : "+0";
            _points.color = d > 0 ? UiKit.Mint : d < 0 ? UiKit.Hex(0xFF8FBE) : UiKit.Mute;
            UiMotion.Bump((RectTransform)_points.transform);
            GameAudio.Ui(d > 0 ? GameAudio.UiCue.Coin : GameAudio.UiCue.Tick);
            var steps = (to < 2000 ? to / 100 : 20) - (from < 2000 ? from / 100 : 20);
            if (steps > 0)
            {
                // fill this step, then start the next one
                _bar.Run(1f);
                yield return new WaitForSecondsRealtime(0.8f);
                _bar.Jump(0f);
                Put(to, RankClient.TierOf(to));
                UiMotion.Bump((RectTransform)_emblem.transform);
                GameAudio.Ui(GameAudio.UiCue.Pop);
                if (RankClient.TierOf(to) > RankClient.TierOf(from))
                    _next.text = $"<color=#FFD21F>New rank: {RankClient.Names[RankClient.TierOf(to)]}</color>";
            }
            else
                Put(to, RankClient.TierOf(to));

            _bar.Run(RankClient.Fill(to));
            if (!played)
                _next.text = "No points: you stood still";
            else if (d <= 0 && to == RankClient.TierOf(to) * 400)
                _next.text = "Your rank is safe";
            yield return new WaitForSecondsRealtime(6.5f);
            UiMotion.Hide((RectTransform)transform);
            Destroy(gameObject, 1f);
        }
    }
}
