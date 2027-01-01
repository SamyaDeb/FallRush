using System.Text;
using FallRush.Client;
using FallRush.Net;
using FallRush.Shared;
using TMPro;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.UI;

namespace FallRush.OnChain
{
    /// <summary>
    /// P4 economy UI, P7 card redesign (UiKit cards + UiMotion; Classic screens untouched): the Chaos Drops dock (cooldown
    /// ring, no price) for eliminated players and spectators during the on-chain Final; the drop banner that slides in; the
    /// receipt card (Rollup ✓ → Solana ✓ → minted asset tiles → badges → explorer / receipt buttons, Claim with Phantom);
    /// F3 debug. Betting was taken out of the game on 2027-01-01 (docs/24 §4.2); the program still has its markets.
    /// </summary>
    public sealed class EconomyHud : MonoBehaviour
    {
        public static EconomyHud Instance { get; private set; }

        private RectTransform _canvas, _dropBar, _receipt, _banner;
        private TMP_Text _debug;
        private RectTransform _debugPanel;
        private readonly StringBuilder _sb = new StringBuilder(2048);
        private int _seenDrops;
        private double _bannerUntil;
        private bool _showDebug;
        private string _receiptFor;

        public static readonly string[] Rarity = { "Common", "Rare", "Epic", "Legendary" };
        public static readonly Color[] RarityColour = { new Color(0.62f, 0.66f, 0.76f), UiKit.Sky, UiKit.Grape, UiKit.SunYellow };

        // drops
        private readonly DropCard[] _drops = new DropCard[5];
        private TMP_Text _dropInfo, _bannerText;
        private Image _bannerIcon;
        private string _lastDropErr;

        private struct DropCard { public RectTransform Root; public Button Button; public Image Ring; }

        // receipt
        private UiKit.Card _receiptCard;
        private ReceiptCard _steps;
        private TMP_Text _rChamp, _rLines, _rWarn;
        private RectTransform _rWarnRow;
        private Button _claim, _backup, _close;
        private bool _assetsShown, _closed;
        private string _receiptMatch;

        public static EconomyHud Ensure()
        {
            if (Instance != null)
                return Instance;
            var go = new GameObject("EconomyHud");
            DontDestroyOnLoad(go);
            return go.AddComponent<EconomyHud>();
        }

        private void Awake()
        {
            Instance = this;
            _canvas = UiKit.CreateCanvas("EconomyCanvas", 40);
            DontDestroyOnLoad(_canvas.gameObject); // the on-chain session loads the map scene after this HUD exists
            BuildDropBar();
            BuildBanner();
            BuildReceipt();
            MatchHud.DealProvider = DealLink;
            MatchHud.ChampionExtrasProvider = ChampionExtras;
            _debugPanel = Pill(_canvas, new Vector2(0f, 0.5f), new Vector2(14f, -40f), new Vector2(560f, 300f), new Color(0.08f, 0.04f, 0.16f, 0.88f), out _debug, 13, Color.white);
            _debug.alignment = TextAlignmentOptions.TopLeft;
            _debugPanel.gameObject.SetActive(false);
        }

        private void OnDestroy()
        {
            if (Instance == this)
                Instance = null;
            if (_canvas != null)
                Destroy(_canvas.gameObject);
        }

        private static RectTransform Pill(Transform canvas, Vector2 anchor, Vector2 pos, Vector2 size, Color fill, out TMP_Text text, int fontSize, Color textColor)
        {
            var go = new GameObject("EconPill", typeof(RectTransform));
            var rt = (RectTransform)go.transform;
            rt.SetParent(canvas, false);
            rt.anchorMin = rt.anchorMax = anchor;
            rt.pivot = anchor;
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            UiKit.Pill(rt, fill);
            text = UiKit.Label(rt, string.Empty, fontSize, textColor, FontStyle.Bold);
            text.alignment = TextAlignmentOptions.Center;
            text.richText = true;
            var trt = (RectTransform)text.transform;
            trt.anchorMin = Vector2.zero;
            trt.anchorMax = Vector2.one;
            UiKit.Stretch(trt, 8f);
            text.GetComponent<LayoutElement>().ignoreLayout = true;
            return rt;
        }

