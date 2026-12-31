#!/bin/sh
# Bug-catching lint with Biome (biome.json): sh tools/lint.sh [--fix]
cd "$(dirname "$0")/.." && exec uv run --quiet --with nodejs-wheel-binaries python tools/lint.py "$@"
