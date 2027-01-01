#!/usr/bin/env bash
# First match gives Tumble + the game files stay on the player's device (2027-01-01). M3 rules: fallrush-* names only, backups
# first, neighbours compared before and after, no prune.
#   indexer → image fallrush-node:first (= :claim + the new missions.ts)   page → web/index.html + web/assets   game → web/unity
# Game servers, keepers, landing and the nginx config: untouched. Order: indexer, game, page.
# Kept for rollback: docker-compose.prefirst.yml, web.prefirst (page + game), build/node-claim-image.tar.gz (the host deletes unused
# images every night), missions.prefirst.json (a copy; rollback never restores it: nobody loses what they claimed).
#   bash scripts/fm-vps-deploy.sh check | stage | indexer | web | rollback
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
SCP=(scp -q -o IdentitiesOnly=yes -i "$SSH_KEY")
LOG=docs/proof/first-match/deploy.log; mkdir -p docs/proof/first-match
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "import json,sys; s=json.load(sys.stdin); print(sum(1 for x in s['servers'] if x.get('humans',0)>0 or x.get('room')))" 2>/dev/null || echo 9; }
healthy() { for _ in $(seq 1 40); do [ "$("${SSH[@]}" "docker inspect -f '{{.State.Health.Status}}' $1 2>/dev/null || echo none")" = healthy ] && return 0; sleep 3; done; return 1; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in stage|indexer|web|rollback) BEFORE=$(others) ;; esac
case "$CMD" in
  check) others; note "check: servers with people = $(busy)" ;;
  stage)
    mkdir -p "$STAGE/w/unity" "$STAGE/n"; cp -R client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"
    python3 tools/p5/build-json.py "$STAGE/w" >/dev/null
    cp web/app/dist/index.html "$STAGE/w/"; cp -R web/app/dist/assets "$STAGE/w/"; chmod -R a+rX "$STAGE/w"
    cp tools/indexer/missions.ts "$STAGE/n/"; printf 'FROM fallrush-node:claim\nCOPY missions.ts ./tools/indexer/missions.ts\n' >"$STAGE/n/Dockerfile"
    "${SCP[@]}" infra/prod/docker-compose.yml "root@$VPS_IP:/opt/fallrush/docker-compose.first.yml"
    # the live files are the starting point: only what differs is sent; run again after a break and it goes on
    "${SSH[@]}" 'cd /opt/fallrush; [ -d web.first ] || { mkdir web.first; cp -a web/unity web.first/unity; }'
    RS=(rsync -az --delete --partial --inplace --timeout=60 -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -o ServerAliveCountMax=6 -i $SSH_KEY")
    send() { for _ in 1 2 3 4 5 6; do "${RS[@]}" "$1/" "root@$VPS_IP:$2/" && return 0; sleep 2; done; return 1; }
    send "$STAGE/n" /opt/fallrush/build/node-first & P1=$!; send "$STAGE/w" /opt/fallrush/web.first & P2=$!; wait $P1; wait $P2
    (cd "$STAGE/w" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2) >"$STAGE/l"
    "${SSH[@]}" "cd /opt/fallrush/web.first && find . -type f -exec md5sum {} + | LC_ALL=C sort -k2" >"$STAGE/r"
    cmp "$STAGE/l" "$STAGE/r" || { note "stage: uploaded files differ from the builds"; exit 1; }
    note "stage: $(wc -l <"$STAGE/l" | tr -d ' ') web files uploaded, checksums equal"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root web.first build/node-first
      [ -f docker-compose.prefirst.yml ] || cp docker-compose.yml docker-compose.prefirst.yml
      [ -d web.prefirst ] || { mkdir web.prefirst; cp -a web/unity web/assets web/index.html web.prefirst/; }
      [ -f missions.prefirst.json ] || cp archive/missions.json missions.prefirst.json
      [ -s build/node-claim-image.tar.gz ] || docker save fallrush-node:claim | nice gzip -1 >build/node-claim-image.tar.gz; gzip -t build/node-claim-image.tar.gz
      docker build -q -t fallrush-node:first build/node-first >/dev/null
      docker compose -f docker-compose.first.yml --profile gs2 --profile gs3 config -q; diff docker-compose.prefirst.yml docker-compose.first.yml || true
      cat web.prefirst/unity/Build/build.json; echo; cat web.first/unity/Build/build.json; echo'
    note "stage: image + web.first ready, nothing live yet"; same stage ;;
  indexer)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -f docker-compose.prefirst.yml; cp docker-compose.first.yml docker-compose.yml; docker compose up -d --no-deps fallrush-indexer 2>&1 | tail -1'
    healthy fallrush-indexer && note "indexer: up on fallrush-node:first" || { note "indexer: NOT healthy"; exit 1; }; same indexer ;;
  web) # new scripts beside the old ones, the page itself last: open tabs keep working
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.first/unity/Build; test -d web.prefirst/unity/Build; rm -rf web/unity; cp -a web.first/unity web/unity; cp -a web.first/assets/. web/assets/; cat web.first/index.html >web/index.html; docker exec fallrush-web nginx -t -q && docker exec fallrush-web nginx -s reload'
    note "web: game and page swapped (backup web.prefirst)"; same web ;;
  rollback)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.prefirst/unity/Build; docker image inspect fallrush-node:claim >/dev/null 2>&1 || docker load -i build/node-claim-image.tar.gz
      cat web.prefirst/index.html >web/index.html; rm -rf web/unity; cp -a web.prefirst/unity web/unity; docker exec fallrush-web nginx -s reload
      cp docker-compose.prefirst.yml docker-compose.yml; docker compose up -d --no-deps fallrush-indexer 2>&1 | tail -1'
    note "rollback: image :claim, web.prefirst"; same rollback ;;
  *) echo "usage: $0 check|stage|indexer|web|rollback"; exit 2 ;;
esac
