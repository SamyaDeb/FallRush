using UnityEngine;

namespace FallRush.Client
{
    /// <summary>
    /// The You Claim chest (docs/22 §3): a purple drawn chest with a padlock that behaves like a character. It hops when
    /// something is ready, swallows a prize, says no when it is empty, sleeps when nobody looks, and takes three hits to
    /// open. Poses only: what is in it and what a tap does is <see cref="ClaimRoom"/>'s business.
    /// </summary>
    public sealed class ClaimChest : MonoBehaviour
    {
        private static readonly int DrawnId = Shader.PropertyToID("_Drawn"), WidthId = Shader.PropertyToID("_OutlineWidth"), BaseId = Shader.PropertyToID("_BaseColor");
        private const float LinePerScale = 0.0135f; // the ink line keeps its thickness when the chest is shown bigger

        private Transform _squash, _lid, _lock, _peek;
        private readonly Transform[] _eyes = new Transform[2], _spikes = new Transform[5];
        private MeshFilter _crack;
        private Renderer[] _all;
        private float _line = -1f;

        private Vector3 _pos;
        private float _yaw, _scale = 1f;
        private float _t, _sq, _sqV, _lidA, _lidV, _hopT = -1f, _noT = -1f, _gulpT = -1f, _shakeAmp, _flyT = -1f, _nextHop, _lockT = -1f, _tilt, _tiltV;
        private bool _closing;

        /// <summary>Something waits in it, or a mission can be claimed: it hops now and then.</summary>
        public bool Eager;
        public bool Asleep;
        /// <summary>Lid angle it rests at (degrees).</summary>
        public float LidRest;
        public float EyesUp, SpikesUp; // 0..1, eased by the chest
        private float _eyes01, _spikes01;

        public Vector3 Top => _pos + Vector3.up * (ClaimShapes.SeamY * _scale);
        public bool LidOff => _flyT >= 0f;

        public static ClaimChest Create(Transform parent)
        {
            var go = new GameObject("ClaimChest");
            go.transform.SetParent(parent, false);
            var c = go.AddComponent<ClaimChest>();
            c.Build();
            return c;
        }

        /// <summary>A mesh in the drawn look (flat paint, ink line). <paramref name="line"/> = the line's width in metres.</summary>
        public static MeshRenderer Drawn(Transform parent, string name, Mesh mesh, float line)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = Resources.Load<Material>("FallRush/Character");
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = false;
            SetLine(r, line);
            return r;
        }

        public static void SetLine(Renderer r, float line)
        {
            var b = new MaterialPropertyBlock();
            b.SetFloat(DrawnId, 1f);
            b.SetFloat(WidthId, line);
            b.SetColor(BaseId, new Color(1.28f, 1.28f, 1.24f, 1f)); // the menu's sun is behind them: lift the shaded front
            r.SetPropertyBlock(b);
        }

        private void Build()
        {
            _squash = new GameObject("Squash").transform;
            _squash.SetParent(transform, false);
            Drawn(_squash, "Box", ClaimShapes.Box, 0.02f);
            _peek = new GameObject("Peek").transform;
            _peek.SetParent(_squash, false);
            for (var i = 0; i < 2; i++)
                _eyes[i] = Drawn(_peek, "Eye", ClaimShapes.Eye, 0.02f).transform;
            for (var i = 0; i < 5; i++)
                _spikes[i] = Drawn(_peek, "Spike", ClaimShapes.SpikeCone, 0.02f).transform;
            _lid = Drawn(_squash, "Lid", ClaimShapes.Lid, 0.02f).transform;
            _lock = Drawn(_squash, "Lock", ClaimShapes.Lock, 0.02f).transform;
            _crack = Drawn(_lock, "Crack", ClaimShapes.Crack(1), 0f).GetComponent<MeshFilter>();
            _crack.gameObject.SetActive(false);
            _all = GetComponentsInChildren<Renderer>(true);
            _nextHop = 1.2f;
            Drive(0f);
        }

        public void Place(Vector3 feet, float yaw, float scale)
        {
            _pos = feet;
            _yaw = yaw;
            _scale = scale;
        }

        // ------------------------------------------------------------------ what it can do

        public void Hop() { _hopT = 0f; _sq = -0.12f; }

        /// <summary>"No": nothing in here.</summary>
        public void No() { _noT = 0f; Asleep = false; }

        /// <summary>Swallows a prize: the mouth snaps, the body bulges, a little burp cloud.</summary>
        public void Gulp() { _gulpT = 0f; Asleep = false; }

        /// <summary>A hit on the lock: 0 = whole again, 1 = a crack, 2 = nearly broken.</summary>
        public void Hit(int stage)
        {
            Asleep = false;
            _sq = -0.3f;
            _sqV = 0f;
            _tiltV += (Random.value > 0.5f ? 1f : -1f) * 160f;
            _shakeAmp = stage >= 2 ? 0.05f : 0.02f;
            _crack.gameObject.SetActive(stage > 0);
            if (stage > 0)
                _crack.sharedMesh = ClaimShapes.Crack(stage);
            _lidV += 260f * stage;
        }

