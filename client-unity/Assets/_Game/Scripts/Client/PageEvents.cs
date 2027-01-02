using System.Runtime.InteropServices;

namespace FallRush.Client
{
    /// <summary>The web page around the game listens for a "fallrush" event (docs/24 §6): "menu" (the player left), "practice", and where the player
    /// is, for the page's LEAVE button: "wait" (waiting room), "in" (playing), "out" (the out screen is open), "watch".</summary>
    public static class PageEvents
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] private static extern void FallRushPageEvent(string what);

        public static void Send(string what) => FallRushPageEvent(what);
#else
        public static void Send(string what) { }
#endif
    }
}
