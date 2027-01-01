using System;
using System.Collections.Generic;
using FallRush.Net;
using FallRush.Shared;
using UnityEngine;

namespace FallRush.Client
{
    /// <summary>
    /// Characters: full-body looks that replace the Rushling capsule (docs/21-CHARACTERS-AND-SKINS.md). A character is one light
    /// mesh plus one painted texture, exported from Blender (tools/blender/characters/game.py); every move is the Rushling's own
    /// procedural animation (<see cref="RushlingVisuals"/>), so hitbox, speed and the sim never change.
    /// Tumble (the dino) is earned in You Claim (docs/22, <see cref="MissionsClient"/>); the game server checks that before other
    /// players see him (<c>MatchSlotInfo.Character</c>). To test him without earning him: <c>?char=dino</c> (or a skin: <c>?char=dino-lava</c>) on localhost,
    /// <c>-fallrushChar dino</c>, or the Editor menu.
    /// </summary>
    public sealed class Characters
    {
        /// <summary>The drawn eye expressions, in the order of the texture cells (2 columns, bottom row first).</summary>
        public enum Eyes : byte { Open, Blink, Happy, Wide, Dizzy, Cool, Sleepy, Wink, Love, Sad }

        public string Name;
        public Mesh Body;
        public Texture2D Paint;
        public Color Limbs;             // arms and feet
        public float ArmSegment, ArmRadius, HandRadius, ShoulderX, FootX;
        public Vector3 FootSize;
        public Vector3 CrestPivot;      // the crest flops about this point when hit
        public Vector3 TailPivot;       // the tail wags about this point
        public float Outline;
        public float StarsUp;           // the dizzy stars circle this much higher (over the crest)

        public const int Rushling = 0, Dino = 1, Count = 2;
        private static readonly string[] Ids = { "rushling", "dino" };

        /// <summary>Tumble's skins (tools/blender/characters/skins.py): the same mesh with other paint. 0 = the Original.</summary>
        public static string[] Skins => CharacterCheck.Skins;
        private static readonly int[] SkinLimbs = { 0x5CC95A, 0xC2313F, 0x6CC4F2, 0x5B4BD0, 0xFF8CCB, 0x7ED348, 0x3A6BC9 };

        /// <summary>The dots to pick a skin with: main colour, and the colour of his crest.</summary>
        public static Color SkinMain(int skin) => UiKit.Hex(SkinLimbs[skin]);
        public static Color SkinAccent(int skin) => UiKit.Hex(SkinCrest[skin]);
        /// <summary>A player's colour dot: the skin's main colour, or the Rushling's shell.</summary>
        public static Color Dot(MatchSlotInfo s) => IdOf(s.Character) == Dino ? SkinMain(SkinOf(s.Character) < Skins.Length ? SkinOf(s.Character) : 0) : UiKit.Hex(CosmeticPresets.Get(s.Preset).Shell);
        private static readonly int[] SkinCrest = { 0xFF8A3D, 0xFF9A2E, 0xF4FCFF, 0xFFDF70, 0xFFFFFF, 0xFFE14D, 0x5BF0B5 };

        /// <summary>A look = character + skin in one number: the plain character id is its Original skin.</summary>
        public static int Look(int character, int skin) => character + (skin << 4);
        public static int IdOf(int look) => look & 15;
        public static int SkinOf(int look) => look >> 4;
        private static readonly Dictionary<int, Characters> Cache = new Dictionary<int, Characters>();

        private const string KeyLocal = "fr.char.test"; // Editor only
        private static int s_Mine = -1;

        /// <summary>The character the local player wears (0 = the Rushling, the default).</summary>
        public static int Mine => Testing > Rushling ? Testing : MissionsClient.Worn("character") == MissionsClient.TumbleItem ? TumbleLook : Rushling;

        private const string KeySkin = "fr.tumble.skin";

