#if !UNITY_SERVER // editor tools on the client assembly
using System;
using System.Collections.Generic;
using System.IO;
using FallRush.Client;
using FallRush.Net;
using FallRush.Shared;
using UnityEditor.SceneManagement;
using UnityEngine;
using Object = UnityEngine.Object;

/// <summary>
/// Pictures of a character (docs/21) with the game's own moves, on a real map with the game's light and grade: a sheet of
/// moments, one shot from the game camera among Rushlings, and the frames of a short film (scripted motion, not a match).
/// <c>scripts/g48-unity-gfx.sh dino -executeMethod CharacterShots.Run -fallrushShotDir dir [-film 1]</c>
/// </summary>
public static class CharacterShots
{
    private const float Dt = 1f / 30f;
    private static Camera s_Cam;
    private static MapInfo s_Map;

    public static void Run()
    {
        var dir = CapsuleRunShots.Arg("-fallrushShotDir");
        Directory.CreateDirectory(dir);
        LookState.Set(LookId.Soft);
        var scene = EditorSceneManager.OpenScene(BlockPartyDashBuilder.ScenePath, OpenSceneMode.Single);
        s_Map = null;
        foreach (var root in scene.GetRootGameObjects())
            s_Map ??= root.GetComponentInChildren<MapInfo>();
        Physics.simulationMode = SimulationMode.Script;
        Physics.SyncTransforms();
        WorldLook.OnMapLoaded();
        if (Camera.main != null)
            Camera.main.enabled = false;
        var camGo = new GameObject("ShotCamera");
        s_Cam = camGo.AddComponent<Camera>();
        s_Cam.clearFlags = CameraClearFlags.Skybox;
        s_Cam.farClipPlane = 600f;
        s_Cam.allowHDR = true;
        GraphicsQuality.PrepareShotCamera(s_Cam);
        GraphicsQuality.ConfigurePipelineForShots(true, out var restore);
        var volume = GraphicsQuality.CreateShotVolume(true);
        GraphicsQuality.ApplyShadows(LookState.Current, true);
        var spawns = s_Map.SpawnPoints();
        var mid = Vector3.zero;
        foreach (var s in spawns)
            mid += new Vector3(s.X, s.Y, s.Z) / spawns.Length;
        var at = Floor(mid + Vector3.forward * 2f);
        Debug.Log($"[shots] character stage at {at}, spawns {spawns.Length}");
        s_Cam.fieldOfView = 30f;
        CapsuleRunShots.Render(s_Cam, Path.Combine(Path.GetTempPath(), "fallrush-char-warm.png"), 320, 240);

        Skins(dir, at);
        if (CapsuleRunShots.Arg("-skinsOnly") != "1")
        {
            Sheet(dir, at);
            Group(dir, at);
        }

        if (CapsuleRunShots.Arg("-film") == "1")
            Film(Path.Combine(dir, "film"), at);
        Object.DestroyImmediate(camGo);
        if (volume != null)
            Object.DestroyImmediate(volume.gameObject);
        restore();
        Debug.Log("[shots] characters → " + dir);
    }

    private static Vector3 Floor(Vector3 p) =>
        Physics.Raycast(new Vector3(p.x, p.y + 6f, p.z), Vector3.down, out var h, 40f, ~0, QueryTriggerInteraction.Ignore) ? new Vector3(p.x, h.point.y, p.z) : p;

    private static RushlingVisuals Make(int character, int preset)
    {
        var v = new GameObject("Shot " + character).AddComponent<RushlingVisuals>();
        v.Build(preset, preset, s_Map.playerMaterial, s_Map.unlitMaterial);
        v.SetCharacter(character);
        v.SetVisible(true);
        return v;
    }

    private static byte Yaw(float deg) => (byte)(Mathf.RoundToInt(deg / (360f / 256f)) & 255);

    private static void Look(Vector3 at, float yaw, float up, float dist)
    {
        var r = Quaternion.Euler(up, yaw + 180f, 0f);
        s_Cam.transform.SetPositionAndRotation(at - r * Vector3.forward * dist, r);
    }

