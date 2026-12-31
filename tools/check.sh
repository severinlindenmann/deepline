#!/bin/sh
# Everything a change must pass before its PR, cheapest first (PER-347): lint, node tests (golden sim trace, project rules),
# balance smoke (GATE and VS BASELINE lines go on the ticket), browser suite in parallel browsers.
# Usage: sh tools/check.sh [jobs]    (default 4 browsers)
cd "$(dirname "$0")/.." || exit 1
sh tools/lint.sh || exit 1
sh tools/nodetest.sh || exit 1
out=$(sh tools/balance.sh smoke); code=$?
printf '%s\n' "$out" | grep -E '^(BUGS|VS BASELINE|GATE)'
[ $code -eq 0 ] || exit 1
uv run --quiet --with playwright python tools/dl.py e2e --jobs "${1:-4}"