        /// <summary>The skin last picked for Tumble (kept in this browser).</summary>
        public static int TumbleSkin
        {
            get => IdOf(Testing) == Dino ? SkinOf(Testing) : Mathf.Max(0, Array.IndexOf(Skins, PlayerPrefs.GetString(KeySkin, Skins[0])));
            set
            {
                if (value < 0 || value >= Skins.Length)
                    return;
                if (IdOf(Testing) == Dino)
                    Testing = Look(Dino, value);
                else
                {
                    PlayerPrefs.SetString(KeySkin, Skins[value]);
                    PlayerPrefs.Save();
                }
            }
        }

        /// <summary>Tumble as this player wears him.</summary>
        public static int TumbleLook => Look(Dino, TumbleSkin);

        /// <summary>Tumble may be picked: earned, or a test.</summary>
        public static bool HasTumble => Testing > Rushling || MissionsClient.Owns(MissionsClient.TumbleItem);

        /// <summary>The character switched on for a test (never on the public site).</summary>
        public static int Testing
        {
            get
            {
                if (s_Mine >= 0)
                    return s_Mine;
                var v = Arg("-fallrushChar") ?? (NetBootstrap.PracticeAllowed ? NetTargets.GetQueryParam(Application.absoluteURL, "char") : null);
#if UNITY_EDITOR
                v ??= PlayerPrefs.GetString(KeyLocal, null);
#endif
                return s_Mine = Parse(v);
            }
            set
            {
                s_Mine = Get(value) != null ? value : Rushling;
#if UNITY_EDITOR
                PlayerPrefs.SetString(KeyLocal, NameOf(s_Mine));
#endif
            }
        }

        /// <summary>A look from its name ("dino", "dino-lava"); anything unknown is the Rushling, an unknown skin the Original.</summary>
        public static int Parse(string name)
        {
            if (string.IsNullOrEmpty(name))
                return Rushling;
            var part = name.Split('-');
            var id = Mathf.Max(0, Array.IndexOf(Ids, part[0].ToLowerInvariant()));
            var skin = id == Rushling || part.Length < 2 ? 0 : Mathf.Max(0, Array.FindIndex(Skins, s => string.Equals(s, part[1], StringComparison.OrdinalIgnoreCase)));
            return Look(id, skin);
        }

        private static string NameOf(int look) => Ids[IdOf(look)] + (SkinOf(look) > 0 ? "-" + Skins[SkinOf(look)].ToLowerInvariant() : string.Empty);

        private static string Arg(string name)
        {
            var a = Environment.GetCommandLineArgs();
            var i = Array.IndexOf(a, name);
            return i >= 0 && i + 1 < a.Length ? a[i + 1] : null;
        }

        /// <summary>The character's look, or null for the Rushling (also when its files are missing: never an invisible player).</summary>
        public static Characters Get(int look)
        {
            int id = IdOf(look), skin = SkinOf(look);
            if (look < 0 || id <= Rushling || id >= Count)
                return null;
            if (skin >= Skins.Length)
                return Get(id); // a newer skin than this build knows: the Original
            if (Cache.TryGetValue(look, out var c) && c != null && c.Body != null)
                return c;
            c = new Characters
            {
                Name = "Tumble",
                Limbs = UiKit.Hex(SkinLimbs[skin]).linear, // vertex colours are linear; the texture is sRGB
                ArmSegment = 0.072f, ArmRadius = 0.052f, HandRadius = 0.064f, ShoulderX = 0.255f, FootX = 0.145f,
                FootSize = new Vector3(0.09f, 0.075f, 0.125f),
                CrestPivot = new Vector3(0f, 0.84f, -0.05f),
                TailPivot = new Vector3(-0.04f, 0.2f, -0.17f),
                Outline = 0.018f,
                StarsUp = 0.1f,
            };
            const string path = "FallRush/Characters/Dino";
            c.Body = skin == 0 ? Load(path) : Get(id)?.Body; // one mesh for every skin
            c.Paint = Resources.Load<Texture2D>(path + "Paint" + (skin == 0 ? string.Empty : Skins[skin]));
            if (c.Body == null || c.Paint == null)
            {
                Debug.LogWarning("[characters] files missing for " + c.Name + " " + Skins[skin] + (skin == 0 ? ": showing the Rushling" : ": showing the Original"));
                return skin == 0 ? null : Get(id);
            }

            return Cache[look] = c;
        }

