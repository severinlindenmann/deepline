#!/bin/sh
# Deepline balance gate: tools/balance.sh smoke|full|compare|sens|search|tune|repro  (PER-343, tools/balance/README.md)
cd "$(dirname "$0")/.." && exec uv run --quiet --with nodejs-wheel-binaries python tools/balance/launch.py "$@"
