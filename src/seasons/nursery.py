# SPDX-License-Identifier: GPL-3.0-only
import sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from studio import *
b.ops.wm.read_factory_settings(use_empty=True)
def load(n,pattern):
 with D.libraries.load(str(root/'assets'/n/'model.blend')) as (src, dst):
  dst.objects=[v for v in src.objects if pattern(v)]
 for o in dst.objects:
  if not o:continue
  o.data.name='PH_'+o.name;o.data.use_fake_user=True
  print(o.name,len(o.data.polygons),o.scale[:],flush=True)
for n in ['tree_small_02','jacaranda_tree','island_tree_01','island_tree_02']:
 load(n,lambda o:o==n+'_LOD1')
for n in ['shrub_01','shrub_02','shrub_03']:
 load(n,lambda o:o.endswith('_LOD1') and '_a_' in o or o.endswith('_b_LOD1'))
load('rock_moss_set_01',lambda o:'rock0' in o)
load('fern_02',lambda o:o[-1] in 'abdc')
load('grass_bermuda_01',lambda o:'geometry' not in o and 'medium' in o)
for im in D.images:
 if im.filepath and not im.packed_file and not pathlib.Path(b.path.abspath(im.filepath)).exists():print('MISSING',im.filepath)
b.ops.wm.save_as_mainfile(filepath=str(root/'stage/green.blend'),compress=True)