        private static Button Small(Transform row, string text, Color c, float w, UnityEngine.Events.UnityAction a, int size = 16, float h = 34f)
        {
            var b = UiKit.Button(row, text, c, a);
            foreach (var t in b.GetComponentsInChildren<TMP_Text>(true))
            {
                t.fontSize = size;
                t.enableAutoSizing = false;
                t.textWrappingMode = TextWrappingModes.NoWrap;
            }

            var le = b.GetComponent<LayoutElement>();
            le.preferredWidth = le.minWidth = w;
            le.preferredHeight = le.minHeight = h;
            return b;
        }

        // ------------------------------------------------------------------ build

        private static UiIcon DropIcon(int k) => k switch
        {
            ChaosDropFx.LidFrenzy => UiIcon.Final,
            ChaosDropFx.BumperRain => UiIcon.Capsule,
            ChaosDropFx.WindGust => UiIcon.Swirl,
            _ => UiIcon.Ring,
        };

        private static UiKit.CardHue DropHue(int k) => k switch
        {
            ChaosDropFx.LidFrenzy => UiKit.CardHue.Lemon,
            ChaosDropFx.BumperRain => UiKit.CardHue.Bubblegum,
            ChaosDropFx.WindGust => UiKit.CardHue.Soda,
            _ => UiKit.CardHue.Tangerine,
        };

        /// <summary>
        /// P7-UX (OC-44): the Chaos Drops dock, bottom-right above the chain chip (it was a 900 × 150 bar over the middle of
        /// the Final): four round buttons with the drop's icon and a cooldown ring.
        /// </summary>
        private void BuildDropBar()
        {
            var bar = UiKit.MakeCard(_canvas, UiKit.CardSize.S, UiKit.CardHue.Grape, "CHAOS DROPS", new Vector2(372f, 132f), UiIcon.Bolt);
            _dropBar = bar.Root;
            _dropBar.anchorMin = _dropBar.anchorMax = _dropBar.pivot = new Vector2(1f, 0f);
            _dropBar.anchoredPosition = new Vector2(-16f, 92f);
            var row = UiKit.Row(bar.Body, 80f, 10f, TextAnchor.MiddleCenter);
            for (var k = 1; k <= 4; k++)
            {
                var kk = k;
                var col = new GameObject("Drop", typeof(RectTransform), typeof(VerticalLayoutGroup), typeof(LayoutElement)).GetComponent<RectTransform>();
                col.SetParent(row, false);
                var cle = col.GetComponent<LayoutElement>();
                cle.minWidth = cle.preferredWidth = 78f;
                var vl = col.GetComponent<VerticalLayoutGroup>();
                vl.childAlignment = TextAnchor.UpperCenter;
                vl.childControlWidth = vl.childControlHeight = true;
                vl.childForceExpandWidth = vl.childForceExpandHeight = false;
                vl.spacing = 2;
                var b = UiKit.RoundButton(col, DropIcon(k), null, UiKit.CardPastel(DropHue(k)), 60f, () => OnDrop(kk), UiKit.CardRim(DropHue(k)));
                var face = b.transform.Find("Face");
                var ring = UiKit.Shape(face, "Cooldown", UiKit.CardRim(DropHue(k)), UiIcons.Get(UiIcon.Ring));
                ring.type = Image.Type.Filled;
                ring.fillMethod = Image.FillMethod.Radial360;
                ring.fillOrigin = (int)Image.Origin360.Top;
                ring.fillClockwise = false;
                UiKit.Stretch(ring.rectTransform, -4f);
                var name = UiKit.Label(col, Title(ChaosDropFx.Names[k]), 11, UiKit.Ink, FontStyle.Bold, 13);
                name.textWrappingMode = TextWrappingModes.NoWrap;
                _drops[k] = new DropCard { Root = (RectTransform)b.transform, Button = b, Ring = ring };
            }

            _dropInfo = UiKit.Label(bar.Ribbon, string.Empty, 12, Color.white, FontStyle.Bold, 14);
            _dropInfo.GetComponent<LayoutElement>().ignoreLayout = true;
            var irt = (RectTransform)_dropInfo.transform;
            irt.anchorMin = irt.anchorMax = irt.pivot = new Vector2(1f, 0.5f);
            irt.anchoredPosition = new Vector2(-10f, 0f);
            irt.sizeDelta = new Vector2(180f, 20f);
            _dropInfo.alignment = TextAlignmentOptions.Right;
            _dropBar.gameObject.SetActive(false);
        }

