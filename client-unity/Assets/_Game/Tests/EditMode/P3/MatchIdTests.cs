using NUnit.Framework;

namespace FallRush.Tests.P3
{
    /// <summary>A whole on-chain match is joined before the server's deal arrives: its id must still be the real one.</summary>
    public sealed class MatchIdTests
    {
        [Test]
        public void OnChainMatchKeepsItsRealIdWhenTheBaseHasNone()
        {
            const string hex = "8c1a51aff78b6bf95a9ba9439a9ecab8"; // a live match, 2026-12-31: the browser had stored 32 zeros
            var id = new byte[16];
            FallRush.OnChain.OnChainMatchFeed.CopyMatchId(new byte[16], hex, id);
            Assert.AreEqual(hex, FallRush.Shared.Sha256.Hex(id));
            var known = new byte[16];
            known[3] = 7;
            FallRush.OnChain.OnChainMatchFeed.CopyMatchId(known, hex, id);
            CollectionAssert.AreEqual(known, id, "the server's own id wins");
            FallRush.OnChain.OnChainMatchFeed.CopyMatchId(new byte[16], "zz1a51aff78b6bf95a9ba9439a9ecab8", id);
            CollectionAssert.AreEqual(new byte[16], id);
            FallRush.OnChain.OnChainMatchFeed.CopyMatchId(new byte[16], null, id);
            CollectionAssert.AreEqual(new byte[16], id);
        }
    }
}
