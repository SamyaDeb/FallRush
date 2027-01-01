#!/usr/bin/env bash
# Tumble's seven skins (docs/21), M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune.
#   gs1–gs3 → image fallrush-gameserver:skins (others see the skin)   web/unity → the new WebGL build
# Game servers first, then web: an old server shows a plain Rushling for the new skin items. Indexer, keepers, site: untouched.
# The host deletes unused images every night (/etc/cron.d/docker-image-prune, not ours): the base image is rebuilt when missing, and
# the previous game server image is kept as build/gs-claim-image.tar.gz, which rollback loads when the image is gone.
# Kept for rollback: docker-compose.preskins.yml, web.preskins, image fallrush-gameserver:claim = the You Claim release of 2026-12-31.
#   bash scripts/sk-vps-deploy.sh check | stage | gs1 | gs2 | gs3 | web | rollback
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
SCP=(scp -q -o IdentitiesOnly=yes -i "$SSH_KEY")
LOG=docs/proof/skins/deploy.log; mkdir -p docs/proof/skins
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
CMD="${1:-}"; case "$CMD" in stage|gs1|gs2|gs3|web|rollback) BEFORE=$(others) ;; esac
case "$CMD" in
  check) others; note "check: servers with people = $(busy)" ;;
  stage)
    # rsync: starts from the live files, sends only what differs, resumes when run again, checked by checksum below
    mkdir -p "$STAGE/w/unity" "$STAGE/gs"; cp -R client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"
    python3 tools/p5/build-json.py "$STAGE/w" >/dev/null
    (cd client-unity/Builds/Server && cp -cR FallRushServer.x86_64 UnityPlayer.so libdecor-0.so.0 libdecor-cairo.so FallRushServer_Data "$STAGE/gs/"); chmod -R a+rX "$STAGE/w" "$STAGE/gs"
    "${SCP[@]}" infra/prod/gameserver.Dockerfile "root@$VPS_IP:/opt/fallrush/build/Dockerfile.gsskins"
    "${SCP[@]}" infra/prod/docker-compose.yml "root@$VPS_IP:/opt/fallrush/docker-compose.skins.yml"
    "${SSH[@]}" 'cd /opt/fallrush; [ -d build/gs-skins ] || cp -a build/gs-claim build/gs-skins; [ -d web.skins ] || { mkdir web.skins; cp -a web/unity web.skins/unity; }'
    RS=(rsync -az --delete --partial --timeout=20 -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=5 -o ServerAliveCountMax=3 -i $SSH_KEY")
    send() { for _ in 1 2 3; do "${RS[@]}" "$1/" "root@$VPS_IP:$2/" && return 0; sleep 2; done; return 1; }
    send "$STAGE/gs" /opt/fallrush/build/gs-skins & P1=$!; send "$STAGE/w/unity" /opt/fallrush/web.skins/unity & P2=$!; wait $P1; wait $P2
    sums() { echo "(cd $1 && find . -type f -exec md5sum {} + | sort -k2)"; }
    (cd "$STAGE/gs" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2) >"$STAGE/l1"; (cd "$STAGE/w/unity" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2) >"$STAGE/l2"
    "${SSH[@]}" "export LC_ALL=C; $(sums /opt/fallrush/build/gs-skins)" >"$STAGE/r1"; "${SSH[@]}" "export LC_ALL=C; $(sums /opt/fallrush/web.skins/unity)" >"$STAGE/r2"
    cmp "$STAGE/l1" "$STAGE/r1" && cmp "$STAGE/l2" "$STAGE/r2" || { note "stage: uploaded files differ from the builds"; exit 1; }
    note "stage: $(cat "$STAGE/l1" "$STAGE/l2" | wc -l | tr -d ' ') files uploaded, checksums equal"
    "${SSH[@]}" 'set -e; cd /opt/fallrush
      [ -f docker-compose.preskins.yml ] || cp docker-compose.yml docker-compose.preskins.yml
      [ -d web.preskins ] || { mkdir web.preskins; cp -R web/unity web.preskins/unity; }
      chown -R root:root web.skins build/gs-skins; cd build
      docker image inspect fallrush-gameserver:m3 >/dev/null 2>&1 || { mkdir -p empty-ctx; timeout 100 docker build -q -f Dockerfile.gsbase -t fallrush-gameserver:m3 empty-ctx >/dev/null; }
      [ -s gs-claim-image.tar.gz ] || docker save fallrush-gameserver:claim | nice gzip -1 >gs-claim-image.tar.gz; gzip -t gs-claim-image.tar.gz
      docker build -q -f Dockerfile.gsskins -t fallrush-gameserver:skins gs-skins >/dev/null
      cd ..; docker compose -f docker-compose.skins.yml --profile gs2 --profile gs3 config -q; diff docker-compose.preskins.yml docker-compose.skins.yml || true
      docker images --format "{{.Repository}}:{{.Tag}} {{.Size}}" | grep gameserver; cat web.preskins/unity/Build/build.json; echo; cat web.skins/unity/Build/build.json; echo'
    note "stage: image + web.skins ready, nothing live yet"; same stage ;;
  gs1|gs2|gs3)
    wait_gap "$CMD"; note "$CMD: between matches, switching"
    "${SSH[@]}" "set -e; cd /opt/fallrush; test -f docker-compose.preskins.yml; cp docker-compose.skins.yml docker-compose.yml; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-$CMD 2>&1 | tail -1"
    healthy "fallrush-$CMD" && note "$CMD: up on fallrush-gameserver:skins" || { note "$CMD: NOT healthy"; exit 1; }; same "$CMD" ;;
  web)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.skins/unity/Build; test -d web.preskins/unity/Build; rm -rf web/unity; cp -R web.skins/unity web/unity; chmod -R a+rX web/unity; docker exec fallrush-web nginx -t -q && docker exec fallrush-web nginx -s reload'
    note "web: web/unity swapped (backup web.preskins)"; same web ;;
  rollback) # web first here: the old web never sends a skin item
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.preskins/unity/Build; docker image inspect fallrush-gameserver:claim >/dev/null 2>&1 || docker load -i build/gs-claim-image.tar.gz
      rm -rf web/unity; cp -R web.preskins/unity web/unity; docker exec fallrush-web nginx -s reload; cp docker-compose.preskins.yml docker-compose.yml
      docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-gs1 fallrush-gs2 fallrush-gs3 2>&1 | tail -3'
    note "rollback: image :claim, web.preskins"; same rollback ;;
  *) echo "usage: $0 check|stage|gs1|gs2|gs3|web|rollback"; exit 2 ;;
esac