        private void BuildBanner()
        {
            var c = UiKit.MakeCard(_canvas, UiKit.CardSize.S, UiKit.CardHue.Grape, "CHAOS DROP", new Vector2(560f, 78f), UiIcon.Bolt);
            _banner = c.Root;
            _banner.anchorMin = _banner.anchorMax = _banner.pivot = new Vector2(0.5f, 1f);
            _banner.anchoredPosition = new Vector2(0f, -146f); // under the top-centre counter + callout
            var row = UiKit.Row(c.Body, 40f, 8f, TextAnchor.MiddleCenter);
            _bannerIcon = UiKit.IconImage(row, UiIcon.Swirl, UiKit.CardRim(UiKit.CardHue.Grape), 30f);
            _bannerText = UiKit.Cell(row, string.Empty, 470f, 20, UiKit.Ink, TextAlignmentOptions.Left, true);
            _bannerText.font = UiKit.Display;
            _banner.gameObject.SetActive(false);
        }

        private void BuildReceipt()
        {
            // P7-UX2: the on-chain receipt (Rollup ✓ → Solana ✓ → assets), top-left, top-aligned with the standings card
            _receiptCard = UiKit.MakeCard(_canvas, UiKit.CardSize.M, UiKit.CardHue.Tangerine, "ON-CHAIN RECEIPT", new Vector2(480f, 540f), UiIcon.Check);
            _receipt = _receiptCard.Root;
            _receipt.anchorMin = _receipt.anchorMax = _receipt.pivot = new Vector2(0f, 1f);
            _receipt.anchoredPosition = new Vector2(16f, -72f);
            var body = _receiptCard.Body;
            body.GetComponent<VerticalLayoutGroup>().spacing = 3;
            _close = Small(_receiptCard.Ribbon, "✕", UiKit.CardPastel(UiKit.CardHue.Tangerine), 32f, () => { _closed = true; UiMotion.Hide(_receipt); }, 18, 28f);
            var crt = (RectTransform)_close.transform;
            _close.GetComponent<LayoutElement>().ignoreLayout = true;
            crt.anchorMin = crt.anchorMax = crt.pivot = new Vector2(1f, 0.5f);
            crt.anchoredPosition = new Vector2(-8f, 0f);
            crt.sizeDelta = new Vector2(32f, 28f);
            _rChamp = UiKit.Label(body, string.Empty, 22, UiKit.Ink, FontStyle.Bold, 30);
            _rChamp.font = UiKit.Display;
            _steps = ReceiptCard.Create(body, 440f, 150f);
            _rLines = UiKit.Label(body, string.Empty, 13, UiKit.Ink, FontStyle.Normal, 20); // P7-UX2: grows with its lines (was a fixed 96 px)
            _rLines.alignment = TextAlignmentOptions.TopLeft;
            _rWarnRow = UiKit.Row(body, 44f, 6f);
            UiKit.IconImage(_rWarnRow, UiIcon.Warning, UiKit.Magenta, 26f);
            _rWarn = UiKit.Cell(_rWarnRow, "Guest wallet: your Crown / capsule lives only in this browser. Back up your key or claim it to Phantom before clearing site data.", 390f, 12, UiKit.Magenta, TextAlignmentOptions.Left, true);
            _rWarn.textWrappingMode = TextWrappingModes.Normal;
            var btns = UiKit.Row(body, 40f, 8f, TextAnchor.MiddleCenter);
            _claim = Small(btns, "Claim with Phantom", UiKit.Grape, 210f, Claim, 15, 38f);
            _claim.GetComponentInChildren<TMP_Text>().color = Color.white;
            // P5 0.4 burner safety: a guest wallet that holds a Crown / capsule lives only in this browser's storage;
            // "Back up your key" opens /me (same origin, same burner) with the export + copy warning
            _backup = Small(btns, "Back up your key", UiKit.Magenta, 190f, BackupKey, 15, 38f);
            _receipt.gameObject.SetActive(false);
        }

        // ------------------------------------------------------------------ helpers

