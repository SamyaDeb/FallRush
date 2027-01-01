using System.Collections;
using TMPro;
using UnityEngine;

namespace FallRush.Client
{
    /// <summary>
    /// docs/22 §2: after your match is over (also in round 1) a card slides up and the mission bars it moved fill in front of
    /// you. It is this browser's own count; the server counts the recorded match a few minutes later, so a finished mission
    /// says where to claim it, not that it is ready now.
    /// </summary>
    public sealed class MissionBars : MonoBehaviour
    {
        private const float Seconds = 8f;

        /// <summary>Local builds only: <c>?bars=1</c> shows the bars for unrecorded matches too (release: always off).</summary>
        public static bool LocalTest => RankClient.Testing || Net.NetBootstrap.LocalPage && FallRush.Shared.NetTargets.GetQueryParam(Application.absoluteURL, "bars") == "1";

        public static void Show(Transform canvas, string matchHex, int rounds, bool final)
        {
            var bars = MissionsClient.Preview(MissionsClient.Now, rounds, final);
            MissionsClient.Played(matchHex);
            if (bars.Count == 0)
                return;
            var n = Mathf.Min(3, bars.Count);
            var side = UiKit.Sharp; // the sharp look: a slim card on the right, beside the round table and not over it
            var size = side ? new Vector2(232f, 96f + n * 46f) : new Vector2(520f, 74f + n * 34f);
            var card = UiKit.MakeCard(canvas, UiKit.CardSize.S, UiKit.CardHue.Lemon, bars[0].Done ? "MISSION DONE!" : "MISSIONS", size, UiIcon.Trophy);
            card.Root.name = "MissionBars";
            var at = new Vector2(side ? 1f : 0.5f, 0f);
            ClaimUi.Place(card.Root, at, at, side ? new Vector2(-10f, 60f) : new Vector2(0f, 16f), size);
            Destroy(card.Body.GetComponent<UnityEngine.UI.VerticalLayoutGroup>());
            var c = card.Root.gameObject.AddComponent<MissionBars>();
            for (var i = 0; i < n; i++)
            {
                var b = bars[i];
                var y = 6f + i * (side ? 46f : 34f);
                ClaimUi.Text(card.Body, b.Title, 15, UiKit.Ink, true, 14f, y, side ? 160f : 232f, 24f);
                var m = ClaimUi.Bar(card.Body, side ? 14f : 252f, y + (side ? 27f : 5f), side ? 204f : 176f, side ? 8f : 15f, b.Done ? UiKit.SunYellow : UiKit.Mint);
                m.Jump(b.From / (float)b.Goal);
                m.Run(b.To / (float)b.Goal, 0.9f + i * 0.45f);
                var t = ClaimUi.Text(card.Body, $"{b.From} / {b.Goal}", 14, UiKit.Grape, true, side ? 160f : 436f, y + 2f, side ? 58f : 70f, 20f, side ? TextAlignmentOptions.Right : TextAlignmentOptions.Left);
                c.StartCoroutine(c.Tick(m, t, b, 0.9f + i * 0.45f));
            }

            if (side)
                ClaimUi.Text(card.Body, "Claim it in the lobby, a few\nminutes after the match", 13, UiKit.Mute, false, 14f, 8f + n * 46f, 204f, 36f);
            else
                ClaimUi.Text(card.Body, "Claim in YOU CLAIM on the play menu, a few minutes after the match", 12, UiKit.Grape, true, 14f, 8f + n * 34f, 490f, 18f);
            card.Root.SetAsLastSibling();
            UiMotion.SlideIn(card.Root, side ? new Vector2(260f, 0f) : new Vector2(0f, -200f));
            GameAudio.Ui(GameAudio.UiCue.Whoosh);
            c.StartCoroutine(c.Leave(card.Root));
        }

        private IEnumerator Tick(Meter m, TMP_Text t, MissionsClient.Bar b, float delay)
        {
            yield return new WaitForSecondsRealtime(delay + 0.55f);
            t.text = b.Done ? "Done!" : $"{b.To} / {b.Goal}";
            UiMotion.Bump((RectTransform)t.transform);
            GameAudio.Ui(b.Done ? GameAudio.UiCue.Coin : GameAudio.UiCue.Tick);
        }

        private IEnumerator Leave(RectTransform rt)
        {
            yield return new WaitForSecondsRealtime(Seconds);
            UiMotion.Hide(rt);
            Destroy(rt.gameObject, 1f);
        }
    }
}
