#!/usr/bin/env bash
# docs/26: play this branch's game yourself on this Mac: http://localhost:5197 (dev arena 7, never the live arenas):
# new map, the lobby's bot mix, all rounds on-chain. Runs match after match until it is stopped (Ctrl+C / kill).
#   bash scripts/er-play-local.sh
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
OUT="$ROOT/.m1-logs/play-$(date +%H%M%S)"; mkdir -p "$OUT/matchlogs" "$OUT/archive"
ARENA=3uJwGdZSpdXN49uBPVKRgHfDLhZgc8Kv4bBUUiRnCin3; WORLD=5e6BG7aod9wft3R36yR72gWJSKjHgdgpLv1YJbDzBDPf
cleanup() { kill ${KEEPER:-} ${PAGE:-} 2>/dev/null; bash scripts/m1-macserver.sh stop >/dev/null 2>&1; }
trap cleanup EXIT; trap 'exit 0' INT TERM
: > .m1-logs/macserver.log
P2_NET=devnet ARENA=7 ONCHAIN_ALL=1 BOT_MIX=1 LOG_DIR="$OUT/matchlogs" ARCHIVE="$OUT/archive" STATUS_PORT=3197 MM=0 SEALED=0 SEASONS=0 \
  node --experimental-strip-types --no-warnings tools/keeper/daemon.ts > "$OUT/keeper.log" 2>&1 & KEEPER=$!
GAMESERVER_ONCHAIN_ALL=1 bash scripts/m1-macserver.sh start -fallrushBots 12 -fallrushMatchSize 12 -fallrushMatchLogDir "$OUT/matchlogs" \
  -fallrushOnchainFinal -fallrushOnchainFinalNet devnet -fallrushOnchainArena "$ARENA" -fallrushOnchainWorld "$WORLD" -fallrushOnchainAll
node tools/local/dev-arena-local.mjs 5197 > "$OUT/page.log" 2>&1 & PAGE=$!
echo "play: http://localhost:5197   logs: $OUT"
wait "$KEEPER"; echo "keeper exited"
