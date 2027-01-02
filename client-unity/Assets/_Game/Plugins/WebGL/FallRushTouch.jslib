// A phone or tablet browser? The page says it first (window.__frTouch, web/app/src/lib/phone.ts); iPads call themselves Macs.
mergeInto(LibraryManager.library, {
  FallRushTouch: function () {
    if (typeof window.__frTouch === "boolean") return window.__frTouch ? 1 : 0;
    var n = navigator, u = n.userAgent || "";
    return /iPhone|iPad|iPod|Android/i.test(u) || (/Macintosh/.test(u) && n.maxTouchPoints > 1) ? 1 : 0;
  },
});
