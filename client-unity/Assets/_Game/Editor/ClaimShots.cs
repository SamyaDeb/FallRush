#if !UNITY_SERVER
using System.IO;
using FallRush.Client;
using FallRush.Net;
using FallRush.Shared;
using UnityEditor.SceneManagement;
using UnityEngine;

/// <summary>
/// You Claim (docs/22): pictures of the drawn chest, the capsules and the prizes in the menu's light, plus the small Tumble
/// pictures the page uses. <c>scripts/g48-unity-gfx.sh claim -executeMethod ClaimShots.Run -fallrushShotDir dir</c>
/// </summary>
public static class ClaimShots
{
    private static Camera s_Cam;

    public static void Run()
    {
        var dir = CapsuleRunShots.Arg("-fallrushShotDir");
        Directory.CreateDirectory(dir);
        LookState.Set(LookId.Soft);
        EditorSceneManager.OpenScene("Assets/_Game/Scenes/Menu.unity", OpenSceneMode.Single);
        s_Cam = Camera.main;
        UiStage.Ensure(s_Cam);
        GraphicsQuality.PrepareShotCamera(s_Cam);
        GraphicsQuality.ConfigurePipelineForShots(true, out var restore);
        var f = s_Cam.transform.position + Vector3.forward * 8.6f;
        CapsuleRunShots.Render(s_Cam, Path.Combine(Path.GetTempPath(), "claim-warm.png"), 320, 180);

        var chest = ClaimChest.Create(null);
        chest.Place(f + new Vector3(-3.4f, -3f, 0f), 180f - 14f, 3f);
        chest.Drive(0.02f);
        var open = ClaimChest.Create(null);
        open.Place(f + new Vector3(3.2f, -3f, 0f), 180f + 14f, 3f);
        open.LidRest = 34f;
        open.EyesUp = open.SpikesUp = 1f;
        open.Hit(2);
        for (var i = 0; i < 90; i++)
            open.Drive(0.02f);
        ClaimChest.Drawn(null, "Stand", ClaimShapes.Stand, 0.05f).transform.SetPositionAndRotation(f + new Vector3(3.2f, -3f, 0f), Quaternion.identity);
        CapsuleRunShots.Render(s_Cam, Path.Combine(dir, "chest.png"), 1280, 720);
        Object.DestroyImmediate(chest.gameObject);
        Object.DestroyImmediate(open.gameObject);
        Object.DestroyImmediate(GameObject.Find("Stand"));

        var x = 0;
        foreach (var (kind, id) in new[] { ("title", "title.fresh"), ("puff", "puff.mint"), ("puff", "puff.grape"), ("confetti", "confetti.star"), ("confetti", "confetti.candy"), ("sock", "sock") })
        {
            var p = f + new Vector3((x - 2.5f) * 2f, 1f, 0f);
            var m = ClaimChest.Drawn(null, "Prize", ClaimShapes.PrizeMesh(kind, id), 0.05f).transform;
            m.SetPositionAndRotation(p, Quaternion.Euler(0f, 180f, 0f));
            m.localScale = Vector3.one * 1.5f;
            foreach (var mesh in new[] { ClaimShapes.CapsuleBottom(x), ClaimShapes.CapsuleTop })
            {
                var c = ClaimChest.Drawn(null, "Prize", mesh, 0.05f).transform;
                c.SetPositionAndRotation(p + Vector3.down * 2.2f, Quaternion.Euler(14f, 180f, 8f));
                c.localScale = Vector3.one * 1.4f;
            }

            x++;
        }

        CapsuleRunShots.Render(s_Cam, Path.Combine(dir, "prizes.png"), 1280, 720);
        foreach (var g in Object.FindObjectsByType<MeshRenderer>(FindObjectsSortMode.None))
            if (g.name == "Prize")
                Object.DestroyImmediate(g.gameObject);
        Icon("Assets/_Game/Resources/FallRush/Characters/TumbleIcon.png", false);
        Icon("Assets/_Game/Resources/FallRush/Characters/TumbleIconBlank.png", true);
        restore();
        Debug.Log("[shots] claim → " + dir);
    }

    /// <summary>Tumble's face for the page, cut out: rendered over black and over white, the difference is the alpha.</summary>
    private static void Icon(string path, bool blank)
    {
        const int n = 256;
        var feet = s_Cam.transform.position + new Vector3(200f, 0f, 60f);
        var v = new GameObject("Icon").AddComponent<RushlingVisuals>();
        v.Build(20, 0, Resources.Load<Material>("FallRush/Character"), null);
        v.SetCharacter(Characters.Dino);
        v.SetUnpainted(blank);
        v.SetVisible(true);
        v.PlayEmote(blank ? 0 : 1);
        for (var i = 0; i < 14; i++)
            v.Drive(feet, Vector3.zero, MotorState.Grounded, 118, 0, 0.03f);
        var go = new GameObject("IconCam");
        var cam = go.AddComponent<Camera>();
        cam.fieldOfView = 15.8f;
        cam.transform.position = feet + new Vector3(0f, 0.62f, -5f);
        cam.clearFlags = CameraClearFlags.SolidColor;
        Texture2D Over(Color bg)
        {
            cam.backgroundColor = bg;
            var rt = new RenderTexture(n, n, 24, RenderTextureFormat.ARGB32) { antiAliasing = 4 };
            cam.targetTexture = rt;
            cam.aspect = 1f;
            cam.Render();
            RenderTexture.active = rt;
            var t = new Texture2D(n, n, TextureFormat.RGB24, false);
            t.ReadPixels(new Rect(0, 0, n, n), 0, 0);
            t.Apply();
            RenderTexture.active = null;
            cam.targetTexture = null;
            rt.Release();
            return t;
        }

        var b = Over(Color.black).GetPixels();
        var w = Over(Color.white).GetPixels();
        var px = new Color[n * n];
        for (var i = 0; i < px.Length; i++)
        {
            var a = Mathf.Clamp01(1f - (w[i].r - b[i].r + w[i].g - b[i].g + w[i].b - b[i].b) / 3f);
            px[i] = a < 0.02f ? Color.clear : new Color(b[i].r / a, b[i].g / a, b[i].b / a, a);
        }

        var o = new Texture2D(n, n, TextureFormat.RGBA32, false);
        o.SetPixels(px);
        File.WriteAllBytes(path, o.EncodeToPNG());
        UnityEditor.AssetDatabase.ImportAsset(path);
        Object.DestroyImmediate(go);
        Object.DestroyImmediate(v.gameObject);
        for (var l = GameObject.Find("Limbs"); l != null; l = GameObject.Find("Limbs"))
            Object.DestroyImmediate(l); // the arms and feet are their own object
    }
}
#endif
