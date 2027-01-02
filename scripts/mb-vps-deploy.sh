#!/usr/bin/env bash
# Playing on a phone, live (docs/29): the touch game build and the page that lets phones press START, always together.
# M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune.
#   web → web/unity, web/index.html, web/assets (old scripts stay, so open tabs keep working).
#   game servers, keepers, indexer, landing, nginx, .env, compose file: untouched.
# Goes on top of scripts/nb-vps-deploy.sh; undo this one before undoing that one.
#   bash scripts/mb-vps-deploy.sh check | stage | switch | rollback      (after: p7-builds.sh webgl, LOBBY=1 page build)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
LOG=docs/proof/phone-play/deploy.log; mkdir -p "$(dirname "$LOG")"
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "
import json,sys
print(sum(1 for x in json.load(sys.stdin)['servers'] if x.get('humans',0)>0 or x.get('room') or x.get('inMatch') or x.get('phase')!='LobbyOpen' or (x.get('keeper') or {}).get('stage','idle')!='idle'))" 2>/dev/null || echo 9; }
wait_empty() { for _ in $(seq 1 270); do [ "$(busy)" = 0 ] && return 0; sleep 2; done; note "$1: people are playing, nothing changed; run it again"; exit 1; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
sums() { (cd "$1" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2); }
rsums() { "${SSH[@]}" "cd $1 && find . -type f -exec md5sum {} + | LC_ALL=C sort -k2"; }
live() { [ "$(old_images)" = 0 ] || { note "$1: the easier round 1 is not live, nothing changed"; exit 1; }; }
keepers() { "${SSH[@]}" "set -e; cd /opt/fallrush; for k in MM SEALED; do grep -q \"^\$k=\" .env; sed -i \"s/^\$k=.*/\$k=$1/\" .env; done; chmod 600 .env; docker compose up -d --no-deps fallrush-keeper-1 fallrush-keeper-2 2>&1 | tail -2"; for k in 1 2; do healthy "fallrush-keeper-$k" || { note "keeper-$k is NOT healthy"; exit 1; }; done; note "keepers: $("${SSH[@]}" 'for k in 1 2; do docker exec fallrush-keeper-$k sh -c "echo MM=\$MM SEALED=\$SEALED BOT_MIX=\$BOT_MIX"; done' | tr '\n' ' ')"; }
live() { curl -s "https://fallrush.fun/unity/Build/build.json?r=$RANDOM" | python3 -c 'import json,sys; print(json.load(sys.stdin)["v"])'; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in stage|switch|rollback) BEFORE=$(others) ;; esac
page_is() { [ "$(curl -s "https://fallrush.fun/?r=$RANDOM" | md5)" = "$1" ]; }
case "$CMD" in
  check) others; note "check: servers in use = $(busy), game $(live)" ;;
  stage)
    [ client-unity/Builds/WebGL/Build/WebGL.wasm.unityweb -nt client-unity/Assets/_Game/Scripts/Client/Touch/TouchControls.cs ] || { note "stage: the game build is older than the touch controls"; exit 1; }
    grep -q __frTouch web/app/dist/assets/*.js || { note "stage: this page build has no phone screen"; exit 1; }
    mkdir -p "$STAGE/w/unity"; cp -cR client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null
    cp web/app/dist/index.html "$STAGE/w/"; cp -R web/app/dist/assets "$STAGE/w/"; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    cmp web/app/dist/maps/BlockPartyDash.mapblob <(curl -s "https://fallrush.fun/maps/BlockPartyDash.mapblob") || { note "stage: the live round 1 map is not the one in this build"; exit 1; }
    "${SSH[@]}" 'set -e; cd /opt/fallrush; [ -d web.phone ] || { mkdir web.phone; cp -a web/unity web.phone/; }; [ -d web.prephone ] || { mkdir web.prephone.tmp; cp -a web/unity web/index.html web.prephone.tmp/; mv web.prephone.tmp web.prephone; }'
    for _ in 1 2 3 4 5 6; do rsync -az --delete --partial --inplace --timeout=60 -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -i $SSH_KEY" "$STAGE/w/" "root@$VPS_IP:/opt/fallrush/web.phone/" && break; sleep 2; done
    cmp <(sums "$STAGE/w") <(rsums /opt/fallrush/web.phone) || { note "stage: uploaded files differ from the build"; exit 1; }
    "${SSH[@]}" 'chown -R root:root /opt/fallrush/web.phone'; note "stage: $(find "$STAGE/w" -type f | wc -l | tr -d ' ') files uploaded, checksums equal, nothing live yet"; same stage ;;
  switch) # the game first, the page right after it
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.phone/unity/Build; test -d web.prephone/unity/Build; test -s web.prephone/index.html; rm -rf web/unity.new; cp -a web.phone/unity web/unity.new'
    wait_empty switch; note "switch: nobody is playing, starting"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; for d in web web.lobby; do cp -a web.phone/assets/. $d/assets/; done; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old; for d in web web.lobby; do cat web.phone/index.html >$d/index.html; done'
    page_is "$(md5 -q web/app/dist/index.html)" || { note "switch: the live page is NOT this build"; exit 1; }; note "switch: page and game $(live) are live"; same switch ;;
  rollback)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.prephone/unity/Build; test -s web.prephone/index.html; for d in web web.lobby; do cat web.prephone/index.html >$d/index.html; done; rm -rf web/unity.new; cp -a web.prephone/unity web/unity.new; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old'; note "rollback: done, game $(live)"; same rollback ;;
  *) echo "usage: $0 check|stage|switch|rollback"; exit 2 ;;
esac