        private static string SlotName(int s)
        {
            var m = ClientSim.Instance != null ? ClientSim.Instance.Match : null;
            if (m != null && m.Slots != null)
                foreach (var x in m.Slots)
                    if (x.Slot == s && !string.IsNullOrEmpty(x.Name))
                        return x.Name;
            return $"Rushling {s + 1}";
        }

        private static string Short(string pk) => string.IsNullOrEmpty(pk) || pk.Length < 8 ? pk : pk.Substring(0, 4) + "…" + pk.Substring(pk.Length - 4);

        private static void BackupKey() => Application.OpenURL("/me?backup=1");

        private static string Explorer(string address) => $"https://explorer.solana.com/address/{address}?cluster=devnet";

        /// <summary>P7: the match's on-chain VRF deal (the arena keeper's request_deal) for the Deal screen.</summary>
        private static MatchHud.DealLink DealLink()
        {
            var e = ChainEconomy.Instance;
            if (e == null || string.IsNullOrEmpty(e.DealSig))
                return default;
            return new MatchHud.DealLink { Signature = e.DealSig, Url = $"https://explorer.solana.com/tx/{e.DealSig}?cluster=custom&customUrl=https%3A%2F%2Fdevnet-as.magicblock.app" };
        }

        /// <summary>P7: the champion card's season line + badges (P6 season data, UI only).</summary>
        private static MatchHud.ChampionExtras ChampionExtras(int champSlot)
        {
            var e = ChainEconomy.Instance;
            var sp = e?.Season?.player;
            var r = e?.Receipt;
            if (sp == null || string.IsNullOrEmpty(sp.wallet) || r?.receipt == null || e.SeasonFor != r.match)
                return default;
            var me = System.Array.IndexOf(r.receipt.wallets, r.me);
            var x = new MatchHud.ChampionExtras { Achievements = me >= 0 ? sp.achievements : 0 };
            x.SeasonLine = me >= 0 && me == r.champion ? $"+1 crown this season ({sp.crowns} total)" : $"{sp.finals} Final(s) this season";
            return x;
        }

        private void Claim()
        {
            var e = ChainEconomy.Instance;
            var r = e?.Receipt;
            if (r?.receipt == null)
                return;
            var phantom = ChainWallet.PhantomPubkey;
            if (string.IsNullOrEmpty(phantom))
            {
                ChainWallet.Connect();
                return;
            }

            for (var s = 0; s < 12 && s < r.receipt.wallets.Length; s++)
                if (r.receipt.wallets[s] == r.me)
                {
                    if (r.champion == s && (r.receipt.flags & 4) != 0)
                        e.Claim(r.crownAsset, phantom);
                    if (s < r.capsuleAssets.Length && !string.IsNullOrEmpty(r.capsuleAssets[s]) && (r.receipt.mintedMask >> s & 1) == 1)
                        e.Claim(r.capsuleAssets[s], phantom);
                }
        }

        private void OnDrop(int kind)
        {
            var e = ChainEconomy.Instance;
            if (e == null)
                return;
            var rt = _drops[kind].Root;
            e.Drop(kind, ok =>
            {
                if (ok)
                    UiMotion.Bump(rt);
                else
                {
                    UiMotion.Shake(_dropBar);
                    _lastDropErr = e.LastError;
                }
            });
        }

        // ------------------------------------------------------------------ frame

