using System;
using System.Collections;
using FallRush.Net;
using UnityEngine;

namespace FallRush.Client
{
    /// <summary>
    /// docs/23: your rank, read from the server (/api/rank). The sums here only move the bar the moment you are out; the
    /// server counts the recorded match a few minutes later and its number wins. Same rules as tools/indexer/ranks.ts
    /// (RankTests reads the same cases as ranks.test.ts).
    /// </summary>
    public sealed class RankClient : MonoBehaviour
    {
        [Serializable] public sealed class Pay { public string k; public int pts; }
        [Serializable]
        public sealed class View
        {
            public bool ok, firstToday;
            public string wallet, rank, step;
            public int pts, tier, best;
            public Pay[] pay = Array.Empty<Pay>();
            public string[] counted = Array.Empty<string>();
        }

        [Serializable] private sealed class Features { public bool ranks; }

        public static readonly string[] Names = { "Bronze", "Silver", "Gold", "Platinum", "Diamond", "Ace", "Unfallen" };
        private static readonly string[] s_Steps = { "IV", "III", "II", "I" };
        private static readonly Sprite[] s_Emblems = new Sprite[7];
        private static RankClient s_I;
        private static string s_Wait;
        private static float s_WaitUntil;

        /// <summary>Your rank; null while it is not known or the server has no ranks (then nothing about ranks is shown).</summary>
        public static View Now { get; private set; }

        /// <summary>Pictures on this computer: start with N points (<c>-fallrushRankTest 380</c>; only in the Mac test player).</summary>
#if UNITY_EDITOR || FALLRUSH_DEV_SERVER
        public static bool Testing => Arg("-fallrushRankTest") != null;
#else
        public static bool Testing => false;
#endif

        public static int TierOf(int pts) => Mathf.Min(5, pts / 400);
        public static string Name(int pts) => pts >= 2000 ? Names[5] : $"{Names[TierOf(pts)]} {s_Steps[pts % 400 / 100]}";
        /// <summary>How full the bar to the next step is. Ace has no steps: its bar runs to 2,400.</summary>
        public static float Fill(int pts) => pts >= 2000 ? Mathf.Clamp01((pts - 2000) / 400f) : pts % 100 / 100f;
        public static string ToNext(int pts) => pts >= 2000 ? "Top 10 with 2,400 points: Unfallen" : $"{100 - pts % 100} points to {Name(pts - pts % 100 + 100)}";

        /// <summary>Your new total after a result: the server's price for it, the two extras, and never below the best rank.</summary>
        public static int After(View v, string result, int outlasted)
        {
            var p = Array.Find(v.pay, x => x.k == result);
            if (p == null)
                return v.pts;
            var extra = result == "left" ? 0 : (v.firstToday && TierOf(v.pts) <= 2 ? 20 : 0) + Mathf.Min(25, 5 * outlasted);
            return Mathf.Max(v.pts + p.pts + extra, v.best * 400);
        }

        /// <summary>Did you play? The server's rule (tools/indexer/played.ts) on what this browser saw: no points for standing still.</summary>
        public sealed class Play
        {
            private readonly float[] _time = new float[5], _moved = new float[5];

            public void Clear()
            {
                Array.Clear(_time, 0, 5);
                Array.Clear(_moved, 0, 5);
            }

            public void Add(int round, float dt, bool moving)
            {
                if (round < 1 || round > 4)
                    return;
                _time[round] += dt;
                if (moving)
                    _moved[round] += dt;
            }

            /// <summary>Null when this browser did not see the match (a reload): then the bar waits for the server.</summary>
            public bool? Ok(int outRound)
            {
                float t = 0f, m = 0f;
                for (var r = 1; r <= outRound; r++)
                {
                    t += _time[r];
                    m += _moved[r];
                }

                if (_time[outRound] < 1f)
                    return null;
                return m >= t * 0.1f && _moved[outRound] >= Mathf.Min(3f, _time[outRound] * 0.1f);
            }
        }

        public static Sprite Emblem(int tier)
        {
            tier = Mathf.Clamp(tier, 0, 6);
            if (s_Emblems[tier] != null)
                return s_Emblems[tier];
            var t = Resources.Load<Texture2D>("FallRush/Ranks/rank-" + Names[tier].ToLowerInvariant());
            return t == null ? null : s_Emblems[tier] = Sprite.Create(t, new Rect(0, 0, t.width, t.height), new Vector2(0.5f, 0.5f), 100f);
        }

        public static void Begin()
        {
            var test = Testing ? Arg("-fallrushRankTest") : null;
            if (Now == null && test != null && int.TryParse(test, out var pts))
                Now = new View { ok = true, firstToday = true, pts = pts, tier = TierOf(pts), best = TierOf(pts), pay = new[] { new Pay { k = "r1", pts = 20 }, new Pay { k = "r2", pts = 50 }, new Pay { k = "r3", pts = 80 }, new Pay { k = "third", pts = 120 }, new Pay { k = "second", pts = 150 }, new Pay { k = "crown", pts = 220 } } };
            if (s_I != null || Application.platform != RuntimePlatform.WebGLPlayer)
                return;
            var go = new GameObject("RankClient");
            DontDestroyOnLoad(go);
            s_I = go.AddComponent<RankClient>();
        }

        private static string Arg(string name)
        {
            var a = Environment.GetCommandLineArgs();
            var i = Array.IndexOf(a, name);
            return i >= 0 && i + 1 < a.Length ? a[i + 1] : null;
        }

        /// <summary>The bar moved: keep this number until the server has counted the match.</summary>
        public static void Moved(string matchHex, int pts)
        {
            Now.pts = pts;
            Now.tier = TierOf(pts);
            Now.best = Mathf.Max(Now.best, Now.tier);
            Now.firstToday = false;
            s_Wait = matchHex;
            s_WaitUntil = Time.unscaledTime + 900f;
        }

        private IEnumerator Start()
        {
            for (var i = 0; i < 40 && string.IsNullOrEmpty(MissionsClient.Wallet); i++)
                yield return new WaitForSecondsRealtime(0.5f);
            var wallet = MissionsClient.Wallet;
            if (string.IsNullOrEmpty(wallet))
                yield break;
            Features f = null;
            for (var i = 0; f == null && i < 5; i++)
            {
                yield return MissionsClient.Http("GET", "/features", null, (code, text) => f = code == 200 ? MissionsClient.Parse<Features>(text) : null);
                if (f == null)
                    yield return new WaitForSecondsRealtime(4f);
            }

            if (f == null || !f.ranks)
                yield break;
            while (true)
            {
                View v = null;
                yield return MissionsClient.Http("GET", "/rank?wallet=" + wallet, null, (_, text) => v = MissionsClient.Parse<View>(text));
                if (v != null && v.ok && (s_Wait == null || Time.unscaledTime > s_WaitUntil || Array.IndexOf(v.counted, s_Wait) >= 0))
                {
                    Now = v;
                    s_Wait = null;
                }

                yield return new WaitForSecondsRealtime(v == null ? 10f : 60f);
            }
        }
    }
}
