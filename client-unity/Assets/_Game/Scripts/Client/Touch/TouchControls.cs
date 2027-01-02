using System.Collections.Generic;
using FallRush.Net;
using FallRush.Shared;
using TMPro;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.EnhancedTouch;
using UnityEngine.UI;
using ETouch = UnityEngine.InputSystem.EnhancedTouch.Touch;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;

namespace FallRush.Client
{
    /// <summary>
    /// The thumbs on a phone or tablet (from the Android app, AppFallRush TouchControls): a stick that stays in its place at
    /// the bottom left, a drag anywhere else turns the camera, JUMP and DIVE sit at the bottom right. Settings at the top
    /// right and, when the match allows them, four emotes. A touch that starts on a button or panel of the game belongs to it.
    /// Out of the round the stick and buttons go away and a drag anywhere turns the camera.
    /// </summary>
    public sealed class TouchControls : MonoBehaviour
    {
        // canvas units (TouchDevice.Design: 1280 wide)
        private const float StickRadius = 112f, StickTravel = 70f, StickReach = 190f, KnobSize = 100f, DeadZone = 0.14f, JumpSize = 148f, DiveSize = 116f, HitGrow = 1.2f;
        private static readonly Vector2 StickHome = new Vector2(196f, 172f), JumpAt = new Vector2(-124f, 122f), DiveAt = new Vector2(-278f, 86f);

        /// <summary>Finger travel in canvas units → mouse units (FollowCamera multiplies by the sensitivity setting).</summary>
        private const float LookScale = 2.1f;

        private static readonly Color KeyDark = new Color(0.043f, 0.027f, 0.094f, 0.46f);
        private static TouchControls s_One;

        private RectTransform _root, _stick, _knob, _way, _jump, _dive, _emotes, _gear;
        private CanvasGroup _stickGroup;
        private Image _jumpFill, _diveFill, _jumpIcon, _diveIcon;
        private GameObject _tips;
        private int _stickId = -1, _lookId = -1, _jumpId = -1, _diveId = -1;
        private float _nextCheck, _tipsUntil;
        private bool _play, _inMatch, _adopt;
        private readonly List<RaycastResult> _hits = new List<RaycastResult>(8);

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void Install()
        {
            if (!TouchDevice.On || s_One != null)
                return;
            var go = new GameObject("TouchControls");
            DontDestroyOnLoad(go);
            s_One = go.AddComponent<TouchControls>();
        }

        private void OnEnable() => EnhancedTouchSupport.Enable();

        private void OnDisable()
        {
            VirtualPad.Release();
            EnhancedTouchSupport.Disable();
        }