        /// <summary>The mesh file written by game.py: "FRC1", vertex and triangle counts, positions, normals, uv, (hinge, flag), indices.</summary>
        private static Mesh Load(string path)
        {
            var file = Resources.Load<TextAsset>(path);
            if (file == null)
                return null;
            var b = file.bytes;
            if (b.Length < 8 || b[0] != 'F' || b[1] != 'R' || b[2] != 'C' || b[3] != '1')
                return null;
            int nv = BitConverter.ToUInt16(b, 4), nt = BitConverter.ToUInt16(b, 6);
            if (b.Length != 8 + nv * 40 + nt * 6)
                return null;
            var at = 8;
            float F()
            {
                var f = BitConverter.ToSingle(b, at);
                at += 4;
                return f;
            }

            Vector3[] V3()
            {
                var a = new Vector3[nv];
                for (var i = 0; i < nv; i++)
                    a[i] = new Vector3(F(), F(), F());
                return a;
            }

            Vector2[] V2()
            {
                var a = new Vector2[nv];
                for (var i = 0; i < nv; i++)
                    a[i] = new Vector2(F(), F());
                return a;
            }

            var m = new Mesh { name = path.Substring(path.LastIndexOf('/') + 1), vertices = V3(), normals = V3(), uv = V2(), uv2 = V2() };
            var white = new Color[nv];
            for (var i = 0; i < nv; i++)
                white[i] = new Color(1f, 1f, 1f, 0f);
            m.colors = white;
            var t = new int[nt * 3];
            for (var i = 0; i < t.Length; i++, at += 2)
                t[i] = BitConverter.ToUInt16(b, at);
            m.triangles = t;
            var box = m.bounds; // the tail wags and the crest flops in the shader: leave room so it is never culled early
            box.Expand(0.3f);
            m.bounds = box;
            m.UploadMeshData(true);
            return m;
        }

        public static int Triangles(int id) => (int)(Get(id).Body.GetIndexCount(0) / 3) + 2 * ((RushlingParts.ArmRings - 1) * RushlingParts.ArmSides * 2) +
                                               2 * (RushlingParts.MittSeg * RushlingParts.MittRings * 2) + 2 * (FootSeg * FootRings * 2);

        public const int FootSeg = 8, FootRings = 4;

        /// <summary>Where the eyes for this moment sit in the texture, as an offset from the first cell (game.py: 172 × 76 px steps in 1024 × 512).</summary>
        public static Vector2 EyeOffset(Eyes e) => new Vector2((int)e % 2 * 172f / 1024f, (int)e / 2 * 76f / 512f);

        /// <summary>The Rushling's LED faces, played by the drawn eyes. Never angry: this cast is cool and funny.</summary>
        public static Eyes For(ProcMesh.Glyph g) => g switch
        {
            ProcMesh.Glyph.Stunned => Eyes.Dizzy,
            ProcMesh.Glyph.Blink => Eyes.Blink,
            ProcMesh.Glyph.Falling => Eyes.Wide,
            ProcMesh.Glyph.Diving => Eyes.Happy,
            ProcMesh.Glyph.Qualified => Eyes.Happy,
            ProcMesh.Glyph.Happy => Eyes.Happy,
            ProcMesh.Glyph.Champion => Eyes.Cool,
            ProcMesh.Glyph.Smug => Eyes.Cool,
            ProcMesh.Glyph.Sleepy => Eyes.Sleepy,
            ProcMesh.Glyph.Sad => Eyes.Sad,
            ProcMesh.Glyph.Angry => Eyes.Sleepy, // unimpressed after a hit
            ProcMesh.Glyph.Wink => Eyes.Wink,
            ProcMesh.Glyph.Love => Eyes.Love,
            _ => Eyes.Open,
        };
    }
}
