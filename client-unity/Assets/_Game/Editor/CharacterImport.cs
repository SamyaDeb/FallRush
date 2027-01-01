using FallRush.Client;
using UnityEditor;

/// <summary>Import settings for painted characters (Resources/FallRush/Characters) and the Editor switch for the local test.</summary>
public sealed class CharacterImport : AssetPostprocessor
{
    private void OnPreprocessTexture()
    {
        if (!assetPath.Contains("/Resources/FallRush/Characters/"))
            return;
        var ti = (TextureImporter)assetImporter;
        ti.wrapMode = UnityEngine.TextureWrapMode.Clamp;
        ti.mipmapEnabled = true;
        ti.mipMapBias = -0.7f; // crisp ink lines; the cells have 3 px of bleed
        ti.anisoLevel = 4;
        ti.maxTextureSize = 1024;
        ti.textureCompression = TextureImporterCompression.CompressedHQ;
    }

#if !UNITY_SERVER
    private const string Root = "Fall Rush/Local test: play as Tumble/";

    /// <summary>A second click on the skin in use goes back to the Rushling.</summary>
    private static void Pick(int skin)
    {
        var look = Characters.Look(Characters.Dino, skin);
        Characters.Testing = Characters.Testing == look ? Characters.Rushling : look;
        UnityEngine.Debug.Log("[characters] local test: " + (Characters.Testing == look ? "Tumble, " + Characters.Skins[skin] : "the Rushling"));
    }

    [MenuItem(Root + "Original", priority = 100)] private static void P0() => Pick(0);
    [MenuItem(Root + "Lava", priority = 101)] private static void P1() => Pick(1);
    [MenuItem(Root + "Glacier", priority = 102)] private static void P2() => Pick(2);
    [MenuItem(Root + "Starlight", priority = 103)] private static void P3() => Pick(3);
    [MenuItem(Root + "Bubblegum", priority = 104)] private static void P4() => Pick(4);
    [MenuItem(Root + "SourApple", priority = 105)] private static void P5() => Pick(5);
    [MenuItem(Root + "Aurora", priority = 106)] private static void P6() => Pick(6);
#endif
}
