// You Claim (docs/22): the guest wallet and signed claims on the menu, from StreamingAssets/fallrush-claim.js
// (packages/chain/src/claim-entry.ts). A small script of its own: the menu never loads the whole chain bundle.
mergeInto(LibraryManager.library, {
  $FRClaim: { state: 0, str: function (v) { var n = lengthBytesUTF8(v) + 1, b = _malloc(n); stringToUTF8(v, b, n); return b; } },

  fr_claim_boot__deps: ['$FRClaim'],
  fr_claim_boot: function (urlPtr) {
    if (FRClaim.state !== 0) return;
    FRClaim.state = 2;
    var s = document.createElement('script');
    s.src = UTF8ToString(urlPtr);
    s.onload = function () { FRClaim.state = window.FallRushClaim ? 1 : -1; };
    s.onerror = function () { FRClaim.state = -1; };
    document.head.appendChild(s);
  },
  fr_claim_state__deps: ['$FRClaim'],
  fr_claim_state: function () { return FRClaim.state; },
  fr_claim_guest__deps: ['$FRClaim'],
  fr_claim_guest: function () { var v = ''; try { v = window.FallRushClaim.guest(); } catch (e) {} return FRClaim.str(v || ''); },
  fr_claim_sign__deps: ['$FRClaim'],
  fr_claim_sign: function (aPtr, idPtr) {
    var v = ''; try { v = window.FallRushClaim.sign(UTF8ToString(aPtr), UTF8ToString(idPtr)); } catch (e) { console.error('[claim] ' + e); }
    return FRClaim.str(v || '');
  },
});