        private void Build()
        {
            _root = UiKit.CreateCanvas("TouchCanvas", 20);
            _root.SetParent(transform, false);

            _stick = Art(_root, "Stick", StickArt.Base, Color.white).rectTransform;
            _stick.sizeDelta = Vector2.one * (StickRadius * 2f);
            _stick.anchorMin = _stick.anchorMax = Vector2.zero;
            _stick.anchoredPosition = StickHome; // it stays here: the thumb finds it without looking
            _stickGroup = _stick.gameObject.AddComponent<CanvasGroup>();
            _stickGroup.blocksRaycasts = false;
            _way = Art(_stick, "Way", StickArt.Way, Color.white).rectTransform;
            _way.sizeDelta = Vector2.one * (StickRadius * 2f * StickArt.WayGrow);
            _knob = Art(_stick, "Knob", StickArt.Cap, Color.white).rectTransform;
            _knob.sizeDelta = Vector2.one * KnobSize;

            _jump = RoundKey("Jump", JumpSize, JumpAt, StickArt.Jump, out _jumpFill, out _jumpIcon);
            _dive = RoundKey("Dive", DiveSize, DiveAt, StickArt.Dive, out _diveFill, out _diveIcon);

            var gear = UiKit.RoundButton(_root, UiIcon.None, string.Empty, UiKit.SkyLight, 52f, () => VirtualPad.Settings = true);
            _gear = (RectTransform)gear.transform;
            _gear.anchorMin = _gear.anchorMax = _gear.pivot = Vector2.one;
            _gear.anchoredPosition = new Vector2(-24f, -20f);
            for (var i = 0; i < 3; i++) // three lines: "menu" needs no icon file
            {
                var bar = UiKit.Shape(gear.transform.GetChild(0), "Bar", Color.white, UiKit.Flat);
                bar.type = Image.Type.Simple;
                bar.rectTransform.sizeDelta = new Vector2(24f, 3f);
                bar.rectTransform.anchoredPosition = new Vector2(0f, 8f - i * 8f);
            }

            _emotes = new GameObject("Emotes", typeof(RectTransform)).GetComponent<RectTransform>();
            _emotes.SetParent(_root, false);
            Corner(_emotes, new Vector2(-50f, 236f));
            var words = new[] { "1", "2", "3", "4" };
            for (var i = 0; i < EmoteCodec.MaxId; i++)
            {
                var id = i + 1;
                var b = (RectTransform)UiKit.RoundButton(_emotes, UiIcon.None, words[i], UiKit.SkyLight, 54f, () => VirtualPad.Emote = id, Color.white).transform;
                b.anchoredPosition = new Vector2(-62f * (EmoteCodec.MaxId - 1 - i), 0f);
            }
            var say = Word(_emotes, "EMOTE", 17, Color.white);
            ((RectTransform)say.transform).anchoredPosition = new Vector2(-93f, 40f);

            // the first two matches: what each half of the screen does
            _tips = new GameObject("Tips", typeof(RectTransform));
            var tips = (RectTransform)_tips.transform;
            tips.SetParent(_root, false);
            UiKit.Stretch(tips);
            Tip(tips, 0.25f, "Left thumb: run");
            Tip(tips, 0.72f, "Right thumb: look around");
            var seen = PlayerPrefs.GetInt("fr.touch.tips", 0);
            _tipsUntil = seen < 2 ? -1f : 0f; // −1: starts when the controls first show
            PlayerPrefs.SetInt("fr.touch.tips", seen + 1);
            _tips.SetActive(false);

            Rest();
            Show(false, false);
        }

        /// <summary>A dark see-through circle with a white figure; yellow while it is held.</summary>
        private RectTransform RoundKey(string name, float size, Vector2 at, Sprite figure, out Image fill, out Image icon)
        {
            fill = Art(_root, name, StickArt.Disc, KeyDark);
            var rt = fill.rectTransform;
            rt.sizeDelta = new Vector2(size, size);
            Corner(rt, at);
            UiKit.Stretch(Art(rt, "Rim", StickArt.Rim, Color.white).rectTransform);
            icon = Art(rt, "Figure", figure, Color.white);
            UiKit.Stretch(icon.rectTransform);
            return rt;
        }

        private static Image Art(Transform on, string name, Sprite picture, Color c)
        {
            var img = UiKit.Shape(on, name, c, picture);
            img.type = Image.Type.Simple;
            return img;
        }

        private static void Corner(RectTransform rt, Vector2 fromBottomRight)
        {
            rt.anchorMin = rt.anchorMax = new Vector2(1f, 0f);
            rt.anchoredPosition = fromBottomRight;
        }

        private static TMP_Text Word(Transform on, string text, int size, Color c)
        {
            var t = UiKit.Label(on, text, size, c, FontStyle.Bold);
            t.font = UiKit.Display;
            t.alignment = TextAlignmentOptions.Center;
            t.textWrappingMode = TextWrappingModes.NoWrap;
            t.raycastTarget = false;
            t.GetComponent<LayoutElement>().ignoreLayout = true;
            var rt = (RectTransform)t.transform;
            rt.anchorMin = rt.anchorMax = rt.pivot = new Vector2(0.5f, 0.5f);
            rt.sizeDelta = new Vector2(160f, 40f);
            rt.anchoredPosition = Vector2.zero;
            return t;
        }

