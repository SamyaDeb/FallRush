#!/usr/bin/env bash
# The new lobby as the front page, ranks, the poster booth and the new match screens (2027-01-01, docs/23–25).
# M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune.
#   indexer  → image fallrush-node:ranks (= :first + server.ts, ranks.ts, played.ts)
#   gs1–gs3  → image fallrush-gameserver:lobby, each switched only between two matches
#   web      → / = lobby (web/index.html, assets, chain), game files (web/unity), landing (web/site, now at /about), nginx-web.conf
# Keepers and the host's nginx: untouched. Order: count, indexer, gs1–gs3, web.
# Kept for rollback: web.prelobby, nginx-web.conf.prelobby, docker-compose.prelobby.yml, both images as files (the host deletes
# unused images every night), missions.prelobby.json (a copy; rollback never restores it: nobody loses what they claimed).
#   bash scripts/lb-vps-deploy.sh check | build | stage | count | node | indexer | gs1 | gs2 | gs3 | web | page | page-undo | game | landing-front | rollback-web | rollback
#   landing-front = only `/` goes back to the old landing (the lobby stays at /lobby). rollback-web = all web files. rollback = everything.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
SCP=(scp -q -o IdentitiesOnly=yes -i "$SSH_KEY")
LOG=docs/proof/lobby/deploy.log; mkdir -p docs/proof/lobby
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "import json,sys; s=json.load(sys.stdin); print(sum(1 for x in s['servers'] if x.get('humans',0)>0 or x.get('room')))" 2>/dev/null || echo 9; }
# a tab left open keeps a server busy for hours, so what must not be cut is a running match, not a visitor in the waiting room
in_match() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "import json,sys; x=[x for x in json.load(sys.stdin)['servers'] if x['id']=='$1'][0]; print(int(bool(x.get('inMatch') or x.get('room') or x.get('phase') not in ('LobbyOpen','Countdown') or (x.get('keeper') or {}).get('stage')=='onchain_match')))" 2>/dev/null || echo 9; }
wait_gap() { for _ in $(seq 1 400); do [ "$(in_match "$1")" = 0 ] && return 0; sleep 2; done; note "$1: still in a match after 15 min, not changed"; exit 1; }
healthy() { for _ in $(seq 1 40); do [ "$("${SSH[@]}" "docker inspect -f '{{.State.Health.Status}}' $1 2>/dev/null || echo none")" = healthy ] && return 0; sleep 3; done; return 1; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
sums() { (cd "$1" && find . -type f -exec md5 -r {} + | awk '{h=$1; sub(/^[^ ]+ /,""); print h"  "$0}' | LC_ALL=C sort -k2); }
rsums() { "${SSH[@]}" "cd $1 && find . -type f -exec md5sum {} + | LC_ALL=C sort -k2"; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in stage|count|node|indexer|gs1|gs2|gs3|web|page|page-undo|game|landing-front|rollback*) BEFORE=$(others) ;; esac
case "$CMD" in
  check) others; note "check: servers with people = $(busy)" ;;
  build) # the game and server builds come from scripts/p7-builds.sh
    (cd web/app && LOBBY=1 node scripts/assets.mjs >/dev/null && LOBBY=1 npx vite build --logLevel warn)
    (cd web/site && VITE_PLAY_URL= VITE_LIVE_API= VITE_API_BASE=https://waitlist.fallrush.fun VITE_SITE_URL=https://waitlist.fallrush.fun npm run build --silent); rm -f web/site/tsconfig.tsbuildinfo
    grep -q l-start web/app/dist/assets/lobby-*.js; grep -q waitlist.fallrush.fun web/site/dist/site-assets/index-*.js; note "build: web/app (LOBBY=1) $(du -sk web/app/dist | cut -f1) KB, web/site $(du -sk web/site/dist | cut -f1) KB" ;;
  stage)
    mkdir -p "$STAGE/w/unity" "$STAGE/gs" "$STAGE/n"; cp -cR client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null
    cp web/app/dist/index.html "$STAGE/w/"; cp -R web/app/dist/assets web/app/dist/chain web/app/dist/maps "$STAGE/w/"; cp -R web/site/dist "$STAGE/w/site"
    (cd client-unity/Builds/Server && cp -cR FallRushServer.x86_64 UnityPlayer.so libdecor-0.so.0 libdecor-cairo.so FallRushServer_Data "$STAGE/gs/")
    cp tools/indexer/{server,ranks,played,missions,policy,count-ranks}.ts "$STAGE/n/"; printf 'FROM fallrush-node:first\nCOPY *.ts ./tools/indexer/\n' >"$STAGE/n/Dockerfile"; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    "${SCP[@]}" infra/prod/docker-compose.yml "root@$VPS_IP:/opt/fallrush/docker-compose.lobby.yml"; "${SCP[@]}" infra/prod/nginx-web.conf "root@$VPS_IP:/opt/fallrush/nginx-web.conf.lobby"; "${SCP[@]}" infra/prod/gameserver.Dockerfile "root@$VPS_IP:/opt/fallrush/build/Dockerfile.gslobby"
    # the live files are the starting point: only what differs is sent; run again after a break and it goes on
    "${SSH[@]}" 'set -e; cd /opt/fallrush; [ -d web.lobby ] || { mkdir web.lobby; cp -a web/unity web/chain web/maps web/site web.lobby/; }; [ -d build/gs-lobby ] || cp -a build/gs-skins build/gs-lobby; mkdir -p build/node-ranks'
    RS=(rsync -az --delete --partial --inplace --timeout=60 -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -o ServerAliveCountMax=6 -i $SSH_KEY")
    send() { for _ in 1 2 3 4 5 6; do "${RS[@]}" "$1/" "root@$VPS_IP:$2/" && return 0; sleep 2; done; return 1; }
    send "$STAGE/n" /opt/fallrush/build/node-ranks & P0=$!; send "$STAGE/gs" /opt/fallrush/build/gs-lobby & P1=$!; send "$STAGE/w" /opt/fallrush/web.lobby & P2=$!; wait $P0; wait $P1; wait $P2
    for x in "w web.lobby" "gs build/gs-lobby" "n build/node-ranks"; do set -- $x; cmp <(sums "$STAGE/$1") <(rsums "/opt/fallrush/$2") || { note "stage: uploaded files differ from the builds ($2)"; exit 1; }; done; note "stage: $(find "$STAGE" -type f | wc -l | tr -d ' ') files uploaded, checksums equal"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root web.lobby build/gs-lobby build/node-ranks
      [ -f docker-compose.prelobby.yml ] || cp docker-compose.yml docker-compose.prelobby.yml
      [ -f nginx-web.conf.prelobby ] || cp nginx-web.conf nginx-web.conf.prelobby
      [ -d web.prelobby ] || cp -a web web.prelobby
      [ -f missions.prelobby.json ] || cp archive/missions.json missions.prelobby.json
      [ -s build/gs-skins-image.tar.gz ] || docker save fallrush-gameserver:skins | nice gzip -1 >build/gs-skins-image.tar.gz; gzip -t build/gs-skins-image.tar.gz
      [ -s build/node-first-image.tar.gz ] || docker save fallrush-node:first | nice gzip -1 >build/node-first-image.tar.gz; gzip -t build/node-first-image.tar.gz
      docker build -q -t fallrush-node:ranks build/node-ranks >/dev/null
      cd build; docker image inspect fallrush-gameserver:m3 >/dev/null 2>&1 || { mkdir -p empty-ctx; timeout 100 docker build -q -f Dockerfile.gsbase -t fallrush-gameserver:m3 empty-ctx >/dev/null; }
      docker build -q -f Dockerfile.gslobby -t fallrush-gameserver:lobby gs-lobby >/dev/null; cd ..
      docker compose -f docker-compose.lobby.yml --profile gs2 --profile gs3 config -q; diff docker-compose.prelobby.yml docker-compose.lobby.yml || true; diff nginx-web.conf.prelobby nginx-web.conf.lobby || true
      docker run --rm --network none --memory 64m -v /opt/fallrush/nginx-web.conf.lobby:/etc/nginx/conf.d/default.conf:ro nginx:1.27-alpine nginx -t 2>&1 | tail -1
      cat web.prelobby/unity/Build/build.json; echo; cat web.lobby/unity/Build/build.json; echo'
    note "stage: images + web.lobby ready, nothing live yet"; same stage ;;
  node) # only the indexer's files: new image under the same tag, then restart it (rooms in use end: run it when nobody plays)
    [ "$(busy)" = 0 ] || { note "node: people are on the servers, not changed"; exit 1; }
    mkdir -p "$STAGE/n"; cp tools/indexer/{server,ranks,played,missions,policy,count-ranks}.ts "$STAGE/n/"; chmod -R a+rX "$STAGE"; "${SCP[@]}" "$STAGE"/n/*.ts "root@$VPS_IP:/opt/fallrush/build/node-ranks/"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root build/node-ranks; docker image inspect fallrush-node:first >/dev/null 2>&1 || docker load -i build/node-first-image.tar.gz; docker build -q -t fallrush-node:ranks build/node-ranks >/dev/null; docker compose up -d --no-deps fallrush-indexer 2>&1 | tail -1'
    sleep 2; healthy fallrush-indexer && note "node: indexer restarted with new files" || { note "node: NOT healthy"; exit 1; }; same node ;;
  count) # before the first start of the indexer with ranks; 1 CPU, lowest priority, no network
    "${SSH[@]}" 'docker run --rm --name fallrush-count --network none --cpus 1 --cpu-shares 64 --memory 384m -v /opt/fallrush/archive:/archive fallrush-node:ranks node --experimental-strip-types --no-warnings tools/indexer/count-ranks.ts' | tee "$STAGE/c"; note "count: $(tail -1 "$STAGE/c")"; same count ;;
  indexer)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -f docker-compose.prelobby.yml; cp docker-compose.lobby.yml docker-compose.yml; docker compose up -d --no-deps fallrush-indexer 2>&1 | tail -1'
    healthy fallrush-indexer && note "indexer: up on fallrush-node:ranks" || { note "indexer: NOT healthy"; exit 1; }; same indexer ;;
  gs1|gs2|gs3)
    wait_gap "$CMD"; note "$CMD: between matches, switching"
    "${SSH[@]}" "set -e; cd /opt/fallrush; cmp docker-compose.lobby.yml docker-compose.yml; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-$CMD 2>&1 | tail -1"
    healthy "fallrush-$CMD" && note "$CMD: up on fallrush-gameserver:lobby" || { note "$CMD: NOT healthy"; exit 1; }; same "$CMD" ;;
  web) # new scripts beside the old ones, the pages last: open tabs keep working. The config is a single-file mount: write in place
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.lobby/unity/Build; test -d web.prelobby/unity/Build
      cp -a web.lobby/assets/. web/assets/; cp -a web.lobby/chain/. web/chain/; cp -a web.lobby/maps/. web/maps/; cp -a web.lobby/site/. web/site/
      rm -rf web/unity.new; cp -a web.lobby/unity web/unity.new; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old; cat web.lobby/index.html >web/index.html
      cat nginx-web.conf.lobby >nginx-web.conf; if ! docker exec fallrush-web nginx -t -q; then cat nginx-web.conf.prelobby >nginx-web.conf; echo "nginx test failed, config put back"; exit 1; fi; docker exec fallrush-web nginx -s reload'
    note "web: lobby, game, landing and routes live (backup web.prelobby)"; same web ;;
  page) # only web/app's page and scripts and the rank pages for X (/rank), after `build`
    mkdir -p "$STAGE/p"; cp web/app/dist/index.html "$STAGE/p/"; cp -R web/app/dist/assets web/app/dist/rank "$STAGE/p/"; find "$STAGE/p" -name .DS_Store -delete; chmod -R a+rX "$STAGE/p"
    rsync -az --timeout=60 -e "ssh -o IdentitiesOnly=yes -i $SSH_KEY" "$STAGE/p/" "root@$VPS_IP:/opt/fallrush/web.lobby.page/"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root web.lobby.page; cmp -s web.lobby.page/index.html web/index.html || cp web/index.html index.prepage.html; for d in web web.lobby; do cp -a web.lobby.page/assets/. $d/assets/; mkdir -p $d/rank; cp -a web.lobby.page/rank/. $d/rank/; cat web.lobby.page/index.html >$d/index.html; done'
    [ "$(curl -s "https://fallrush.fun/?r=$RANDOM" | md5)" = "$(md5 -q web/app/dist/index.html)" ] && note "page: live page = this build" || { note "page: the live page is NOT this build"; exit 1; }; same page ;;
  page-undo) # the page from before the last `page`; its scripts are still there, they are never deleted
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -s index.prepage.html; for d in web web.lobby; do cat index.prepage.html >$d/index.html; done'; note "page-undo: the page from before the last update is live again"; same page-undo ;;
  game) # only the game files (client-unity/Builds/WebGL)
    mkdir -p "$STAGE/w/unity"; cp -cR client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    rsync -az --delete --partial --inplace --timeout=60 -e "ssh -o IdentitiesOnly=yes -i $SSH_KEY" "$STAGE/w/unity/" "root@$VPS_IP:/opt/fallrush/web.lobby/unity/"
    cmp <(sums "$STAGE/w/unity") <(rsums /opt/fallrush/web.lobby/unity) || { note "game: uploaded files differ from the build"; exit 1; }
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root web.lobby/unity; rm -rf web/unity.new; cp -a web.lobby/unity web/unity.new; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old'
    note "game: live version $(curl -s "https://fallrush.fun/unity/Build/build.json?r=$RANDOM" | python3 -c 'import json,sys; print(json.load(sys.stdin)["v"])')"; same game ;;
  landing-front)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; sed "s#location = / { root /srv/web;#location = / { root /srv/web/site;#" nginx-web.conf.lobby >nginx-web.conf; docker exec fallrush-web nginx -t -q && docker exec fallrush-web nginx -s reload'; note "landing-front: / shows the landing again, the lobby is at /lobby"; same landing-front ;;
  rollback-web|rollback)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -d web.prelobby/unity/Build; cat nginx-web.conf.prelobby >nginx-web.conf; cp -a web.prelobby/site/. web/site/; cp -a web.prelobby/chain/. web/chain/; rm -rf web/unity.new; cp -a web.prelobby/unity web/unity.new; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old; cat web.prelobby/index.html >web/index.html; docker exec fallrush-web nginx -t -q && docker exec fallrush-web nginx -s reload'
    [ "$CMD" = rollback ] && "${SSH[@]}" 'set -e; cd /opt/fallrush; docker image inspect fallrush-gameserver:skins >/dev/null 2>&1 || docker load -i build/gs-skins-image.tar.gz; docker image inspect fallrush-node:first >/dev/null 2>&1 || docker load -i build/node-first-image.tar.gz
      cp docker-compose.prelobby.yml docker-compose.yml; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-indexer fallrush-gs1 fallrush-gs2 fallrush-gs3 2>&1 | tail -4'
    note "$CMD: done"; same "$CMD" ;;
  *) echo "usage: $0 check|build|stage|count|node|indexer|gs1|gs2|gs3|web|page|page-undo|game|landing-front|rollback-web|rollback"; exit 2 ;;
esac
