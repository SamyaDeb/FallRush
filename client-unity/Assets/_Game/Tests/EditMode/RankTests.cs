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
