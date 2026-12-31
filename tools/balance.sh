#!/bin/sh
# Deepline balance gate: tools/balance.sh smoke|full|compare|sens|search|tune|repro  (PER-343, tools/balance/README.md)
# PER-360/PER-377: always through the limiter. smoke runs here (smoke profile, host slot) unless the host is busy or the slot is taken,
# then on an extra-power Mac (limit.py route); `smoke --extra` forces a Mac, `--local` forces here. full/search/tune/sens go to a Mac when one is on.
# What writes files we need here (--update-baseline, compare, repro) stays local.
cd "$(dirname "$0")/.." || exit 1
mode=$1; flag=""; args=""
for a in "$@"; do
  case "$a" in
    --extra) flag="extra" ;;
    --local) flag="local" ;;
    *) args="$args $a" ;;
  esac
done
set -- $args
case "$1" in
  smoke|"") case "$flag" in extra) P=extra-smoke ;; local) P="smoke --local" ;; *) P=smoke ;; esac ;;
  repro) P="smoke --local" ;;
  selftest) P=test ;;  # seconds, no slot
  full|search|tune|sens|plan) case " $* " in *" --update-baseline "*) P=full ;; *) P=extra ;; esac ;;
  *) P=full ;;
esac
exec python3 tools/limit.py $P -- uv run --quiet --with nodejs-wheel-binaries python tools/balance/launch.py "$@"
