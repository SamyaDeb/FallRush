using System;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace FallRush.Client
{
    /// <summary>
    /// A clear picture on every phone: the 3D starts as sharp as the page judged the chip (TouchDevice.StartScale) and gets a step
    /// softer only while the frame rate is low. Text and buttons are never softened (they are drawn over it at full size).
    /// </summary>
    public sealed class TouchQuality : MonoBehaviour
    {
        private const int Frames = 90;
        private static ScaleGovernor s_Governor;
        private readonly float[] _ms = new float[Frames];
        private int _n;

        /// <summary>The scale in use now; GraphicsQuality asks for it whenever it sets the level.</summary>
        public static float Scale => (s_Governor ??= new ScaleGovernor(TouchDevice.StartScale())).Scale;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void Install()
        {
            if (!TouchDevice.On)
                return;
            var go = new GameObject("TouchQuality");
            DontDestroyOnLoad(go);
            go.AddComponent<TouchQuality>();
        }

        private void Update()
        {
            var ms = Time.unscaledDeltaTime * 1000f;
            if (ms > 250f) // loading, or the page was away
            {
                _n = 0;
                return;
            }

            _ms[_n++] = ms;
            if (_n < Frames)
                return;
            _n = 0;
            Array.Sort(_ms);
            var was = Scale;
            if (s_Governor.Step(_ms[Frames / 2]) == was || !(GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp) || GameSettings.GraphicsHigh)
                return;
            urp.renderScale = Scale;
            Debug.Log($"[gfx] phone scale {was:F2} -> {Scale:F2}");
        }
    }

    /// <summary>Pure: one decision per window of frames. Slow twice in a row → a step softer. Every two steps it looks whether that helped:
    /// if not, the size of the picture is not the reason (an iPhone in Low Power Mode draws 30 a second whatever the size), so the
    /// sharper picture comes back and stays.</summary>
    public sealed class ScaleGovernor
    {
        public const float Min = 0.6f, StepSize = 0.1f, SlowMs = 27f;
        private float _sharper, _before;
        private int _slow, _steps;
        private bool _look, _settled;

        public float Scale { get; private set; }

        public ScaleGovernor(float start) => Scale = _sharper = start;

        public float Step(float medianMs)
        {
            if (_settled)
                return Scale;
            if (_look)
            {
                _look = false;
                if (medianMs > _before * 0.92f)
                {
                    _settled = true;
                    return Scale = _sharper;
                }
            }

            _slow = medianMs > SlowMs ? _slow + 1 : 0;
            if (_slow < 2 || Scale <= Min + 0.001f)
                return Scale;
            _slow = 0;
            if (_steps++ % 2 == 0)
            {
                _before = medianMs;
                _sharper = Scale;
            }
            else
                _look = true;
            return Scale = Mathf.Max(Min, Scale - StepSize);
        }
    }
}
