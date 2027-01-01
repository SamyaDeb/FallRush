using System;
using System.Collections.Generic;
using UnityEngine;

namespace FallRush.OnChain
{
    // P4 economy JSON (packages/chain/src/rollup.ts econ): JsonUtility shapes; chip amounts are base-unit strings
    // (6 decimals) so nothing is lost to floats.
    [Serializable] public sealed class EChips { public string wallet, balance, faucetTotal, cashedOut, won, spent; public long faucetAt; }
    [Serializable] public sealed class EBuy { public string by; public long tick; public int kind; }
    [Serializable] public sealed class EDrops { public string match, pot; public long lastTick; public int count; public EBuy[] buys = Array.Empty<EBuy>(); }
    [Serializable] public sealed class EWorld { public long tick; public int phase, round, roundPhase; public long roundStart; }
    [Serializable] public sealed class EMatch { public string pda; public int status, flags, players, round, champion; public int[] slots = Array.Empty<int>(); }
    [Serializable] public sealed class EState { public bool ok; public string error, wallet; public EChips chips; public EDrops drops; public EWorld world; public EMatch match; public int[] prices = Array.Empty<int>(); }
    [Serializable] public sealed class EReceiptBody { public int flags, trust, coreVersion, humanMask, mintedMask, drops; public string dropSpent, mapHash, preFinal, finalTranscript, dropLog, capsuleSeed, crown; public string[] wallets = Array.Empty<string>(); public int[] placements = Array.Empty<int>(), rarity = Array.Empty<int>(); }
    [Serializable] public sealed class EReceipt { public bool ok, onSolana; public string error, match, crownAsset, me; public int status, flags, champion, round; public EReceiptBody receipt; public string[] capsuleAssets = Array.Empty<string>(); }
    [Serializable] public sealed class EReply { public bool ok, session; public string error, sig; public int ms; }
    // P6: the season
    [Serializable] public sealed class ESeasonPlayer { public int crowns, finals, matches, achievements, drops, roundsSurvived; public string wallet; }
    [Serializable] public sealed class ESeason { public bool ok; public int id; public ESeasonPlayer player; }
    // P7: /api/status (the arena keepers) → the current match's VRF deal request
    [Serializable] public sealed class SKeeper { public string match, dealSig; }
    [Serializable] public sealed class SServer { public string id; public SKeeper keeper; }
    [Serializable] public sealed class SStatus { public bool ok; public SServer[] servers = Array.Empty<SServer>(); }

    /// <summary>
    /// P4: the player's side of the economy (Chaos Drops, receipt, claim), over the on-chain session's transport (WebGL
    /// bundle / Mac relay → <c>packages/chain</c> → the fall_rush program). The program takes a few RUSH test chips per drop,
    /// so the day's free ones are collected silently on first use (ChipBalance init + delegation by the burner, the faucet
    /// signed by the session key; no popup); the UI shows no chips. Polls the state once a second while an on-chain session
    /// runs. The program's Rush Markets have no UI since 2027-01-01 (docs/24 §4.2).
    /// </summary>
    public sealed class ChainEconomy : MonoBehaviour
    {
        public static ChainEconomy Instance { get; private set; }
        public const long One = 1_000_000;

        public EState State;
        public EReceipt Receipt;
        /// <summary>P6: my season stats.</summary>
        public ESeason Season;
        public string SeasonFor;
        public string LastError, LastSig, LastAction;
        public bool LastSession;
        public long Balance => State?.chips != null ? Parse(State.chips.balance) : -1;
        public string MatchPda;
        /// <summary>P7: the request_deal tx of the current match (from the arena keeper via /api/status; WebGL only).</summary>
        public string DealSig;
        private string _dealFor;
        private double _dealAt;
        public bool Available { get; private set; } = true;
        public int Calls, Errors;
        public readonly List<string> Log = new List<string>();

        private int _id;
        private readonly Dictionary<int, Action<string>> _pending = new Dictionary<int, Action<string>>();
        private readonly List<int> _ids = new List<int>(8);
        private double _nextPoll, _chipsAt = -1;
        private bool _stateInFlight, _chipsDone;

