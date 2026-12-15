# SPDX-License-Identifier: GPL-3.0-only
"""Sample the actual pavement, before moving the bikes. Do not save this pass."""
import os
from pathlib import Path
import runpy
import bpy

root = Path(os.environ['T'])
if os.getenv('TARGET'):
    raise RuntimeError('The contact pass must not write a Blender scene.')
scene = runpy.run_path(str(root/'apply74.py'))['apply'](park=False)
scene.frame_set(1)
bpy.context.view_layer.update()
out = root/'curbbase'
runpy.run_path(str(root/'cycleextract.py'))['export'](out, True)
runpy.run_path(str(root/'cyclecourt.py'))['custom'](out)
(out/'cycles.json').replace(out/'posed743.json')
(out/'courts743.npz').replace(out/'terraces743.npz')
