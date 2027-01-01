using System;
using FallRush.Client;
using FallRush.Shared;
using NUnit.Framework;
using UnityEngine;
using Object = UnityEngine.Object;

namespace FallRush.Tests
{
    /// <summary>Characters (docs/21): a full-body look on the Rushling's own moves; same budget, same capsule, never invisible.</summary>
    public sealed class CharacterTests
    {
        [Test]
        public void Dino_LoadsAndStaysInTheRushlingBudget()
        {
            var c = Characters.Get(Characters.Dino);
            Assert.That(c, Is.Not.Null, "mesh + paint in Resources");
            var tris = Characters.Triangles(Characters.Dino);
            TestContext.WriteLine($"Dino: {tris} triangles (body, arms, feet), bounds {c.Body.bounds}");
            Assert.That(tris, Is.LessThanOrEqualTo(2500));
            Assert.That(c.Paint.width, Is.LessThanOrEqualTo(1024));
        }

        [Test]
        public void OffByDefault_UnknownNamesAreTheRushling()
        {
            Assert.That(Characters.Parse(null), Is.EqualTo(Characters.Rushling));
            Assert.That(Characters.Parse(""), Is.EqualTo(Characters.Rushling));
            Assert.That(Characters.Parse("nope"), Is.EqualTo(Characters.Rushling));
            Assert.That(Characters.Parse("Dino"), Is.EqualTo(Characters.Dino));
            Assert.That(Characters.Get(Characters.Rushling), Is.Null);
            Assert.That(Characters.Get(99), Is.Null);
        }

        [Test]
        public void EverySkin_HasItsOwnPaint_OnTheSameBody()
        {
            var original = Characters.Get(Characters.Dino);
            var paints = new System.Collections.Generic.HashSet<Texture2D>();
            for (var i = 0; i < Characters.Skins.Length; i++)
            {
                var look = Characters.Look(Characters.Dino, i);
                var c = Characters.Get(look);
                Assert.That(c, Is.Not.Null, Characters.Skins[i]);
                Assert.That(c.Body, Is.SameAs(original.Body), "a skin never changes the shape");
                Assert.That(paints.Add(c.Paint), Is.True, Characters.Skins[i] + " has its own paint (not the Original's fallback)");
                Assert.That(Characters.IdOf(look), Is.EqualTo(Characters.Dino));
                Assert.That(Characters.Parse("dino-" + Characters.Skins[i].ToLowerInvariant()), Is.EqualTo(look));
            }

            Assert.That(Characters.Look(Characters.Dino, 0), Is.EqualTo(Characters.Dino), "the plain id is the Original");
            Assert.That(Characters.Parse("dino-nope"), Is.EqualTo(Characters.Dino));
            Assert.That(Characters.Parse("rushling-lava"), Is.EqualTo(Characters.Rushling));
            Assert.That(Characters.Get(Characters.Look(Characters.Dino, Characters.Skins.Length)), Is.SameAs(original), "a newer skin than this build knows");
            Assert.That(Characters.Get(-1), Is.Null);
        }

        [Test]
        public void EveryFace_HasEyes_InsideTheTexture()
        {
            foreach (ProcMesh.Glyph g in Enum.GetValues(typeof(ProcMesh.Glyph)))
            {
                var o = Characters.EyeOffset(Characters.For(g));
                Assert.That(584f / 1024f + o.x + 168f / 1024f, Is.LessThanOrEqualTo(1f), g.ToString());
                Assert.That(8f / 512f + o.y + 72f / 512f, Is.LessThanOrEqualTo(1f), g.ToString());
            }

            Assert.That(Characters.For(ProcMesh.Glyph.Stunned), Is.EqualTo(Characters.Eyes.Dizzy));
        }

        [Test]
        public void SwapAndBack_RestoresTheRushling()
        {
            var go = new GameObject("CharacterSwapTest");
            try
            {
                var v = go.AddComponent<RushlingVisuals>();
                v.Build(3, 3, null, null);
                v.SetVisible(true);
                var body = go.transform.Find("Tilt/Squash/Body").GetComponent<MeshFilter>();
                var limbs = GameObject.Find("Limbs").GetComponent<MeshFilter>();
                var before = limbs.sharedMesh.vertexCount;
                Assert.That(body.sharedMesh, Is.SameAs(RushlingParts.Body(3)));
                v.SetCharacter(Characters.Dino);
                Assert.That(body.sharedMesh, Is.SameAs(Characters.Get(Characters.Dino).Body));
                v.SetPreset(5); // the match relays a preset: it must not replace the character
                Assert.That(body.sharedMesh, Is.SameAs(Characters.Get(Characters.Dino).Body));
                v.SetCharacter(Characters.Rushling);
                Assert.That(body.sharedMesh, Is.SameAs(RushlingParts.Body(5)));
                Assert.That(limbs.sharedMesh.vertexCount, Is.EqualTo(before));
            }
            finally
            {
                Object.DestroyImmediate(go);
                Clean();
            }
        }

        [Test]
        public void EveryMove_KeepsTheLimbsFinite_AndTheFeetOnTheFloor()
        {
            var go = new GameObject("CharacterMovesTest");
            try
            {
                var v = go.AddComponent<RushlingVisuals>();
                v.Build(0, 0, null, null);
                v.SetCharacter(Characters.Dino);
                v.SetVisible(true);
                var limbs = GameObject.Find("Limbs").GetComponent<MeshFilter>().sharedMesh;
                const float dt = 1f / 30f;
                for (var i = 0; i < 300; i++)
                {
                    var moving = i > 30 && i < 200;
                    var air = i > 60 && i < 80;
                    var dive = i > 110 && i < 125;
                    var stun = i > 150 && i < 165 ? (byte)(165 - i) : (byte)0;
                    if (i == 5) v.PlayEmote(1);
                    if (i == 240) v.SetPose(RushlingVisuals.Pose.Champion);
                    v.Drive(new Vector3(0f, air ? 0.5f : 0f, 0f), moving ? Vector3.forward * 5f : Vector3.zero, air ? (byte)0 : dive ? MotorState.Diving : MotorState.Grounded, 0, stun, dt);
                    foreach (var p in limbs.vertices)
                    {
                        Assert.That(float.IsNaN(p.x + p.y + p.z), Is.False, "frame " + i);
                        if (!air && !dive && stun == 0 && i < 100)
                            Assert.That(p.y, Is.GreaterThan(-0.06f), "frame " + i);
                    }
                }
            }
            finally
            {
                Object.DestroyImmediate(go);
                Clean();
            }
        }

        private static void Clean()
        {
            var l = GameObject.Find("Limbs");
            if (l != null)
                Object.DestroyImmediate(l);
        }
    }
}
