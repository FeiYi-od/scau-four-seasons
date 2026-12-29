# SPDX-License-Identifier: GPL-3.0-only
import bpy as b,sys,json,pathlib
from mathutils import Vector
root=pathlib.Path(__file__).resolve().parent
def bounds(objs):
    verts=[tuple(o.matrix_world@Vector(c)) for o in objs if o.type=='MESH' for c in o.bound_box]
    if not verts:return
    return [[round(fn(col),3) for col in zip(*verts)] for fn in (min,max)]
data={}
for stem in ('Tianhe','yanshan-8','qilin-36','huashan-12-13'):
    b.ops.wm.open_mainfile(filepath=str(root/(stem+'.blend')),load_ui=False,use_scripts=False)
    s=b.context.scene;s.frame_set(1);b.context.view_layer.update()
    col={col.name:bounds(col.all_objects) for col in s.collection.children}
    meshes=[o for o in s.objects if o.type=='MESH']
    data[stem]=dict(overall=bounds(meshes),collections=col,highest=sorted(((o.name,bounds([o])) for o in meshes),key=lambda o:-o[1][1][2])[:6])
    (root/'bounds.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    print(stem,bounds(meshes),list(col.items())[:5],flush=True)
