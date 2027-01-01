using System;
using System.Collections;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using FallRush.Net;
using UnityEngine;
using UnityEngine.Networking;

namespace FallRush.Client
{
    /// <summary>
    /// You Claim (docs/22): the client side of missions. The server counts progress from the recorded matches
    /// (tools/indexer/missions.ts, <c>/api/missions</c>); here we show it, sign claims with the guest wallet (a message, no
    /// Solana transaction) and remember what is worn. The last answer is kept, so the page still shows something offline.
    /// Everything is hidden while <see cref="On"/> is false (server switched off, or no guest wallet in this browser).
    /// </summary>
    public sealed class MissionsClient : MonoBehaviour
    {
        [Serializable] public sealed class Mission { public string id, group, title, state, item, prize; public int have, goal; public bool Ready => state == "ready"; public bool Claimed => state == "claimed"; }
        [Serializable] public sealed class Prize { public string id, item, kind, name; }
        [Serializable]
        public sealed class View
        {
            public bool ok, crowned;
            public string error, wallet;
            public Mission[] missions = Array.Empty<Mission>();
            public Prize[] chest = Array.Empty<Prize>(), owned = Array.Empty<Prize>();
            public string[] counted = Array.Empty<string>();
            public int stamps;
        }

        [Serializable] private sealed class Features { public bool missions; }

        public const string TumbleItem = "char.tumble";
        private const string KView = "fr.missions.view", KWait = "fr.missions.wait", KWaitUntil = "fr.missions.waitUntil", KWear = "fr.wear.";
        private const double WaitMinutes = 20; // a match counts when its last round is over and Solana has the receipt

        private static MissionsClient s_I;
        private static View s_View;
        private static bool s_On;
        private bool _busy;
        private float _next;

        public static event Action Changed;

        /// <summary>Missions exist here: the server has them and this browser has a guest wallet.</summary>
        public static bool On => s_On && s_View != null;
        public static View Now => s_View;
        /// <summary>The last request failed: what is shown is the last known progress.</summary>
        public static bool Offline { get; private set; }
        public static string Wallet { get; private set; } = string.Empty;

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] private static extern void fr_claim_boot(string url);
        [DllImport("__Internal")] private static extern int fr_claim_state();
        [DllImport("__Internal")] private static extern string fr_claim_guest();
        [DllImport("__Internal")] private static extern string fr_claim_sign(string action, string id);
#else
        private static void fr_claim_boot(string url) { }
        private static int fr_claim_state() => -1;
        private static string fr_claim_guest() => string.Empty;
        private static string fr_claim_sign(string action, string id) => string.Empty;
#endif

        /// <summary>Called by the menu: finds the guest wallet once, then keeps the progress fresh while the menu is open.</summary>
        public static void Begin()
        {
            if (Application.platform != RuntimePlatform.WebGLPlayer)
                return;
            if (s_I == null)
            {
                var go = new GameObject("MissionsClient");
                DontDestroyOnLoad(go);
                s_I = go.AddComponent<MissionsClient>();
                s_I.StartCoroutine(s_I.Boot());
            }
            else
                Refresh();
        }

        public static void Refresh()
        {
            if (s_I != null)
                s_I._next = 0f;
        }

        private IEnumerator Boot()
        {
            _next = float.MaxValue;
            fr_claim_boot(Application.streamingAssetsPath + "/fallrush-claim.js");
            while (fr_claim_state() == 2)
                yield return null;
            if (fr_claim_state() != 1)
                yield break;
            Wallet = fr_claim_guest() ?? string.Empty;
            if (Wallet.Length == 0)
                yield break; // no browser storage: progress could never be found again
            var known = Parse<View>(PlayerPrefs.GetString(KView, string.Empty));
            if (known != null && known.ok && known.wallet == Wallet)
                s_View = known;
            for (var tries = 0; !s_On && tries < 5; tries++)
            {
                Features f = null;
                yield return Http("GET", "/features", null, (code, text) => f = code == 200 ? Parse<Features>(text) : null);
                if (f != null && !f.missions)
                    yield break; // switched off
                if (f != null)
                    s_On = true;
                else
                    yield return new WaitForSecondsRealtime(4f);
            }

            _next = 0f;
        }