        /// <summary>The lid flies off and the lock drops.</summary>
        public void Blow()
        {
            _flyT = 0f;
            _closing = false;
            _lockT = 0f;
            _sq = -0.38f;
            _sqV = 0f;
            _shakeAmp = 0f;
        }

        /// <summary>The lid comes back and everything is whole again.</summary>
        public void Close(bool instant = false)
        {
            EyesUp = SpikesUp = LidRest = 0f;
            _shakeAmp = 0f;
            Hit0();
            if (instant || _flyT < 0f)
            {
                _flyT = _lockT = -1f;
                return;
            }

            _closing = true;
            _flyT = 0f;
        }

        private void Hit0() => _crack.gameObject.SetActive(false);

        // ------------------------------------------------------------------ frame

        private void Update() => Drive(Mathf.Min(0.05f, Time.unscaledDeltaTime));

        private static void Spring(ref float x, ref float v, float target, float omega, float zeta, float dt)
        {
            for (var i = 0; i < 2; i++)
            {
                v += (-omega * omega * (x - target) - 2f * zeta * omega * v) * dt * 0.5f;
                x += v * dt * 0.5f;
            }
        }

        public void Drive(float dt)
        {
            var calm = GameSettings.ReducedMotion;
            _t += dt;
            if (Eager && !Asleep && _flyT < 0f && !calm && _t > _nextHop)
            {
                _nextHop = _t + 2.6f + Random.value;
                Hop();
            }

            // breathing (deep and slow asleep)
            var rest = Asleep ? Mathf.Sin(_t * 1.6f) * 0.045f - 0.03f : Mathf.Sin(_t * 2.2f) * 0.01f;
            Spring(ref _sq, ref _sqV, rest, 24f, 0.32f, dt);
            Spring(ref _tilt, ref _tiltV, Asleep ? 4f : 0f, 15f, 0.2f, dt);

            var up = 0f;
            var lid = LidRest;
            if (_hopT >= 0f && (_hopT += dt) > 0f)
            {
                var u = _hopT / 0.5f;
                if (u >= 1f)
                {
                    _hopT = -1f;
                    _sq = -0.16f; // lands with a thump
                }
                else
                {
                    up = Mathf.Sin(u * Mathf.PI) * 0.22f;
                    lid += Mathf.Sin(u * Mathf.PI) * 16f;
                }
            }

            var side = 0f;
            var yaw = 0f;
            if (_noT >= 0f)
            {
                _noT += dt;
                if (_noT > 0.7f)
                    _noT = -1f;
                else
                {
                    yaw = Mathf.Sin(_noT * 26f) * 16f * (1f - _noT / 0.7f) * (calm ? 0.4f : 1f);
                    lid += 9f * Mathf.Abs(Mathf.Sin(_noT * 26f));
                }
            }

            if (_gulpT >= 0f)
            {
                var before = _gulpT;
                _gulpT += dt;
                // open wide 0–0.16 s, snap shut, bulge, burp at 0.62 s
                if (_gulpT < 0.16f)
                    lid += 62f * Mathf.SmoothStep(0f, 1f, _gulpT / 0.16f);
                else if (before < 0.16f)
                {
                    _lidA = 0f;
                    _lidV = 0f;
                    _sq = -0.26f;
                    GameAudio.Play2D(GameAudio.Sfx.Land, 0.9f, 1.25f);
                }
                else if (before < 0.62f && _gulpT >= 0.62f)
                {
                    _lidV += 420f;
                    _sq = 0.1f;
                    GameAudio.Play2D(GameAudio.Sfx.Goo, 0.5f, 0.6f); // burp
                    Fx.Poof(_pos + Vector3.up * (ClaimShapes.SeamY * _scale) + transform.forward * (0.5f * _scale));
                }
                else if (_gulpT > 1.1f)
                    _gulpT = -1f;
            }

            if (_shakeAmp > 0f && !calm)
            {
                side = Mathf.Sin(_t * 61f) * _shakeAmp;
                up += Mathf.Abs(Mathf.Sin(_t * 47f)) * _shakeAmp * 0.6f;
                lid += Mathf.Abs(Mathf.Sin(_t * 39f)) * _shakeAmp * 160f;
            }

            if (calm && _gulpT >= 0f && _gulpT < 0.16f)
                _lidA = lid;
            Spring(ref _lidA, ref _lidV, lid, _gulpT >= 0f && _gulpT < 0.16f ? 60f : 26f, 0.5f, dt);
            if (_lidA < 0f && _flyT < 0f)
            {
                _lidA = 0f;
                _lidV = Mathf.Abs(_lidV) * 0.25f; // the lid rattles shut
            }

            transform.SetPositionAndRotation(_pos + Quaternion.Euler(0f, _yaw, 0f) * new Vector3(side, up, 0f) * _scale, Quaternion.Euler(0f, _yaw + yaw, _tilt * (calm ? 0f : 1f)));
            transform.localScale = Vector3.one * _scale;
            _squash.localScale = new Vector3(1f - 0.6f * _sq, 1f + _sq, 1f - 0.6f * _sq);

            var hinge = new Vector3(0f, ClaimShapes.SeamY, -ClaimShapes.HalfD);
            var show = true;
            if (_flyT >= 0f)
            {
                _flyT += dt;
                if (_closing)
                {
                    // drops back in from above and bounces the box
                    var u = Mathf.Clamp01(_flyT / (calm ? 0.01f : 0.45f));
                    _lid.localPosition = hinge + Vector3.up * (4.5f * (1f - u * u));
                    _lid.localRotation = Quaternion.Euler(-30f * (1f - u), 0f, 0f);
                    if (u >= 1f)
                    {
                        _flyT = _lockT = -1f;
                        _closing = false;
                        _sq = -0.24f;
                        GameAudio.Play2D(GameAudio.Sfx.Land, 0.8f, 1f);
                    }
                }
                else
                {
                    var f = _flyT;
                    _lid.localPosition = hinge + new Vector3(0.9f * f, 6.5f * f - 3.2f * f * f, -2.2f * f);
                    _lid.localRotation = Quaternion.Euler(-420f * f, 80f * f, 200f * f);
                    show = f < 1.6f && !calm;
                }
            }
            else
            {
                _lid.localPosition = hinge;
                _lid.localRotation = Quaternion.Euler(-Mathf.Clamp(_lidA, 0f, 110f), 0f, 0f);
            }

            if (_lid.gameObject.activeSelf != show)
                _lid.gameObject.SetActive(show);

            // the lock hangs on the front; broken, it drops off
            var lk = new Vector3(0f, ClaimShapes.SeamY - 0.08f, ClaimShapes.HalfD + 0.04f);
            var on = true;
            if (_lockT >= 0f)
            {
                _lockT += dt;
                _lock.localPosition = lk + new Vector3(-0.5f * _lockT, 1.6f * _lockT - 5f * _lockT * _lockT, 0.9f * _lockT);
                _lock.localRotation = Quaternion.Euler(0f, 0f, 300f * _lockT);
                on = _lockT < 1.1f && !calm;
            }
            else
            {
                _lock.localPosition = lk;
                _lock.localRotation = Quaternion.Euler(0f, 0f, _tilt * -2.2f + Mathf.Clamp(_sqV * 6f, -14f, 14f));
            }

            if (_lock.gameObject.activeSelf != on)
                _lock.gameObject.SetActive(on);

            // the guest inside: two eyes in the gap, then five spikes
            var k = 1f - Mathf.Exp(-dt * 11f);
            _eyes01 = Mathf.Lerp(_eyes01, EyesUp, k);
            _spikes01 = Mathf.Lerp(_spikes01, SpikesUp, k);
            var blink = Mathf.Repeat(_t, 1.9f) < 0.13f || Mathf.Repeat(_t, 1.9f) > 0.28f && Mathf.Repeat(_t, 1.9f) < 0.38f ? 0.12f : 1f;
            for (var i = 0; i < 2; i++)
            {
                _eyes[i].gameObject.SetActive(_eyes01 > 0.03f);
                _eyes[i].localPosition = new Vector3((i == 0 ? -0.14f : 0.14f) + Mathf.Sin(_t * 1.7f) * 0.02f, ClaimShapes.SeamY + Mathf.Lerp(-0.14f, 0.075f + 0.09f * _spikes01, _eyes01), 0.3f);
                _eyes[i].localScale = new Vector3(1f, blink, 1f);
            }

            for (var i = 0; i < 5; i++)
            {
                _spikes[i].gameObject.SetActive(_spikes01 > 0.03f);
                var x = (i - 2) * 0.17f;
                var h = 1f - Mathf.Abs(i - 2) * 0.16f;
                _spikes[i].localPosition = new Vector3(x, ClaimShapes.SeamY + Mathf.Lerp(-0.45f, 0.02f, _spikes01) + (calm ? 0f : Mathf.Sin(_t * 9f + i) * 0.012f * _spikes01), 0.02f);
                _spikes[i].localRotation = Quaternion.Euler(0f, 0f, -(i - 2) * 11f);
                _spikes[i].localScale = new Vector3(1f, h, 1f);
            }

            var line = LinePerScale * _scale;
            if (Mathf.Abs(line - _line) > 0.0005f)
            {
                _line = line;
                foreach (var r in _all)
                    SetLine(r, line);
            }
        }
    }
}