    private static void Sheet(string dir, Vector3 at)
    {
        const byte G = MotorState.Grounded, D = MotorState.Diving;
        // name, camera yaw, seconds, how the player moves at time t: velocity, flags, stun, and the pose / emote
        var cells = new List<(string, float, float, Func<float, (Vector3, byte, byte)>, Action<RushlingVisuals>)>
        {
            ("front", 0f, 1f, t => (default, G, 0), null),
            ("side", 90f, 1f, t => (default, G, 0), null),
            ("back", 160f, 1f, t => (default, G, 0), null),
            ("run", 55f, 1.27f, t => (Vector3.forward * 5f, G, 0), null),
            ("jump", 30f, 0.62f, t => t < 0.4f ? (Vector3.forward * 5f, G, (byte)0) : (Vector3.forward * 5f + Vector3.up * (8f - 25f * (t - 0.4f)), (byte)0, (byte)0), null),
            ("fall", 20f, 1.1f, t => t < 0.4f ? (Vector3.zero, G, (byte)0) : (Vector3.down * 9f, (byte)0, (byte)0), null),
            ("dive", 70f, 0.75f, t => t < 0.4f ? (Vector3.forward * 5f, G, (byte)0) : (Vector3.forward * 7f, D, (byte)0), null),
            ("hit", 25f, 0.75f, t => t < 0.5f ? (default, G, (byte)0) : (Vector3.back * 3f, G, (byte)(Mathf.Max(1, 15 - (int)((t - 0.5f) * 30f)))), null),
            ("dizzy after the hit", 15f, 2.6f, t => t < 0.5f ? (default, G, (byte)0) : t < 1f ? (Vector3.back * 2f, G, (byte)8) : (default, G, (byte)0), null),
            ("wave", 0f, 1.1f, t => (default, G, 0), v => v.PlayEmote(1)),
            ("dance", 10f, 0.5f, t => (default, G, 0), v => v.PlayEmote(2)),
            ("qualified", 0f, 0.9f, t => (default, G, 0), v => v.SetPose(RushlingVisuals.Pose.Qualified)),
            ("champion", 15f, 1.2f, t => (default, G, 0), v => v.SetPose(RushlingVisuals.Pose.Champion)),
            ("out", 10f, 1.2f, t => (default, G, 0), v => v.SetPose(RushlingVisuals.Pose.Eliminated)),
            ("grey", 20f, 1f, t => (default, G, 0), v => v.SetGrey(true)),
        };
        const int w = 480, h = 480, cols = 5;
        var rows = (cells.Count + cols - 1) / cols;
        var sheet = new Texture2D(w * cols, h * rows, TextureFormat.RGB24, false);
        var tmp = Path.Combine(Path.GetTempPath(), "fallrush-char-cell.png");
        for (var i = 0; i < cells.Count; i++)
        {
            var (name, yaw, secs, move, setup) = cells[i];
            var v = Make(Characters.Dino, 0);
            var p = at + (name == "fall" ? Vector3.up * 8f : name == "run" || name == "jump" || name == "dive" ? Vector3.back * 5f : Vector3.zero);
            for (var t = 0f; t < secs; t += Dt)
            {
                if (t == 0f)
                    setup?.Invoke(v);
                var (vel, flags, stun) = move(t);
                if (name != "hit" && !name.StartsWith("dizzy"))
                    p += vel * Dt;
                v.Drive(p, vel, flags, 0, stun, Dt);
            }

            Look(p + Vector3.up * 0.62f, yaw, 9f, 3.9f);
            CapsuleRunShots.Render(s_Cam, tmp, w, h);
            var tex = new Texture2D(2, 2);
            tex.LoadImage(File.ReadAllBytes(tmp));
            sheet.SetPixels(i % cols * w, (rows - 1 - i / cols) * h, w, h, tex.GetPixels());
            Object.DestroyImmediate(tex);
            Kill(v);
        }

        sheet.Apply();
        File.WriteAllBytes(Path.Combine(dir, "dino-moves.png"), sheet.EncodeToPNG());
        Object.DestroyImmediate(sheet);
    }

