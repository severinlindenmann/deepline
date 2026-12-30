#!/bin/sh
# Node tests of the sim (no browser): sh tools/nodetest.sh [filter]
cd "$(dirname "$0")/.." && exec uv run --quiet --with nodejs-wheel-binaries python tools/nodetest.py "$@"
