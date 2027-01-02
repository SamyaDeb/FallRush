using UnityEngine;

namespace FallRush.Client
{
    /// <summary>What the thumbs ask for: written by <see cref="TouchControls"/>, read by PlayerInputSampler, FollowCamera and the match view.</summary>
    public static class VirtualPad
    {
        /// <summary>The stick, camera-relative, length 0 to 1.</summary>
        public static Vector2 Move;
        public static bool JumpHeld, DiveHeld, JumpEdge, DiveEdge;

        /// <summary>A finger is turning the camera.</summary>
        public static bool Looking;

        /// <summary>An emote button was pressed (1 to 4), or the settings button.</summary>
        public static int Emote;
        public static bool Settings;

        private static Vector2 s_Look;

        public static void AddLook(Vector2 d) => s_Look += d;

        /// <summary>The camera drag since the last call, in mouse units.</summary>
        public static Vector2 TakeLook()
        {
            var d = s_Look;
            s_Look = Vector2.zero;
            return d;
        }

        public static int TakeEmote()
        {
            var e = Emote;
            Emote = 0;
            return e;
        }

        public static bool TakeSettings()
        {
            var s = Settings;
            Settings = false;
            return s;
        }

        /// <summary>Lets go of everything (a panel opened, the player is out, the page lost focus).</summary>
        public static void Release()
        {
            Move = s_Look = Vector2.zero;
            JumpHeld = DiveHeld = JumpEdge = DiveEdge = Looking = false;
        }

        /// <summary>Finger travel → stick: full at the rim, nothing inside the dead zone, and a smooth start right after it.</summary>
        public static Vector2 Stick(Vector2 travel, float radius, float deadZone)
        {
            var v = travel / Mathf.Max(1f, radius);
            var len = v.magnitude;
            if (len <= deadZone)
                return Vector2.zero;
            return v / len * Mathf.Clamp01((len - deadZone) / (1f - deadZone));
        }
    }
}