        public static ChainEconomy Ensure()
        {
            if (Instance != null)
                return Instance;
            var go = new GameObject("ChainEconomy");
            DontDestroyOnLoad(go);
            return go.AddComponent<ChainEconomy>();
        }

        private void Awake() => Instance = this;
        private void OnDestroy() { if (Instance == this) Instance = null; }

        public static long Parse(string s) => long.TryParse(s, out var v) ? v : 0;
        public static string Rush(long baseUnits) => (baseUnits / One).ToString("N0");

        private IChainTransport Tx
        {
            get
            {
                var s = OnChainSession.Instance;
                return s != null && s.isActiveAndEnabled ? s.Transport : null;
            }
        }

        private bool Rollup => OnChainSession.Instance != null && OnChainSession.Instance.Cfg.target != "emu";

        private void Call(string action, string args, Action<string> done)
        {
            var tx = Tx;
            if (tx == null)
                return;
            var id = ++_id;
            _pending[id] = done;
            Calls++;
            tx.Econ(id, action, args);
        }

        private void Update()
        {
            var tx = Tx;
            if (tx == null)
                return;
            if (_pending.Count > 0)
            {
                // P7 fix: a callback may queue the next call, so iterate a snapshot of the ids and
                // remove each one before its callback runs (the live build threw "Collection was modified" here, which
                // left finished calls pending and could run a callback twice).
                _ids.Clear();
                _ids.AddRange(_pending.Keys);
                foreach (var id in _ids)
                {
                    var r = tx.EconResult(id);
                    if (r == null || !_pending.TryGetValue(id, out var cb))
                        continue;
                    _pending.Remove(id);
                    try { cb(r); } catch (Exception e) { Debug.LogWarning("[econ] " + e.Message); }
                }
            }

            DealPoll();
            // economy reads / writes need the chain link only, not a joined slot (a hybrid client is
            // pre-joined through rounds 1–3, before the Final starts)
            if (!Rollup || !tx.Connected)
                return;
            var now = Time.realtimeSinceStartupAsDouble;
            // chips on first use: init + delegate (burner) + the day's faucet claim (session key), no popup
            if (!_chipsDone && (_chipsAt < 0 || now - _chipsAt > 20))
            {
                _chipsAt = now;
                Call("chips", "{}", r =>
                {
                    var j = JsonUtility.FromJson<EReply>(r);
                    _chipsDone = j.ok;
                    Note(j.ok ? "chips ready" : "chips: " + j.error);
                });
            }

            if (now >= _nextPoll && !_stateInFlight)
            {
                _nextPoll = now + 1.0;
                _stateInFlight = true;
                Call("state", "{}", r =>
                {
                    _stateInFlight = false;
                    var s = JsonUtility.FromJson<EState>(r);
                    if (s == null || !s.ok)
                    {
                        Available = !(r.Contains("no economy") || r.Contains("unknown economy"));
                        LastError = s?.error ?? r;
                        return;
                    }

                    State = s;
                    var m = s.match?.pda;
                    if (!string.IsNullOrEmpty(m) && m != MatchPda)
                    {
                        MatchPda = m;
                        Receipt = null;
                    }
                });
            }
        }

        /// <summary>P7: polls /api/status (same origin) every 3 s until the match's VRF deal request is known.</summary>
        private void DealPoll()
        {
            var m = State?.match?.pda;
            if (string.IsNullOrEmpty(m) || Application.platform != RuntimePlatform.WebGLPlayer || State.match.round > 1)
                return; // the Deal screen only (the keeper's request_deal lands during round 1 at the latest)
            if (_dealFor != m)
            {
                _dealFor = m;
                DealSig = null;
            }

            var now = Time.realtimeSinceStartupAsDouble;
            if (DealSig != null || now < _dealAt)
                return;
            _dealAt = now + 3.0;
            var req = UnityEngine.Networking.UnityWebRequest.Get("/api/status");
            req.SendWebRequest().completed += _ =>
            {
                try
                {
                    if (req.result != UnityEngine.Networking.UnityWebRequest.Result.Success)
                        return;
                    var st = JsonUtility.FromJson<SStatus>(req.downloadHandler.text);
                    if (st?.servers == null)
                        return;
                    foreach (var sv in st.servers)
                        if (sv?.keeper != null && sv.keeper.match == m && !string.IsNullOrEmpty(sv.keeper.dealSig))
                            DealSig = sv.keeper.dealSig;
                }
                catch (Exception e) { Debug.LogWarning("[econ] status: " + e.Message); }
                finally { req.Dispose(); }
            };
        }