        private static void Tip(RectTransform parent, float x, string text)
        {
            var go = new GameObject("Tip", typeof(RectTransform)).GetComponent<RectTransform>();
            go.SetParent(parent, false);
            go.anchorMin = go.anchorMax = new Vector2(x, 0.5f);
            go.sizeDelta = new Vector2(300f, 48f);
            UiKit.Plate(go);
            ((RectTransform)Word(go, text, 24, Color.white).transform).sizeDelta = new Vector2(300f, 48f);
            foreach (var g in go.GetComponentsInChildren<Graphic>(true))
                g.raycastTarget = false;
        }

        private void Rest()
        {
            _knob.anchoredPosition = Vector2.zero;
            _knob.localScale = Vector3.one;
            _way.gameObject.SetActive(false);
            _stickGroup.alpha = 0.85f;
        }

        private void Show(bool play, bool inMatch)
        {
            _play = play;
            _inMatch = inMatch;
            _stick.gameObject.SetActive(play);
            _jump.gameObject.SetActive(play);
            _dive.gameObject.SetActive(play);
            _gear.gameObject.SetActive(inMatch && FindAnyObjectByType<SandboxView>() != null); // practice has no settings panel
            if (play && _tipsUntil < 0f)
                _tipsUntil = Time.unscaledTime + 7f;
            LetGo();
            _adopt = play; // a thumb that is already down when the controls appear counts (waiting for GO)
        }

        private void LetGo()
        {
            _stickId = _lookId = _jumpId = _diveId = -1;
            VirtualPad.Release();
            Rest();
        }

        private void Update()
        {
            if (_root == null)
                Build();
            if (Time.unscaledTime >= _nextCheck)
            {
                _nextCheck = Time.unscaledTime + 0.2f;
                var sampler = FindAnyObjectByType<PlayerInputSampler>();
                var here = sampler != null && sampler.isActiveAndEnabled;
                var m = ClientSim.Instance != null ? ClientSim.Instance.Match : null;
                var panels = m != null && (!CanRun(m.Phase) || m.Phase == MatchPhase.RoundIntro && RoundScreens.IntroUp); // the deal, the results, the receipt: nothing to steer
                var play = here && !panels && !CursorPolicy.Spectating && !CursorPolicy.AnyPanelOpen;
                if (play != _play || here != _inMatch)
                    Show(play, here);
                _emotes.gameObject.SetActive(here && m != null && EmoteCodec.PhaseAllows(m.Phase) && play);
            }

            var tips = _play && Time.unscaledTime < _tipsUntil;
            if (_tips.activeSelf != tips)
                _tips.SetActive(tips);
            if (!_inMatch || CursorPolicy.AnyOpenExcept("drops"))
                return;

            var scale = Mathf.Max(0.01f, _root.lossyScale.x); // canvas units → pixels
            foreach (var t in ETouch.activeTouches)
            {
                var id = t.touchId;
                var p = t.screenPosition;
                switch (t.phase)
                {
                    case TouchPhase.Began:
                        Down(id, p, scale);
                        break;
                    case TouchPhase.Moved:
                    case TouchPhase.Stationary:
                        if (_adopt && id != _stickId && id != _lookId && id != _jumpId && id != _diveId)
                        {
                            Down(id, p, scale); // pushed forward before GO: run at GO
                            VirtualPad.JumpEdge = VirtualPad.DiveEdge = false;
                        }
                        if (id == _stickId)
                            Steer(p, scale);
                        else if (id == _lookId && t.phase == TouchPhase.Moved)
                            VirtualPad.AddLook(t.delta * (LookScale / scale));
                        break;
                    case TouchPhase.Ended:
                    case TouchPhase.Canceled:
                        Up(id);
                        break;
                }
            }

            _adopt = false;
            VirtualPad.JumpHeld = _jumpId >= 0;
            VirtualPad.DiveHeld = _diveId >= 0;
            VirtualPad.Looking = _lookId >= 0;
            Press(_jump, _jumpFill, _jumpIcon, VirtualPad.JumpHeld);
            Press(_dive, _diveFill, _diveIcon, VirtualPad.DiveHeld);
        }

