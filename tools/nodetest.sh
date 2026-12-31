#!/bin/sh
# Node tests of the sim (no browser): sh tools/nodetest.sh [filter]   (PER-360: through the limiter, no slot needed)
cd "$(dirname "$0")/.." && exec python3 tools/limit.py test -- uv run --quiet --with nodejs-wheel-binaries python tools/nodetest.py "$@"
