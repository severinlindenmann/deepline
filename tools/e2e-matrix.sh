#!/bin/sh
# The browser matrix on the extra-power Macs (PER-377): the whole e2e suite in Playwright's own Linux Chromium, Firefox and WebKit, shards on both Macs at once.
# Usage: sh tools/e2e-matrix.sh [engines, default chromium,firefox,webkit] [-k name]     No Mac on: runs here in Brave only (Firefox/WebKit are not set up here).
cd "$(dirname "$0")/.." || exit 1
engines=${1:-chromium,firefox,webkit}; [ $# -gt 0 ] && shift
export DL_REMOTE_SHARDS=${DL_REMOTE_SHARDS:-2}  # per engine: 3 engines x 2 shards = 6 runs, spread over both Macs
exec python3 tools/limit.py extra-e2e --timeout "${DL_MATRIX_TIMEOUT:-5400}" -- uv run --quiet --with playwright python tools/dl.py e2e --jobs 2 --engines "$engines" "$@"
