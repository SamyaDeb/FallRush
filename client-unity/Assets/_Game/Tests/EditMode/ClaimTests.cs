using System;
using FallRush.Client;
using FallRush.Net;
using FallRush.Shared;
using NUnit.Framework;

namespace FallRush.Tests
{
    /// <summary>You Claim (docs/22): the character on the wire, the server's check, the bars after a match.</summary>
    public sealed class ClaimTests
    {
        private static MatchStateMessage One(byte preset, byte character) => new MatchStateMessage
        {
            Phase = MatchPhase.LobbyOpen, OwnSlot = 0, Champion = 255, HostSlot = 255,
            Slots = new[] { new MatchSlotInfo { Slot = 0, Flags = MatchSlotInfo.Active, Places = new byte[4], Preset = preset, Character = character, Name = "Ann" } },
        };

        [Test]
        public void Character_TravelsInThePresetByte_AndCostsNothing()
        {
            byte[] a = new byte[MatchStateMessage.MaxSize], b = new byte[MatchStateMessage.MaxSize];
            for (byte p = 0; p < CosmeticPresets.All.Length; p++)
            {
                var n0 = One(p, 0).Encode(a);
                var n1 = One(p, 1).Encode(b);
                Assert.That(n1, Is.EqualTo(n0));
                Assert.That(MatchStateMessage.TryDecode(new ReadOnlySpan<byte>(b, 0, n1), out var d), Is.True);
                Assert.That(d.Slots[0].Character, Is.EqualTo(1));
                // the raw byte an older client reads: clamped to a real preset, never out of range
                Assert.That(CosmeticPresets.Clamp(p | 1 << 4), Is.LessThan(CosmeticPresets.All.Length));
                Assert.That(MatchStateMessage.TryDecode(new ReadOnlySpan<byte>(a, 0, n0), out d), Is.True);
                Assert.That(d.Slots[0].Character, Is.EqualTo(0));
                Assert.That(d.Slots[0].Preset, Is.EqualTo(p));
            }
        }

        [Test]
        public void EverySkin_TravelsFromTheItemToOtherPlayers()
        {
            var b = new byte[MatchStateMessage.MaxSize];
            for (var i = 0; i < Characters.Skins.Length; i++)
            {
                var look = CharacterCheck.IdOf(CharacterCheck.ItemOf(i));
                Assert.That(look, Is.EqualTo(Characters.Look(Characters.Dino, i)));
                Assert.That(CharacterCheck.ItemOf(i).Length, Is.LessThanOrEqualTo(44), "fits in hello");
                var n = One(3, look).Encode(b);
                Assert.That(MatchStateMessage.TryDecode(new ReadOnlySpan<byte>(b, 0, n), out var d), Is.True);
                Assert.That(d.Slots[0].Character, Is.EqualTo(look), Characters.Skins[i]);
                Assert.That(d.Slots[0].Preset, Is.LessThan(CosmeticPresets.All.Length), "always a real preset for older clients");
            }

            Assert.That(CharacterCheck.IdOf("char.tumble.gold"), Is.Zero);
            Assert.That(CharacterCheck.IdOf(null), Is.Zero);
        }

        [Test]
        public void Check_FailsClosed()
        {
            const string wallet = "58YqMtZDoDAZ3zToumjRJa8zJuyU5bhpiFJqkTeZwAVk", url = "http://127.0.0.1:1/api";
            Assert.That(CharacterCheck.Refuse(CharacterCheck.Tumble, wallet, url), Is.Null);
            Assert.That(CharacterCheck.Refuse(CharacterCheck.Tumble, wallet, null), Is.Not.Null, "off without a URL");
            Assert.That(CharacterCheck.Refuse("char.shark", wallet, url), Is.Not.Null);
            Assert.That(CharacterCheck.Refuse(CharacterCheck.Tumble, "x&item=a", url), Is.Not.Null);
            Assert.That(CharacterCheck.Refuse(CharacterCheck.Tumble, null, url), Is.Not.Null);
            Assert.That(CharacterCheck.Owned("{\"ok\":true,\"owns\":true}"), Is.True);
            Assert.That(CharacterCheck.Owned("{\"ok\":true,\"owns\":false}"), Is.False);
            Assert.That(CharacterCheck.Owned("<html>owns true</html>"), Is.False);
            Assert.That(CharacterCheck.IdOf(CharacterCheck.Tumble), Is.EqualTo(Characters.Dino));
            Assert.That(MissionsClient.TumbleItem, Is.EqualTo(CharacterCheck.Tumble));
        }

        [Test]
        public void Hello_CarriesTheCharacter_InTheShellFields()
        {
            var h = new Protocol.Hello { ProtocolVersion = Protocol.Version, BuildVersion = "1.0", Name = "Ann", Token = new byte[16], ShellAsset = CharacterCheck.Tumble, ShellWallet = "58YqMtZDoDAZ3zToumjRJa8zJuyU5bhpiFJqkTeZwAVk" };
            Assert.That(Protocol.TryDecodeHello(Protocol.EncodeHello(h), out var d, out var err), Is.True, err);
            Assert.That(d.ShellAsset, Is.EqualTo(CharacterCheck.Tumble));
        }

        [Test]
        public void Bars_NullViewIsQuiet_AndPrizeMeshesExist()
        {
            Assert.That(MissionsClient.Preview(null, 1, false, false), Is.Empty);
            foreach (var (kind, id) in new[] { ("title", "title.fresh"), ("puff", "puff.mint"), ("puff", "puff.sunny"), ("confetti", "confetti.star"), ("confetti", "confetti.candy"), ("sock", "sock") })
            {
                var m = ClaimShapes.PrizeMesh(kind, id);
                Assert.That(m, Is.Not.Null, id);
                Assert.That(m.triangles.Length / 3, Is.InRange(8, 3000), id);
            }
        }
    }
}
