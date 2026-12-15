# SPDX-License-Identifier: GPL-3.0-only
"""Independent reference for road-facing building envelopes, stairs, fixed bridges and glass."""
from pathlib import Path
import bpy as b,numpy as np,json,os
T=Path(os.environ['T']);out=T/'bases';out.mkdir(exist_ok=True)
act=json.load(open(T/'anchors.json'));sp=json.load(open(T/'spatial.json'));pad=json.load(open(T/'survey_pad.json'));mp={}
codes={k[:10]:k for k in pad}
scene=b.data.scenes['春 · 五山'];b.context.window.scene=scene;scene.frame_set(154);b.context.view_layer.update()
count=0;doors={}
for o in scene.objects:
 n=o.name
 if n not in act or o.type!='MESH' or o.hide_render or n not in sp:continue
 a=act[n];g=(a[0]or['_'])[0];bb=a[11]
 z=n.split('｜')[-1].strip().split('.')[0][:10]
 host=codes.get(z)
 stem=host and not n.startswith(('检修层','屋面','窗内','窗户','遮阳','饰面','空调'))
 use=n.startswith(('校门前路','热熔标线','鄱阳路 · ','前庭 · ','三馆 · ','广场 · 横向','西坡 · 入土','科技资环大楼'))or ('牌坊'in g and any(k in n for k in ['石板','铺地','路面','路缘','沥青']))or ('步行'in g and bb[0]<75<bb[3]and bb[1]<-563 and bb[4]>-572)
 if not (stem or use):continue
 d=o.data;m=np.asarray(o.matrix_world);p=np.empty((len(d.vertices),3),'f');d.vertices.foreach_get('co',p.ravel());p=(p@m[:3,:3].T+m[:3,3]).astype('f')
 t=np.empty((len(d.loop_triangles),3),'i');d.loop_triangles.foreach_get('vertices',t.ravel())
 mats=np.empty(len(t),'i');d.loop_triangles.foreach_get('material_index',mats)
 names=[a.name if a else '' for a in d.materials]
 if use or host=='914297532':label=str(len(mp))+'.npz';np.savez(out/label,p=p,t=t,m=mats)
 else:label=''
 mp[n]=[label,names,host,bb,len(p),len(t)]
 if not stem or not len(p):continue
 # Original steps are author-built granite solids of width .32 and height .171. Retain exact endpoints.
 if '五山 | 青灰条石'not in names:continue
 idx=names.index('五山 | 青灰条石')
 q=p[t[mats==idx]];h=pad[host][3]
 if not len(q):continue
 low=q[(abs(q[:,:,2]-(h-.0705))<.004).all(1)]
 if not len(low):continue
 doors[n]=[host,low.round(5).tolist()]
 count+=len(low)
(out/'map.json').write_text(json.dumps(mp,ensure_ascii=False))
(out/'doors.json').write_text(json.dumps(doors,ensure_ascii=False))
print('structures',len(mp),'visible with steps',len(doors),count)
