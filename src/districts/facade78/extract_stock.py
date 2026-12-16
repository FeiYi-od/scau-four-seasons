# SPDX-License-Identifier: GPL-3.0-only
"""blender -b trialFinal.blend --python-exit-code 1 -P extract_stock.py -- stock.blend"""
import bpy,sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from commute import D, SPEC, TREE, inventory, count

output=Path(sys.argv[sys.argv.index('--')+1]).resolve()
if output.exists() or output.suffix!='.blend':
    raise FileExistsError('Please specify a fresh output file')
if count(inventory())!={'小蓝':115,'小黄':110}:
    raise ValueError('R74.4 campus expected')
items={D.meshes[TREE],D.scenes['00 · R74.4 五山地形巡看'].world}|{D.collections[r['origin']] for r in SPEC}
D.libraries.write(str(output),items,path_remap='RELATIVE_ALL',fake_user=True,compress=False)
