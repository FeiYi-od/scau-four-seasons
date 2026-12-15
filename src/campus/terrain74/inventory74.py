# SPDX-License-Identifier: GPL-3.0-only
import bpy as b, os, json,collections,sys
from pathlib import Path
import numpy as np
F=Path(os.environ['T'])
def row(o):
 m=o.matrix_world
 c=[membership[o.name],o.type,o.data.name if o.data else '',o.parent.name if o.parent else '',bool(o.animation_data),len(o.constraints),[p.type for p in o.modifiers],o.instance_collection.name if o.instance_collection else '',o.hide_render,o.hide_viewport]
 p=[round(z,4) for z in m.translation]
 box=np.asarray(o.bound_box)@np.asarray(m)[:3,:3].T+np.asarray(m)[:3,3]
 if o.type=='EMPTY' or o.type=='CAMERA' or o.type=='LIGHT':box=np.array([p])
 return [*c,p,np.r_[box.min(0),box.max(0)].round(3).tolist(),len(o.data.vertices) if o.type=='MESH' else 0,o.data.users if o.data else 0, [s.name for s in o.material_slots][:10],list(o.keys())]
print('DATA',len(b.data.objects),len(b.data.meshes),len(b.data.collections),len(b.data.images),flush=True)
print('scenes',[(s.name,len(s.objects),s.camera.name if s.camera else 'None') for s in b.data.scenes],flush=True)
print('libraries',len(b.data.libraries),'packed/unpacked',collections.Counter((im.source,bool(im.packed_file)) for im in b.data.images),flush=True)
tree={c.name:[q.name for q in c.children] for c in b.data.collections}
tree.update({'!'+s.name:[q.name for q in s.collection.children] for s in b.data.scenes})
membership={o.name:[] for o in b.data.objects}
for c in b.data.collections:
 for o in c.objects:membership[o.name].append(c.name)
for s in b.data.scenes:
 for o in s.collection.objects:membership[o.name].append('!'+s.name)
res={}
for j,o in enumerate(b.data.objects):
 res[o.name]=row(o)
 if j and j%50000==0:print(j,flush=True)
(F/'inventory.json').write_text(json.dumps(res,ensure_ascii=False,separators=(',',':')))
(F/'tree.json').write_text(json.dumps(tree,ensure_ascii=False))
print('OK',flush=True)
