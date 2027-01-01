#!/usr/bin/env bash
# The easier first round, live (docs/26 §6): new Capsule Run map in its three places + the lobby's bot mix on-chain.
# M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune.
#   web       → game files (web/unity) + web/maps (the live board and replays read the map there)
#   arenas    → arenas 2 and 3 point at the new map account (set_arena on the rollup; the old account stays for the undo)
#   gs1–gs3   → image fallrush-gameserver:easier · keepers → image fallrush-node:easier, BOT_MIX=1
#   indexer, pages, nginx: untouched.
# The three map copies must change together, so `switch` does everything in one go and only while nobody plays.
# Before: the devnet program must have start_sim_mix (docs/26), and the test matches on dev arena 7 must have passed.
#   bash scripts/er-vps-deploy.sh check | stage | switch | mix-off | rollback
#   mix-off = only the bots go back to the old mix. rollback = old map, game, servers and keepers.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
SCP=(scp -q -o IdentitiesOnly=yes -i "$SSH_KEY")
OLD_MAP=86hLenUHLLULngacRGesYdVUaLhTVQtMSgx2UsF9ZKuv
LOG=docs/proof/easier-r1/deploy.log
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
# people, rooms, or a match that is still running or being written to the chain
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "
import json,sys
print(sum(1 for x in json.load(sys.stdin)['servers'] if x.get('humans',0)>0 or x.get('conns',0)>0 or x.get('room') or x.get('inMatch') or x.get('phase')!='LobbyOpen' or (x.get('keeper') or {}).get('stage','idle')!='idle'))" 2>/dev/null || echo 9; }
wait_empty() { for _ in $(seq 1 270); do [ "$(busy)" = 0 ] && return 0; sleep 2; done; note "$1: people are playing, nothing changed; run it again"; exit 1; }
healthy() { for _ in $(seq 1 40); do [ "$("${SSH[@]}" "docker inspect -f '{{.State.Health.Status}}' $1 2>/dev/null || echo none")" = healthy ] && return 0; sleep 3; done; return 1; }
all_healthy() { local c; for c in gs1 gs2 gs3 keeper-1 keeper-2; do healthy "fallrush-$c" || { note "$1: fallrush-$c is NOT healthy"; exit 1; }; done; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
sums() { (cd "$1" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2); }
rsums() { "${SSH[@]}" "cd $1 && find . -type f -exec md5sum {} + | LC_ALL=C sort -k2"; }
arenas() { P2_NET=devnet node --experimental-strip-types --no-warnings tools/keeper/round1-map.ts "$1" 2 3; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in stage|switch|mix-off|rollback) BEFORE=$(others) ;; esac
case "$CMD" in
  check) others; note "check: servers in use = $(busy)" ;;
  stage) # builds come from scripts/p7-builds.sh; nothing goes live here
    mkdir -p "$STAGE/w/unity" "$STAGE/w/maps" "$STAGE/gs" "$STAGE/n/tools" "$STAGE/n/programs/target"
    cp -cR client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null
    (cd web/app && LOBBY=1 node scripts/assets.mjs >/dev/null); cp web/app/public/maps/* "$STAGE/w/maps/"
    (cd client-unity/Builds/Server && cp -cR FallRushServer.x86_64 UnityPlayer.so libdecor-0.so.0 libdecor-cairo.so FallRushServer_Data "$STAGE/gs/")
    for d in keeper chain-worker indexer; do rsync -a --exclude .keys --exclude '*.json.bak' --exclude node_modules "tools/$d" "$STAGE/n/tools/"; done
    cp -R programs/target/idl "$STAGE/n/programs/target/"; grep -q start_sim_mix "$STAGE/n/programs/target/idl/fall_rush.json"; grep -qi '"arena"' "$STAGE/n/programs/target/idl/fall_rush.json"
    cp infra/prod/node-package.json "$STAGE/n/package.json"; cp infra/prod/node.Dockerfile "$STAGE/n/Dockerfile"; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    "${SCP[@]}" infra/prod/docker-compose.yml "root@$VPS_IP:/opt/fallrush/docker-compose.easier.yml"; "${SCP[@]}" infra/prod/gameserver.Dockerfile "root@$VPS_IP:/opt/fallrush/build/Dockerfile.gseasier"
    # the live files are the starting point: only what differs is sent; run again after a break and it goes on
    "${SSH[@]}" 'set -e; cd /opt/fallrush; [ -d web.easier ] || { mkdir web.easier; cp -a web/unity web/maps web.easier/; }; [ -d build/gs-easier ] || cp -a build/gs-lobby build/gs-easier; [ -d build/node-easier ] || cp -a build/node-fc build/node-easier'
    RS=(rsync -az --delete --partial --inplace --timeout=60 -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -o ServerAliveCountMax=6 -i $SSH_KEY")
    send() { for _ in 1 2 3 4 5 6; do "${RS[@]}" "$1/" "root@$VPS_IP:$2/" && return 0; sleep 2; done; return 1; }
    send "$STAGE/n" /opt/fallrush/build/node-easier & P0=$!; send "$STAGE/gs" /opt/fallrush/build/gs-easier & P1=$!; send "$STAGE/w" /opt/fallrush/web.easier & P2=$!; wait $P0; wait $P1; wait $P2
    for x in "w web.easier" "gs build/gs-easier" "n build/node-easier"; do set -- $x; cmp <(sums "$STAGE/$1") <(rsums "/opt/fallrush/$2") || { note "stage: uploaded files differ from the builds ($2)"; exit 1; }; done; note "stage: $(find "$STAGE" -type f | wc -l | tr -d ' ') files uploaded, checksums equal"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root web.easier build/gs-easier build/node-easier
      [ -f docker-compose.preeasier.yml ] || cp docker-compose.yml docker-compose.preeasier.yml
      [ -d web.preeasier ] || { mkdir web.preeasier; cp -a web/unity web/maps web.preeasier/; }
      [ -s build/gs-lobby-image.tar.gz ] || docker save fallrush-gameserver:lobby | nice gzip -1 >build/gs-lobby-image.tar.gz; gzip -t build/gs-lobby-image.tar.gz
      [ -s build/node-fc-image.tar.gz ] || docker save fallrush-node:fc | nice gzip -1 >build/node-fc-image.tar.gz; gzip -t build/node-fc-image.tar.gz
      docker build -q -t fallrush-node:easier build/node-easier >/dev/null
      cd build; docker image inspect fallrush-gameserver:m3 >/dev/null 2>&1 || { mkdir -p empty-ctx; timeout 100 docker build -q -f Dockerfile.gsbase -t fallrush-gameserver:m3 empty-ctx >/dev/null; }
      docker build -q -f Dockerfile.gseasier -t fallrush-gameserver:easier gs-easier >/dev/null; cd ..
      docker compose -f docker-compose.easier.yml --profile gs2 --profile gs3 config -q; diff docker-compose.preeasier.yml docker-compose.easier.yml || true
      cat web.preeasier/unity/Build/build.json; echo; cat web.easier/unity/Build/build.json; echo'
    note "stage: images + web.easier ready, nothing live yet"; same stage ;;
  switch)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; docker image inspect fallrush-gameserver:easier fallrush-node:easier >/dev/null; test -d web.easier/unity/Build; test -d web.preeasier/unity/Build; test -s docker-compose.preeasier.yml; rm -rf web/unity.new web/maps.new; cp -a web.easier/unity web/unity.new; cp -a web.easier/maps web/maps.new'
    wait_empty switch; note "switch: nobody is playing, starting"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; docker compose --profile gs2 --profile gs3 stop -t 5 fallrush-gs1 fallrush-gs2 fallrush-gs3 2>&1 | tail -1' # nobody can join while the map changes
    arenas new | tee -a "$LOG"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; mv web/unity web/unity.old; mv web/unity.new web/unity; mv web/maps web/maps.old; mv web/maps.new web/maps; rm -rf web/unity.old web/maps.old
      cp docker-compose.easier.yml docker-compose.yml; grep -q "^BOT_MIX=" .env && sed -i "s/^BOT_MIX=.*/BOT_MIX=1/" .env || { [ -z "$(tail -c1 .env)" ] || echo >>.env; echo "BOT_MIX=1" >>.env; }; chmod 600 .env
      docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-keeper-1 fallrush-keeper-2 fallrush-gs1 fallrush-gs2 fallrush-gs3 2>&1 | tail -5'
    all_healthy switch; note "switch: map, game $(curl -s "https://fallrush.fun/unity/Build/build.json?r=$RANDOM" | python3 -c 'import json,sys; print(json.load(sys.stdin)["v"])'), servers and keepers are live"; same switch ;;
  mix-off)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; sed -i "s/^BOT_MIX=.*/BOT_MIX=0/" .env'; wait_empty mix-off
    "${SSH[@]}" 'cd /opt/fallrush; docker compose --profile gs2 up -d --no-deps fallrush-keeper-1 fallrush-keeper-2 2>&1 | tail -2'; note "mix-off: keepers use the old bot mix"; same mix-off ;;
  rollback)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; docker image inspect fallrush-gameserver:lobby >/dev/null 2>&1 || docker load -i build/gs-lobby-image.tar.gz; docker image inspect fallrush-node:fc >/dev/null 2>&1 || docker load -i build/node-fc-image.tar.gz; rm -rf web/unity.new web/maps.new; cp -a web.preeasier/unity web/unity.new; cp -a web.preeasier/maps web/maps.new'
    wait_empty rollback
    "${SSH[@]}" 'set -e; cd /opt/fallrush; docker compose --profile gs2 --profile gs3 stop -t 5 fallrush-gs1 fallrush-gs2 fallrush-gs3 2>&1 | tail -1'
    arenas "$OLD_MAP" | tee -a "$LOG"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; mv web/unity web/unity.old; mv web/unity.new web/unity; mv web/maps web/maps.old; mv web/maps.new web/maps; rm -rf web/unity.old web/maps.old; cp docker-compose.preeasier.yml docker-compose.yml
      docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-keeper-1 fallrush-keeper-2 fallrush-gs1 fallrush-gs2 fallrush-gs3 2>&1 | tail -5'
    all_healthy rollback; note "rollback: done"; same rollback ;;
  *) echo "usage: $0 check|stage|switch|mix-off|rollback"; exit 2 ;;
esac