        private void Update()
        {
            if (_canvas == null)
                return;
            var e = ChainEconomy.Instance;
            var session = OnChainSession.Instance;
            var on = e != null && session != null && session.isActiveAndEnabled && e.Available && session.Cfg.target != "emu";
            MatchHud.RecordedMatch = on;
            if (!on)
            {
                CursorPolicy.SetOpen("drops", false);
                CursorPolicy.ChainOut = false;
                _dropBar.gameObject.SetActive(false);
                _receipt.gameObject.SetActive(false);
                _banner.gameObject.SetActive(false);
                _debugPanel.gameObject.SetActive(false);
                MatchHud.ExternalReceipt = false;
                return;
            }

            var kb = Keyboard.current;
            if (kb != null && kb.f3Key.wasPressedThisFrame)
                _showDebug = !_showDebug;
            var s = e.State;

            // P7 fix: who is spectating. Rounds 1–3 run on the Classic server (the pre-joined on-chain session has no slot
            // yet), so there it is whoever is out (or not in the match); during the on-chain Final, eliminated players and
            // watchers.
            var inFinal = s?.match != null && ChainEconomy.ChainRuns(s.match.flags);
            var cs = ClientSim.Instance;
            var classicOut = cs != null && cs.Match != null && (cs.MatchSlot == 255 || (cs.TryGetSlotInfo(cs.MatchSlot, out var si) && !si.Has(MatchSlotInfo.Alive)));
            var spectating = inFinal ? session.Spectate || session.OwnSlot >= 12 || session.OwnOut : classicOut;
            // the Final is live only while the server's match is still in its last round (the arena World keeps its last
            // RUSH state after the Final until the next one starts: P7 fix, the drop bar stayed up into the next lobby)
            var classicFinal = cs?.Match != null && cs.Match.Phase >= MatchPhase.RoundIntro && cs.Match.Phase <= MatchPhase.RoundActive;
            var finalRush = s?.world != null && inFinal && s.world.round == 4 && s.world.roundPhase == 3 && s.match.status < 5 && classicFinal;
            CursorPolicy.ChainOut = inFinal && spectating;
            var dropsVisible = spectating && finalRush;
            if (dropsVisible && !_dropBar.gameObject.activeSelf)
                UiMotion.SlideIn(_dropBar, new Vector2(200f, 0f));
            else if (!dropsVisible)
                UiMotion.SetVisible(_dropBar, false);
            CursorPolicy.SetOpen("drops", dropsVisible);
            if (_dropBar.gameObject.activeSelf)
                DrawDrops(e, s);
            DrawBanner(s);
            DrawReceipt(e, s);
            _debugPanel.gameObject.SetActive(_showDebug);
            if (_showDebug)
                DrawDebug(e, s);
        }

        private void DrawDrops(ChainEconomy e, EState s)
        {
            var ok = e.DropOpen(out var why);
            var tick = s?.world?.tick ?? 0;
            var last = s?.drops?.lastTick ?? 0;
            var cd = s?.drops != null && s.drops.count > 0 ? Mathf.Clamp01((last + ChainEconomy.DropCooldownTicks - tick) / (float)ChainEconomy.DropCooldownTicks) : 0f;
            var broke = e.Balance >= 0;
            for (var k = 1; k <= 4; k++)
            {
                // the program takes a few of the day's free test chips per drop; nobody has to know or buy anything
                var price = s.prices != null && k < s.prices.Length ? s.prices[k] : 0;
                var d = _drops[k];
                var paid = e.Balance >= price * ChainEconomy.One;
                broke &= !paid;
                var can = ok && e.KindOnSale(k) && paid;
                d.Button.interactable = can;
                // the cooldown ring empties as the cooldown runs out; full and coloured when ready
                d.Ring.fillAmount = cd > 0f ? 1f - cd : 1f;
                d.Ring.color = can ? UiKit.CardRim(DropHue(k)) : UiKit.Grey;
            }

            var left = 3 - (s.drops?.count ?? 0);
            _dropInfo.text = !string.IsNullOrEmpty(_lastDropErr) ? "refused" : broke ? "none left today" : ok ? $"{left} left" : (why ?? string.Empty).Length > 22 ? why.Substring(0, 22) : why;
        }

        private void DrawBanner(EState s)
        {
            var n = ChaosDropFx.Any ? 0 : -1;
            if (ChaosDropFx.Any)
                foreach (var q in ChaosDropFx.Queue)
                    if (q.Kind != 0)
                        n++;
            var now = Time.realtimeSinceStartupAsDouble;
            if (n > _seenDrops)
            {
                _seenDrops = n;
                var q = ChaosDropFx.Queue[n - 1];
                var by = s?.drops?.buys != null && n - 1 < s.drops.buys.Length ? s.drops.buys[n - 1].by : null;
                var who = by == null ? "A spectator" : by == s.wallet ? "You" : Short(by);
                _bannerText.text = $"{who} dropped {Title(ChaosDropFx.Names[q.Kind])}!  <size=14><color=#7B2FF7>◆ rollup</color></size>";
                _bannerIcon.sprite = UiIcons.Get(DropIcon(q.Kind));
                _bannerUntil = now + 4.0;
                UiMotion.SlideIn(_banner, new Vector2(0f, 160f));
                UiMotion.Bump(_banner);
                GameAudio.Ui(GameAudio.UiCue.Whoosh);
                FollowCamera.Punch(0.12f);
            }
            else if (n < _seenDrops)
                _seenDrops = System.Math.Max(0, n);

            if (now >= _bannerUntil)
                UiMotion.SetVisible(_banner, false);
        }

