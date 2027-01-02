#!/usr/bin/env bash
# Points the moment you are out, and the star counter (2027-01-02, docs/proof/live-points).
#   api  → fallrush-indexer on fallrush-node:live (= :cards + tools/indexer/{live,ranks,server}.ts): points of a running match, read from the rollup
#   web  → web/unity (stars of round 3, the out screen's own sum) and the page (the result opens at once)
# M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune, only when nobody plays.
#   keepers, game servers, program, nginx, maps: untouched.
#   bash scripts/lp-vps-deploy.sh check | api-stage | api-switch | api-undo | web-stage | web-switch | web-undo
# Kill switch without a rollback: LIVE_POINTS=0 in /opt/fallrush/.env, then recreate fallrush-indexer.
# Goes on top of pf- (phone full screen, 5d3d51886991). Never run older rollbacks over it.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
R=(rsync -az --partial --timeout=60 --delete -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -i $SSH_KEY")
LOG=docs/proof/live-points/deploy.log; mkdir -p "$(dirname "$LOG")"
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "
import json,sys
print(sum(1 for x in json.load(sys.stdin)['servers'] if x.get('humans',0)>0 or x.get('room') or x.get('inMatch') or x.get('phase')!='LobbyOpen' or (x.get('keeper') or {}).get('stage','idle')!='idle'))" 2>/dev/null || echo 9; }
wait_empty() { for _ in $(seq 1 "${WAIT:-40}"); do [ "$(busy)" = 0 ] && return 0; sleep 2; done; note "$1: people are playing, nothing changed; run it again"; exit 3; }
healthy() { for _ in $(seq 1 30); do [ "$("${SSH[@]}" "docker inspect -f '{{.State.Health.Status}}' $1 2>/dev/null || echo none")" = healthy ] && return 0; sleep 3; done; return 1; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
live() { curl -s "https://fallrush.fun/unity/Build/build.json?r=$RANDOM" | python3 -c 'import json,sys; print(json.load(sys.stdin)["v"])'; }
sums() { (cd "$1" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2); }
rsums() { "${SSH[@]}" "cd $1 && find . -type f -exec md5sum {} + | LC_ALL=C sort -k2"; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
BASE="${FROM:-5d3d51886991}"  # the live game this build was made from; its copy on the server is the way back
CMD="${1:-}"; case "$CMD" in api-*|web-*) BEFORE=$(others) ;; esac
page_is() { [ "$(curl -s "https://fallrush.fun/?r=$RANDOM" | md5)" = "$1" ]; }
indexer_up() { "${SSH[@]}" 'cd /opt/fallrush; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-indexer 2>&1 | tail -1'
  healthy fallrush-indexer || { note "$1: the indexer is NOT healthy, run api-undo"; exit 1; }; note "$1: $("${SSH[@]}" 'docker ps --format "{{.Names}} {{.Image}} {{.Status}}" | grep fallrush-indexer')"; }
case "$CMD" in
  check) others; note "check: servers in use = $(busy), game $(live)" ;;
  api-stage)
    # the live server must run exactly the files this change was written on
    WANT=$(for f in ranks server cards; do git show 0a4e49f:tools/indexer/$f.ts | md5 -q; done); HAVE=$("${SSH[@]}" 'docker exec fallrush-indexer sh -c "cd /app/tools/indexer && md5sum ranks.ts server.ts cards.ts" | cut -d" " -f1')
    [ "$WANT" = "$HAVE" ] || { note "api-stage: the live indexer is not the one this change was made for"; exit 1; }
    mkdir -p "$STAGE/n"; cp tools/indexer/{live,ranks,server}.ts "$STAGE/n/"; cp infra/prod/docker-compose.yml "$STAGE/n/docker-compose.live.yml"; printf 'FROM fallrush-node:cards\nCOPY live.ts ranks.ts server.ts ./tools/indexer/\n' >"$STAGE/n/Dockerfile"; chmod -R a+rX "$STAGE"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; mkdir -p build/node-live; [ -f docker-compose.prelive.yml ] || cp docker-compose.yml docker-compose.prelive.yml; [ -d prelive-record ] || { mkdir prelive-record; cp archive/missions.json archive/ranks.json prelive-record/; }'
    "${R[@]}" "$STAGE/n/" "root@$VPS_IP:/opt/fallrush/build/node-live/"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root build/node-live; docker build -q -t fallrush-node:live build/node-live >/dev/null
      docker run --rm --network none --memory 300m fallrush-node:live node --experimental-strip-types --no-warnings -e "Promise.all([\"live\",\"ranks\",\"cards\"].map((f) => import(\"/app/tools/indexer/\" + f + \".ts\"))).then(() => console.log(\"the new files load in the image\"))"
      cp build/node-live/docker-compose.live.yml docker-compose.live.yml; docker compose -f docker-compose.live.yml --profile gs2 --profile gs3 config -q; diff docker-compose.prelive.yml docker-compose.live.yml || true'
    note "api-stage: image ready, nothing live yet"; same api-stage ;;
  api-switch) # a restart of about 5 s; running matches do not need this service
    "${SSH[@]}" 'set -e; docker image inspect fallrush-node:live >/dev/null; cd /opt/fallrush; cmp docker-compose.yml docker-compose.prelive.yml || cmp docker-compose.yml docker-compose.live.yml' || { note "api-switch: the live compose file changed since the backup"; exit 1; }
    wait_empty api-switch; "${SSH[@]}" 'cd /opt/fallrush; cp docker-compose.live.yml docker-compose.yml'; indexer_up api-switch; note "api-switch: $(curl -s https://fallrush.fun/api/features)"; same api-switch ;;
  api-undo) "${SSH[@]}" 'cd /opt/fallrush; cp docker-compose.prelive.yml docker-compose.yml'; indexer_up api-undo; same api-undo ;;
  web-stage)
    [ client-unity/Builds/WebGL/Build/WebGL.wasm.unityweb -nt client-unity/Assets/_Game/Scripts/Client/RankClient.cs ] || { note "web-stage: the game build is older than the fix"; exit 1; }
    [ "$(live)" = "$BASE" ] || { note "web-stage: the live game is $(live), not the one this build comes from"; exit 1; }
    grep -q "Saved on Solana when this match ends" web/app/dist/assets/*.js || { note "web-stage: this page build is too old"; exit 1; }
    mkdir -p "$STAGE/w/unity"; cp -cR client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null
    cp web/app/dist/index.html "$STAGE/w/"; cp -R web/app/dist/assets "$STAGE/w/"; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    "${SSH[@]}" "BASE=$BASE; "'set -e; cd /opt/fallrush; [ -d web.live ] || { mkdir web.live; cp -a web/unity web.live/; }; [ -d web.prelive-$BASE ] || { mkdir web.pl.tmp; cp -a web/unity web/index.html web.pl.tmp/; mv web.pl.tmp web.prelive-$BASE; }'
    for _ in 1 2 3 4; do "${R[@]}" --inplace "$STAGE/w/" "root@$VPS_IP:/opt/fallrush/web.live/" && break; sleep 2; done
    cmp <(sums "$STAGE/w") <(rsums /opt/fallrush/web.live) || { note "web-stage: uploaded files differ from the build"; exit 1; }
    "${SSH[@]}" 'chown -R root:root /opt/fallrush/web.live'; cat "$STAGE/w/unity/Build/build.json"; note "web-stage: uploaded, checksums equal, nothing live yet"; same web-stage ;;
  web-switch|web-undo)
    D=web.live; [ "$CMD" = web-switch ] || D=web.prelive-$BASE
    # another release may have gone live since web-stage: then this build is too old (or the backup is), and nothing may change
    OK="$BASE"; [ "$CMD" = web-switch ] || OK=$("${SSH[@]}" 'cat /opt/fallrush/web.live/unity/Build/build.json' | python3 -c 'import json,sys; print(json.load(sys.stdin)["v"])')
    unchanged() { [ "$(live)" = "$OK" ] || { note "$CMD: the live game is $(live), not $OK: another release is live, nothing changed"; exit 1; }; }; unchanged
    "${SSH[@]}" "set -e; cd /opt/fallrush; test -s $D/unity/Build/build.json; test -s $D/index.html; rm -rf web/unity.new; cp -a $D/unity web/unity.new"
    wait_empty "$CMD"; unchanged; "${SSH[@]}" "set -e; cd /opt/fallrush; [ ! -d $D/assets ] || for d in web web.lobby; do cp -a $D/assets/. \$d/assets/; done; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old; for d in web web.lobby; do cat $D/index.html >\$d/index.html; done"
    [ "$CMD" = web-undo ] || page_is "$(md5 -q web/app/dist/index.html)" || { note "$CMD: the live page is NOT this build"; exit 1; }
    note "$CMD: page and game $(live) are live"; same "$CMD" ;;
  *) echo "usage: $0 check|api-stage|api-switch|api-undo|web-stage|web-switch|web-undo"; exit 2 ;;
esac
