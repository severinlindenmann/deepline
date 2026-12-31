"""Starts the balance tool under Node. Node is taken from PATH, else from the nodejs-wheel-binaries Python package (no install on the Mac needed)."""
import os, shutil, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
node = shutil.which('node')
if not node:
    try:
        import nodejs_wheel.executable as ex
        node = os.path.join(os.path.dirname(ex.__file__), 'bin', 'node')
    except Exception:
        sys.exit('no node found: run through uv:  uv run --with nodejs-wheel-binaries python tools/balance/launch.py ...')
try: os.nice(15)  # low priority for the host (MGMT-301); children inherit it
except Exception: pass
sys.exit(subprocess.call([node, os.path.join(here, 'balance.mjs')] + sys.argv[1:]))
