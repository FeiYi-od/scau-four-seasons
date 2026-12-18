# SPDX-License-Identifier: GPL-3.0-only
"""Build standalone LS-026. Use -- followed by a local output directory."""
from pathlib import Path
import sys

args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if len(args) != 1:
    raise SystemExit("Expected: blender --factory-startup -b -P build.py -- OUTPUT_DIR")
out = Path(args[0]).expanduser().resolve()
out.mkdir(parents=True, exist_ok=True)
MODEL_PATH = out / 'jiaosan3-v16.blend'
if MODEL_PATH.exists():
    raise FileExistsError(MODEL_PATH)

# The parts share the mesh collector, materials and local coordinate helpers.
root = Path(__file__).resolve().parent
parts = (
    '_head', '_b1', '_umbrella', '_b2', '_garden', '_details', '_seating',
    '_lobby', '_site', '_levels', '_courts', '_v13', '_b3',
)
for part in parts:
    source = root / (part + '.py')
    exec(compile(source.read_text(encoding='utf-8'), str(source), 'exec'), globals())