    /// <summary>Tumble's skins: each from the front, side and back and on the run, then all together near and from the game camera.</summary>
    private static void Skins(string dir, Vector3 at)
    {
        const int s = 420;
        var n = Characters.Skins.Length;
        var sheet = new Texture2D(s * n, s * 4, TextureFormat.RGB24, false);
        var tmp = Path.Combine(Path.GetTempPath(), "fallrush-skin-cell.png");
        for (var i = 0; i < n; i++)
        {
            var v = Make(Characters.Look(Characters.Dino, i), 0);
            for (var row = 0; row < 4; row++)
            {
                var p = row == 3 ? at + Vector3.back * 5f : at;
                for (var t = 0f; t < (row == 3 ? 0.8f : 0.6f); t += Dt)
                {
                    var vel = row == 3 ? Vector3.forward * 5f : Vector3.zero;
                    p += vel * Dt;
                    v.Drive(p, vel, MotorState.Grounded, 0, 0, Dt);
                }

                Look(p + Vector3.up * 0.62f, new[] { 20f, 90f, 165f, 50f }[row], 9f, 3.4f);
                CapsuleRunShots.Render(s_Cam, tmp, s, s);
                var tex = new Texture2D(2, 2);
                tex.LoadImage(File.ReadAllBytes(tmp));
                sheet.SetPixels(i * s, (3 - row) * s, s, s, tex.GetPixels());
                Object.DestroyImmediate(tex);
            }

            Kill(v);
        }

        sheet.Apply();
        File.WriteAllBytes(Path.Combine(dir, "tumble-skins-sheet.png"), sheet.EncodeToPNG());
        Object.DestroyImmediate(sheet);

        var all = new List<RushlingVisuals>();
        for (var i = 0; i < n; i++)
            all.Add(Make(Characters.Look(Characters.Dino, i), i));
        all[0].PlayEmote(1);
        all[4].PlayEmote(1);
        Vector3 Spot(int i) => at + new Vector3((i - 3) * 1.15f, 0f, Mathf.Abs(i - 3) * 0.22f);
        for (var t = 0f; t < 1.2f; t += Dt)
            for (var i = 0; i < n; i++)
                all[i].Drive(Floor(Spot(i)), Vector3.zero, MotorState.Grounded, Yaw(180f + (i - 3) * 5f), 0, Dt);
        var keep = s_Cam.fieldOfView;
        s_Cam.fieldOfView = 37f;
        Look(at + Vector3.up * 0.62f, 180f, 7f, 5.6f);
        CapsuleRunShots.Render(s_Cam, Path.Combine(dir, "tumble-skins.png"), 2200, 900);
        for (var i = 0; i < n; i++) // the same crowd as a player sees it: from behind
            for (var t = 0f; t < 0.5f; t += Dt)
                all[i].Drive(Floor(at + new Vector3((i - 3) * 1.1f, 0f, i % 2 * 1.8f)), Vector3.zero, MotorState.Grounded, 0, 0, Dt);
        s_Cam.fieldOfView = 60f;
        Look(at + new Vector3(0f, 1.1f, 0.6f), 180f, 16f, 6.6f);
        CapsuleRunShots.Render(s_Cam, Path.Combine(dir, "tumble-skins-game-camera.png"), 1280, 720);
        s_Cam.fieldOfView = keep;
        foreach (var v in all)
            Kill(v);
    }

    private static void Kill(RushlingVisuals v)
    {
        Object.DestroyImmediate(v.gameObject);
        foreach (var r in Object.FindObjectsByType<MeshRenderer>(FindObjectsSortMode.None))
            if (r.name == "Limbs")
                Object.DestroyImmediate(r.gameObject);
    }

