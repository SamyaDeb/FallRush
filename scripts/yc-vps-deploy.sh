#!/usr/bin/env bash
# You Claim release (docs/22), M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune.
#   indexer  → image fallrush-node:claim (missions API)            keepers stay on fallrush-node:fc, untouched
#   gs1–gs3  → image fallrush-gameserver:claim (Tumble for others)  web/unity → the new WebGL build; site, me, … stay
# Kept for rollback: docker-compose.preclaim.yml, web.preclaim, the :fc images. archive/missions.json is never deleted.
#   bash scripts/yc-vps-deploy.sh check | stage | stage-web | indexer | gs1 | gs2 | gs3 | web | rollback
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
SCP=(scp -q -o IdentitiesOnly=yes -i "$SSH_KEY")
LOG=docs/proof/claim/deploy.log; mkdir -p docs/proof/claim
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "import json,sys; s=json.load(sys.stdin); print(sum(1 for x in s['servers'] if x.get('humans',0)>0 or x.get('room')))" 2>/dev/null || echo 9; }
# A tab left open rolls from match to match for hours, so "nobody online" may never come. What must not be cut is a running
# match: a game server is swapped only while it is in the lobby (no match) and its keeper has no on-chain match open.
in_match() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "import json,sys; x=[x for x in json.load(sys.stdin)['servers'] if x['id']=='$1'][0]; print(int(bool(x.get('inMatch') or x.get('room') or x.get('phase') not in ('LobbyOpen','Countdown') or (x.get('keeper') or {}).get('stage')=='onchain_match')))" 2>/dev/null || echo 9; }
wait_gap() { for _ in $(seq 1 400); do [ "$(in_match "$1")" = 0 ] && return 0; sleep 2; done; note "$1: still in a match after 15 min, not changed"; exit 1; }
healthy() { for _ in $(seq 1 40); do [ "$("${SSH[@]}" "docker inspect -f '{{.State.Health.Status}}' $1 2>/dev/null || echo none")" = healthy ] && return 0; sleep 3; done; return 1; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in stage|stage-web|indexer|gs1|gs2|gs3|web|rollback) BEFORE=$(others) ;; esac
case "$CMD" in
  check) others; note "check: servers with people = $(busy)" ;;
  stage)
    mkdir -p "$STAGE/node/tools" "$STAGE/node/programs/target" "$STAGE/unity" "$STAGE/gs"
    for d in keeper chain-worker indexer; do rsync -a --exclude .keys --exclude '*.json.bak' --exclude node_modules "tools/$d" "$STAGE/node/tools/"; done
    cp -R programs/target/idl "$STAGE/node/programs/target/"; cp infra/prod/node-package.json "$STAGE/node/package.json"; cp infra/prod/node.Dockerfile "$STAGE/node/Dockerfile"
    COPYFILE_DISABLE=1 tar -C "$STAGE/node" -czf "$STAGE/node-claim.tgz" .
    COPYFILE_DISABLE=1 tar -C client-unity/Builds/Server -czf "$STAGE/gs-claim.tgz" FallRushServer.x86_64 UnityPlayer.so libdecor-0.so.0 libdecor-cairo.so FallRushServer_Data
    cp infra/prod/gameserver.Dockerfile "$STAGE/Dockerfile.gsclaim"
    cp -R client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/unity/"
    mkdir "$STAGE/w"; mv "$STAGE/unity" "$STAGE/w/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null; chmod -R a+rX "$STAGE/w"
    COPYFILE_DISABLE=1 tar -C "$STAGE/w" -czf "$STAGE/web-claim.tgz" unity
    cp infra/prod/docker-compose.yml "$STAGE/docker-compose.claim.yml"
    "${SCP[@]}" "$STAGE/node-claim.tgz" "$STAGE/gs-claim.tgz" "$STAGE/Dockerfile.gsclaim" "root@$VPS_IP:/opt/fallrush/build/"
    "${SCP[@]}" "$STAGE/web-claim.tgz" "$STAGE/docker-compose.claim.yml" "root@$VPS_IP:/opt/fallrush/"
    "${SSH[@]}" 'set -e; cd /opt/fallrush
      [ -f docker-compose.preclaim.yml ] || cp docker-compose.yml docker-compose.preclaim.yml
      [ -d web.preclaim ] || { mkdir web.preclaim; cp -R web/unity web.preclaim/unity; }
      rm -rf web.claim; mkdir web.claim; tar -C web.claim -xzf web-claim.tgz
      cd build; rm -rf node-claim gs-claim; mkdir node-claim gs-claim; tar -C node-claim -xzf node-claim.tgz; tar -C gs-claim -xzf gs-claim.tgz
      docker build -q -t fallrush-node:claim node-claim >/dev/null; docker build -q -f Dockerfile.gsclaim -t fallrush-gameserver:claim gs-claim >/dev/null
      cd ..; docker compose -f docker-compose.claim.yml --profile gs2 --profile gs3 config -q; docker images --format "{{.Repository}}:{{.Tag}} {{.Size}}" | grep claim; cat web.claim/unity/Build/build.json'
    note "stage: images + web.claim ready, nothing live yet"; same stage ;;
  stage-web) # a client-only fix: upload web.claim, leave the images alone
    mkdir -p "$STAGE/w/unity"; cp -R client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"
    python3 tools/p5/build-json.py "$STAGE/w" >/dev/null; chmod -R a+rX "$STAGE/w"; COPYFILE_DISABLE=1 tar -C "$STAGE/w" -czf "$STAGE/web-claim.tgz" unity
    "${SCP[@]}" "$STAGE/web-claim.tgz" "root@$VPS_IP:/opt/fallrush/"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.preclaim/unity/Build; rm -rf web.claim; mkdir web.claim; tar -C web.claim -xzf web-claim.tgz; cat web.claim/unity/Build/build.json; echo'
    note "stage-web: web.claim ready, not live yet"; same stage-web ;;
  indexer)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; cp docker-compose.claim.yml docker-compose.yml; docker compose up -d --no-deps fallrush-indexer 2>&1 | tail -2'
    healthy fallrush-indexer && note "indexer: up on fallrush-node:claim" || { note "indexer: NOT healthy"; exit 1; }; same indexer ;;
  gs1|gs2|gs3)
    wait_gap "$CMD"; note "$CMD: between matches, switching"
    "${SSH[@]}" "set -e; cd /opt/fallrush; cmp -s docker-compose.claim.yml docker-compose.yml; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-$CMD 2>&1 | tail -1"
    healthy "fallrush-$CMD" && note "$CMD: up on fallrush-gameserver:claim" || { note "$CMD: NOT healthy"; exit 1; }; same "$CMD" ;;
  web)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.claim/unity/Build; test -d web.preclaim/unity/Build; rm -rf web/unity; cp -R web.claim/unity web/unity; chmod -R a+rX web/unity; docker exec fallrush-web nginx -t -q && docker exec fallrush-web nginx -s reload'
    note "web: web/unity swapped (backup web.preclaim)"; same web ;;
  rollback)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.preclaim/unity/Build; rm -rf web/unity; cp -R web.preclaim/unity web/unity; cp docker-compose.preclaim.yml docker-compose.yml
      docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-indexer fallrush-gs1 fallrush-gs2 fallrush-gs3 2>&1 | tail -4; docker exec fallrush-web nginx -s reload'
    note "rollback: images :fc, web.preclaim"; same rollback ;;
  *) echo "usage: $0 check|stage|stage-web|indexer|gs1|gs2|gs3|web|rollback"; exit 2 ;;
esac
