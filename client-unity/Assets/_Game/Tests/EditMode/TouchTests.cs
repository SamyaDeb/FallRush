using FallRush.Client;
using FallRush.Shared;
using NUnit.Framework;
using UnityEngine;

namespace FallRush.Tests
{
    /// <summary>The thumbs on a phone: the stick's curve, the HUD size per screen, and when the controls are there.</summary>
    public sealed class TouchTests
    {
        [Test]
        public void StickHasADeadZoneAndReachesFullAtTheRim()
        {
            Assert.AreEqual(Vector2.zero, VirtualPad.Stick(new Vector2(10f, 0f), 100f, 0.12f));
            Assert.AreEqual(1f, VirtualPad.Stick(new Vector2(0f, 100f), 100f, 0.12f).y, 1e-4f);
            Assert.AreEqual(1f, VirtualPad.Stick(new Vector2(300f, 400f), 100f, 0.12f).magnitude, 1e-4f, "never faster than the keyboard");
            Assert.Less(VirtualPad.Stick(new Vector2(14f, 0f), 100f, 0.12f).x, 0.05f, "a soft start, no jump to 14 %");
        }

        [Test]
        public void TheStickIsHeldFromItsCornerOnly()
        {
            Assert.IsTrue(TouchControls.OnStick(Vector2.zero));
            Assert.IsTrue(TouchControls.OnStick(new Vector2(-190f, -170f)), "the corner of the screen");
            Assert.IsTrue(TouchControls.OnStick(new Vector2(150f, 100f)), "a little beside it");
            Assert.IsFalse(TouchControls.OnStick(new Vector2(230f, 0f)), "the middle of the screen turns the camera");
            Assert.IsFalse(TouchControls.OnStick(new Vector2(0f, 250f)), "high above it: the camera too");
        }

        [TestCase(1280, 720, 720f)]   // 16:9
        [TestCase(844, 390, 591.5f)]  // iPhone: larger HUD
        [TestCase(1000, 330, 560f)]   // browser bars open: capped, the panels still fit
        [TestCase(1024, 768, 720f)]   // iPad
        [TestCase(390, 844, 720f)]    // upright
        public void HudSizeFollowsTheScreen(int w, int h, float high) => Assert.AreEqual(high, TouchDevice.Design(w, h).y, 0.5f);

        [Test]
        public void ControlsShowOnlyWhenThereIsSomethingToSteer()
        {
            foreach (var p in new[] { MatchPhase.LobbyOpen, MatchPhase.Countdown, MatchPhase.RoundIntro, MatchPhase.RoundActive })
                Assert.IsTrue(TouchControls.CanRun(p), p.ToString());
            foreach (var p in new[] { MatchPhase.Dealing, MatchPhase.Dealt, MatchPhase.RoundResult, MatchPhase.Intermission, MatchPhase.Champion, MatchPhase.Done })
                Assert.IsFalse(TouchControls.CanRun(p), p.ToString());
        }

        [Test]
        public void ReleaseLetsGoOfEverything()
        {
            VirtualPad.Move = Vector2.one;
            VirtualPad.JumpHeld = VirtualPad.DiveEdge = true;
            VirtualPad.AddLook(Vector2.one);
            VirtualPad.Release();
            Assert.AreEqual(Vector2.zero, VirtualPad.Move);
            Assert.IsFalse(VirtualPad.JumpHeld || VirtualPad.DiveEdge);
            Assert.AreEqual(Vector2.zero, VirtualPad.TakeLook());
        }

        [Test]
        public void ButtonsMoveOffTheNotchAndVeilsStayFull()
        {
            var canvas = new GameObject("c", typeof(RectTransform), typeof(Canvas)).GetComponent<RectTransform>();
            RectTransform Make(Transform on, float min, float max)
            {
                var rt = new GameObject("x", typeof(RectTransform)).GetComponent<RectTransform>();
                rt.SetParent(on, false);
                rt.anchorMin = new Vector2(min, min == max ? 1f : 0f);
                rt.anchorMax = new Vector2(max, 1f);
                rt.anchoredPosition = new Vector2(7f, 0f);
                return rt;
            }

            var left = Make(canvas, 0f, 0f);
            var right = Make(canvas, 1f, 1f);
            var mid = Make(canvas, 0.5f, 0.5f);
            var veil = Make(canvas, 0f, 1f);
            var within = Make(veil, 1f, 1f);
            var e = canvas.gameObject.AddComponent<TouchEdges>();
            e.Apply(new Vector2(0.07f, 0.02f));
            e.Apply(new Vector2(0.07f, 0.02f)); // twice moves nothing twice
            Assert.AreEqual(0.07f, left.anchorMin.x, 1e-5f);
            Assert.AreEqual(7f, left.anchoredPosition.x, 1e-4f, "the screen's own position stays");
            Assert.AreEqual(0.98f, right.anchorMax.x, 1e-5f);
            Assert.AreEqual(0.98f, within.anchorMax.x, 1e-5f);
            Assert.AreEqual(0.5f, mid.anchorMin.x, 1e-5f);
            Assert.AreEqual(new Vector2(0f, 1f), new Vector2(veil.anchorMin.x, veil.anchorMax.x));
            e.Apply(Vector2.zero); // turned the other way, no notch
            Assert.AreEqual(0f, left.anchorMin.x);
            Assert.AreEqual(1f, right.anchorMax.x);
            Object.DestroyImmediate(canvas.gameObject);
        }

        [Test]
        public void ThePictureGetsSofterOnlyWhenThatHelps()
        {
            var fast = new ScaleGovernor(1f);
            for (var i = 0; i < 20; i++)
                Assert.AreEqual(1f, fast.Step(17f));
            fast.Step(40f); // one slow moment
            Assert.AreEqual(1f, fast.Step(17f));

            var heavy = new ScaleGovernor(1f); // the time follows the number of pixels
            for (var i = 0; i < 20; i++)
                heavy.Step(36f * heavy.Scale * heavy.Scale);
            Assert.AreEqual(0.8f, heavy.Scale, 1e-4f, "soft enough for 27 ms, and not softer");

            var saver = new ScaleGovernor(1f); // Low Power Mode: 30 a second at any size
            for (var i = 0; i < 20; i++)
                saver.Step(33.3f);
            Assert.AreEqual(1f, saver.Scale, 1e-4f);
        }
    }
}