        /// <summary>Pure: the phases in which the Rushling can be steered (the waiting room and a round).</summary>
        public static bool CanRun(MatchPhase p) => p <= MatchPhase.Countdown || p == MatchPhase.RoundIntro || p == MatchPhase.RoundActive;

        private void Down(int id, Vector2 p, float scale)
        {
            if (OnButton(p))
                return;
            if (_play && _jumpId < 0 && Inside(_jump, JumpSize, p, scale))
            {
                _jumpId = id;
                VirtualPad.JumpEdge = true;
            }
            else if (_play && _diveId < 0 && Inside(_dive, DiveSize, p, scale))
            {
                _diveId = id;
                VirtualPad.DiveEdge = true;
            }
            else if (_play && _stickId < 0 && OnStick((p - (Vector2)_stick.position) / scale))
            {
                _stickId = id;
                _knob.localScale = Vector3.one * 1.06f;
                _stickGroup.alpha = 1f;
                Steer(p, scale);
            }
            else if (_lookId < 0 && (_play || p.x >= Screen.width * 0.45f || CursorPolicy.Spectating)) // a thumb waiting for GO does not tilt the camera
                _lookId = id;
        }

        /// <summary>Pure: does a thumb that lands here, seen from the stick's centre, hold the stick? All of the corner counts, and some space around.</summary>
        public static bool OnStick(Vector2 fromCentre) => fromCentre.x <= StickReach && fromCentre.y <= StickReach;

        private void Steer(Vector2 p, float scale)
        {
            var d = (p - (Vector2)_stick.position) / scale;
            _knob.anchoredPosition = Vector2.ClampMagnitude(d, StickTravel); // the cap stops at the rim, the thumb may go on
            VirtualPad.Move = VirtualPad.Stick(d, StickTravel, DeadZone);
            var runs = VirtualPad.Move != Vector2.zero;
            if (_way.gameObject.activeSelf != runs)
                _way.gameObject.SetActive(runs);
            if (runs)
                _way.localRotation = Quaternion.Euler(0f, 0f, -Mathf.Atan2(d.x, d.y) * Mathf.Rad2Deg);
        }

        private void Up(int id)
        {
            if (id == _stickId)
            {
                _stickId = -1;
                VirtualPad.Move = Vector2.zero;
                Rest();
            }
            if (id == _lookId)
                _lookId = -1;
            if (id == _jumpId)
                _jumpId = -1;
            if (id == _diveId)
                _diveId = -1;
        }

        private static bool Inside(RectTransform rt, float size, Vector2 p, float scale) =>
            ((Vector2)rt.position - p).magnitude <= size * 0.5f * scale * HitGrow;

        /// <summary>A button or slider of the game is under the finger (pictures and plates do not count: they must not eat the stick).</summary>
        private bool OnButton(Vector2 p)
        {
            var es = EventSystem.current;
            if (es == null)
                return false;
            _hits.Clear();
            es.RaycastAll(new PointerEventData(es) { position = p }, _hits);
            return _hits.Count > 0 && _hits[0].gameObject.GetComponentInParent<Selectable>() != null;
        }

        private static void Press(RectTransform rt, Image fill, Image icon, bool on)
        {
            rt.localScale = Vector3.one * (on ? 0.94f : 1f);
            fill.color = on ? UiKit.SunYellow : KeyDark;
            icon.color = on ? UiKit.Ink : Color.white;
        }

        private void OnApplicationFocus(bool focus)
        {
            if (!focus && _root != null)
                LetGo(); // a call or a notification: no stuck stick
        }
    }
}
