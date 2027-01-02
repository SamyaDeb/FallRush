#!/usr/bin/env bash
# Phone, second round (docs/29, 2027-01-02): full screen under the notch, the page turns itself, tilt to look, sharper picture, thumb guide.
#   web/unity + the page, always together. Keepers, game servers, indexer, program, nginx, maps, .env: untouched.
# M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune, only when nobody plays.
#   bash scripts/pf-vps-deploy.sh check | stage | switch | undo
# Goes on top of lf- (lag fix). It does not contain live points (lp-): that release needs a new build on top of this one.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
R=(rsync -az --partial --timeout=60 --delete -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -i $SSH_KEY")
LOG=docs/proof/phone-full/deploy.log; mkdir -p "$(dirname "$LOG")"
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "
import json,sys
print(sum(1 for x in json.load(sys.stdin)['servers'] if x.get('humans',0)>0 or x.get('room') or x.get('inMatch') or x.get('phase')!='LobbyOpen' or (x.get('keeper') or {}).get('stage','idle')!='idle'))" 2>/dev/null || echo 9; }
wait_empty() { for _ in $(seq 1 "${WAIT:-40}"); do [ "$(busy)" = 0 ] && return 0; sleep 2; done; note "$1: people are playing, nothing changed; run it again"; exit 3; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
live() { curl -s "https://fallrush.fun/unity/Build/build.json?r=$RANDOM" | python3 -c 'import json,sys; print(json.load(sys.stdin)["v"])'; }
sums() { (cd "$1" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2); }
rsums() { "${SSH[@]}" "cd $1 && find . -type f -exec md5sum {} + | LC_ALL=C sort -k2"; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in stage|switch|undo|page|page-undo) BEFORE=$(others) ;; esac
page_is() { [ "$(curl -s "https://fallrush.fun/?r=$RANDOM" | md5)" = "$1" ]; }
case "$CMD" in
  check) others; note "check: servers in use = $(busy), game $(live)" ;;
  stage)
    [ client-unity/Builds/WebGL/Build/WebGL.wasm.unityweb -nt client-unity/Assets/_Game/Scripts/Client/FollowCamera.cs ] || { note "stage: the game build is older than the tilt camera"; exit 1; }
    [ "$(live)" = "${FROM:-4496826dba72}" ] || { note "stage: the live game is $(live), not the one this build comes from"; exit 1; }
    grep -q "__frTilt" web/app/dist/assets/*.js || { note "stage: this page build is too old"; exit 1; }
    mkdir -p "$STAGE/w/unity"; cp -cR client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null
    cp web/app/dist/index.html "$STAGE/w/"; cp -R web/app/dist/assets "$STAGE/w/"; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; [ -d web.phonefull ] || { mkdir web.phonefull; cp -a web/unity web.phonefull/; }; [ -d web.prephonefull ] || { mkdir web.prephonefull.tmp; cp -a web/unity web/index.html web.prephonefull.tmp/; mv web.prephonefull.tmp web.prephonefull; }'
    for _ in 1 2 3 4; do "${R[@]}" --inplace "$STAGE/w/" "root@$VPS_IP:/opt/fallrush/web.phonefull/" && break; sleep 2; done
    cmp <(sums "$STAGE/w") <(rsums /opt/fallrush/web.phonefull) || { note "stage: uploaded files differ from the build"; exit 1; }
    "${SSH[@]}" 'chown -R root:root /opt/fallrush/web.phonefull'; cat "$STAGE/w/unity/Build/build.json"; note "stage: uploaded, checksums equal, nothing live yet"; same stage ;;
  page) # the page only, on top of this game; page-undo puts the page before it back
    [ "$(live)" = "${FROM:-5d3d51886991}" ] || { note "page: the live game is $(live), another release came first"; exit 1; }
    mkdir -p "$STAGE/p"; cp web/app/dist/index.html "$STAGE/p/"; cp -R web/app/dist/assets "$STAGE/p/"; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; mkdir -p web.phonepage; cp web/index.html web.phonepage.before.html'
    "${R[@]}" "$STAGE/p/" "root@$VPS_IP:/opt/fallrush/web.phonepage/"; cmp <(sums "$STAGE/p") <(rsums /opt/fallrush/web.phonepage) || { note "page: uploaded files differ"; exit 1; }
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root web.phonepage; for d in web web.lobby; do cp -a web.phonepage/assets/. $d/assets/; cat web.phonepage/index.html >$d/index.html; done'
    page_is "$(md5 -q web/app/dist/index.html)" || { note "page: the live page is NOT this build"; exit 1; }; note "page: live, game $(live) unchanged"; same page ;;
  page-undo) "${SSH[@]}" 'set -e; cd /opt/fallrush; test -s web.phonepage.before.html; for d in web web.lobby; do cat web.phonepage.before.html >$d/index.html; done'; note "page-undo: done"; same page-undo ;;
  switch|undo)
    D=web.phonefull; [ "$CMD" = switch ] || D=web.prephonefull
    "${SSH[@]}" "set -e; cd /opt/fallrush; test -s $D/unity/Build/build.json; test -s $D/index.html; rm -rf web/unity.new; cp -a $D/unity web/unity.new"
    [ "$CMD" = undo ] || [ "$(live)" = "${FROM:-4496826dba72}" ] || { note "switch: the live game is $(live), another release came first"; exit 1; }
    wait_empty "$CMD"; "${SSH[@]}" "set -e; cd /opt/fallrush; [ ! -d $D/assets ] || for d in web web.lobby; do cp -a $D/assets/. \$d/assets/; done; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old; for d in web web.lobby; do cat $D/index.html >\$d/index.html; done"
    [ "$CMD" = undo ] || page_is "$(md5 -q web/app/dist/index.html)" || { note "$CMD: the live page is NOT this build"; exit 1; }
    note "$CMD: page and game $(live) are live"; same "$CMD" ;;
  *) echo "usage: $0 check|stage|switch|undo|page|page-undo"; exit 2 ;;
esac
