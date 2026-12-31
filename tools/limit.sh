#!/bin/sh
# The limiter for every Deepline job with workers or browsers (PER-360): sh tools/limit.sh <profile> -- command ...  (see tools/limit.py)
exec python3 "$(dirname "$0")/limit.py" "$@"
