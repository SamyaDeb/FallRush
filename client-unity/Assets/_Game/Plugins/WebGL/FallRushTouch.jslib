// A phone or tablet browser? The page says it first (window.__frTouch, web/app/src/lib/phone.ts); iPads call themselves Macs.
mergeInto(LibraryManager.library, {
  FallRushTouch: function () {
    if (typeof window.__frTouch === "boolean") return window.__frTouch ? 1 : 0;
    var n = navigator, u = n.userAgent || "";
    return /iPhone|iPad|iPod|Android/i.test(u) || (/Macintosh/.test(u) && n.maxTouchPoints > 1) ? 1 : 0;
  },
  // The part of the width under the notch or the round corners, 0 to 1 (phone.ts measures it): left, or right.
  FallRushEdge: function (right) { var e = window.__frSafe; return (e && e[right ? 1 : 0]) || 0; },
  // Where the 3D picture starts on this phone (phone.ts judges the chip); 0 = the page does not say.
  // Tilt to look (web/app/src/lib/tilt.ts): is it on (-1 = the page does not know it), switch it, and the turn since the last call in degrees.
  FallRushTiltOn: function () { var t = window.__frTilt; return t ? (t.on() ? 1 : 0) : -1; },
  FallRushTiltSet: function (on) { if (window.__frTilt) window.__frTilt.set(!!on); },
  FallRushTiltTake: function (axis) { var t = window.__frTilt; return t ? t.take(axis) : 0; },
  FallRushScale: function () { return (window.__frPhone && window.__frPhone.scale) || 0; },
});
