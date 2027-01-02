using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace FallRush.Client
{
    /// <summary>
    /// The game's picture fills the whole phone, also under the notch. What hangs on the left or right side of a canvas moves in by the
    /// notch's width, and what fills the screen (veils, flashes) stays full. It moves the anchors, so the screens' own positions and
    /// animations keep working.
    /// </summary>
    public sealed class TouchEdges : MonoBehaviour
    {
        private readonly Dictionary<RectTransform, int> _hung = new Dictionary<RectTransform, int>(); // −1 left, 1 right
        private readonly List<RectTransform> _gone = new List<RectTransform>();
        private Vector2 _edges;
        private float _next;
        private int _children = -1;

        private void LateUpdate()
        {
            if (Time.unscaledTime < _next && transform.childCount == _children)
                return;
            _next = Time.unscaledTime + 0.25f;
            _children = transform.childCount;
            Apply(TouchDevice.Edges());
        }

        public void Apply(Vector2 edges)
        {
            if (edges != _edges)
            {
                _edges = edges;
                foreach (var kv in _hung)
                    if (kv.Key == null)
                        _gone.Add(kv.Key);
                    else
                        Hang(kv.Key, kv.Value);
                foreach (var rt in _gone)
                    _hung.Remove(rt);
                _gone.Clear();
            }

            if (edges != Vector2.zero)
                Look(transform, 0);
        }

        private void Look(Transform parent, int depth)
        {
            for (var i = 0; i < parent.childCount; i++)
            {
                if (!(parent.GetChild(i) is RectTransform rt))
                    continue;
                var side = SideOf(rt.anchorMin.x, rt.anchorMax.x);
                if (side != 0)
                {
                    _hung[rt] = side;
                    Hang(rt, side);
                }
                else if (depth < 3 && rt.anchorMin == Vector2.zero && rt.anchorMax == Vector2.one && rt.localScale == Vector3.one && rt.GetComponent<LayoutGroup>() == null)
                    Look(rt, depth + 1); // fills the screen: its own sides are the screen's sides
            }
        }

        /// <summary>Pure: does it hang on the left (−1) or right (1) side? 0 = in the middle, stretched, or moved already.</summary>
        public static int SideOf(float min, float max) => min == max ? min == 0f ? -1 : min == 1f ? 1 : 0 : 0;

        private void Hang(RectTransform rt, int side)
        {
            var x = side < 0 ? _edges.x : 1f - _edges.y;
            rt.anchorMin = new Vector2(x, rt.anchorMin.y);
            rt.anchorMax = new Vector2(x, rt.anchorMax.y);
        }
    }
}
