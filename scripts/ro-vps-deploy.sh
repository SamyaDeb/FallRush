#!/usr/bin/env bash
# DO NOT RUN since 2027-01-02 10:39 UTC: the player cards release (docs/28) is live on top, and `switch`, `chain-off` and
# `rollback` would bring older keepers and pages back. Kept as the record of this release.
# PUBG-style endings + points per round on Solana, live (docs/23 §8-9). Goes on top of er- and nb-vps-deploy.sh.
# M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune.
#   keepers → image fallrush-node:rokeeper (= :easier + tools/keeper, tools/indexer), RANKS_CHAIN=1
#   indexer → image fallrush-node:roindexer (= :ranks + ranks.ts, played.ts)
#   web     → web/index.html, web/assets, web/unity
#   game servers, nginx, maps, landing: untouched.
# Before: the devnet program must have INIT_RANK / RECORD_RANK (tools/keeper/program-upgrade.ts).
#   bash scripts/ro-vps-deploy.sh check | stage | switch | chain-off | rollback     (after: lb-vps-deploy.sh build, p7-builds.sh webgl)
#   chain-off = only the writing to Solana stops. rollback = old keepers, indexer, pages and game; points already given stay.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
LOG=docs/proof/ranks-onchain/deploy.log; mkdir -p "$(dirname "$LOG")"
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "
import json,sys
print(sum(1 for x in json.load(sys.stdin)['servers'] if x.get('humans',0)>0 or x.get('room') or x.get('inMatch') or x.get('phase')!='LobbyOpen' or (x.get('keeper') or {}).get('stage','idle')!='idle'))" 2>/dev/null || echo 9; }
wait_empty() { for _ in $(seq 1 270); do [ "$(busy)" = 0 ] && return 0; sleep 2; done; note "$1: people are playing, nothing changed; run it again"; exit 1; }
healthy() { for _ in $(seq 1 40); do [ "$("${SSH[@]}" "docker inspect -f '{{.State.Health.Status}}' $1 2>/dev/null || echo none")" = healthy ] && return 0; sleep 3; done; return 1; }
nodes_healthy() { local c; for c in indexer keeper-1 keeper-2; do healthy "fallrush-$c" || { note "$1: fallrush-$c is NOT healthy"; exit 1; }; done; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
sums() { (cd "$1" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2); }
rsums() { "${SSH[@]}" "cd $1 && find . -type f -exec md5sum {} + | LC_ALL=C sort -k2"; }
live() { curl -s "https://fallrush.fun/unity/Build/build.json?r=$RANDOM" | python3 -c 'import json,sys; print(json.load(sys.stdin)["v"])'; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in stage|switch|chain-off|rollback) BEFORE=$(others) ;; esac
case "$CMD" in
  check) others; note "check: servers in use = $(busy), game $(live)"; "${SSH[@]}" 'docker ps --format "{{.Names}} {{.Image}} {{.Status}}" | grep fallrush' ;;
  stage)
    mkdir -p "$STAGE/w/unity" "$STAGE/n/tools"; cp -cR client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null
    grep -q l-start web/app/dist/assets/lobby-*.js; cp web/app/dist/index.html "$STAGE/w/"; cp -R web/app/dist/assets "$STAGE/w/"
    cmp web/app/dist/maps/BlockPartyDash.mapblob <(curl -s "https://fallrush.fun/maps/BlockPartyDash.mapblob") || { note "stage: the live round 1 map is not the one in this build"; exit 1; }
    for d in keeper indexer; do rsync -a --exclude .keys --exclude '*.test.ts' --exclude '*.bak' --exclude node_modules "tools/$d" "$STAGE/n/tools/"; done
    printf 'FROM fallrush-node:easier\nCOPY tools ./tools\n' >"$STAGE/n/Dockerfile.keeper"; printf 'FROM fallrush-node:ranks\nCOPY tools/indexer/ranks.ts tools/indexer/played.ts ./tools/indexer/\n' >"$STAGE/n/Dockerfile.indexer"
    find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"; mkdir "$STAGE/c"; cp infra/prod/docker-compose.yml "$STAGE/c/docker-compose.ro.yml"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; [ -d web.ro ] || { mkdir web.ro; cp -a web/unity web.ro/; }; mkdir -p build/node-ro
      [ -d web.prero ] || { mkdir web.prero.tmp; cp -a web/unity web/index.html web.prero.tmp/; mv web.prero.tmp web.prero; }; [ -f docker-compose.prero.yml ] || cp docker-compose.yml docker-compose.prero.yml
      [ -f ranks.prero.json ] || cp archive/ranks.json ranks.prero.json
      for t in easier ranks; do [ -s build/node-$t-image.tar.gz ] || docker save fallrush-node:$t | nice gzip -1 >build/node-$t-image.tar.gz; gzip -t build/node-$t-image.tar.gz; done'
    R=(rsync -az --partial --inplace --timeout=60 -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -i $SSH_KEY")
    send() { for _ in 1 2 3 4 5 6; do "${R[@]}" --delete "$1/" "root@$VPS_IP:$2/" && return 0; sleep 2; done; return 1; }
    send "$STAGE/w" /opt/fallrush/web.ro; send "$STAGE/n" /opt/fallrush/build/node-ro; "${R[@]}" "$STAGE/c/docker-compose.ro.yml" "root@$VPS_IP:/opt/fallrush/"
    for x in "w web.ro" "n build/node-ro"; do set -- $x; cmp <(sums "$STAGE/$1") <(rsums "/opt/fallrush/$2") || { note "stage: uploaded files differ from the build ($2)"; exit 1; }; done
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root web.ro build/node-ro docker-compose.ro.yml
      docker build -q -t fallrush-node:rokeeper -f build/node-ro/Dockerfile.keeper build/node-ro >/dev/null; docker build -q -t fallrush-node:roindexer -f build/node-ro/Dockerfile.indexer build/node-ro >/dev/null
      docker run --rm --network none --memory 200m fallrush-node:rokeeper node --experimental-strip-types --no-warnings -e "import(\"/app/tools/indexer/ranks.ts\").then((m) => console.log(\"ranks.ts loads in the keeper image:\", typeof m.Ranks))"
      docker compose -f docker-compose.ro.yml --profile gs2 --profile gs3 config -q; diff docker-compose.prero.yml docker-compose.ro.yml || true; cat web.prero/unity/Build/build.json web.ro/unity/Build/build.json; echo'
    note "stage: pages, game and images ready, checksums equal, nothing live yet"; same stage ;;
  switch)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; docker image inspect fallrush-node:rokeeper fallrush-node:roindexer >/dev/null; test -d web.ro/unity/Build; test -s web.prero/index.html; test -s docker-compose.prero.yml; rm -rf web/unity.new; cp -a web.ro/unity web/unity.new'
    wait_empty switch; note "switch: nobody is playing, starting"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; cp docker-compose.ro.yml docker-compose.yml; grep -q "^RANKS_CHAIN=" .env && sed -i "s/^RANKS_CHAIN=.*/RANKS_CHAIN=1/" .env || { [ -z "$(tail -c1 .env)" ] || echo >>.env; echo "RANKS_CHAIN=1" >>.env; }; chmod 600 .env
      docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-indexer fallrush-keeper-1 fallrush-keeper-2 2>&1 | tail -3'
    nodes_healthy switch
    "${SSH[@]}" 'set -e; cd /opt/fallrush; cp -a web.ro/assets/. web/assets/; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old; cat web.ro/index.html >web/index.html'
    [ "$(curl -s "https://fallrush.fun/?r=$RANDOM" | md5)" = "$(md5 -q web/app/dist/index.html)" ] || { note "switch: the live page is NOT this build"; exit 1; }; note "switch: keepers, indexer, pages and game $(live) are live"; same switch ;;
  chain-off)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; sed -i "s/^RANKS_CHAIN=.*/RANKS_CHAIN=0/" .env'; wait_empty chain-off
    "${SSH[@]}" 'cd /opt/fallrush; docker compose --profile gs2 up -d --no-deps fallrush-keeper-1 fallrush-keeper-2 2>&1 | tail -2'; nodes_healthy chain-off; note "chain-off: the keepers no longer write ranks to Solana"; same chain-off ;;
  rollback)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; for t in easier ranks; do docker image inspect fallrush-node:$t >/dev/null 2>&1 || docker load -i build/node-$t-image.tar.gz; done; rm -rf web/unity.new; cp -a web.prero/unity web/unity.new'
    wait_empty rollback
    "${SSH[@]}" 'set -e; cd /opt/fallrush; cp docker-compose.prero.yml docker-compose.yml; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-indexer fallrush-keeper-1 fallrush-keeper-2 2>&1 | tail -3; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old; cat web.prero/index.html >web/index.html'
    nodes_healthy rollback; note "rollback: done, game $(live)"; same rollback ;;
  *) echo "usage: $0 check|stage|switch|chain-off|rollback"; exit 2 ;;
esac
