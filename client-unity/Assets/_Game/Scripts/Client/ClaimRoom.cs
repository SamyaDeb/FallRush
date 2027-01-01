using System;
using System.Collections;
using System.Collections.Generic;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace FallRush.Client
{
    /// <summary>
    /// You Claim (docs/22 §2–3): the chest on the play menu with the next mission, and its room: missions on the left, the big
    /// chest on the right. Claim drops a prize into the chest; three taps open it; capsules fly out and each holds something.
    /// Tumble has his own entrance. The server decides what is ready and what is yours (<see cref="MissionsClient"/>); this
    /// is only the show. Everything can be skipped, and is short and calm with reduced motion.
    /// </summary>
    public sealed class ClaimRoom : MonoBehaviour
    {
        private enum Where : byte { Away, Hub, Room }
        private enum Stage : byte { Idle, Burst, Capsules, Show }

        private Camera _cam;
        private RushlingRing _ring;
        private RectTransform _canvas, _group, _hub, _hubCard, _hubBadge, _panel, _rows, _roomBadge;
        private TMP_Text _hubBadgeText, _roomBadgeText, _hubTitle, _hubCount, _say, _slam;
        private UiKit.Card _card, _nextCard;
        private Meter _hubMeter;
        private Button _hubChest, _roomChest, _openAll, _skipBtn, _done, _asTumble, _later;
        private Button[] _tabs;
        private ClaimChest _chest;
        private Transform _stand;
        private Action _refresh;

        private Where _where = Where.Away;
        private Stage _stage = Stage.Idle;
        private int _hits, _tab;
        private bool _skip, _dirty = true;
        private float _shake, _idleSince, _sayUntil;
        private Vector3 _camAt;
        private readonly List<Cap> _caps = new List<Cap>();
        private readonly HashSet<string> _asking = new HashSet<string>();
        private readonly Dictionary<string, float> _shown = new Dictionary<string, float>();
        private RushlingVisuals _tumble;
        private Transform _floor;
        private Coroutine _run;

        private const float ChestDepth = 8.6f, CapDepth = 6.4f, PanelW = 556f;
        private static readonly string[] Empty = { "Nope. Nothing in here", "Still empty", "It says no", "Play a match to feed it", "Dust. And a smell" };

        private sealed class Cap
        {
            public MissionsClient.Prize Prize;
            public Transform Top, Bottom, Item, Sock;
            public RectTransform Hit, Label;
            public Button Wear;
            public Vector2 From, To; // canvas pixels
            public float Born, OpenedAt = -1f;
            public bool Joke, Out;
        }

        public static ClaimRoom Create(RectTransform canvas, RectTransform hubGroup, Camera cam, RushlingRing ring, Action open, Action back, Action refresh)
        {
            var r = canvas.gameObject.AddComponent<ClaimRoom>();
            r._canvas = canvas;
            r._cam = cam;
            r._camAt = cam.transform.position;
            r._ring = ring;
            r._refresh = refresh;
            r._chest = ClaimChest.Create(null);
            r._stand = ClaimChest.Drawn(null, "ClaimStand", ClaimShapes.Stand, 0.05f).transform;
            r.BuildHub(hubGroup, open);
            r.BuildRoom(back);
            r.SetWhere(Where.Away);
            MissionsClient.Changed += r.MarkDirty;
            return r;
        }

        private void OnDestroy()
        {
            MissionsClient.Changed -= MarkDirty;
            if (_chest != null)
                Destroy(_chest.gameObject);
        }

        private void MarkDirty() => _dirty = true;

        public RectTransform Group => _group;

        // ------------------------------------------------------------------ canvas pixels → world

        private float W => _canvas.rect.width;
        private float H => _canvas.rect.height;
        private float StageX => (24f + PanelW + W) * 0.5f;

        /// <summary>The world point <paramref name="depth"/> metres in front of the camera under a canvas point (from the bottom left).</summary>
        private Vector3 At(float x, float y, float depth)
        {
            var h = Mathf.Tan(_cam.fieldOfView * 0.5f * Mathf.Deg2Rad) * depth;
            var t = _cam.transform;
            return _camAt + t.forward * depth + t.right * ((x / W * 2f - 1f) * h * _cam.aspect) + t.up * ((y / H * 2f - 1f) * h);
        }

        /// <summary>Metres per canvas pixel at a depth.</summary>
        private float Px(float depth) => 2f * Mathf.Tan(_cam.fieldOfView * 0.5f * Mathf.Deg2Rad) * depth / H;

        private float FaceCam(Vector3 p)
        {
            var d = _camAt - p;
            return Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg;
        }

        // ------------------------------------------------------------------ building

        private static Button Invisible(Transform parent, UnityEngine.Events.UnityAction a)
        {
            var img = UiKit.Shape(parent, "Tap", new Color(1f, 1f, 1f, 0f), null, false, true);
            var b = img.gameObject.AddComponent<Button>();
            b.transition = Selectable.Transition.None;
            b.onClick.AddListener(a);
            return b;
        }

        private static RectTransform Badge(Transform parent, out TMP_Text text)
        {
            var b = UiKit.Shape(parent, "Badge", UiKit.Ink, UiKit.Circle);
            b.type = Image.Type.Simple;
            var f = UiKit.Shape(b.transform, "Fill", UiKit.Magenta, UiKit.Circle);
            f.type = Image.Type.Simple;
            UiKit.Stretch(f.rectTransform, 3f);
            text = UiKit.Label(f.transform, "1", 20, Color.white, FontStyle.Bold);
            text.font = UiKit.Display;
            UiKit.Stretch((RectTransform)text.transform);
            b.rectTransform.sizeDelta = new Vector2(38f, 38f);
            return b.rectTransform;
        }

        private void BuildHub(RectTransform hubGroup, Action open)
        {
            _hub = new GameObject("ClaimHub", typeof(RectTransform)).GetComponent<RectTransform>();
            _hub.SetParent(hubGroup, false);
            _hub.SetSiblingIndex(0);
            UiKit.Stretch(_hub);
            _hubChest = Invisible(_hub, () => open());
            ClaimUi.Place((RectTransform)_hubChest.transform, new Vector2(1f, 0f), new Vector2(0.5f, 0.5f), new Vector2(-140f, 232f), new Vector2(200f, 180f));
            var name = UiKit.Shout(_hub, "YOU CLAIM", 30, UiKit.SunYellow);
            ClaimUi.Place((RectTransform)name.transform, new Vector2(1f, 0f), new Vector2(0.5f, 0.5f), new Vector2(-140f, 144f), new Vector2(240f, 40f));
            _hubBadge = Badge(_hub, out _hubBadgeText);
            ClaimUi.Place(_hubBadge, new Vector2(1f, 0f), new Vector2(0.5f, 0.5f), new Vector2(-66f, 296f), new Vector2(40f, 40f));

            _nextCard = UiKit.MakeCard(_hub, UiKit.CardSize.S, UiKit.CardHue.Lemon, "NEXT MISSION", new Vector2(470f, 96f), UiIcon.Trophy);
            _hubCard = _nextCard.Root;
            ClaimUi.Place(_hubCard, Vector2.zero, Vector2.zero, new Vector2(24f, 14f), new Vector2(470f, 96f));
            Destroy(_nextCard.Body.GetComponent<VerticalLayoutGroup>());
            _hubTitle = ClaimUi.Text(_nextCard.Body, string.Empty, 17, UiKit.Ink, true, 14f, 5f, 320f, 24f);
            _hubMeter = ClaimUi.Bar(_nextCard.Body, 14f, 33f, 250f, 15f, UiKit.Mint);
            _hubCount = ClaimUi.Text(_nextCard.Body, string.Empty, 14, UiKit.Grape, true, 274f, 30f, 70f, 20f);
            var all = ClaimUi.SmallButton(_nextCard.Body, "See all", UiKit.SunYellow, 17, () => open());
            ClaimUi.TopLeft((RectTransform)all.transform, 350f, 8f, 100f, 40f);
        }

        private void BuildRoom(Action back)
        {
            _group = new GameObject("Claim", typeof(RectTransform), typeof(CanvasGroup)).GetComponent<RectTransform>();
            _group.SetParent(_canvas, false);
            UiKit.Stretch(_group);

            _roomChest = Invisible(_group, OnChest);
            _roomBadge = Badge(_group, out _roomBadgeText);

            var head = UiKit.Shout(_group, "YOU CLAIM", 52, UiKit.SunYellow);
            head.name = "Head";
            ClaimUi.Place((RectTransform)head.transform, new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0f, -14f), new Vector2(520f, 66f));
            var b = ClaimUi.SmallButton(_group, "Back", UiKit.Cream, 20, () => back());
            ClaimUi.TopLeft((RectTransform)b.transform, 24f, 22f, 110f, 46f);

            _card = UiKit.MakeCard(_group, UiKit.CardSize.M, UiKit.CardHue.Grape, string.Empty, new Vector2(PanelW, 600f));
            _panel = _card.Root;
            _panel.anchorMin = new Vector2(0f, 0f);
            _panel.anchorMax = new Vector2(0f, 1f);
            _panel.pivot = new Vector2(0f, 0.5f);
            _panel.offsetMin = new Vector2(24f, 18f);
            _panel.offsetMax = new Vector2(24f + PanelW, -88f);
            Destroy(_card.Body.GetComponent<VerticalLayoutGroup>());
            _tabs = new[]
            {
                ClaimUi.SmallButton(_card.Ribbon, "MISSIONS", UiKit.SunYellow, 18, () => Tab(0)),
                ClaimUi.SmallButton(_card.Ribbon, "MY STUFF", UiKit.Cream, 18, () => Tab(1)),
            };
            for (var i = 0; i < 2; i++)
                ClaimUi.Place((RectTransform)_tabs[i].transform, new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(12f + i * 152f, 1f), new Vector2(144f, 32f));
            _rows = new GameObject("Rows", typeof(RectTransform)).GetComponent<RectTransform>();
            _rows.SetParent(_card.Body, false);
            UiKit.Stretch(_rows);

            _say = UiKit.Shout(_group, string.Empty, 28, Color.white);
            _openAll = ClaimUi.SmallButton(_group, "Open all", UiKit.SkyLight, 19, () => { _skip = true; Burst(true); });
            _skipBtn = ClaimUi.SmallButton(_group, "Skip", UiKit.SkyLight, 19, () => _skip = true);
            _done = ClaimUi.SmallButton(_group, "DONE", UiKit.SunYellow, 24, Finish);
            _asTumble = ClaimUi.SmallButton(_group, "PLAY AS TUMBLE", UiKit.SunYellow, 26, () => EndShow(true));
            _later = ClaimUi.SmallButton(_group, "Later", UiKit.SkyLight, 20, () => EndShow(false));
            _slam = UiKit.Shout(_group, "TUMBLE", 170, UiKit.SunYellow);
            _slam.characterSpacing = 6f;
            foreach (var x in new Component[] { _openAll, _skipBtn, _done, _asTumble, _later, _slam })
                x.gameObject.SetActive(false);
        }

        // ------------------------------------------------------------------ where the chest is

        public void OnPage(bool hub, bool room)
        {
            var w = room ? Where.Room : hub ? Where.Hub : Where.Away;
            if (w != _where)
                SetWhere(w);
        }

        private void SetWhere(Where w)
        {
            if (_where == Where.Room && w != Where.Room)
                ResetStage();
            _where = w;
            _idleSince = Time.unscaledTime;
            if (w == Where.Room)
            {
                _tab = 0;
                _shown.Clear();
                Say(string.Empty);
                MissionsClient.Refresh();
            }
            else
                _ring.Hold(null);
            _dirty = true;
            Layout();
        }

        private void ResetStage()
        {
            if (_run != null)
                StopCoroutine(_run);
            _run = null;
            foreach (var c in _caps)
                Drop(c);
            _caps.Clear();
            _chest.Close(true);
            _hits = 0;
            _stage = Stage.Idle;
            _skip = false;
            _shake = 0f;
            _cam.transform.position = _camAt;
            if (_tumble != null)
                _tumble.SetVisible(false);
            if (_floor != null)
                _floor.gameObject.SetActive(false);
            foreach (var x in new Component[] { _openAll, _skipBtn, _done, _asTumble, _later, _slam })
                x.gameObject.SetActive(false);
            _panel.gameObject.SetActive(true);
            _group.Find("Head").gameObject.SetActive(true);
        }

        private void Layout()
        {
            var on = MissionsClient.On && _where != Where.Away;
            if (_chest.gameObject.activeSelf != on)
                _chest.gameObject.SetActive(on);
            var hub = _where == Where.Hub && MissionsClient.On;
            if (_hub.gameObject.activeSelf != hub)
                _hub.gameObject.SetActive(hub);
            var room = _where == Where.Room;
            if (_stand.gameObject.activeSelf != room)
                _stand.gameObject.SetActive(room);
            if (!on)
                return;
            if (room)
            {
                var k = 250f * Px(ChestDepth) / (ClaimShapes.HalfW * 2f);
                var feet = At(StageX - 78f, H * 0.29f, ChestDepth);
                _chest.Place(feet, FaceCam(feet), k);
                _stand.SetPositionAndRotation(feet + _cam.transform.up * -0.05f, Quaternion.identity);
                _stand.localScale = Vector3.one * k;
                _ring.Hold(At(W - 138f, H * 0.24f, ChestDepth - 1f), 1.3f);
                var c = new Vector2(StageX - 78f, H * 0.29f + 120f);
                ClaimUi.Place((RectTransform)_roomChest.transform, Vector2.zero, new Vector2(0.5f, 0.5f), c, new Vector2(320f, 270f));
                ClaimUi.Place(_roomBadge, Vector2.zero, new Vector2(0.5f, 0.5f), c + new Vector2(146f, 112f), new Vector2(46f, 46f));
                var mid = _stage == Stage.Show ? W * 0.5f : StageX;
                ClaimUi.Place((RectTransform)_say.transform, Vector2.zero, new Vector2(0.5f, 0.5f), new Vector2(mid, _stage == Stage.Show ? H - 60f : 108f), new Vector2(660f, 44f));
                ClaimUi.Place((RectTransform)_openAll.transform, Vector2.zero, new Vector2(0.5f, 0.5f), new Vector2(StageX, 52f), new Vector2(150f, 46f));
                ClaimUi.Place((RectTransform)_skipBtn.transform, new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(-24f, 24f), new Vector2(110f, 46f));
                ClaimUi.Place((RectTransform)_done.transform, Vector2.zero, new Vector2(0.5f, 0.5f), new Vector2(StageX, 52f), new Vector2(190f, 58f));
                ClaimUi.Place((RectTransform)_asTumble.transform, new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(-80f, 22f), new Vector2(330f, 68f));
                ClaimUi.Place((RectTransform)_later.transform, new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(180f, 30f), new Vector2(130f, 52f));
            }
            else
            {
                var k = 128f * Px(ChestDepth) / (ClaimShapes.HalfW * 2f);
                var feet = At(W - 140f, 172f, ChestDepth);
                _chest.Place(feet, FaceCam(feet) + 8f, k);
            }
        }

        // ------------------------------------------------------------------ frame

        private void Update()
        {
            Layout();
            if (_dirty)
            {
                _dirty = false;
                RefreshHub();
                if (_where == Where.Room)
                    RefreshRows();
                _refresh?.Invoke();
            }

            if (_where == Where.Away)
                return;
            _chest.Eager = _stage == Stage.Idle && _hits == 0 && MissionsClient.Badge > 0;
            var asleep = _stage == Stage.Idle && _hits == 0 && MissionsClient.InChest == 0 && Time.unscaledTime - _idleSince > (_where == Where.Room ? 14f : 20f) && !_chest.Eager;
            if (asleep != _chest.Asleep)
            {
                _chest.Asleep = asleep;
                if (asleep && _where == Where.Room)
                    Say("Zzz... zzz...");
            }

            if (_where != Where.Room)
                return;
            if (!asleep && _sayUntil > 0f && Time.unscaledTime > _sayUntil)
                Say(Hint());
            var badge = _stage == Stage.Idle && MissionsClient.InChest > 0;
            if (_roomBadge.gameObject.activeSelf != badge)
                _roomBadge.gameObject.SetActive(badge);
            var openAll = _stage == Stage.Idle && MissionsClient.InChest > 0;
            if (_openAll.gameObject.activeSelf != openAll)
                _openAll.gameObject.SetActive(openAll);
            foreach (var c in _caps)
                Drive(c);
            if (_stage == Stage.Show)
                return; // the show moves the camera itself
            Shake();
        }

        private void Shake()
        {
            _shake = Mathf.Max(0f, _shake - Time.unscaledDeltaTime * 1.9f);
            var a = GameSettings.ReducedMotion ? 0f : _shake * _shake * 0.3f;
            var t = Time.unscaledTime;
            _cam.transform.position = _camAt + new Vector3(Mathf.Sin(t * 71f), Mathf.Sin(t * 57f + 1f), 0f) * a;
        }

        private void Say(string text, float seconds = 0f)
        {
            _say.text = text;
            _sayUntil = seconds > 0f ? Time.unscaledTime + seconds : 0f;
            if (seconds > 0f)
                UiMotion.Bump((RectTransform)_say.transform);
            if (text.Length == 0)
                _sayUntil = Time.unscaledTime;
        }

        private string Hint() => _stage != Stage.Idle ? _say.text : MissionsClient.InChest > 0 ? (_hits == 0 ? "Tap the chest!" : "Again!")
            : MissionsClient.ReadyCount > 0 ? "Press CLAIM to fill the chest" : MissionsClient.Waiting ? "Counting your last match..." : MissionsClient.Offline ? "No connection: last known progress" : " ";

        // ------------------------------------------------------------------ the play menu

        private void RefreshHub()
        {
            var n = MissionsClient.Badge;
            _hubBadge.gameObject.SetActive(n > 0);
            _hubBadgeText.text = _roomBadgeText.text = n.ToString();
            _roomBadgeText.text = MissionsClient.InChest.ToString();
            var m = MissionsClient.Next(MissionsClient.Now);
            if (MissionsClient.InChest > 0)
                (_hubTitle.text, _hubCount.text) = ("A prize waits in your chest!", string.Empty);
            else if (m == null)
                (_hubTitle.text, _hubCount.text) = ("All done for today", string.Empty);
            else
            {
                _hubTitle.text = m.Ready ? $"Claim: {m.title}" : m.title;
                _hubCount.text = $"{m.have} / {m.goal}";
            }

            _nextCard.Title.text = MissionsClient.Waiting ? "COUNTING YOUR LAST MATCH" : n > 0 ? "SOMETHING IS READY" : "NEXT MISSION";
            _hubMeter.Run(MissionsClient.InChest > 0 || m == null ? 1f : m.have / (float)Mathf.Max(1, m.goal), 0.3f);
        }

        // ------------------------------------------------------------------ the list

        private void Tab(int i)
        {
            _tab = i;
            _idleSince = Time.unscaledTime;
            _shown.Clear();
            RefreshRows();
        }

        private static RectTransform RowBox(Transform parent, float y, float w, float h, Color fill, Color rim)
        {
            var r = UiKit.Shape(parent, "Row", rim, UiKit.RoundS);
            ClaimUi.TopLeft(r.rectTransform, 14f, y, w, h);
            var f = UiKit.Shape(r.transform, "Fill", fill, UiKit.RoundS);
            UiKit.Stretch(f.rectTransform, 2f);
            return r.rectTransform;
        }

        private void RefreshRows()
        {
            for (var i = _rows.childCount - 1; i >= 0; i--)
                Destroy(_rows.GetChild(i).gameObject);
            for (var i = 0; i < 2; i++)
                _tabs[i].transform.Find("Face/Fill").GetComponent<Image>().color = i == _tab ? UiKit.SunYellow : UiKit.Cream;
            var v = MissionsClient.Now;
            if (v == null)
                return;
            // the list always fits: rows shrink a little on low, wide screens
            var space = _panel.rect.height - 70f;
            var k = Mathf.Clamp(space / 505f, 0.8f, 1.12f);
            if (_tab == 0)
                MissionRows(v, k);
            else
                StuffRows(v, k);
        }

        private Meter BarOf(Transform row, MissionsClient.Mission m, float x, float y, float w, float h)
        {
            var bar = ClaimUi.Bar(row, x, y, w, h, m.Claimed ? UiKit.Hex(0xA9E5D1) : m.Ready ? UiKit.SunYellow : UiKit.Mint);
            var to = m.have / (float)Mathf.Max(1, m.goal);
            bar.Jump(_shown.TryGetValue(m.id, out var was) ? was : 0f);
            bar.Run(to, _shown.ContainsKey(m.id) ? 0f : 0.15f);
            _shown[m.id] = to;
            return bar;
        }

        private void ClaimButton(Transform row, MissionsClient.Mission m, float x, float y, float w, float h, string kind)
        {
            var busy = _asking.Contains(m.id);
            var id = m.id;
            var b = ClaimUi.SmallButton(row, busy ? "..." : "CLAIM", UiKit.SunYellow, 19, () => Claim(id, kind));
            var rt = ClaimUi.TopLeft((RectTransform)b.transform, x, y, w, h);
            b.interactable = !busy;
            if (!busy)
                UiMotion.Bump(rt);
        }

        private void MissionRows(MissionsClient.View v, float k)
        {
            const float w = PanelW - 42f;
            var y = 10f;
            // Tumble first: he is what everybody wants
            var tm = MissionsClient.Find("tumble");
            if (tm != null)
            {
                var h = 104f * k;
                var r = RowBox(_rows, y, w, h, UiKit.Hex(0xFFE9CF), UiKit.Hex(0xFF8A2A));
                ClaimUi.Picture(r, ClaimUi.Tumble(MissionsClient.Owns(MissionsClient.TumbleItem)), Color.white, 6f, 4f * k, 94f * k);
                var x = 14f + 94f * k;
                var got = 0;
                MissionsClient.Spike next = null;
                foreach (var s in v.spikes)
                {
                    if (s.done)
                        got++;
                    else if (next == null || s.have / (float)s.goal > next.have / (float)next.goal)
                        next = s;
                }

                var t = ClaimUi.Text(r, tm.Claimed ? MissionsClient.Owns(MissionsClient.TumbleItem) ? "Tumble is yours" : "Something is in the chest" : "Win 1 Crown: get Tumble", 20, UiKit.Ink, true, x, 7f * k, w - x - 10f, 26f * k);
                t.font = UiKit.Display;
                if (!tm.Claimed)
                    for (var i = 0; i < v.spikes.Length; i++)
                        ClaimUi.Picture(r, ClaimUi.Spike, v.spikes[i].done ? UiKit.Hex(0xFF8A2A) : new Color(1f, 1f, 1f, 0.75f), x - 4f + i * 31f * k, 35f * k, 32f * k);
                if (tm.Ready)
                    ClaimButton(r, tm, w - 122f, 40f * k, 112f, 46f * k, "character");
                else if (!tm.Claimed)
                    ClaimUi.Text(r, $"or collect 5 spikes: {got} / 5", 15, UiKit.Hex(0xB4530A), true, x + 164f * k, 40f * k, 210f, 22f * k);
                ClaimUi.Text(r, tm.Claimed ? MissionsClient.Owns(MissionsClient.TumbleItem) ? "Wear him in MY STUFF, or pick him in the ring" : "Open it. If you dare" : tm.Ready ? "He is waiting for you!" : next != null ? $"Next spike: {next.title} ({next.have} / {next.goal})" : string.Empty, 14, UiKit.Ink, false, x, 72f * k, w - x - 10f, 22f * k);
                y += h + 7f;
            }

            foreach (var m in v.missions)
            {
                if (m.group != "road")
                    continue;
                var h = 50f * k;
                var r = RowBox(_rows, y, w, h, m.Claimed ? new Color(1f, 1f, 1f, 0.45f) : Color.white, m.Ready ? UiKit.SunYellow : UiKit.Hex(0xD9C8FF));
                ClaimUi.Text(r, m.title, 17, m.Claimed ? UiKit.Hex(0x7A6C99) : UiKit.Ink, true, 12f, 5f * k, 330f, 22f * k);
                BarOf(r, m, 12f, 30f * k, 240f, 12f);
                ClaimUi.Text(r, $"{m.have} / {m.goal}", 13, UiKit.Grape, true, 260f, 26f * k, 60f, 20f * k);
                var kind = m.item.StartsWith("title") ? "title" : m.item.StartsWith("puff") ? "puff" : "confetti";
                ClaimUi.PrizePicture(r, kind, m.item, 322f, 6f * k, 36f * k);
                if (m.Ready)
                    ClaimButton(r, m, w - 122f, 5f * k, 112f, 38f * k, kind);
                else
                {
                    ClaimUi.Text(r, m.prize, 15, m.Claimed ? UiKit.Hex(0x2B9A74) : UiKit.Ink, true, 368f, 14f * k, w - 400f, 22f * k);
                    if (m.Claimed)
                        ClaimUi.Picture(r, UiIcons.Get(UiIcon.Check), UiKit.Hex(0x2B9A74), w - 32f, 14f * k, 20f * k);
                }
                y += h + 6f;
            }

            // today: three small ones, side by side; each fills a stamp on the week card
            ClaimUi.Text(_rows, "TODAY · 1 stamp each", 15, UiKit.Grape, true, 18f, y + 1f, 300f, 20f);
            y += 23f;
            var col = 0;
            foreach (var m in v.missions)
            {
                if (m.group != "day")
                    continue;
                var cw = (w - 12f) / 3f;
                var h = 58f * k;
                var r = RowBox(_rows, y, cw, h, m.Claimed ? UiKit.Hex(0xDDF8EC) : Color.white, m.Claimed ? UiKit.Mint : UiKit.Hex(0xD9C8FF));
                r.anchoredPosition = new Vector2(14f + col * (cw + 6f), -y);
                var t = ClaimUi.Text(r, m.title, 13, UiKit.Ink, true, 9f, 6f * k, cw - 14f, 20f * k);
                t.enableAutoSizing = true;
                t.fontSizeMin = 10;
                t.fontSizeMax = 13;
                BarOf(r, m, 9f, 34f * k, cw - 62f, 11f);
                if (m.Claimed)
                    ClaimUi.Picture(r, UiIcons.Get(UiIcon.Check), UiKit.Hex(0x2B9A74), cw - 42f, 28f * k, 22f * k);
                else
                    ClaimUi.Text(r, $"{m.have} / {m.goal}", 13, UiKit.Grape, true, cw - 46f, 29f * k, 42f, 20f * k);
                col++;
                if (col == 3)
                    y += h + 6f;
            }

            foreach (var m in v.missions)
            {
                if (m.group != "card")
                    continue;
                var h = 60f * k;
                var r = RowBox(_rows, y, w, h, UiKit.Hex(0xFFF3C4), m.Ready ? UiKit.SunYellow : UiKit.Hex(0xE8C94A));
                ClaimUi.Text(r, "Week card", 17, UiKit.Ink, true, 12f, 6f * k, 120f, 22f * k);
                ClaimUi.Text(r, "Missed days cost nothing", 12, UiKit.Ink, false, 12f, 30f * k, 160f, 20f * k);
                for (var i = 0; i < m.goal; i++)
                {
                    var on = i < m.have;
                    var d = ClaimUi.Picture(r, UiKit.Circle, on ? UiKit.Magenta : new Color(1f, 1f, 1f, 0.9f), 176f + i * 32f, 15f * k, 28f);
                    if (on)
                        ClaimUi.Picture(d.transform, UiIcons.Get(UiIcon.Check), Color.white, 5f, 5f, 18f);
                }

                if (m.Ready)
                    ClaimButton(r, m, w - 122f, 9f * k, 112f, 40f * k, "surprise");
                else
                {
                    ClaimUi.PrizePicture(r, "surprise", null, 352f, 10f * k, 38f * k);
                    ClaimUi.Text(r, "Surprise", 15, UiKit.Ink, true, 398f, 18f * k, 100f, 22f * k);
                }

                y += h + 6f;
            }

            if (MissionsClient.Waiting || MissionsClient.Offline)
                ClaimUi.Text(_rows, MissionsClient.Offline ? "No connection: this is your last known progress. Nothing is lost." : "Your last match is still being counted (a few minutes).", 13, UiKit.Grape, true, 18f, y, w, 20f);
        }

        private void StuffRows(MissionsClient.View v, float k)
        {
            const float w = PanelW - 42f;
            var y = 10f;
            if (v.owned.Length == 0)
            {
                ClaimUi.Text(_rows, "Nothing here yet", 22, UiKit.Ink, true, 14f, 60f, w, 30f, TextAlignmentOptions.Center);
                ClaimUi.Text(_rows, "Claim a mission, then open the chest", 16, UiKit.Grape, true, 14f, 94f, w, 24f, TextAlignmentOptions.Center);
                return;
            }

            var i = 0;
            var tumble = false;
            foreach (var kind in new[] { "character", "title", "puff", "confetti", "sock" })
                foreach (var p in v.owned)
                {
                    if (p.kind != kind || i >= 14)
                        continue;
                    tumble |= kind == "character";
                    var cw = (w - 8f) * 0.5f;
                    var h = 60f * k;
                    var worn = MissionsClient.Worn(kind) == p.item;
                    var r = RowBox(_rows, y, cw, h, worn ? UiKit.Hex(0xDDF8EC) : Color.white, worn ? UiKit.Mint : UiKit.Hex(0xD9C8FF));
                    r.anchoredPosition = new Vector2(14f + i % 2 * (cw + 8f), -y);
                    ClaimUi.PrizePicture(r, kind, p.item, 7f, 9f * k, 42f * k);
                    ClaimUi.Text(r, p.name, 15, UiKit.Ink, true, 56f, 8f * k, cw - 132f, 22f * k);
                    ClaimUi.Text(r, kind == "character" ? "Character" : kind == "puff" ? "Landing cloud" : kind == "confetti" ? "Confetti" : kind == "title" ? "Title" : "Sock", 12, UiKit.Grape, true, 56f, 31f * k, 110f, 18f * k);
                    if (kind != "sock")
                    {
                        var (kd, item) = (kind, p.item);
                        var b = ClaimUi.SmallButton(r, worn ? "Take off" : "Wear", worn ? UiKit.Cream : UiKit.SunYellow, 14, () => Wear(kd, worn ? null : item));
                        ClaimUi.TopLeft((RectTransform)b.transform, cw - 80f, 12f * k, 72f, 34f * k);
                    }

                    if (++i % 2 == 0)
                        y += h + 6f;
                }

            if (i % 2 == 1)
                y += 66f * k;
            if (tumble)
            {
                var again = ClaimUi.SmallButton(_rows, "Watch Tumble's entrance", UiKit.SkyLight, 16, () => { if (_stage == Stage.Idle) _run = StartCoroutine(Entrance(null)); });
                ClaimUi.TopLeft((RectTransform)again.transform, 14f, y + 4f, 250f, 40f);
                y += 48f;
            }

            ClaimUi.Text(_rows, "Your prizes live in this browser's guest wallet.", 13, UiKit.Ink, false, 18f, y + 8f, 330f, 20f);
            var bk = ClaimUi.SmallButton(_rows, "Save the key", UiKit.Cream, 14, () => Application.OpenURL("/me"));
            ClaimUi.TopLeft((RectTransform)bk.transform, w - 126f, y + 2f, 140f, 34f);
        }

        private void Wear(string kind, string item)
        {
            MissionsClient.Wear(kind, item);
            if (kind == "character")
                _ring.Pick(RushlingRing.Wearing);
            _ring.Emote(3);
            GameAudio.Ui(GameAudio.UiCue.Pop);
        }

        // ------------------------------------------------------------------ claim: the prize flies into the chest

        private void Claim(string id, string kind)
        {
            if (!_asking.Add(id))
                return;
            _idleSince = Time.unscaledTime;
            _dirty = true;
            MissionsClient.Act("claim", id, (ok, error) =>
            {
                _asking.Remove(id);
                _dirty = true;
                if (this == null || _where != Where.Room)
                    return;
                if (ok)
                    StartCoroutine(FlyIn(kind));
                else
                {
                    Say(error, 4f);
                    _chest.No();
                }
            });
        }

        private IEnumerator FlyIn(string kind)
        {
            var pic = ClaimUi.PrizePicture(_group, kind, null, 0f, 0f, 84f);
            pic.anchorMin = pic.anchorMax = Vector2.zero;
            pic.pivot = new Vector2(0.5f, 0.5f);
            var from = new Vector2(PanelW - 40f, H * 0.5f);
            if (UnityEngine.InputSystem.Pointer.current != null && RectTransformUtility.ScreenPointToLocalPointInRectangle(_canvas, UnityEngine.InputSystem.Pointer.current.position.ReadValue(), null, out var lp))
                from = lp + new Vector2(W, H) * 0.5f;
            var to = new Vector2(StageX - 78f, H * 0.29f + 140f);
            GameAudio.Ui(GameAudio.UiCue.Whoosh);
            var span = GameSettings.ReducedMotion ? 0.15f : 0.62f;
            for (var t = 0f; t < span; t += Time.unscaledDeltaTime)
            {
                var u = t / span;
                if (u > 0.72f && _gulpFor != pic)
                {
                    _gulpFor = pic;
                    _chest.Gulp(); // opens its mouth just in time
                }

                pic.anchoredPosition = Vector2.Lerp(from, to, u) + Vector2.up * (Mathf.Sin(u * Mathf.PI) * 210f);
                pic.localRotation = Quaternion.Euler(0f, 0f, -540f * u);
                pic.localScale = Vector3.one * Mathf.Lerp(1.15f, 0.55f, u * u);
                yield return null;
            }

            Destroy(pic.gameObject);
            Say("Gulp!", 1.4f);
            UiMotion.Bump(_roomBadge);
            _ring.Emote(3);
        }

        private RectTransform _gulpFor;

        // ------------------------------------------------------------------ three taps

        private void OnChest()
        {
            _idleSince = Time.unscaledTime;
            if (_stage != Stage.Idle)
                return;
            var chest = MissionsClient.Now?.chest;
            if (chest == null || chest.Length == 0)
            {
                _chest.No();
                GameAudio.Play2D(GameAudio.Sfx.Wobble, 0.7f, 1.2f);
                Say(MissionsClient.ReadyCount > 0 ? "Press CLAIM first" : Empty[UnityEngine.Random.Range(0, Empty.Length)], 2.2f);
                return;
            }

            var guest = Array.Exists(chest, p => p.kind == "character");
            _hits++;
            _shake = 0.35f + _hits * 0.2f;
            if (_hits >= 3)
            {
                Burst(false);
                return;
            }

            _chest.Hit(_hits);
            GameAudio.Play2D(GameAudio.Sfx.Mallet, 0.7f, 0.8f + _hits * 0.15f);
            GameAudio.Ui(GameAudio.UiCue.Crank);
            Fx.Sparkle(_chest.Top + (_camAt - _chest.Top).normalized * 1.6f, _hits > 1);
            if (guest)
            {
                _chest.LidRest = _hits == 1 ? 17f : 36f;
                _chest.EyesUp = 1f;
                _chest.SpikesUp = _hits == 1 ? 0f : 1f;
                Say(_hits == 1 ? "Something is in there..." : "It has spikes!", 5f);
                GameAudio.Chirp(_hits, _camAt + _cam.transform.forward * 3f);
            }
            else
            {
                _chest.LidRest = _hits == 1 ? 6f : 15f;
                Say(_hits == 1 ? "Crack!" : "One more!", 5f);
            }
        }

        private void Burst(bool all)
        {
            var chest = MissionsClient.Now?.chest;
            if (_stage != Stage.Idle || chest == null || chest.Length == 0)
                return;
            _stage = Stage.Burst;
            _hits = 0;
            var guest = Array.Find(chest, p => p.kind == "character");
            var rest = Array.FindAll(chest, p => p.kind != "character");
            _chest.EyesUp = _chest.SpikesUp = 0f;
            _chest.Blow();
            _shake = 1f;
            Say(string.Empty);
            GameAudio.Play2D(GameAudio.Sfx.CapsulePop, 1f, 0.8f);
            GameAudio.Play2D(GameAudio.Sfx.Confetti);
            Fx.Confetti(_chest.Top, 110);
            Fx.Poof(_chest.Top);
            if (guest != null)
            {
                _skip = false;
                _run = StartCoroutine(Entrance(rest));
            }
            else
                _run = StartCoroutine(Capsules(rest, all));
        }

        // ------------------------------------------------------------------ capsules

        private IEnumerator Capsules(MissionsClient.Prize[] prizes, bool all)
        {
            _stage = Stage.Capsules;
            _skip = false;
            var n = Mathf.Min(6, prizes.Length);
            var perRow = n <= 3 ? n : 3;
            for (var i = 0; i < n; i++)
            {
                var row = i / perRow;
                var inRow = Mathf.Min(perRow, n - row * perRow);
                var c = new Cap
                {
                    Prize = prizes[i],
                    From = new Vector2(StageX - 78f, H * 0.29f + 140f),
                    To = new Vector2(StageX - (n == 1 ? 78f : 10f) + (i % perRow - (inRow - 1) * 0.5f) * 208f, n <= 3 ? H * 0.73f : H * (0.78f - row * 0.33f)),
                    Born = Time.unscaledTime,
                    Joke = prizes[i].kind != "sock" && Hash(prizes[i].id) % 3 == 0,
                };
                Build(c, i);
                _caps.Add(c);
                GameAudio.Ui(GameAudio.UiCue.Pop);
                yield return new WaitForSecondsRealtime(GameSettings.ReducedMotion ? 0f : 0.13f);
            }

            if (all)
            {
                yield return new WaitForSecondsRealtime(0.55f);
                foreach (var c in _caps.ToArray())
                {
                    Open(c);
                    yield return new WaitForSecondsRealtime(0.18f);
                }
            }
            else
                Say(n == 1 ? "Tap the capsule!" : "Tap the capsules!", 60f);
        }

        private static int Hash(string s)
        {
            var h = 17;
            foreach (var c in s)
                h = h * 31 + c & 0xFFFFFF;
            return h;
        }

        private void Build(Cap c, int i)
        {
            c.Bottom = ClaimChest.Drawn(null, "Capsule", ClaimShapes.CapsuleBottom(i), 0.03f).transform;
            c.Top = ClaimChest.Drawn(null, "CapsuleTop", ClaimShapes.CapsuleTop, 0.03f).transform;
            c.Item = ClaimChest.Drawn(null, "PrizeItem", ClaimShapes.PrizeMesh(c.Prize.kind, c.Prize.item), 0.028f).transform;
            c.Item.localScale = Vector3.zero;
            if (c.Joke)
            {
                c.Sock = ClaimChest.Drawn(null, "Sock", ClaimShapes.PrizeMesh("sock", "sock"), 0.028f).transform;
                c.Sock.localScale = Vector3.zero;
            }

            var b = Invisible(_group, () => Open(c));
            c.Hit = (RectTransform)b.transform;
            ClaimUi.Place(c.Hit, Vector2.zero, new Vector2(0.5f, 0.5f), c.To, new Vector2(190f, 180f));
        }

        private void Open(Cap c)
        {
            if (c.OpenedAt >= 0f || _stage != Stage.Capsules)
                return;
            c.OpenedAt = Time.unscaledTime;
            c.Hit.gameObject.SetActive(false);
            GameAudio.Play2D(GameAudio.Sfx.CapsulePop, 0.9f, 1f + UnityEngine.Random.value * 0.2f);
            _shake = Mathf.Max(_shake, 0.4f);
            if (c.Joke)
                GameAudio.Play2D(GameAudio.Sfx.Goo, 0.5f, 0.8f);
            MissionsClient.Act("open", c.Prize.id, null);
        }

        private const float JokeSeconds = 1.05f;

        private void Drive(Cap c)
        {
            var calm = GameSettings.ReducedMotion;
            var now = Time.unscaledTime;
            var u = calm ? 1f : Mathf.Clamp01((now - c.Born) / 0.6f);
            var p = Vector2.Lerp(c.From, c.To, u) + Vector2.up * (Mathf.Sin(u * Mathf.PI) * 150f + (u >= 1f && !calm ? Mathf.Sin(now * 2.4f + c.To.x) * 6f : 0f));
            var at = At(p.x, p.y, CapDepth);
            var px = Px(CapDepth);
            var size = 118f * px * Mathf.Lerp(0.4f, 1f, u);
            var face = Quaternion.Euler(0f, FaceCam(at), 0f);
            if (c.OpenedAt < 0f)
            {
                var wig = calm ? 0f : Mathf.Sin(now * 9f + c.To.x) * 7f * Mathf.Clamp01(Mathf.Sin(now * 1.7f + c.To.x));
                var rot = face * Quaternion.Euler(12f, 0f, 8f + wig + (1f - u) * 400f);
                foreach (var h in new[] { c.Top, c.Bottom })
                {
                    h.SetPositionAndRotation(at, rot);
                    h.localScale = Vector3.one * size;
                }

                return;
            }

            // the halves fly apart, then (sometimes a sock first) the prize pops out
            var t = now - c.OpenedAt;
            var apart = t * t * 9f;
            c.Top.SetPositionAndRotation(at + face * new Vector3(0.6f * t, 2.6f * t - apart * 0.4f, 0f), face * Quaternion.Euler(-300f * t, 0f, 160f * t));
            c.Bottom.SetPositionAndRotation(at + face * new Vector3(-0.5f * t, 0.6f * t - apart * 0.6f, 0f), face * Quaternion.Euler(200f * t, 0f, -120f * t));
            if (t > 1.4f || calm)
            {
                c.Top.gameObject.SetActive(false);
                c.Bottom.gameObject.SetActive(false);
            }

            var t0 = c.Joke ? JokeSeconds : 0f;
            if (c.Sock != null)
            {
                var s = UiMotion.BackOut(Mathf.Clamp01(t / 0.25f));
                var fall = Mathf.Max(0f, t - 0.75f);
                c.Sock.SetPositionAndRotation(at + Vector3.down * (fall * fall * 16f) + Vector3.right * fall, face * Quaternion.Euler(0f, 0f, Mathf.Sin(t * 12f) * 9f - 300f * fall));
                c.Sock.localScale = Vector3.one * (118f * px * s);
                if (t > 1.7f)
                    c.Sock.gameObject.SetActive(false);
                else if (t < 0.1f)
                    Say("A sock?!", 1f);
            }

            var g = Mathf.Clamp01((t - t0) / 0.35f);
            if (g <= 0f)
                return;
            c.Item.SetPositionAndRotation(at + Vector3.up * (26f * px), face * Quaternion.Euler(0f, calm ? 0f : Mathf.Sin(now * 1.9f + c.To.x) * 24f, calm ? 0f : Mathf.Sin(now * 1.3f) * 5f));
            c.Item.localScale = Vector3.one * (128f * px * UiMotion.BackOut(g));
            if (c.Out)
                return;
            c.Out = true;
            Fx.Sparkle(at, true);
            Fx.Confetti(at, 26);
            GameAudio.Play2D(GameAudio.Sfx.StarGold, 0.8f);
            _ring.Emote(3);
            Reveal(c);
        }

        private void Reveal(Cap c)
        {
            var box = new GameObject("PrizeLabel", typeof(RectTransform)).GetComponent<RectTransform>();
            box.SetParent(_group, false);
            ClaimUi.Place(box, Vector2.zero, new Vector2(0.5f, 1f), c.To + new Vector2(0f, -44f), new Vector2(220f, 96f));
            var plate = UiKit.Shape(box, "Plate", UiKit.Ink, UiKit.RoundS);
            ClaimUi.TopLeft(plate.rectTransform, 12f, 24f, 196f, 68f);
            UiKit.Stretch(UiKit.Shape(plate.transform, "Fill", UiKit.Cream, UiKit.RoundS).rectTransform, 3f);
            var name = UiKit.Shout(box, c.Prize.name, 24, UiKit.SunYellow);
            name.enableAutoSizing = true;
            name.fontSizeMin = 14;
            name.fontSizeMax = 24;
            name.textWrappingMode = TextWrappingModes.NoWrap;
            ClaimUi.TopLeft((RectTransform)name.transform, 0f, -9f, 220f, 32f);
            ClaimUi.Text(box, ClaimUi.KindLine(c.Prize.kind), 13, UiKit.Ink, true, 0f, 29f, 220f, 18f, TextAlignmentOptions.Center);
            if (c.Prize.kind != "sock")
            {
                c.Wear = ClaimUi.SmallButton(box, "Wear it", UiKit.Mint, 16, () =>
                {
                    WearSoon(c.Prize);
                    UiKit.SetButtonText(c.Wear, "Worn");
                    c.Wear.interactable = false;
                });
                ClaimUi.TopLeft((RectTransform)c.Wear.transform, 58f, 51f, 104f, 34f);
            }

            c.Label = box;
            UiMotion.Show(box);
            if (_caps.TrueForAll(x => x.Out))
            {
                Say(string.Empty);
                _done.gameObject.SetActive(true);
                UiMotion.Show((RectTransform)_done.transform, 0.3f);
            }
        }

        /// <summary>Wears a prize that was opened a moment ago: the server may still be answering.</summary>
        private void WearSoon(MissionsClient.Prize p)
        {
            Wear(p.kind, p.item);
            if (!MissionsClient.Owns(p.item))
                MissionsClient.Act("open", p.id, (ok, error) =>
                {
                    if (ok)
                        Wear(p.kind, p.item);
                    else if (this != null)
                        Say(error, 4f);
                });
        }

        private static void Drop(Cap c)
        {
            foreach (var t in new[] { c.Top, c.Bottom, c.Item, c.Sock })
                if (t != null)
                    Destroy(t.gameObject);
            if (c.Hit != null)
                Destroy(c.Hit.gameObject);
            if (c.Label != null)
                Destroy(c.Label.gameObject);
        }

        private void Finish()
        {
            foreach (var c in _caps)
            {
                Fx.Poof(c.Item.position);
                Drop(c);
            }

            _caps.Clear();
            _done.gameObject.SetActive(false);
            _chest.Close();
            _stage = Stage.Idle;
            _idleSince = Time.unscaledTime;
            Say(string.Empty);
            MissionsClient.Refresh();
            _dirty = true;
        }

        // ------------------------------------------------------------------ Tumble's entrance

        /// <summary>
        /// Out of the chest, three rolling bounces over the whole screen, a belly flop, stars round his head, a wink, his name.
        /// <paramref name="rest"/> = the other prizes in the chest, opened after him; null = watching it again.
        /// </summary>
        private IEnumerator Entrance(MissionsClient.Prize[] rest)
        {
            _stage = Stage.Show;
            _skip = false;
            _rest = rest;
            var calm = GameSettings.ReducedMotion;
            if (rest != null)
                MissionsClient.Act("open", "tumble", null);
            else
                _chest.Blow();
            if (_tumble == null)
            {
                var go = new GameObject("Tumble");
                _tumble = go.AddComponent<RushlingVisuals>();
                _tumble.Build(20, 0, Resources.Load<Material>("FallRush/Character"), null);
                _tumble.SetCharacter(Characters.Dino);
                _floor = ClaimChest.Drawn(null, "ShowFloor", ClaimShapes.Stand, 0.02f).transform;
            }

            _tumble.SetVisible(true);
            _tumble.SetPose(RushlingVisuals.Pose.None);
            _panel.gameObject.SetActive(false);
            _group.Find("Head").gameObject.SetActive(false);
            _skipBtn.gameObject.SetActive(true);
            _floor.gameObject.SetActive(true);
            GameAudio.Play2D(GameAudio.Sfx.Spinner, 0.8f, 1.1f);
            GameAudio.Play2D(GameAudio.Sfx.Wheee, 0.7f);

            // where he touches down: canvas point + distance from the camera (near = big)
            var land = new[]
            {
                new Vector3(StageX - 78f, H * 0.29f + 120f, ChestDepth - 0.6f), new Vector3(W * 0.17f, H * 0.2f, 3.4f),
                new Vector3(W * 0.8f, H * 0.17f, 2.9f), new Vector3(W * 0.5f, H * 0.16f, 2.05f),
            };
            var times = new[] { 0.85f, 0.65f, 0.5f };
            var arcs = new[] { 1.9f, 0.85f, 0.45f }; // metres
            const float flopAt = 2f, upAt = 3.75f, winkAt = 5.1f, nameAt = 5.9f;
            var hop = 0;
            float t = calm ? nameAt - 0.2f : 0f, hopT = 0f, roll = 0f, dir = 1f;
            bool flopped = false, up = false, winked = false, named = false;
            var emote = 0f;
            if (calm)
                hop = 3;
            while (true)
            {
                var dt = Mathf.Min(0.05f, Time.unscaledDeltaTime);
                t += dt;
                if (_skip && t < nameAt)
                {
                    t = nameAt;
                    hop = 3;
                    flopped = up = winked = true;
                    _tumble.ClearDizzy();
                }

                var pos = At(land[3].x, land[3].y, land[3].z);
                var flags = Shared.MotorState.Grounded;
                if (hop < 3)
                {
                    hopT += dt;
                    var u = Mathf.Clamp01(hopT / times[hop]);
                    Vector3 a = At(land[hop].x, land[hop].y, land[hop].z), b = At(land[hop + 1].x, land[hop + 1].y, land[hop + 1].z);
                    pos = Vector3.Lerp(a, b, u) + Vector3.up * (Mathf.Sin(u * Mathf.PI) * arcs[hop]);
                    dir = Mathf.Sign(land[hop + 1].x - land[hop].x);
                    roll += dir * dt * 780f; // he rolls the way he flies (he faces the camera, so +z turns him to screen left… and back)
                    flags = 0;
                    if (u >= 1f)
                    {
                        hop++;
                        hopT = 0f;
                        _shake = 0.95f;
                        Fx.Dust(pos, 0.5f);
                        GameAudio.Play2D(GameAudio.Sfx.Land, 1f, 0.75f + hop * 0.12f);
                        GameAudio.Play2D(GameAudio.Sfx.Spring, 0.6f, 0.9f + hop * 0.1f);
                        _chest.Hop();
                        if (hop == 3)
                            roll = 0f;
                    }
                }
                else if (!flopped && t >= flopAt)
                {
                    flopped = true;
                    _tumble.PlayEmote(4); // flat on his belly
                    GameAudio.Play2D(GameAudio.Sfx.Slide, 0.8f, 0.8f);
                    Say("Splat.", 60f);
                }

                if (!up && t >= upAt)
                {
                    up = true;
                    _tumble.Dizzy(RushlingVisuals.DizzyTail);
                    GameAudio.Play2D(GameAudio.Sfx.Dizzy, 0.8f);
                    Say("Uh... which way is up?", 60f);
                }

                if (!winked && t >= winkAt)
                {
                    winked = true;
                    _tumble.ClearDizzy();
                    _tumble.PlayEmote(1);
                    GameAudio.Play2D(GameAudio.Sfx.StarGold);
                    Fx.Sparkle(At(land[3].x + 60f, H * 0.62f, 2.2f), true);
                    Say(string.Empty);
                }

                if (!named && t >= nameAt)
                {
                    named = true;
                    Say(string.Empty);
                    _shake = 1.3f;
                    _slam.gameObject.SetActive(true);
                    GameAudio.Play2D(GameAudio.Sfx.Claw, 1f, 0.8f);
                    GameAudio.Play2D(GameAudio.Sfx.Qualify);
                    GameAudio.Play2D(GameAudio.Sfx.Confetti);
                    Fx.Confetti(At(W * 0.25f, H * 0.4f, 3.4f), 60);
                    Fx.Confetti(At(W * 0.75f, H * 0.4f, 3.4f), 60);
                    _tumble.PlayEmote(3);
                    emote = t + 2.3f;
                    _skipBtn.gameObject.SetActive(false);
                    _asTumble.gameObject.SetActive(true);
                    _later.gameObject.SetActive(true);
                    UiKit.SetButtonText(_later, rest == null ? "Close" : "Later");
                    UiMotion.Show((RectTransform)_asTumble.transform, 0.5f);
                    UiMotion.Show((RectTransform)_later.transform, 0.7f);
                }

                if (named)
                {
                    // the name slams in from very big, then breathes
                    var u = Mathf.Clamp01((t - nameAt) / 0.22f);
                    var s = calm ? 1f : Mathf.Lerp(3.4f, 1f, u * u) * (1f + (u >= 1f ? Mathf.Sin(t * 2.6f) * 0.015f : 0f));
                    _slam.rectTransform.localScale = Vector3.one * s;
                    _slam.rectTransform.localRotation = Quaternion.Euler(0f, 0f, -4f);
                    ClaimUi.Place(_slam.rectTransform, new Vector2(0.5f, 1f), new Vector2(0.5f, 0.5f), new Vector2(0f, -92f), new Vector2(1000f, 190f));
                    if (t > emote)
                    {
                        emote = t + 2.6f;
                        _tumble.PlayEmote(UnityEngine.Random.value > 0.5f ? 2 : 1);
                    }
                }

                _tumble.Roll = new Vector2(0f, hop < 3 ? -roll : 0f);
                var yaw = FaceCam(pos);
                _tumble.Drive(pos, Vector3.zero, flags, (byte)Mathf.RoundToInt(Mathf.Repeat(yaw, 360f) / 360f * 256f), 0, dt);
                var f = At(W * 0.5f, land[3].y, land[3].z);
                _floor.position = f + _cam.transform.forward * 0.9f;
                _floor.localScale = Vector3.one * (2.1f * Mathf.SmoothStep(0f, 1f, Mathf.Clamp01((calm ? 1f : t) / 0.4f)));
                Shake();
                yield return null;
            }
            // ReSharper disable once IteratorNeverReturns — EndShow stops it
        }

        private MissionsClient.Prize[] _rest;

        private void EndShow(bool wear)
        {
            if (_stage != Stage.Show)
                return;
            StopCoroutine(_run);
            var rest = _rest;
            ResetTo();
            if (wear)
                WearSoon(new MissionsClient.Prize { id = "tumble", item = MissionsClient.TumbleItem, kind = "character", name = "Tumble" });
            if (rest != null && rest.Length > 0)
            {
                _chest.Blow();
                _run = StartCoroutine(Capsules(rest, false));
                return;
            }

            _chest.Close();
            Say(rest != null ? "Save his key: MY STUFF" : string.Empty, 5f);
            MissionsClient.Refresh();
        }

        private void ResetTo()
        {
            _stage = Stage.Idle;
            _shake = 0f;
            _cam.transform.position = _camAt;
            _tumble.SetVisible(false);
            _floor.gameObject.SetActive(false);
            _slam.gameObject.SetActive(false);
            _asTumble.gameObject.SetActive(false);
            _later.gameObject.SetActive(false);
            _skipBtn.gameObject.SetActive(false);
            _group.Find("Head").gameObject.SetActive(true);
            _panel.gameObject.SetActive(true);
            _idleSince = Time.unscaledTime;
            _dirty = true;
        }

        /// <summary>Esc: one step back (true = handled here).</summary>
        public bool Busy => _stage != Stage.Idle;
    }
}