    private static void Group(string dir, Vector3 at)
    {
        var all = new List<RushlingVisuals>();
        var spots = new[] { new Vector3(0f, 0f, 0f), new Vector3(-1.5f, 0f, 1.2f), new Vector3(1.4f, 0f, 0.7f), new Vector3(-0.8f, 0f, 2.8f), new Vector3(2.4f, 0f, 2.6f), new Vector3(0.9f, 0f, 4.4f) };
        for (var i = 0; i < spots.Length; i++)
            all.Add(Make(i == 0 ? Characters.Dino : Characters.Rushling, i));
        all[0].PlayEmote(1);
        for (var t = 0f; t < 1.3f; t += Dt)
            for (var i = 0; i < all.Count; i++)
                all[i].Drive(Floor(at + spots[i]), Vector3.zero, MotorState.Grounded, Yaw(180f + i * 7f - 14f), 0, Dt);
        var keep = s_Cam.fieldOfView;
        s_Cam.fieldOfView = 60f;
        Look(at + new Vector3(0f, 1.1f, 0.6f), 180f, 16f, 6.2f); // about where the follow camera sits
        CapsuleRunShots.Render(s_Cam, Path.Combine(dir, "dino-game-camera.png"), 1280, 720);
        s_Cam.fieldOfView = 34f;
        Look(at + new Vector3(0.2f, 0.7f, 0.8f), 172f, 7f, 6f);
        CapsuleRunShots.Render(s_Cam, Path.Combine(dir, "dino-with-rushlings.png"), 1280, 720);
        s_Cam.fieldOfView = keep;
        foreach (var v in all)
            Object.DestroyImmediate(v.gameObject);
        foreach (var r in Object.FindObjectsByType<MeshRenderer>(FindObjectsSortMode.None))
            if (r.name == "Limbs")
                Object.DestroyImmediate(r.gameObject);
    }

    private static void Film(string dir, Vector3 at)
    {
        Directory.CreateDirectory(dir);
        var v = Make(Characters.Dino, 0);
        var p = Floor(at + new Vector3(-3f, 0f, -3f));
        var ground = p.y;
        var vy = 0f;
        var yaw = 0f;
        var camAt = p;
        byte stun = 0;
        var air = false;
        for (var i = 0; i < 390; i++)
        {
            // wave · run, jump, belly dive · the winner's sunglasses · dance · run into a hit · dizzy
            if (i == 6) v.PlayEmote(1);
            if (i == 140) v.SetPose(RushlingVisuals.Pose.Champion);
            if (i == 188) v.SetPose(RushlingVisuals.Pose.None);
            if (i == 192) v.PlayEmote(2);
            var speed = i >= 60 && i < 126 ? 4.2f : i >= 262 && i < 292 ? -4.2f : 0f;
            if (i == 78) { vy = 7f; air = true; }
            if (i == 112) { vy = 4.5f; air = true; }
            var diving = i >= 112 && i < 128;
            if (air)
            {
                vy -= 25f * Dt;
                p.y += vy * Dt;
                if (p.y <= ground) { p.y = ground; vy = 0f; air = false; }
            }

            var flags = diving ? air ? MotorState.Diving : (byte)(MotorState.Grounded | MotorState.DiveLanding) : air ? (byte)0 : MotorState.Grounded;
            if (i == 292) stun = 15;
            else if (stun > 0) stun--;
            if (i >= 292 && i < 301) speed = 5f;
            var vel = new Vector3(speed, vy, 0f);
            p.x += vel.x * Dt;
            if (i >= 60 && i < 132) yaw = 90f;
            else if (i >= 262 && i < 306) yaw = 270f;
            else yaw = 0f;
            v.Drive(p, vel, flags, Yaw(yaw), stun, Dt);
            camAt = Vector3.Lerp(camAt, new Vector3(p.x, ground + (p.y - ground) * 0.5f, p.z), 0.14f);
            Look(camAt + Vector3.up * 0.72f, 12f, 9f, 5.2f);
            CapsuleRunShots.Render(s_Cam, Path.Combine(dir, $"f{i:D4}.png"), 1280, 720);
        }

        Kill(v);
    }
}
#endif
