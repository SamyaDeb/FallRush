// docs/24 §6: tells the page around the game where the game is ("menu", "practice"), so the lobby can come back.
mergeInto(LibraryManager.library, {
  FallRushPageEvent: function (whatPtr) {
    try { window.dispatchEvent(new CustomEvent("fallrush", { detail: UTF8ToString(whatPtr) })); } catch (e) {}
  },
});
