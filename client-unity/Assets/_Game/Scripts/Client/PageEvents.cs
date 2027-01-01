using System.Runtime.InteropServices;

namespace FallRush.Client
{
    /// <summary>The web page around the game listens for a "fallrush" event (docs/24 §6): "menu", "practice".</summary>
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
