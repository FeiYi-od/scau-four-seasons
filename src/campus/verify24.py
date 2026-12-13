# SPDX-License-Identifier: GPL-3.0-only
import bpy,json,os,pathlib,numpy as np
from pathlib import Path
D=bpy.data;R=Path(__file__).resolve().parent
bad=[];scenes={}
for im in D.images:
 if im.source in ('FILE','SEQUENCE','MOVIE') and im.filepath and not im.packed_file:bad.append([im.name,im.filepath])
for f in D.fonts:
 if f.filepath and f.filepath!='<builtin>' and not f.packed_file:bad.append([f.name,f.filepath])
for i,n in enumerate('春夏秋冬',1):
 sc=D.scenes[n+' · 五山'];ob=sc.objects
 keys=sorted(o.name for o in ob if o.type=='CAMERA')
 missing=[name for name in ['C'+str(j)+str(k) for j in range(1,5) for k in range(1,5)] if name not in keys]+['W%02d'%j for j in range(100) if not any(q.startswith('W%02d '%j) for q in keys)]
 wt=[o.name for o in ob if o.name.startswith('湖上风')]
 scenes[n]={'missing':missing,'cameras':len(keys),'campus_views':[k for k in keys if k.startswith('W')] if i==1 else None,'lake':wt,'lotus':sum('荷叶' in o.name for o in ob),'weather_layers':list(x.name for x in ob if x.name.startswith(('天河 · 空气','湖盆散射域'))),'geometry':sum(o.type=='MESH' for o in ob),'seasons':sorted([c.name for c in sc.collection.children]),'clocktower':sum('钟楼' in o.name for o in ob),'flowers':sum('宫粉' in o.name for o in ob),'gym':[o.name for o in ob if '竞赛馆' in o.name][:4]}
 print(n,len(keys),missing,wt,scenes[n]['weather_layers'],scenes[n]['lotus'])
out={'missing_or_external':bad,'objects':len(D.objects),'images':len(D.images),'libraries':[i.filepath for i in D.libraries],'scenes':scenes,'texts':[o.name for o in D.texts]}
print('ASSETS',bad[:9],out['libraries'],out['texts'])
path=R/'build'/(Path(D.filepath).stem+'-verification.json');path.write_text(json.dumps(out,ensure_ascii=False,indent=2))
assert not bad and not len(D.libraries)
assert not any(d['missing'] for d in scenes.values())
assert [scenes[k]['lotus']>0 for k in '春夏秋冬']==[False,True,False,False]

assert all(len([k for k in s.objects if k.type=="CAMERA" and k.name.startswith("W")])==100 for s in D.scenes)
