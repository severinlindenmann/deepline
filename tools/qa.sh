#!/bin/sh
# QA matrix through the limiter (PER-357): sh tools/qa.sh [quick|full|nightly] [--browsers brave,webkit,firefox,chrome] [-k scenario] [--out file.json]
# PER-377: `--remote` runs it on the extra-power Macs with Playwright's own Linux browsers (default --browsers chromium,firefox,webkit); no Mac on: it runs here as the qa profile.
cd "$(dirname "$0")/.." || exit 1
P=qa; args=""
for a in "$@"; do case "$a" in --remote) P=extra-qa ;; *) args="$args $a" ;; esac; done
set -- $args
if [ "$P" = extra-qa ]; then case " $* " in *" --browsers "*) ;; *) set -- "$@" --browsers chromium,firefox,webkit ;; esac; fi
exec python3 tools/limit.py $P -- uv run --quiet --with playwright python tools/qa.py "$@"
