#!/bin/sh
# Everything a change must pass before its PR, cheapest first (PER-347): lint, node tests (golden sim trace, project rules),
# balance smoke (GATE and VS BASELINE lines go on the ticket), browser suite in parallel browsers.
# Usage: sh tools/check.sh [jobs]    (PER-360: every stage goes through tools/limit.sh; browsers are capped at 2 whatever jobs says)
cd "$(dirname "$0")/.." || exit 1
sh tools/lint.sh || exit 1
EXTRA_POWER=off sh tools/nodetest.sh || exit 1  # the pre-PR gate runs here: a green run on extra power is no merge evidence
python3 tools/test_limit.py > /dev/null || { python3 tools/test_limit.py; exit 1; }  # the limiter itself (PER-360)
out=$(sh tools/balance.sh smoke); code=$?
printf '%s\n' "$out" | grep -E '^(BUGS|VS BASELINE|GATE)'
[ $code -eq 0 ] || exit 1
python3 tools/limit.py e2e -- uv run --quiet --with playwright python tools/dl.py e2e --jobs "${1:-2}"
