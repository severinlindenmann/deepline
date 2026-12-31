#!/bin/sh
# Node tests of the sim (no browser): sh tools/nodetest.sh [filter]   (PER-360: on an extra-power Mac when one is on; EXTRA_POWER=off runs it here)
cd "$(dirname "$0")/.." && exec python3 tools/limit.py extra-test -- uv run --quiet --with nodejs-wheel-binaries python tools/nodetest.py "$@"
