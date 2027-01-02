using System.IO;
using FallRush.Client;
using NUnit.Framework;
using UnityEngine;

namespace FallRush.Tests
{
    /// <summary>docs/23: the bar after a match moves by the server's own sums (rank-cases.txt is written by ranks.test.ts).</summary>
    public class RankTests
    {
        [Test]
        public void ThePointsAfterAMatch_AreTheServersPoints()
        {
            var n = 0;
            foreach (var line in File.ReadAllLines(Path.Combine(Application.dataPath, "_Game/Tests/EditMode/rank-cases.txt")))
            {
                var c = line.Split(',');
                var v = new RankClient.View { pts = int.Parse(c[0]), best = int.Parse(c[1]), firstToday = c[4] == "1", pay = new[] { new RankClient.Pay { k = c[2], pts = int.Parse(c[3]) } } };
                var now = RankClient.After(v, c[2], int.Parse(c[5]));
                Assert.AreEqual(int.Parse(c[6]), now, line);
                Assert.AreEqual(c[7], RankClient.Name(now), line);
                n++;
            }

            Assert.AreEqual(14 * 7 * 4, n);
        }

        [Test]
        public void TheRoundsAddUp_ToTheResult()
        {
            foreach (var line in File.ReadAllLines(Path.Combine(Application.dataPath, "_Game/Tests/EditMode/rank-cases.txt")))
            {
                var c = line.Split(',');
                var v = new RankClient.View { pts = int.Parse(c[0]), best = int.Parse(c[1]), firstToday = c[4] == "1", pay = new[] { new RankClient.Pay { k = c[2], pts = int.Parse(c[3]) } } };
                var sum = v.pts;
                foreach (var p in RankClient.Parts(v, c[2], c[2] == "left" ? 0 : int.Parse(c[5])))
                {
                    Assert.AreNotEqual("Other", p.Label, line);
                    sum += p.Points;
                }

                Assert.AreEqual(int.Parse(c[6]), sum, line);
            }
        }

        [Test]
        public void Leaving_KeepsTheRoundsYouReached()
        {
            // the same cases as ranks.test.ts and rank_parity.rs
            Assert.AreEqual("left", RankClient.Counted("r1", 0));
            Assert.AreEqual("r2", RankClient.Counted("r3", 1));
            Assert.AreEqual("r3", RankClient.Counted("third", 2));
            Assert.AreEqual("third", RankClient.Counted("second", 3));
            Assert.AreEqual("crown", RankClient.Counted("crown", 4));
            var p = new RankClient.Play();
            p.Add(1, 60f, true);
            p.Add(2, 60f, false);
            Assert.AreEqual(1, p.Last(2));
            p.Clear();
            p.Add(1, 60f, false);
            Assert.AreEqual(0, p.Last(1));
        }

        /// <summary>2027-01-02: a match you did not play took today's bonus off the next out screen; the card still paid it.</summary>
        [Test]
        public void TodaysBonus_StaysAfterAMatchYouDidNotPlay()
        {
            var was = RankClient.Now;
            var now = typeof(RankClient).GetProperty(nameof(RankClient.Now));
            now.SetValue(null, new RankClient.View { ok = true, firstToday = true });
            RankClient.Moved("aa", 0, false);
            Assert.IsTrue(RankClient.Now.firstToday);
            RankClient.Moved("bb", 100);
            Assert.IsFalse(RankClient.Now.firstToday);
            Assert.AreEqual(100, RankClient.Now.pts);
            now.SetValue(null, was);
        }

        [Test]
        public void TheOutScreen_ShowsAndCloses()
        {
            UiKit.Classic = false;
            Assert.AreEqual(300, OutScreen.BaseOf(399));
            Assert.AreEqual(2000, OutScreen.BaseOf(2350));
            Assert.IsFalse(OutScreen.IsOpen);
        }

        [Test]
        public void TheBar_RunsToTheNextStep()
        {
            Assert.AreEqual(0.65f, RankClient.Fill(465), 1e-4f);
            Assert.AreEqual("35 points to Silver III", RankClient.ToNext(465));
            Assert.AreEqual("10 points to Gold IV", RankClient.ToNext(790));
            Assert.AreEqual(0.5f, RankClient.Fill(2200), 1e-4f);
        }

        [Test]
        public void StandingStill_GivesNoPoints()
        {
            var p = new RankClient.Play();
            Assert.IsNull(p.Ok(1), "a match this browser did not see");
            p.Add(1, 60f, false);
            Assert.AreEqual(false, p.Ok(1));
            p.Add(1, 20f, true);
            Assert.AreEqual(true, p.Ok(1));
            p.Add(2, 60f, false); // went away in round 2
            Assert.AreEqual(false, p.Ok(2));
            p.Add(2, 3f, true);
            Assert.AreEqual(true, p.Ok(2));
            p.Clear();
            Assert.IsNull(p.Ok(1));
        }

        [Test]
        public void EveryRankHasItsEmblem()
        {
            for (var t = 0; t < 7; t++)
                Assert.IsNotNull(RankClient.Emblem(t), RankClient.Names[t]);
        }
    }
}
