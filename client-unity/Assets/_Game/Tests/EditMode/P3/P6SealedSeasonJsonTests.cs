using FallRush.OnChain;
using NUnit.Framework;
using UnityEngine;

namespace FallRush.Tests
{
    /// <summary>P6: the bundle's season / receipt JSON (packages/chain/src/rollup.ts) parses into the C#
    /// shapes the receipt card reads (JsonUtility; nulls become default objects).</summary>
    public sealed class P6SealedSeasonJsonTests
    {
        [Test]
        public void SeasonAndReceiptParse()
        {
            var s = JsonUtility.FromJson<ESeason>("{\"ok\":true,\"id\":202648,\"player\":{\"wallet\":\"W\",\"crowns\":2,\"finals\":3,\"matches\":4,\"achievements\":3,\"net\":\"-5000000\",\"betsWon\":1,\"betsLost\":2,\"drops\":1}}");
            Assert.AreEqual(202648, s.id);
            Assert.AreEqual(2, s.player.crowns);
            Assert.AreEqual(3, s.player.achievements);
            var r = JsonUtility.FromJson<EReceipt>("{\"ok\":true,\"onSolana\":true,\"match\":\"M\",\"champion\":4,\"receipt\":{\"flags\":9,\"humanMask\":16,\"sealedN\":5,\"sealedRevealed\":4,\"sealedForfeits\":1,\"wallets\":[\"a\"],\"markets\":[]}}");
            Assert.AreEqual(9, r.receipt.flags);
            Assert.AreEqual(16, r.receipt.humanMask);
        }
    }
}
