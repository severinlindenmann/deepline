#!/bin/sh
# QA matrix through the limiter (PER-357): sh tools/qa.sh [quick|full|nightly] [--browsers brave,webkit,firefox,chrome] [-k scenario] [--out file.json]
cd "$(dirname "$0")/.." && exec python3 tools/limit.py qa -- uv run --quiet --with playwright python tools/qa.py "$@"
