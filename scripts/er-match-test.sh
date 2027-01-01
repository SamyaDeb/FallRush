#!/usr/bin/env bash
# docs/26: full matches on dev arena 7 (never the live arenas 2 / 3) with the new map and the lobby's bot mix: the Mac
# dev server + the production keeper (BOT_MIX=1) + one real browser player (a new one = Rookie) on this branch's game
# build, or only bots (HUMAN=0). Afterwards a replay check of every match.
#   bash scripts/heavy-lock.sh er-match -- bash scripts/er-match-test.sh [matches]        env: HUMAN=1|0
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
N=${1:-1}; HUMAN=${HUMAN:-1}
RUN="er-h$HUMAN-$(date +%H%M%S)"; OUT="$ROOT/.m1-logs/$RUN"; LOGDIR="$OUT/matchlogs"; ARCH="$OUT/archive"; mkdir -p "$LOGDIR" "$ARCH"
ARENA=3uJwGdZSpdXN49uBPVKRgHfDLhZgc8Kv4bBUUiRnCin3; WORLD=5e6BG7aod9wft3R36yR72gWJSKjHgdgpLv1YJbDzBDPf
bash scripts/m1-macserver.sh stop >/dev/null 2>&1; sleep 1; : > .m1-logs/macserver.log
cleanup() { kill ${KEEPER:-} ${PAGE:-} ${PLAYER:-} 2>/dev/null; bash scripts/m1-macserver.sh stop >/dev/null 2>&1; }
trap cleanup EXIT
P2_NET=devnet ARENA=7 ONCHAIN_ALL=1 BOT_MIX=1 LOG_DIR="$LOGDIR" ARCHIVE="$ARCH" STATUS_PORT=3197 MM=0 SEALED=0 SEASONS=0 \
  node --experimental-strip-types --no-warnings tools/keeper/daemon.ts > "$OUT/keeper.log" 2>&1 & KEEPER=$!
sleep 5
SOAK=(); [ "$HUMAN" = 0 ] && SOAK=(-fallrushMatches "$N")
GAMESERVER_ONCHAIN_ALL=1 bash scripts/m1-macserver.sh start -fallrushBots 12 -fallrushMatchSize 12 ${SOAK[@]+"${SOAK[@]}"} -fallrushMatchLogDir "$LOGDIR" \
  -fallrushOnchainFinal -fallrushOnchainFinalNet devnet -fallrushOnchainArena "$ARENA" -fallrushOnchainWorld "$WORLD" -fallrushOnchainAll
if [ "$HUMAN" = 1 ]; then
  node tools/local/dev-arena-local.mjs 5197 > "$OUT/page.log" 2>&1 & PAGE=$!; sleep 1
  URL=http://127.0.0.1:5197 node tools/local/browser-player.mjs "$OUT/shots" > "$OUT/player.log" 2>&1 & PLAYER=$!
fi
done_n() { python3 -c "import json,glob;print(sum(1 for f in glob.glob('$ARCH/*/summary.json') if json.load(open(f)).get('doneAt')))" 2>/dev/null || echo 0; }
for _ in $(seq 1 $(( N * 800 ))); do [ "$(done_n)" -ge "$N" ] && break; kill -0 $KEEPER 2>/dev/null || { echo "keeper exited"; break; }; sleep 1; done
echo "matches done: $(done_n) / $N"; cleanup
for d in "$ARCH"/*/; do node tools/p7/replay-check.mjs "$d/world2.bin" --sealed --summary "$d/summary.json" > "$d/replay.txt" 2>&1; echo "$(basename "$d"): $(tail -1 "$d/replay.txt")"; done
echo "run: $OUT"
