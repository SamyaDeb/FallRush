#!/usr/bin/env bash
# Lag in matches (2027-01-02): MagicBlock's scheduler stopped running our timed tasks, our crank alone gave ~25 ticks/s in
# Capsule Run, and the game's clock ran up to 100 ticks ahead, so the arena refused the player's inputs.
#   keepers → fallrush-node:lagfix (= :cards + tools/keeper/{crank,daemon}.ts: up to CRANK_BOOST=100 tx/s while behind)
#   game    → web/unity (OnChainClock follows a slow arena; the ping display leaves out loading freezes)
# M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune, only when nobody plays.
#   page, indexer, game servers, program, nginx, maps, .env: untouched.
#   bash scripts/lf-vps-deploy.sh check | node-stage | node-switch | node-undo | game-stage | game-switch | game-undo
# Weaker switch for the keepers only: CRANK_BOOST=50 in /opt/fallrush/.env = the old fixed rate (then recreate the keepers).
# Goes on top of cd- (cards) and mb- (phone play). Never run older rollbacks over it.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
R=(rsync -az --partial --timeout=60 --delete -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -i $SSH_KEY")
LOG=docs/proof/lag-fix/deploy.log; mkdir -p "$(dirname "$LOG")"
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
keepers_up() { "${SSH[@]}" 'cd /opt/fallrush; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-keeper-1 fallrush-keeper-2 2>&1 | tail -2'
  for k in 1 2; do healthy "fallrush-keeper-$k" || { note "$1: keeper-$k is NOT healthy"; exit 1; }; done; note "$1: $("${SSH[@]}" 'docker ps --format "{{.Names}} {{.Image}} {{.Status}}" | grep fallrush-keeper' | tr '\n' ';')"; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in node-*|game-*) BEFORE=$(others) ;; esac
case "$CMD" in
  check) others; note "check: servers in use = $(busy), game $(live)" ;;
  node-stage)
    mkdir -p "$STAGE/n"; cp tools/keeper/crank.ts tools/keeper/daemon.ts "$STAGE/n/"; cp infra/prod/docker-compose.yml "$STAGE/n/docker-compose.lagfix.yml"
    printf 'FROM fallrush-node:cards\nCOPY crank.ts daemon.ts ./tools/keeper/\n' >"$STAGE/n/Dockerfile"; chmod -R a+rX "$STAGE"
    # the live keepers must run exactly the files this change was written on
    WANT=$(git show 4611001:tools/keeper/crank.ts | md5 -q; git show 4611001:tools/keeper/daemon.ts | md5 -q)
    HAVE=$("${SSH[@]}" 'docker exec fallrush-keeper-1 sh -c "cd /app/tools/keeper && md5sum crank.ts daemon.ts" | cut -d" " -f1')
    [ "$WANT" = "$HAVE" ] || { note "node-stage: the live keeper is not the one this fix was made for"; exit 1; }
    "${SSH[@]}" 'set -e; cd /opt/fallrush; mkdir -p build/node-lagfix; [ -f docker-compose.prelagfix.yml ] || cp docker-compose.yml docker-compose.prelagfix.yml
      docker image inspect fallrush-node:prelagfix >/dev/null 2>&1 || docker tag fallrush-node:cards fallrush-node:prelagfix # the running image lost its tag and is gone; :cards has the same keeper files (checked 2027-01-02)
      [ -s build/node-prelagfix-image.tar.gz ] || { docker save fallrush-node:prelagfix | nice gzip -1 >build/node-prelagfix.tmp; mv build/node-prelagfix.tmp build/node-prelagfix-image.tar.gz; }; gzip -t build/node-prelagfix-image.tar.gz'
    "${R[@]}" "$STAGE/n/" "root@$VPS_IP:/opt/fallrush/build/node-lagfix/"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root build/node-lagfix; docker build -q -t fallrush-node:lagfix build/node-lagfix >/dev/null
      for f in keeper/policy.ts keeper/lib.ts; do [ "$(docker run --rm --network none fallrush-node:lagfix md5sum tools/$f)" = "$(docker exec fallrush-keeper-1 md5sum tools/$f)" ] || { echo "$f differs from the live keeper"; exit 1; }; done
      docker run --rm --network none --memory 300m -e P2_NET=devnet -e GAME_AUTHORITY_KEYPAIR=/tmp/k.json fallrush-node:lagfix sh -c "node -e \"const {Keypair}=require(\\\"@solana/web3.js\\\");require(\\\"fs\\\").writeFileSync(\\\"/tmp/k.json\\\",JSON.stringify([...Keypair.generate().secretKey]))\" && node --experimental-strip-types --no-warnings -e \"import(\\\"/app/tools/keeper/crank.ts\\\").then((m) => console.log(\\\"crank loads:\\\", Object.keys(m).join(\\\" \\\")))\""
      cp build/node-lagfix/docker-compose.lagfix.yml docker-compose.lagfix.yml; docker compose -f docker-compose.lagfix.yml --profile gs2 --profile gs3 config -q; diff docker-compose.prelagfix.yml docker-compose.lagfix.yml || true'
    note "node-stage: image ready, nothing live yet"; same node-stage ;;
  node-switch)
    "${SSH[@]}" 'docker image inspect fallrush-node:lagfix >/dev/null; cd /opt/fallrush; cmp docker-compose.yml docker-compose.prelagfix.yml || cmp docker-compose.yml docker-compose.lagfix.yml' || { note "node-switch: the live compose file changed since the backup"; exit 1; }
    wait_empty node-switch; "${SSH[@]}" 'cd /opt/fallrush; cp docker-compose.lagfix.yml docker-compose.yml'; keepers_up node-switch; same node-switch ;;
  node-undo)
    wait_empty node-undo; "${SSH[@]}" 'set -e; cd /opt/fallrush; docker image inspect fallrush-node:prelagfix >/dev/null 2>&1 || docker load -i build/node-prelagfix-image.tar.gz; sed "s/^  image: fallrush-node:lagfix.*/  image: fallrush-node:prelagfix/" docker-compose.lagfix.yml >docker-compose.yml'; keepers_up node-undo; same node-undo ;;
  game-stage)
    [ client-unity/Builds/WebGL/Build/WebGL.wasm.unityweb -nt client-unity/Assets/_Game/Scripts/OnChain/Session/OnChainClock.cs ] || { note "game-stage: the game build is older than the clock fix"; exit 1; }
    [ "$(live)" = "${FROM:-7256b8c3904a}" ] || { note "game-stage: the live game is $(live), not the one this build comes from"; exit 1; }
    mkdir -p "$STAGE/w/unity"; cp -cR client-unity/Builds/WebGL/Build client-unity/Builds/WebGL/StreamingAssets "$STAGE/w/unity/"; python3 tools/p5/build-json.py "$STAGE/w" >/dev/null; find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; [ -d web.lagfix ] || { mkdir web.lagfix; cp -a web/unity web.lagfix/; }; [ -d web.prelagfix ] || { mkdir web.prelagfix.tmp; cp -a web/unity web.prelagfix.tmp/; mv web.prelagfix.tmp web.prelagfix; }'
    for _ in 1 2 3 4; do "${R[@]}" --inplace "$STAGE/w/" "root@$VPS_IP:/opt/fallrush/web.lagfix/" && break; sleep 2; done
    cmp <(sums "$STAGE/w") <(rsums /opt/fallrush/web.lagfix) || { note "game-stage: uploaded files differ from the build"; exit 1; }
    "${SSH[@]}" 'chown -R root:root /opt/fallrush/web.lagfix'; cat "$STAGE/w/unity/Build/build.json"; note "game-stage: uploaded, checksums equal, nothing live yet"; same game-stage ;;
  game-switch|game-undo)
    D=web.lagfix; [ "$CMD" = game-switch ] || D=web.prelagfix
    "${SSH[@]}" "set -e; cd /opt/fallrush; test -s $D/unity/Build/build.json; rm -rf web/unity.new; cp -a $D/unity web/unity.new"
    wait_empty "$CMD"; "${SSH[@]}" 'set -e; cd /opt/fallrush; mv web/unity web/unity.old; mv web/unity.new web/unity; rm -rf web/unity.old'
    note "$CMD: game $(live) is live"; same "$CMD" ;;
  *) echo "usage: $0 check|node-stage|node-switch|node-undo|game-stage|game-switch|game-undo"; exit 2 ;;
esac