        private static string Title(string caps) => caps.Length == 0 ? caps : caps[0] + caps.Substring(1).ToLowerInvariant();

        private void DrawReceipt(ChainEconomy e, EState s)
        {
            // P7: the receipt card opens as soon as the on-chain Final is over (then Rollup ✓ → Solana ✓ tick in as they land),
            // not ~40 s later when the Match reaches "completed"
            var cs = ClientSim.Instance;
            var finalOver = s?.match != null && ChainEconomy.ChainRuns(s.match.flags) && (s.match.status == 5 || (s.world != null && s.world.round == 4 && s.world.roundPhase > 3) ||
                            (cs?.Match != null && cs.Match.Phase >= MatchPhase.Champion && cs.Match.Phase <= MatchPhase.Done));
            var done = finalOver && s.match.status != 6;
            if (!done && e.Receipt == null)
            {
                UiMotion.SetVisible(_receipt, false);
                MatchHud.ExternalReceipt = false;
                return;
            }

            var mpda = s?.match?.pda ?? e.MatchPda;
            if (mpda != _receiptMatch)
            {
                _receiptMatch = mpda;
                _closed = false;
                _assetsShown = false;
                _steps.NewMatch();
            }

            if (mpda != null && _receiptFor != mpda && Time.frameCount % 90 == 0)
                e.FetchReceipt(mpda);
            if (e.Receipt != null && e.Receipt.match == mpda && e.Receipt.onSolana)
                _receiptFor = mpda;
            // P7: the next match's rounds 1–3 have started (deal or a round): the old receipt steps aside
            var nextMatch = cs?.Match != null && cs.Match.Phase >= MatchPhase.RosterLocked && cs.Match.Phase <= MatchPhase.Intermission && cs.Match.Round < cs.Match.RoundCount;
            if (_closed || nextMatch)
            {
                UiMotion.SetVisible(_receipt, false);
                MatchHud.ExternalReceipt = false;
                return;
            }

            UiMotion.SetVisible(_receipt, true);
            MatchHud.ExternalReceipt = true;
            var r = e.Receipt;
            if (r?.receipt == null)
            {
                _claim.gameObject.SetActive(false);
                _backup.gameObject.SetActive(false);
                _rWarnRow.gameObject.SetActive(false);
                _rChamp.text = "Writing the receipt…";
                _rLines.text = "The program writes the receipt on the rollup, then commits it to Solana.";
                _steps.ShowSteps(false, false, null, null);
                UiKit.FitHeight(_receiptCard, 200f, 560f); // P7-UX2: the card fits its content (no empty half)
                return;
            }

            var me = -1;
            for (var i = 0; i < r.receipt.wallets.Length; i++)
                if (r.receipt.wallets[i] == r.me)
                    me = i;
            var champ = r.champion;
            var champName = champ < 12 ? SlotName(champ) : cs?.Match != null && cs.Match.Champion < 12 ? SlotName(cs.Match.Champion) : "…";
            _rChamp.text = $"♛ {champName}{(champ == me && me >= 0 ? " (you)" : string.Empty)}";
            _steps.ShowSteps(true, r.onSolana, Explorer(r.match), "/receipt/" + r.match);
            // minted assets pop in after Solana ✓
            if (_steps.SolanaShown && !_assetsShown && me >= 0)
            {
                _assetsShown = true;
                if ((r.receipt.flags & 4) != 0 && champ == me)
                    _steps.AddAsset("CROWN", "Crown Capsule · in your wallet", UiKit.SunYellow, true);
                if (me < r.receipt.rarity.Length && r.receipt.rarity[me] < 4 && (r.receipt.mintedMask >> me & 1) == 1)
                {
                    var rr = r.receipt.rarity[me];
                    _steps.AddAsset(Rarity[rr].ToUpperInvariant(), "Rushling Capsule · in your wallet", RarityColour[rr], false);
                }
            }

            // P6: the season badges (UI only; from the on-chain PlayerSeason via the indexer)
            if (r.onSolana && me >= 0 && e.SeasonFor != r.match && Time.frameCount % 600 == 0)
                e.FetchSeason(r.match);
            var sp = e.Season?.player;
            if (_steps.SolanaShown && me >= 0 && sp != null && !string.IsNullOrEmpty(sp.wallet) && e.SeasonFor == r.match)
                _steps.SetBadges(sp.achievements);

            _sb.Clear();
            if (sp != null && me >= 0 && e.SeasonFor == r.match)
                _sb.Append("<color=#7B2FF7>").Append(champ == me ? $"+1 crown this season ({sp.crowns} total) · " : string.Empty).Append(sp.finals).Append(" Final(s) this season</color>\n");
            _sb.Append("<color=#8C88A6>Drops ").Append(r.receipt.drops).Append((r.receipt.trust & 4) != 0 ? " · all 4 rounds ◆ program-computed · core v" : " · rounds 1–3 ● server-recorded · Final ◆ program-computed · core v").Append(r.receipt.coreVersion).Append("</color>");
            _rLines.text = _sb.ToString();
            var holds = me >= 0 && r.onSolana && (((r.receipt.flags & 4) != 0 && champ == me) || (r.receipt.mintedMask >> me & 1) == 1);
            var guest = holds && string.IsNullOrEmpty(ChainWallet.PhantomPubkey);
            if (_rWarnRow.gameObject.activeSelf != guest)
                _rWarnRow.gameObject.SetActive(guest);
            if (_claim.gameObject.activeSelf != holds)
                _claim.gameObject.SetActive(holds);
            var backup = holds && Application.platform == RuntimePlatform.WebGLPlayer;
            if (_backup.gameObject.activeSelf != backup)
                _backup.gameObject.SetActive(backup);
            UiKit.SetButtonText(_claim, string.IsNullOrEmpty(ChainWallet.PhantomPubkey) ? "Claim with Phantom" : "Claim to " + Short(ChainWallet.PhantomPubkey));
            if (Time.frameCount % 15 == 0)
                UiKit.FitHeight(_receiptCard, 200f, 560f);
        }

