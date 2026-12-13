# SPDX-License-Identifier: GPL-3.0-only
"""Read-only scene checks and audit of external dependencies."""
import bpy as b, sys, os, json
from pathlib import Path
from math import isfinite
D=b.data
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
files=[im for im in D.images if im.source=='FILE' and im.filepath and im.type not in ['RENDER_RESULT','COMPOSITING']]
ext=[im for im in files if not im.packed_file]
missing=[im.filepath for im in ext if not Path(b.path.abspath(im.filepath)).is_file()]
fonts=[f for f in D.fonts if f.filepath!='<builtin>' and not f.packed_file]
common=D.collections['五山 | 四季共享']
cams=['C'+str(i)+str(j) for i in range(1,5) for j in range(1,5)]+['T0'+str(i) for i in range(1,6)]
data=dict(blender=b.app.version_string,source=Path(D.filepath).name,files=len(files),packed=len(files)-len(ext),external=[i.filepath for i in ext],missing=missing,fonts=[f.filepath for f in fonts],libraries=[x.name for x in D.libraries],scenes={},cameras={},controller=bool(D.texts.get('seasons.py')))
for s in D.scenes:
 assert common.name in s.collection.children
 assert s.unit_settings.system=='METRIC' and s.unit_settings.scale_length==1.
 assert s.world and s.camera and s.render.engine=='CYCLES'
 assert all(n in s.objects for n in cams)
 assert s.render.resolution_x==3840 and s.render.resolution_y==2160 and s.render.resolution_percentage==100
 data['scenes'][s.name]=[s.camera.name,s.world.name,s.render.fps,s.frame_end,len(s.objects)]
if D.objects.get('C15'):cams.append('C15')
for n in cams:
 o=D.objects[n];assert o.type=='CAMERA' and o.data.dof.use_dof and o.data.lens>0
 data['cameras'][n]={'mm':o.data.lens,'f':o.data.dof.aperture_fstop,'position_m':list(o.matrix_world.translation)}
for n in ['T01','T02','T03','T04','T05']:
 o=D.objects[n];s=b.context.scene;ps=[]
 for f in (1,120,240):
  s.frame_set(f);pt=o.matrix_world.translation.copy();assert all(isfinite(x) for x in pt);ps.append(pt)
 assert (ps[2]-ps[0]).length>.001
 data['cameras'][n]['samples_1_120_240']=[list(p) for p in ps]
s.frame_set(1)
print('ASSET',str({k:v for k,v in data.items() if k not in ['cameras','external']}),flush=True)
if args:Path(args[0]).write_text(json.dumps(data,ensure_ascii=False,indent=2))
assert not missing and not D.libraries and len(D.scenes)==4 and data['controller']
if 'packed' in args:assert not ext and not fonts
