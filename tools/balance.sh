#!/bin/sh
# Deepline balance gate: tools/balance.sh smoke|full|compare|sens|search|tune|repro  (PER-343, tools/balance/README.md)
# PER-360: always through the limiter: smoke/repro local (smoke profile), full/search/tune/sens on an extra-power Mac when one is on, else local (full profile); the host-wide heavy slot when local.
cd "$(dirname "$0")/.." || exit 1
# Long pure-node sweeps (full, search, tune, sens) go to an extra-power Mac when one is on; what writes files we need here
# (--update-baseline, compare) and the gate itself (smoke) stay local.
case "$1" in
  smoke|repro|"") P=smoke ;;
  selftest) P=test ;;  # seconds, no slot
  full|search|tune|sens) case " $* " in *" --update-baseline "*) P=full ;; *) P=extra ;; esac ;;
  *) P=full ;;
esac
exec python3 tools/limit.py $P -- uv run --quiet --with nodejs-wheel-binaries python tools/balance/launch.py "$@"