        private void DrawDebug(ChainEconomy e, EState s)
        {
            _sb.Clear();
            _sb.Append("<b>ECONOMY (F3)</b>  calls ").Append(e.Calls).Append(" errors ").Append(e.Errors).Append('\n');
            _sb.Append("wallet ").Append(Short(s?.wallet)).Append("  chips ").Append(e.Balance >= 0 ? ChainEconomy.Rush(e.Balance) : "-").Append('\n');
            if (s?.world != null)
                _sb.Append("world tick ").Append(s.world.tick).Append(" round ").Append(s.world.round).Append(" rphase ").Append(s.world.roundPhase).Append(" rush@").Append(s.world.roundStart).Append('\n');
            if (s?.match != null)
                _sb.Append("match ").Append(Short(s.match.pda)).Append(" status ").Append(s.match.status).Append(" round ").Append(s.match.round).Append(" flags 0x").Append(s.match.flags.ToString("x")).Append('\n');
            if (s?.drops != null)
                _sb.Append("drops ").Append(s.drops.count).Append(" last@").Append(s.drops.lastTick).Append(" pot ").Append(ChainEconomy.Rush(ChainEconomy.Parse(s.drops.pot))).Append('\n');
            for (var i = 0; i < 8; i++)
                if (ChaosDropFx.Queue[i].Kind != 0)
                    _sb.Append("  queued ").Append(ChaosDropFx.Names[ChaosDropFx.Queue[i].Kind]).Append(" @").Append(ChaosDropFx.Queue[i].Tick).Append(" arg ").Append(ChaosDropFx.Queue[i].Arg).Append('\n');
            if (!string.IsNullOrEmpty(e.DealSig))
                _sb.Append("deal ").Append(Short(e.DealSig)).Append('\n');
            foreach (var l in e.Log)
                _sb.Append("<size=11>").Append(l).Append("</size>\n");
            _debug.text = _sb.ToString();
        }
    }
}
