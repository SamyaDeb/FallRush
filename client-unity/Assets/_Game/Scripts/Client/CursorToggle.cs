using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.InputSystem;

namespace FallRush.Client
{
    /// <summary>
    /// Cmd (Mac) / Ctrl (Windows, Linux) switches the cursor in play: a tap shows it for the UI, the next tap hides it and
    /// gives the mouse back to the camera. Only a lone tap counts (see <see cref="ModifierTap"/>), so Cmd+Tab or Ctrl+C
    /// never flips the cursor. When the cursor may be hidden stays with <see cref="CursorPolicy"/>.
    /// </summary>
    public sealed class CursorToggle
    {
        private ModifierTap _tap;

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] private static extern int FallRushIsMac();
        [DllImport("__Internal")] private static extern int FallRushPointerLocked();
        [DllImport("__Internal")] private static extern void FallRushPointerLock();
        [DllImport("__Internal")] private static extern void FallRushTabGuard(int on);
#else
        private static int FallRushIsMac() => Application.platform == RuntimePlatform.OSXPlayer || Application.platform == RuntimePlatform.OSXEditor ? 1 : 0;
        private static int FallRushPointerLocked() => Cursor.lockState == CursorLockMode.Locked ? 1 : 0;
        private static void FallRushPointerLock() { }
        private static void FallRushTabGuard(int on) { }
#endif

        private static int s_Mac = -1;

        public static bool IsMac => (s_Mac >= 0 ? s_Mac : s_Mac = FallRushIsMac()) == 1;

        /// <summary>The key as the hints name it.</summary>
        public static string KeyName => IsMac ? "Cmd" : "Ctrl";

        /// <summary>The pointer is really locked (the browser can refuse a lock that Unity already reports as taken).</summary>
        public static bool Locked => Cursor.lockState == CursorLockMode.Locked && FallRushPointerLocked() == 1;

        /// <summary>Hides the cursor: the mouse moves the camera.</summary>
        public static void Hide()
        {
            Cursor.lockState = CursorLockMode.Locked;
            FallRushPointerLock();
        }

        /// <summary>Shows the cursor. Counts as the game's own release, so it does not open the settings like Esc does.</summary>
        public static void Show()
        {
            Cursor.lockState = CursorLockMode.None;
            CursorPolicy.PolicyFreeFrame = Time.frameCount;
        }

        /// <summary>WebGL: a tab closed by Cmd+W / Ctrl+W during play asks first (W is also "run").</summary>
        public static void GuardTab(bool on) => FallRushTabGuard(on ? 1 : 0);

        /// <summary>Call once per frame: true on the frame the toggle key was tapped on its own.</summary>
        public bool Tapped()
        {
            var kb = Keyboard.current;
            if (kb == null)
                return false;
            var a = IsMac ? kb.leftMetaKey : kb.leftCtrlKey;
            var b = IsMac ? kb.rightMetaKey : kb.rightCtrlKey;
            var pressed = a.wasPressedThisFrame || b.wasPressedThisFrame;
            var other = false;
            if (pressed || _tap.Armed)
            {
                foreach (var k in kb.allKeys)
                    if (k != null && k != a && k != b && k.wasPressedThisFrame)
                        other = true;
                var m = Mouse.current;
                if (m != null && (m.leftButton.wasPressedThisFrame || m.rightButton.wasPressedThisFrame))
                    other = true;
            }
            return _tap.Step(pressed, a.wasReleasedThisFrame || b.wasReleasedThisFrame, other, Application.isFocused, Time.unscaledTime);
        }

        /// <summary>The on-screen reminder while the cursor is free: "[Cmd] Hide cursor &amp; look around". Clicks go through it.</summary>
        public static GameObject BuildHint(Transform canvas)
        {
            var row = UiKit.Row(canvas, 34f, 8f, TextAnchor.MiddleCenter);
            row.name = "CursorHint";
            row.anchorMin = row.anchorMax = row.pivot = new Vector2(0.5f, 0f);
            row.anchoredPosition = new Vector2(0f, 84f);
            row.sizeDelta = new Vector2(460f, 34f);
            UiKit.Keycap(row, KeyName, 15, 28f);
            var t = UiKit.HudText(row, 20, Color.white);
            t.text = "Hide cursor & look around";
            t.GetComponent<UnityEngine.UI.LayoutElement>().ignoreLayout = false;
            foreach (var g in row.GetComponentsInChildren<UnityEngine.UI.Graphic>(true))
                g.raycastTarget = false;
            row.gameObject.SetActive(false);
            return row.gameObject;
        }
    }

    /// <summary>
    /// A lone tap of a modifier key: pressed and released within <see cref="MaxHold"/> with no other key or mouse button
    /// pressed in between and without the window losing focus. Keys already held (running with W) do not matter.
    /// </summary>
    public struct ModifierTap
    {
        public const float MaxHold = 0.6f;

        private float _at;

        public bool Armed { get; private set; }

        public bool Step(bool pressed, bool released, bool otherPressed, bool focused, float now)
        {
            if (pressed)
            {
                Armed = true;
                _at = now;
            }
            if (!Armed)
                return false;
            if (otherPressed || !focused || now - _at > MaxHold)
            {
                Armed = false;
                return false;
            }
            if (!released)
                return false;
            Armed = false;
            return true;
        }
    }
}
