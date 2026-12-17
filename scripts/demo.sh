#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
# A dedicated fixed Compose project. Never targets other projects or volumes.
project=milepost-interview-on
# Read one optional, private, user-owned setting. Never execute an env file.
settings="${XDG_CONFIG_HOME:-$HOME/.config}/milepost/routes.env"
if [[ -f "$settings" ]]; then
  [[ ! -L "$settings" && -O "$settings" && "$(stat -c %a "$settings")" == 600 ]] || { echo "Check permissions on $settings (owner only, 600)." >&2; exit 1; }
  IFS= read -r setting < "$settings" || [[ -n "$setting" ]]
  [[ "$setting" =~ ^MILEPOST_GOOGLE_ROUTES_KEY=[A-Za-z0-9_-]{20,100}$ ]] || { echo 'Check the Milepost Routes setting.' >&2; exit 1; }
  export MILEPOST_GOOGLE_ROUTES_KEY="${setting#*=}"
fi
base=(docker compose -p "$project" -f compose.yaml)
if [[ -n "${MILEPOST_GOOGLE_ROUTES_KEY:-}" ]]; then
  export MILEPOST_COUNTER_HOME="${settings%/*}/requests"
  [[ -d "$MILEPOST_COUNTER_HOME" && ! -L "$MILEPOST_COUNTER_HOME" && -O "$MILEPOST_COUNTER_HOME" && "$(stat -c %a "$MILEPOST_COUNTER_HOME")" == 700 ]] || { echo 'Check private route meter (owner only, 700).' >&2; exit 1; }
  base+=(-f infra/compose.routes.yaml)
fi
compose=("${base[@]}" -f infra/compose.live.yaml)
case "${1:-start}" in
  start)
    "${compose[@]}" up -d --build --wait
    echo 'Milepost with Fast Refresh • http://localhost:3000/'
    ;;
  stable)
    "${base[@]}" up -d --build --wait
    echo 'Prebuilt demo • http://localhost:3000/'
    ;;
  stop) docker compose -p "$project" down ;;
  reset)
    echo 'Resetting only the disposable milepost-interview-on synthetic database and queue.'
    docker compose -p "$project" down --volumes
    "${compose[@]}" up -d --wait
    echo 'Reset complete: http://127.0.0.1:3000 (17 trips, 3 exceptions)'
    ;;
  status) docker compose -p "$project" ps ;;
  logs) docker compose -p "$project" logs --tail=100 app ;;
  mcp) docker compose -p "$project" exec -T app node api/dist/mcp/check.js ;;
  *) echo 'Usage: bash scripts/demo.sh [start|stable|stop|reset|status|logs|mcp]' >&2; exit 2 ;;
esac
