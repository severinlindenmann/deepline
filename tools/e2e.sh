#!/bin/sh
# Browser suite through the limiter (PER-360): sh tools/e2e.sh [dl.py e2e options]; at most 2 headless Brave at once, one of 2 host-wide heavy slots.
cd "$(dirname "$0")/.." && exec python3 tools/limit.py e2e -- uv run --quiet --with playwright python tools/dl.py e2e --jobs 2 "$@"