        private void Update()
        {
            if (!s_On || _busy || Time.unscaledTime < _next || UnityEngine.SceneManagement.SceneManager.GetActiveScene().name != NetBootstrap.MenuScene)
                return;
            _next = Time.unscaledTime + (Waiting ? 6f : 45f);
            StartCoroutine(Fetch());
        }

        private IEnumerator Fetch()
        {
            _busy = true;
            yield return Http("GET", "/missions?wallet=" + Wallet, null, (_, text) => Take(Parse<View>(text), text));
            _busy = false;
        }

        private static bool Take(View v, string text)
        {
            var ok = v != null && v.ok && v.wallet == Wallet;
            Offline = !ok;
            if (ok)
            {
                s_View = v;
                PlayerPrefs.SetString(KView, text);
                if (Waiting && Array.IndexOf(v.counted, PlayerPrefs.GetString(KWait)) >= 0)
                    PlayerPrefs.DeleteKey(KWait);
            }

            Changed?.Invoke();
            return ok;
        }

        /// <summary>Claim (the prize goes into the chest) or open (it comes out). <paramref name="done"/>: ok, or what went wrong.</summary>
        public static void Act(string action, string id, Action<bool, string> done)
        {
            if (s_I != null && On)
                s_I.StartCoroutine(s_I.ActRun(action, id, done));
            else
                done?.Invoke(false, "Missions are not available right now");
        }

        private IEnumerator ActRun(string action, string id, Action<bool, string> done)
        {
            while (_busy)
                yield return null;
            _busy = true;
            var body = fr_claim_sign(action, id);
            View v = null;
            var raw = string.Empty;
            if (!string.IsNullOrEmpty(body))
                yield return Http("POST", "/missions", body, (_, text) => { v = Parse<View>(text); raw = text; });
            _busy = false;
            var ok = v != null && v.ok;
            if (ok)
                Take(v, raw);
            done?.Invoke(ok, ok ? null : !string.IsNullOrEmpty(v?.error) ? v.error : "No connection. Nothing is lost: try again");
        }

        internal static IEnumerator Http(string method, string path, string body, Action<long, string> done)
        {
            using var req = new UnityWebRequest("/api" + path, method);
            req.downloadHandler = new DownloadHandlerBuffer();
            if (body != null)
            {
                req.uploadHandler = new UploadHandlerRaw(System.Text.Encoding.UTF8.GetBytes(body));
                req.SetRequestHeader("content-type", "application/json");
            }

            req.timeout = 10;
            yield return req.SendWebRequest();
            done(req.responseCode, req.downloadHandler?.text ?? string.Empty);
        }

        public static T Parse<T>(string json) where T : class
        {
            try { return string.IsNullOrEmpty(json) ? null : JsonUtility.FromJson<T>(json); }
            catch (Exception) { return null; }
        }

        // ------------------------------------------------------------------ what to show

        public static Mission Find(string id)
        {
            foreach (var m in s_View?.missions ?? Array.Empty<Mission>())
                if (m.id == id)
                    return m;
            return null;
        }

        public static int ReadyCount
        {
            get
            {
                var n = 0;
                foreach (var m in s_View?.missions ?? Array.Empty<Mission>())
                    if (m.Ready)
                        n++;
                return n;
            }
        }

        public static int InChest => s_View?.chest?.Length ?? 0;
        /// <summary>The number on the chest: missions to claim + prizes to open.</summary>
        public static int Badge => ReadyCount + InChest;

        /// <summary>The mission to push on the play menu: a finished one, else Tumble, else the one nearest its goal (road first).</summary>
        public static Mission Next(View v)
        {
            Mission best = null;
            var score = -1f;
            foreach (var m in v?.missions ?? Array.Empty<Mission>())
            {
                if (m.Claimed || m.goal <= 0)
                    continue;
                var s = m.Ready ? 10f : m.have / (float)m.goal + (m.group == "road" ? 0.5f : m.group == "tumble" ? 5f : 0f);
                if (s <= score)
                    continue;
                score = s;
                best = m;
            }

            return best;
        }

        // ------------------------------------------------------------------ the match just played

        /// <summary>A match this browser played that the server has not counted yet.</summary>
        public static bool Waiting => !string.IsNullOrEmpty(PlayerPrefs.GetString(KWait, string.Empty)) &&
                                      long.TryParse(PlayerPrefs.GetString(KWaitUntil, "0"), out var t) && DateTimeOffset.UtcNow.ToUnixTimeSeconds() < t;

