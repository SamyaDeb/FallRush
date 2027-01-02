using System;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.UI;

namespace FallRush.Client
{
    /// <summary>Is the game played with thumbs (a phone or tablet browser)? Everything touch-only asks here, so a computer never changes.</summary>
    public static class TouchDevice
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] private static extern int FallRushTouch();
        [DllImport("__Internal")] private static extern float FallRushEdge(int right);
        [DllImport("__Internal")] private static extern float FallRushScale();
        [DllImport("__Internal")] private static extern int FallRushTiltOn();
        [DllImport("__Internal")] private static extern void FallRushTiltSet(int on);
        [DllImport("__Internal")] private static extern float FallRushTiltTake(int axis);
#else
        private static float FallRushEdge(int right) => 0f;
        private static float FallRushScale() => 0f;
        private static int FallRushTiltOn() => -1;
        private static void FallRushTiltSet(int on) { }
        private static float FallRushTiltTake(int axis) => 0f;
        private static int FallRushTouch() => Array.IndexOf(Environment.GetCommandLineArgs(), "-fallrushTouch") >= 0 ? 1 : 0;
#endif
        private static int s_On = -1;

        public static bool On => (s_On >= 0 ? s_On : s_On = FallRushTouch()) == 1;

        /// <summary>The part of the screen's width that the notch takes, left and right (0 to 0.2). The picture goes under it, buttons do not.</summary>
        public static Vector2 Edges() => new Vector2(Mathf.Clamp(FallRushEdge(0), 0f, 0.2f), Mathf.Clamp(FallRushEdge(1), 0f, 0.2f));

        /// <summary>The render scale the page chose for this phone's chip (0.6 to 1); an older page does not say: 0.8.</summary>
        public static float StartScale()
        {
            var s = FallRushScale();
            return s > 0f ? Mathf.Clamp(s, 0.6f, 1f) : 0.8f;
        }

        /// <summary>Tilt to look: the page owns the sensor and the switch. CanTilt is false on a page that does not know it.</summary>
        public static bool CanTilt => On && FallRushTiltOn() >= 0;

        public static bool Tilt
        {
            get => On && FallRushTiltOn() == 1;
            set => FallRushTiltSet(value ? 1 : 0);
        }

        /// <summary>How far the phone turned since the last call, in degrees: right and up are positive.</summary>
        public static Vector2 TakeTilt() => new Vector2(FallRushTiltTake(0), FallRushTiltTake(1));

        private const string GfxKey = "fr.touch.gfx";

        /// <summary>The first visit on a phone starts on Low graphics (no bloom, 0.8 render scale); the player's own choice stays.</summary>
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        private static void FirstVisit()
        {
            if (!On || PlayerPrefs.GetInt(GfxKey, 0) == 1)
                return;
            GameSettings.GraphicsHigh = false;
            PlayerPrefs.SetInt(GfxKey, 1);
            PlayerPrefs.Save();
        }

        /// <summary>The design size a canvas scales from on this screen: 1280 units wide like on a computer, so the HUD gets as large as a wide phone
        /// allows; never under 560 units high, or the tall panels would not fit.</summary>
        public static Vector2 Design(int width, int height)
        {
            if (height <= 0 || width <= height)
                return new Vector2(1280f, 720f);
            return new Vector2(1280f, Mathf.Clamp(1280f * height / width, 560f, 720f));
        }
    }

    /// <summary>Keeps a canvas at <see cref="TouchDevice.Design"/> while the phone turns or its browser bars come and go.</summary>
    public sealed class TouchFit : MonoBehaviour
    {
        private CanvasScaler _scaler;
        private int _w, _h;

        private void Awake()
        {
            _scaler = GetComponent<CanvasScaler>();
            Update();
        }

        private void Update()
        {
            if (Screen.width == _w && Screen.height == _h)
                return;
            _w = Screen.width;
            _h = Screen.height;
            _scaler.referenceResolution = TouchDevice.Design(_w, _h);
            _scaler.matchWidthOrHeight = 1f;
        }
    }
}
