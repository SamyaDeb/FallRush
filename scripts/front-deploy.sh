#!/usr/bin/env bash
# fallrush.fun front Worker (web/front-worker): pass-through to the VPS game host. The origin holds the VPS address and
# the shared secret guards the client-IP header; both live outside git:
#   ~/.config/fall-rush/vps.env   VPS_IP=…, SSH_KEY=…
#   ~/.config/fall-rush/front.env FRONT_KEY=…   (same value as the map in the VPS host block fallrush-p5.conf)
#   bash scripts/front-deploy.sh
#
# RETIRED 2026-12-01: every request through this Worker counts against the Workers Free plan (100k/day), and the
# site went down with Cloudflare error 1027. fallrush.fun now points (proxied A record) straight at the VPS; nginx
# answers for it and reads CF-Connecting-IP (infra/prod/fallrush-p5.conf). Deploying this Worker would re-attach the
# routes and bring the limit back, so the script refuses unless FALLRUSH_FRONT_WORKER=1 is set on purpose.
set -euo pipefail
if [ "${FALLRUSH_FRONT_WORKER:-}" != 1 ]; then
  echo "front-deploy.sh is retired (Workers Free 100k/day limit → error 1027). fallrush.fun is served by the VPS directly." >&2
  echo "Set FALLRUSH_FRONT_WORKER=1 only if you really want the Worker routes back (e.g. on a Workers Paid plan)." >&2
  exit 1
fi
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT/web/front-worker"
source ~/.config/fall-rush/vps.env; source ~/.config/fall-rush/front.env
ORIGIN="https://play.${VPS_IP//./-}.sslip.io"
W=(npx --prefix ../site wrangler)
"${W[@]}" deploy --var "ORIGIN:$ORIGIN"
printf '%s' "$FRONT_KEY" | "${W[@]}" secret put FRONT_KEY
echo "deployed: https://fallrush.fun → $ORIGIN"
