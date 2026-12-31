#!/usr/bin/env bash
# Guide deploy (2026-12-31): the landing only (web/site → /opt/fallrush/web/site) plus /guide in the web container's
# nginx route. Game app, Unity build, game servers, keepers, indexer and the host nginx stay as they are.
#   bash scripts/gd-vps-site.sh build | check | deploy | rollback
# Backups on the VPS: web.site-preguide/ and nginx-web.conf.bak-preguide (written once, by the first deploy).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
source ~/.config/fall-rush/vps.env
DASH="${VPS_IP//./-}"
SSH=(ssh -o IdentitiesOnly=yes -o ConnectTimeout=10 -i "$SSH_KEY" "root@$VPS_IP")
SCP=(scp -q -o IdentitiesOnly=yes -i "$SSH_KEY")
LOG=docs/proof/guide/deploy.log; mkdir -p docs/proof/guide
note() { echo "$(date -u +%FT%TZ) $*" | sed "s/$VPS_IP/<VPS_IP>/g; s/$DASH/<VPS_IP-dashed>/g" | tee -a "$LOG"; }
others() { "${SSH[@]}" 'docker ps -a --format "{{.Names}} {{.State}}" | grep -v -i fallrush | sort; for u in nginx bluffex bluffex-web cfarena-api cfarena-arena cfarena-bots cfarena-web; do echo "$u $(systemctl is-active $u)"; done; md5sum /etc/nginx/sites-enabled/*'; }
case "${1:-}" in
  build)
    # same public settings as scripts/p5-deploy.sh
    (cd web/site && VITE_PLAY_URL= VITE_LIVE_API= VITE_API_BASE=https://waitlist.fallrush.fun VITE_SITE_URL=https://waitlist.fallrush.fun \
      npm run build --silent)
    rm -f web/site/tsconfig.tsbuildinfo ;;
  check)
    others ;;
  deploy)
    grep -q waitlist.fallrush.fun web/site/dist/site-assets/index-*.js || { echo "run: $0 build"; exit 1; }
    ls web/site/dist/site-assets/Guide-*.js >/dev/null
    T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
    COPYFILE_DISABLE=1 tar -C web/site/dist -czf "$T/site.tgz" .
    before=$(others)
    "${SCP[@]}" "$T/site.tgz" "root@$VPS_IP:/opt/fallrush/web-gd.tgz"
    "${SSH[@]}" 'set -e; cd /opt/fallrush
      [ -d web.site-preguide ] || cp -a web/site web.site-preguide
      [ -f nginx-web.conf.bak-preguide ] || cp -a nginx-web.conf nginx-web.conf.bak-preguide
      rm -rf web.gd; mkdir web.gd; tar -C web.gd -xzf web-gd.tgz; chmod -R a+rX web.gd
      # new files beside the old ones, the page itself last: open tabs keep their scripts
      (cd web.gd && tar --exclude=./index.html -cf - .) | tar -C web/site -xf -
      # the config is a single-file mount: write in place, never replace the file
      sed "s#\^/(join|privacy)/?\\$#^/(join|privacy|guide)/?\$#" nginx-web.conf > nginx-web.conf.gd
      grep -q "(join|privacy|guide)" nginx-web.conf.gd
      cat nginx-web.conf.gd > nginx-web.conf; rm nginx-web.conf.gd
      if ! docker exec fallrush-web nginx -t -q; then cat nginx-web.conf.bak-preguide > nginx-web.conf; echo "nginx test failed, config restored"; exit 1; fi
      cp web.gd/index.html web/site/index.html
      docker exec fallrush-web nginx -s reload
      rm -rf web.gd web-gd.tgz; diff nginx-web.conf.bak-preguide nginx-web.conf || true'
    after=$(others)
    [ "$before" = "$after" ] && note "deploy: landing swapped, /guide routed; other projects unchanged" || { note "deploy: other projects changed state!"; diff <(echo "$before") <(echo "$after"); } ;;
  rollback)
    "${SSH[@]}" 'set -e; cd /opt/fallrush; test -f web.site-preguide/index.html
      cp -a web.site-preguide/. web/site/; cat nginx-web.conf.bak-preguide > nginx-web.conf
      docker exec fallrush-web nginx -t -q && docker exec fallrush-web nginx -s reload'
    note "rollback: landing and nginx route restored" ;;
  *) echo "usage: $0 build|check|deploy|rollback"; exit 2 ;;
esac
