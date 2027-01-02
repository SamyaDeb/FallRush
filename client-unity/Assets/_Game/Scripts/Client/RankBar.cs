using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace FallRush.Client
{
    /// <summary>Your rank inside the match (docs/23 §8): a strip in the waiting room. The points you got: <see cref="OutScreen"/>.</summary>
    public sealed class RankBar : MonoBehaviour
    {
        private Image _emblem;
        private TMP_Text _name, _points, _next;
        private Meter _bar;
        private int _shown = int.MinValue;

        private static RankBar Build(Transform parent, Vector2 size, float em)
        {
            var rt = new GameObject("RankBar", typeof(RectTransform)).GetComponent<RectTransform>();
            rt.SetParent(parent, false);
            rt.sizeDelta = size;
            var c = rt.gameObject.AddComponent<RankBar>();
            c._emblem = ClaimUi.Picture(rt, RankClient.Emblem(0), Color.white, 10f, (size.y - em) * 0.5f, em);
            var x = em + 22f;
            var w = size.x - x - 16f;
            c._name = ClaimUi.Text(rt, string.Empty, 20, Color.white, true, x, 7f, w * 0.6f, 24f);
            c._name.font = UiKit.Display;
            c._points = ClaimUi.Text(rt, string.Empty, 17, UiKit.SunYellow, true, x + w * 0.5f, 8f, w * 0.5f, 24f);
            c._points.alignment = TextAlignmentOptions.TopRight;
            c._points.font = UiKit.Display;
            c._bar = ClaimUi.Bar(rt, x, 34f, w, 8f, UiKit.SunYellow);
            c._next = ClaimUi.Text(rt, string.Empty, 14, UiKit.Mute, false, x, 44f, w, 22f);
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
            var c = Build(body, new Vector2(376f, 70f), 58f);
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
    }
}
