# SPDX-License-Identifier: GPL-3.0-only
import bpy as b,os,numpy as np,json
from pathlib import Path
T=Path(os.environ['T']);out=T/'surfaces';out.mkdir(exist_ok=True)
names=json.load(open(T/'surface_names.json'))
sel={}
b.context.window.scene=b.data.scenes['春 · 五山'];b.context.view_layer.update()
for n in names:
 o=b.data.objects[n]
 if o.type!='MESH':continue
 d=o.data;p=np.empty((len(d.vertices),3),'f');d.vertices.foreach_get('co',p.ravel());M=np.array(o.matrix_world);p=(p@M[:3,:3].T+M[:3,3]).astype('f')
 t=np.empty((len(d.loop_triangles),3),'i');d.loop_triangles.foreach_get('vertices',t.ravel())
 mats=np.empty(len(t),'i');d.loop_triangles.foreach_get('material_index',mats)
 file=str(len(sel))+'.npz'
 sel[n]=[file,[a.name if a else '' for a in d.materials],len(o.modifiers),d.users]
 np.savez(out/file,p=p,t=t,m=mats)
(out/'map.json').write_text(json.dumps(sel,ensure_ascii=False))
print(len(sel))
