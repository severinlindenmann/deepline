#!/bin/sh
# Deepline balance gate: tools/balance.sh smoke|full|compare|sens|search|tune|repro  (PER-343, tools/balance/README.md)
# PER-360: always through the limiter: smoke/repro use the smoke profile (cores/4 workers, 6 GB, 20 min), the rest the full profile (cores/2, 10 GB, 3 h); one of 2 host-wide heavy slots.
cd "$(dirname "$0")/.." || exit 1
case "$1" in smoke|repro|"") P=smoke ;; *) P=full ;; esac
exec python3 tools/limit.py $P -- uv run --quiet --with nodejs-wheel-binaries python tools/balance/launch.py "$@"
