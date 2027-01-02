#!/bin/sh
# Ghost League balance report (PER-417): bots play whole league runs over many seeds. Usage: sh tools/league_balance.sh [seeds] [--json]
cd "$(dirname "$0")/.." && exec python3 tools/limit.py test -- uv run --quiet --with nodejs-wheel-binaries python tools/nodetest.py --run tools/balance/league.mjs "$@"
