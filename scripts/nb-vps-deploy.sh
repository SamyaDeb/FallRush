#!/usr/bin/env bash
# No betting, live (docs/24 §4.2): pages, game files, landing + market maker and sealed bets off. Goes on top of scripts/er-vps-deploy.sh.
# M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune.
#   web     → web/index.html, web/assets, web/site, web/unity    keepers → MM=0, SEALED=0 in .env, same image
#   game servers, indexer, nginx, compose file, maps: untouched.
# This undo needs the easier round 1 to be live. To undo round 1 too: first this rollback, then er-vps-deploy.sh rollback.
#   bash scripts/nb-vps-deploy.sh check | stage | switch | site | rollback      (after: lb-vps-deploy.sh build, p7-builds.sh webgl)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
LOG=docs/proof/no-betting/deploy.log; mkdir -p "$(dirname "$LOG")"
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "
import json,sys
print(sum(1 for x in json.load(sys.stdin)['servers'] if x.get('humans',0)>0 or x.get('room') or x.get('inMatch') or x.get('phase')!='LobbyOpen' or (x.get('keeper') or {}).get('stage','idle')!='idle'))" 2>/dev/null || echo 9; }
wait_empty() { for _ in $(seq 1 270); do [ "$(busy)" = 0 ] && return 0; sleep 2; done; note "$1: people are playing, nothing changed; run it again"; exit 1; }
healthy() { for _ in $(seq 1 40); do [ "$("${SSH[@]}" "docker inspect -f '{{.State.Health.Status}}' $1 2>/dev/null || echo none")" = healthy ] && return 0; sleep 3; done; return 1; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
sums() { (cd "$1" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2); }
rsums() { "${SSH[@]}" "cd $1 && find . -type f -exec md5sum {} + | LC_ALL=C sort -k2"; }
# the game must know the live round 1 map, or the servers refuse it
old_images() { "${SSH[@]}" 'docker inspect -f "{{.Config.Image}}" fallrush-gs1 fallrush-gs2 fallrush-gs3 fallrush-keeper-1 fallrush-keeper-2' | awk '!/:easier$/ {n++} END {print (NR == 5 ? n + 0 : 9)}'; }
easier_live() { [ "$(old_images)" = 0 ] || { note "$1: the easier round 1 is not live, nothing changed"; exit 1; }; }
keepers() { "${SSH[@]}" "set -e; cd /opt/fallrush; for k in MM SEALED; do grep -q \"^\$k=\" .env; sed -i \"s/^\$k=.*/\$k=$1/\" .env; done; chmod 600 .env; docker compose up -d --no-deps fallrush-keeper-1 fallrush-keeper-2 2>&1 | tail -2"; for k in 1 2; do healthy "fallrush-keeper-$k" || { note "keeper-$k is NOT healthy"; exit 1; }; done; note "keepers: $("${SSH[@]}" 'for k in 1 2; do docker exec fallrush-keeper-$k sh -c "echo MM=\$MM SEALED=\$SEALED BOT_MIX=\$BOT_MIX"; done' | tr '\n' ' ')"; }
live() { curl -s "https://fallrush.fun/unity/Build/build.json?r=$RANDOM" | python3 -c 'import json,sys; print(json.load(sys.stdin)["v"])'; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in stage|switch|rollback) BEFORE=$(others) ;; esac
case "$CMD" in
  check) others; note "check: servers in use = $(busy), game $(live), containers not on the easier round 1 = $(old_images)" ;;
  stage) easier_live stage
    mkdir -p "$STAGE/w/unity"; cp -cR client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null
    cp web/app/dist/index.html "$STAGE/w/"; cp -R web/app/dist/assets "$STAGE/w/"; cp -R web/site/dist "$STAGE/w/site"; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    # the map in this build = the live map
    cmp web/app/dist/maps/BlockPartyDash.mapblob <(curl -s "https://fallrush.fun/maps/BlockPartyDash.mapblob") || { note "stage: the live round 1 map is not the one in this build"; exit 1; }
    "${SSH[@]}" 'set -e; cd /opt/fallrush; [ -d web.nobet ] || { mkdir web.nobet; cp -a web/unity web/site web.nobet/; }; [ -d web.prenobet ] || { mkdir web.prenobet.tmp; cp -a web/unity web/site web/index.html web.prenobet.tmp/; mv web.prenobet.tmp web.prenobet; }; [ -f .env.prenobet ] || install -m 600 .env .env.prenobet; [ -f docker-compose.prenobet.yml ] || cp docker-compose.yml docker-compose.prenobet.yml'
    for _ in 1 2 3 4 5 6; do rsync -az --delete --partial --inplace --timeout=60 -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -i $SSH_KEY" "$STAGE/w/" "root@$VPS_IP:/opt/fallrush/web.nobet/" && break; sleep 2; done
    cmp <(sums "$STAGE/w") <(rsums /opt/fallrush/web.nobet) || { note "stage: uploaded files differ from the build"; exit 1; }
    "${SSH[@]}" 'chown -R root:root /opt/fallrush/web.nobet'; note "stage: $(find "$STAGE/w" -type f | wc -l | tr -d ' ') files uploaded, checksums equal, nothing live yet"; same stage ;;
  switch) easier_live switch
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.nobet/unity/Build; test -d web.prenobet/unity/Build; test -s web.prenobet/index.html; rm -rf web/unity.new; cp -a web.nobet/unity web/unity.new'
    wait_empty switch; note "switch: nobody is playing, starting"; keepers 0
    "${SSH[@]}" 'set -e; cd /opt/fallrush; cp -a web.nobet/assets/. web/assets/; cp -a web.nobet/site/. web/site/; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old; cat web.nobet/index.html >web/index.html'
    [ "$(curl -s "https://fallrush.fun/?r=$RANDOM" | md5)" = "$(md5 -q web/app/dist/index.html)" ] || { note "switch: the live page is NOT this build"; exit 1; }; note "switch: pages and game $(live) are live"; same switch ;;
  site) # only the landing (/about, /guide), after lb-vps-deploy.sh build
    BEFORE=$(others); mkdir -p "$STAGE/s"; cp -R web/site/dist/. "$STAGE/s/"; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    rsync -az --delete --timeout=60 -e "ssh -o IdentitiesOnly=yes -i $SSH_KEY" "$STAGE/s/" "root@$VPS_IP:/opt/fallrush/web.nobet/site/"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -s web.prenobet/index.html; chown -R root:root web.nobet/site; cp -a web.nobet/site/. web/site/'
    [ "$(curl -s "https://fallrush.fun/about?r=$RANDOM" | md5)" = "$(md5 -q web/site/dist/index.html)" ] && note "site: live landing = this build" || note "site: /about is NOT this build's index.html, look at it"; same site ;;
  rollback)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.prenobet/unity/Build; rm -rf web/unity.new; cp -a web.prenobet/unity web/unity.new'; wait_empty rollback; keepers 1
    "${SSH[@]}" 'set -e; cd /opt/fallrush; cp -a web.prenobet/site/. web/site/; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old; cat web.prenobet/index.html >web/index.html'; note "rollback: done, game $(live)"; same rollback ;;
  *) echo "usage: $0 check|stage|switch|site|rollback"; exit 2 ;;
esac
