"""Lint (PER-347): Biome with only bug-catching rules (biome.json: undeclared names, unused imports, unreachable code,
duplicate keys ...), no formatter, no style rules. Biome is installed once, pinned, into tmp/tools (not in git) with
the npm of the nodejs-wheel-binaries package. Usage: sh tools/lint.sh [--fix]   (--fix removes unused imports)"""
import os, pathlib, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
VERSION = '2.6.12'
TOOLS = ROOT / 'tmp' / 'tools'
BIN = TOOLS / 'node_modules' / '@biomejs' / ('cli-darwin-arm64' if sys.platform == 'darwin' else 'cli-linux-arm64') / 'biome'
if not BIN.exists():
    import nodejs_wheel.executable as ex
    base = pathlib.Path(ex.__file__).parent
    TOOLS.mkdir(parents=True, exist_ok=True)
    print(f'installing Biome {VERSION} into {TOOLS} (once)', flush=True)
    subprocess.run([str(base / 'bin' / 'node'), str(base / 'lib' / 'node_modules' / 'npm' / 'bin' / 'npm-cli.js'), 'install', '--silent', '--no-save',
                    '--prefix', str(TOOLS), f'@biomejs/biome@{VERSION}'], check=True, env=dict(os.environ, PATH=str(base / 'bin') + os.pathsep + os.environ['PATH']))
args = ['lint', '--write', '--unsafe', '--only=correctness/noUnusedImports'] if '--fix' in sys.argv else ['lint']
sys.exit(subprocess.call([str(BIN), *args], cwd=str(ROOT)))
