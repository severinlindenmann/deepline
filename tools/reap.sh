#!/bin/sh
# Kill old Deepline orphans only (Brave with mock keychain, python/node workers from a Deepline checkout), see tools/reap.py. --dry to only list.
exec python3 "$(dirname "$0")/reap.py" "$@"
