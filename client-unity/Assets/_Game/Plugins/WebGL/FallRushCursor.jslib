// Cmd / Ctrl cursor toggle. Unity queues a pointer lock asked for outside an input event until the next click or key, so
// a toggle made from Update would look dead: this asks the browser directly. Chrome allows it after any recent key or
// click, and always when the game itself released the lock. If it refuses, Unity's queued request still takes the lock
// on the next key or click.
mergeInto(LibraryManager.library, {
  $frCursor: { ready: false, guard: false, held: false, last: "" },

  FallRushIsMac: function () {
    var n = navigator, p = (n.userAgentData && n.userAgentData.platform) || n.platform || n.userAgent || "";
    return /mac/i.test(p) ? 1 : 0;
  },

  FallRushPointerLocked: function () {
    return document.pointerLockElement === Module["canvas"] ? 1 : 0;
  },

  FallRushPointerLock__deps: ["$JSEvents"],
  FallRushPointerLock: function () {
    var c = Module["canvas"];
    if (!c || !c.requestPointerLock || document.pointerLockElement === c) return;
    // once locked, drop Unity's queued copy: left there, it could take the lock again right after Esc
    document.addEventListener("pointerlockchange", function () {
      if (document.pointerLockElement === c && JSEvents.deferredCalls)
        JSEvents.deferredCalls = JSEvents.deferredCalls.filter(function (d) { return !(d.argsList && d.argsList.length === 1 && d.argsList[0] === c); });
    }, { once: true });
    try {
      var r = c.requestPointerLock();
      if (r && r.catch) r.catch(function () {});
    } catch (e) {}
  },

  // Cmd+W / Ctrl+W closes the tab and W is "run": a W pressed while the toggle key is down must not end the match.
  // The browser only asks "Leave site?" when the tab closes with Cmd / Ctrl held; a normal close or reload never asks.
  FallRushTabGuard__deps: ["$frCursor"],
  FallRushTabGuard: function (on) {
    if (!frCursor.ready) {
      frCursor.ready = true;
      var key = function (e) { frCursor.held = e.ctrlKey || e.metaKey; if (e.type === "keydown") frCursor.last = e.code; };
      window.addEventListener("keydown", key, true);
      window.addEventListener("keyup", key, true);
      window.addEventListener("blur", function () { frCursor.held = false; });
      window.addEventListener("beforeunload", function (e) {
        if (!frCursor.guard || !frCursor.held || frCursor.last === "KeyR") return;
        e.preventDefault();
        e.returnValue = "";
      });
    }
    frCursor.guard = !!on;
  },
});
