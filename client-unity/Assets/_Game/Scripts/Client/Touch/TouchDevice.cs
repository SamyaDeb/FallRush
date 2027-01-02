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
#else
        private static int FallRushTouch() => Array.IndexOf(Environment.GetCommandLineArgs(), "-fallrushTouch") >= 0 ? 1 : 0;
#endif
        private static int s_On = -1;

        public static bool On => (s_On >= 0 ? s_On : s_On = FallRushTouch()) == 1;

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
