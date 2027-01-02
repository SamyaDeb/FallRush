#!/usr/bin/env bash
# Player cards on Solana, live (docs/28): ranks, missions and claims. Goes on top of the match endings (ro-, 2027-01-02).
# M3 rules: fallrush-* names only, backups first, neighbours compared before and after, no prune.
#   keepers + indexer → one image fallrush-node:cards (= :rokeeper + tools/{keeper,indexer,cards}); page → index.html, assets, chain/fallrush-claim.js
#   2027-01-02 11:35 UTC: the page now comes from the phone release, built on this one; page and page-undo are retired here.
#   game servers, game build, nginx, maps, landing: untouched.
# Order: stage | nodes | (on the Mac: program-upgrade.ts <file.so> upgrade) | import | cards-on | page
#   bash scripts/cd-vps-deploy.sh check | stage | nodes | import | compare | cards-on | cards-off | page | page-undo | nodes-undo
# cards-off = the server's own count again (it goes on counting), claims as before. page-undo = the page before this release.
# nodes-undo = the keepers and indexer before this release: ONLY before the program upgrade, or after the program is put
#   back (program-upgrade.ts ~/.config/fall-rush/programs/fall_rush-v3-before-cards-2027-01-02.so): the new program does not finish a match without play counts.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
LOG=docs/proof/cards/deploy.log; mkdir -p "$(dirname "$LOG")"
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
busy() { curl -s --max-time 6 "https://fallrush.fun/api/status" | python3 -c "
import json,sys
print(sum(1 for x in json.load(sys.stdin)['servers'] if x.get('humans',0)>0 or x.get('room') or x.get('inMatch') or x.get('phase')!='LobbyOpen' or (x.get('keeper') or {}).get('stage','idle')!='idle'))" 2>/dev/null || echo 9; }
wait_empty() { for _ in $(seq 1 "${WAIT:-50}"); do [ "$(busy)" = 0 ] && return 0; sleep 2; done; note "$1: people are playing, nothing changed; run it again"; exit 3; }
healthy() { for _ in $(seq 1 40); do [ "$("${SSH[@]}" "docker inspect -f '{{.State.Health.Status}}' $1 2>/dev/null || echo none")" = healthy ] && return 0; sleep 3; done; return 1; }
nodes_healthy() { local c; for c in indexer keeper-1 keeper-2; do healthy "fallrush-$c" || { note "$1: fallrush-$c is NOT healthy"; exit 1; }; done; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; nginx -t >/dev/null 2>&1 && echo "host nginx ok"'; }
same() { local now; now=$(others); if [ "$BEFORE" = "$now" ]; then note "$1: the other projects on this server are unchanged"; else note "$1: ANOTHER PROJECT CHANGED STATE"; diff <(echo "$BEFORE") <(echo "$now") || true; exit 1; fi; }
setenv() { "${SSH[@]}" "set -e; cd /opt/fallrush; grep -q '^$1=' .env && sed -i 's/^$1=.*/$1=$2/' .env || { [ -z \"\$(tail -c1 .env)\" ] || echo >>.env; echo '$1=$2' >>.env; }; chmod 600 .env"; }
# the import tool in the server's own image: the live record (read only) + the game authority key
tool() { "${SSH[@]}" "cd /opt/fallrush; docker run --rm --memory 300m --env-file .env -e PAYER=/secrets/game-authority.json -v /opt/fallrush/import:/rec:ro -v /opt/fallrush/secrets/game-authority.json:/secrets/game-authority.json:ro fallrush-node:cards node --experimental-strip-types --no-warnings tools/cards/import.ts /rec $*"; }
# a fresh copy of the record, after the indexer has counted every finished match
record() { for p in "missions?wallet=11111111111111111111111111111111" "rank?wallet=11111111111111111111111111111111"; do curl -s "https://fallrush.fun/api/$p" >/dev/null; done; sleep 4; curl -s "https://fallrush.fun/api/rank?wallet=11111111111111111111111111111111" >/dev/null; sleep 2
  "${SSH[@]}" 'set -e; cd /opt/fallrush; mkdir -p import; cp archive/missions.json archive/ranks.json import/; chmod a+r import/*.json'; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
CMD="${1:-}"; case "$CMD" in stage|nodes|indexer|cards-*|nodes-undo) BEFORE=$(others) ;; esac
case "$CMD" in
  check) others; note "check: servers in use = $(busy)"; "${SSH[@]}" 'docker ps --format "{{.Names}} {{.Image}} {{.Status}}" | grep fallrush; grep ^CARDS_ON /opt/fallrush/.env || echo "CARDS_ON not set"' ;;
  stage)
    mkdir -p "$STAGE/n/tools"; for d in keeper indexer cards; do rsync -a --exclude .keys --exclude '*.test.ts' --exclude '*.bak' --exclude node_modules --exclude cases.json "tools/$d" "$STAGE/n/tools/"; done
    printf 'FROM fallrush-node:rokeeper\nCOPY tools ./tools\n' >"$STAGE/n/Dockerfile"; cp infra/prod/docker-compose.yml "$STAGE/n/docker-compose.cards.yml"
    find "$STAGE" -name .DS_Store -delete; chmod -R a+rX "$STAGE"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; mkdir -p build/node-cards web.cards; [ -d web.precards ] || { mkdir -p web.precards.tmp/chain; cp -a web/index.html web.precards.tmp/; cp -a web/chain/fallrush-claim.js web.precards.tmp/chain/; mv web.precards.tmp web.precards; }
      [ -f docker-compose.precards.yml ] || cp docker-compose.yml docker-compose.precards.yml; [ -d precards-record ] || { mkdir precards-record; cp archive/missions.json archive/ranks.json precards-record/; }
      for t in rokeeper roindexer; do [ -s build/node-$t-image.tar.gz ] || docker save fallrush-node:$t | nice gzip -1 >build/node-$t-image.tar.gz; gzip -t build/node-$t-image.tar.gz; done'
    R=(rsync -az --partial --timeout=60 --delete -e "ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -i $SSH_KEY")
    "${R[@]}" "$STAGE/n/" "root@$VPS_IP:/opt/fallrush/build/node-cards/"
    "${SSH[@]}" 'set -e; cd /opt/fallrush; chown -R root:root build/node-cards; docker build -q -t fallrush-node:cards build/node-cards >/dev/null; cp build/node-cards/docker-compose.cards.yml docker-compose.cards.yml
      docker run --rm --network none --memory 300m fallrush-node:cards node --experimental-strip-types --no-warnings -e "Promise.all([\"indexer/cards\",\"indexer/ranks\",\"indexer/missions\",\"cards/check\"].map((f) => import(\"/app/tools/\" + f + \".ts\"))).then(() => console.log(\"the new files load in the image\"))"
      docker compose -f docker-compose.cards.yml --profile gs2 --profile gs3 config -q; diff docker-compose.precards.yml docker-compose.cards.yml || true'
    note "stage: image ready, nothing live yet"; same stage ;;
  nodes)
    "${SSH[@]}" 'docker image inspect fallrush-node:cards >/dev/null'; wait_empty nodes; setenv CARDS_ON 0
    "${SSH[@]}" 'set -e; cd /opt/fallrush; cp docker-compose.cards.yml docker-compose.yml; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-indexer fallrush-keeper-1 fallrush-keeper-2 2>&1 | tail -3'
    nodes_healthy nodes; note "nodes: keepers and indexer run fallrush-node:cards, CARDS_ON=0"; same nodes ;;
  indexer) # only the indexer, same tag, e.g. for words: no keeper restart
    "${SSH[@]}" 'cd /opt/fallrush; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-indexer 2>&1 | tail -1'
    healthy fallrush-indexer || { note "indexer: NOT healthy"; exit 1; }; note "indexer: $(curl -s https://fallrush.fun/api/features)"; same indexer ;;
  import) record; tool --send 2>&1 | tee -a "$LOG" ;;
  compare) record; tool --compare ;;
  cards-on|cards-off)
    setenv CARDS_ON "$([ "$CMD" = cards-on ] && echo 1 || echo 0)"; "${SSH[@]}" 'cd /opt/fallrush; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-indexer 2>&1 | tail -1'
    healthy fallrush-indexer || { note "$CMD: the indexer is NOT healthy"; exit 1; }; note "$CMD: $(curl -s https://fallrush.fun/api/features)"; same "$CMD" ;;
  page|page-undo) echo "retired: the phone release (2027-01-02 11:35 UTC) carries this page and is live; putting this one back would remove phone play. Build pages from the newest main."; exit 2 ;;
  nodes-undo)
    [ "${PROGRAM_IS_BACK:-}" = 1 ] || { echo "only before the program upgrade, or after the old program is back: PROGRAM_IS_BACK=1 $0 nodes-undo"; exit 2; }
    wait_empty nodes-undo; "${SSH[@]}" 'set -e; cd /opt/fallrush; for t in rokeeper roindexer; do docker image inspect fallrush-node:$t >/dev/null 2>&1 || docker load -i build/node-$t-image.tar.gz; done; cp docker-compose.precards.yml docker-compose.yml; docker compose --profile gs2 --profile gs3 up -d --no-deps fallrush-indexer fallrush-keeper-1 fallrush-keeper-2 2>&1 | tail -3'
    nodes_healthy nodes-undo; note "nodes-undo: done"; same nodes-undo ;;
  *) echo "usage: $0 check|stage|nodes|import|compare|cards-on|cards-off|page|page-undo|nodes-undo"; exit 2 ;;
esac
