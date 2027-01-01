"""Builds the one-file clickable model: python3 build.py -> docs/media/claim/claim-model.html"""
import base64, pathlib
D = pathlib.Path(__file__).parent; R = D.parents[2]; F = R / "client-unity/Assets/_Game/Fonts"
b = lambda p: base64.b64encode(p.read_bytes()).decode()
t = (D / "template.html").read_text()
for k, v in {"LILITA": b(F / "LilitaOne-Regular.ttf"), "VARELA": b(F / "VarelaRound-Regular.ttf"), **{n: "data:image/webp;base64," + b(D / "assets" / f) for n, f in {"HUB": "hub.webp", "HUBT": "hub-tumble.webp", "STAND": "stand.webp", "WINK": "wink.webp"}.items()}}.items(): t = t.replace(f"@@{k}@@", v)
assert "@@" not in t; o = R / "docs/media/claim/claim-model.html"; o.parent.mkdir(parents=True, exist_ok=True); o.write_text(t); print(o, len(t))