        private void Note(string s)
        {
            Log.Add($"{DateTime.Now:HH:mm:ss} {s}");
            if (Log.Count > 12)
                Log.RemoveAt(0);
        }

        private void Reply(string what, string r, Action<bool> after)
        {
            var j = JsonUtility.FromJson<EReply>(r);
            LastAction = what;
            LastSig = j.sig;
            LastSession = j.session;
            if (!j.ok)
            {
                Errors++;
                LastError = j.error;
            }

            Note($"{what}: {(j.ok ? "ok" : j.error)} {(j.session ? "(session key)" : "")}");
            after?.Invoke(j.ok);
            _nextPoll = 0; // refresh now
        }

        /// <summary>P6: my season stats (crowns, achievements) from the indexer's /api/season.</summary>
        public void FetchSeason(string forMatch) =>
            Call("season", "{}", r =>
            {
                var x = JsonUtility.FromJson<ESeason>(r);
                if (x != null && x.ok)
                {
                    Season = x;
                    SeasonFor = forMatch;
                }
            });

        public void Drop(int kind, Action<bool> after = null) =>
            Call("drop", $"{{\"kind\":{kind}}}", r => Reply($"drop {kind}", r, after));

        public void FetchReceipt(string matchPda) =>
            Call("receipt", $"{{\"match\":\"{matchPda}\"}}", r =>
            {
                var x = JsonUtility.FromJson<EReceipt>(r);
                if (x != null && x.ok)
                    Receipt = x;
            });

        /// <summary>"Claim with Phantom": moves an asset the burner owns to <paramref name="toWallet"/> (Core TransferV1).</summary>
        public void Claim(string asset, string toWallet, Action<bool> after = null) =>
            Call("claim", $"{{\"asset\":\"{asset}\",\"to\":\"{toWallet}\"}}", r => Reply("claim", r, after));

        // ---- program rules mirrored for the UI (the program enforces them; this only greys buttons)
        public const int DropCap = 3, DropCooldownTicks = 150, SweeperFromT30 = 600;

        /// <summary><c>Match.flags</c>: 0x40 = Final on-chain after Classic rounds (<c>start_final</c>), 0x20 = the program
        /// simulates (<c>start_sim</c>, fullchain: every round; also set with 0x40). Either = the arena runs this match's Final.</summary>
        public const int FlagFinalMode = 0x40, FlagSimStarted = 0x20;

        public static bool ChainRuns(int matchFlags) => (matchFlags & (FlagFinalMode | FlagSimStarted)) != 0;

        /// <summary>fullchain: every round computed by the program (start_sim without the Final-mode bit).</summary>
        public static bool ChainAll(int matchFlags) => (matchFlags & FlagSimStarted) != 0 && (matchFlags & FlagFinalMode) == 0;

        public bool DropOpen(out string why)
        {
            why = null;
            var s = State;
            if (s?.world == null || s.match == null || !ChainRuns(s.match.flags) || s.world.round != 4 || s.world.roundPhase != 3)
            {
                why = "during the on-chain Final's RUSH only";
                return false;
            }

            if (s.drops != null && s.drops.count >= DropCap)
            {
                why = "3 drops this round";
                return false;
            }

            if (s.drops != null && s.drops.count > 0 && s.world.tick < s.drops.lastTick + DropCooldownTicks)
            {
                why = $"cooldown {(s.drops.lastTick + DropCooldownTicks - s.world.tick) / 30f:F1} s";
                return false;
            }

            return true;
        }

        public bool KindOnSale(int kind) => kind != 4 || (State?.world != null && State.world.tick - State.world.roundStart >= SweeperFromT30);

    }
}
