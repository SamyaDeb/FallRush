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
    }
}
