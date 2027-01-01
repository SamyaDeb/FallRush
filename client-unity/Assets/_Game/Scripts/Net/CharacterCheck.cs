using System;
using System.Collections.Concurrent;
using System.Net.Http;
using System.Threading.Tasks;

namespace FallRush.Net
{
    /// <summary>
    /// You Claim (docs/22 §5): others see a character only when the missions server says this guest wallet earned it. The
    /// client asks through hello's shell fields (<c>char.tumble</c> + its wallet), so the wire format and protocol v7 stay:
    /// an older server ignores it. No URL set, or no answer = the Rushling. Looks only, never stats. Not checked (as with
    /// <see cref="ShellCheck"/>): that the client controls the wallet.
    /// </summary>
    public static class CharacterCheck
    {
        public const string Tumble = "char.tumble";

        /// <summary>Tumble's skins (docs/21 §3). They all come with him: who owns Tumble may wear any. 0 = the Original. The order is
        /// on the wire and in saved choices: only add at the end (at most 16).</summary>
        public static readonly string[] Skins = { "Original", "Lava", "Glacier", "Starlight", "Bubblegum", "SourApple", "Aurora" };

        /// <summary>The hello item of a skin: <c>char.tumble</c>, or <c>char.tumble.lava</c>.</summary>
        public static string ItemOf(int skin) => skin > 0 && skin < Skins.Length ? Tumble + "." + Skins[skin].ToLowerInvariant() : Tumble;
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(6), MaxResponseContentBufferSize = 4096 };
        public static readonly ConcurrentQueue<(ulong client, byte character, string why)> Results = new ConcurrentQueue<(ulong, byte, string)>();

        /// <summary>The indexer's API, e.g. <c>http://127.0.0.1:18788/api</c>.</summary>
        public static string Url => ServerSim.ArgStr("-fallrushMissionsUrl", "GAMESERVER_MISSIONS_URL");

        /// <summary>The look of a hello item: character id (<c>Characters.Dino</c> = 1) + skin in the high half; 0 = not a character.</summary>
        public static byte IdOf(string item)
        {
            for (var i = 0; item != null && i < Skins.Length; i++)
                if (item == ItemOf(i))
                    return (byte)(1 | i << 4);
            return 0;
        }

        public static void Begin(ulong client, string item, string wallet) => _ = Run(client, item, wallet, Url);

        private static async Task Run(ulong client, string item, string wallet, string url)
        {
            try
            {
                var bad = Refuse(item, wallet, url);
                if (bad != null)
                {
                    Results.Enqueue((client, 0, bad));
                    return;
                }

                var t = await Http.GetStringAsync($"{url.TrimEnd('/')}/missions/owns?wallet={wallet}&item={Tumble}").ConfigureAwait(false);
                Results.Enqueue(Owned(t) ? (client, IdOf(item), "ok " + item) : (client, (byte)0, "not earned"));
            }
            catch (Exception e)
            {
                Results.Enqueue((client, 0, "missions: " + e.Message));
            }
        }

        /// <summary>Why a request is not even asked, or null.</summary>
        public static string Refuse(string item, string wallet, string url)
        {
            if (string.IsNullOrEmpty(url))
                return "no missions url";
            if (IdOf(item) == 0)
                return "unknown character";
            var w = ShellCheck.Base58(wallet);
            return w == null || w.Length != 32 ? "bad wallet" : null;
        }

        public static bool Owned(string json) => json != null && json.Replace(" ", string.Empty).Contains("\"owns\":true");
    }
}