        public static void Played(string matchHex)
        {
            if (string.IsNullOrEmpty(matchHex))
                return;
            PlayerPrefs.SetString(KWait, matchHex);
            PlayerPrefs.SetString(KWaitUntil, DateTimeOffset.UtcNow.AddMinutes(WaitMinutes).ToUnixTimeSeconds().ToString());
            PlayerPrefs.Save();
        }

        public struct Bar { public string Title; public int From, To, Goal; public bool Done => To >= Goal && From < Goal; }

        /// <summary>
        /// The missions one match moves, before the server confirms it (only the bars after a match use this): matches +1,
        /// rounds + <paramref name="rounds"/>, a Final. Finished ones first.
        /// </summary>
        public static List<Bar> Preview(View v, int rounds, bool final)
        {
            var bars = new List<Bar>();
            foreach (var m in v?.missions ?? Array.Empty<Mission>())
            {
                if (m.state != "open" || m.group == "card")
                    continue;
                var add = m.id switch
                {
                    "tumble" or "first" or "d.play2" => 1,
                    "round1" or "round5" or "d.round" => rounds,
                    "final" => final ? 1 : 0,
                    _ => 0,
                };
                if (add > 0 && m.have < m.goal)
                    bars.Add(new Bar { Title = m.title, From = m.have, To = Mathf.Min(m.goal, m.have + add), Goal = m.goal });
            }

            bars.Sort((a, b) => b.Done.CompareTo(a.Done));
            return bars;
        }

        // ------------------------------------------------------------------ what you wear

        public static bool Owns(string item)
        {
            foreach (var p in s_View?.owned ?? Array.Empty<Prize>())
                if (p.item == item)
                    return true;
            return false;
        }

        /// <summary>The worn item of a kind ("title", "puff", "confetti", "character"), or null. Only what is yours.</summary>
        public static string Worn(string kind)
        {
            if (Given != null)
                return Given.TryGetValue(kind, out var g) ? g : null;
            if (s_View == null && !s_Loaded)
            {
                s_Loaded = true;
                s_View = Parse<View>(PlayerPrefs.GetString(KView, string.Empty)); // the look is right before the server answers
            }

            var id = PlayerPrefs.GetString(KWear + kind, string.Empty);
            return id.Length > 0 && Owns(id) ? id : null;
        }

        private static bool s_Loaded, s_GivenRead;
        private static Dictionary<string, string> s_Given;

        /// <summary>
        /// What the web lobby put on you (<c>?wear=title.fresh,puff.mint,char.tumble</c>); null without it. The lobby sends
        /// only what the server says is yours. Clouds and confetti are seen by you alone, and the game server checks a
        /// character again, so a made-up address gains nothing.
        /// </summary>
        private static Dictionary<string, string> Given
        {
            get
            {
                if (s_GivenRead)
                    return s_Given;
                s_GivenRead = true;
                var q = FallRush.Shared.NetTargets.GetQueryParam(UnityEngine.Application.absoluteURL, "wear");
                return q == null ? null : s_Given = ParseWear(q);
            }
        }

        public static Dictionary<string, string> ParseWear(string list)
        {
            var d = new Dictionary<string, string>();
            foreach (var item in list.Split(','))
            {
                var dot = item.IndexOf('.');
                var kind = dot > 0 ? item.Substring(0, dot) : string.Empty;
                if (kind == "char")
                    kind = "character";
                if (kind is "title" or "puff" or "confetti" or "character")
                    d[kind] = item;
            }

            return d;
        }

        public static void Wear(string kind, string item)
        {
            PlayerPrefs.SetString(KWear + kind, item ?? string.Empty);
            PlayerPrefs.Save();
            Changed?.Invoke();
        }

        public static string NameOf(string item)
        {
            foreach (var p in s_View?.owned ?? Array.Empty<Prize>())
                if (p.item == item)
                    return p.name;
            return string.Empty;
        }

        /// <summary>Tests: puts a view in place without a server.</summary>
        public static void SetForTest(View v) { s_View = v; s_On = v != null; s_Loaded = true; }
    }
}
