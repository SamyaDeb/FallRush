using FallRush.Client;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.UI;

namespace FallRush.Tests
{
    /// <summary>The new match look (docs/24): readable on plum, one yellow button, and what the web lobby hands over.</summary>
    public class SharpLookTests
    {
        private GameObject _root;

        [SetUp]
        public void SetUp()
        {
            UiKit.Classic = false;
            _root = new GameObject("CanvasRoot", typeof(RectTransform), typeof(Canvas));
        }

        [TearDown]
        public void TearDown() => Object.DestroyImmediate(_root);

        private static float Lum(Color c)
        {
            float L(float v) => v <= 0.03928f ? v / 12.92f : Mathf.Pow((v + 0.055f) / 1.055f, 2.4f);
            return 0.2126f * L(c.r) + 0.7152f * L(c.g) + 0.0722f * L(c.b);
        }

        private static float Contrast(Color a, Color b)
        {
            float x = Lum(a), y = Lum(b);
            return (Mathf.Max(x, y) + 0.05f) / (Mathf.Min(x, y) + 0.05f);
        }

        [Test]
        public void TheNewLookIsOn_AndItsFontsAreBaked()
        {
            Assert.IsTrue(UiKit.Sharp);
            foreach (var f in new[] { "FR_Cond", "FR_CondBold", "FR_CondItalic" })
                Assert.IsNotNull(Resources.Load<TMPro.TMP_FontAsset>("FallRush/Fonts/" + f), f);
        }

        [Test]
        public void TextMadeForLightCards_ReadsOnPlum()
        {
            // the worst case behind a plate is a white floor; the game blends in linear light
            var plate = Color.Lerp(Color.white, new Color(UiKit.Plum.r, UiKit.Plum.g, UiKit.Plum.b).linear, UiKit.Plum.a).gamma;
            foreach (var c in new[] { UiKit.Ink, UiKit.Grape, UiKit.Hex(0x7B2FF7), UiKit.Hex(0x4A3B6B), Color.black, Color.white, UiKit.SunYellow, UiKit.Mint })
                Assert.GreaterOrEqual(Contrast(UiKit.TextOn(c), plate), 4.5f, ColorUtility.ToHtmlStringRGB(c));
        }

        [Test]
        public void Cards_ArePlumWithACutCorner_AndOnlyAPickedOneHasARim()
        {
            var c = UiKit.MakeCard(_root.transform, UiKit.CardSize.M, UiKit.CardHue.Soda, "TEST", new Vector2(400f, 300f), UiIcon.Crown);
            Assert.AreEqual(new Vector2(400f, 300f), c.Root.sizeDelta);
            Assert.AreEqual(UiKit.Plum, c.Fill.color);
            Assert.AreSame(UiKit.Cut, c.Fill.sprite);
            Assert.AreEqual(0f, c.Rim.color.a);
            Assert.AreEqual(-UiKit.CardRibbon(UiKit.CardSize.M), c.Body.offsetMax.y, 1e-4f, "the body starts under the title");
        }

        [Test]
        public void TheYellowButtonIsTheOnlyFilledOne()
        {
            Image Fill(Color c)
            {
                foreach (var i in UiKit.Button(_root.transform, "GO", c, () => { }).GetComponentsInChildren<Image>(true))
                    if (i.name == "Fill")
                        return i;
                return null;
            }

            Assert.AreSame(UiKit.Cut, Fill(UiKit.SunYellow).sprite);
            Assert.AreEqual(UiKit.PlumSolid, Fill(Color.white).color);
        }

        [Test]
        public void WhatTheLobbyPutOn_IsReadFromTheAddress()
        {
            var d = MissionsClient.ParseWear("title.fresh,puff.mint,char.tumble,evil.thing,,x");
            Assert.AreEqual(3, d.Count);
            Assert.AreEqual("title.fresh", d["title"]);
            Assert.AreEqual("puff.mint", d["puff"]);
            Assert.AreEqual("char.tumble", d["character"]);
            Assert.AreEqual(0, MissionsClient.ParseWear(string.Empty).Count, "an empty list takes everything off");
        }

        [Test]
        public void PlaceInARace_FollowsTheCourse_NotTheStraightLine()
        {
            var line = new[] { Vector3.zero, new Vector3(0, 0, 10), new Vector3(10, 0, 10), new Vector3(10, 0, 0) }; // a U-turn
            Assert.AreEqual(5f, RoundScreens.Along(line, new Vector3(1, 0, 5)), 1e-3f);
            Assert.AreEqual(25f, RoundScreens.Along(line, new Vector3(9, 0, 5)), 1e-3f);
            Assert.AreEqual(30f, RoundScreens.Along(line, new Vector3(10, 0, -4)), 1e-3f, "past the end stays at the end");
        }
    }
}
