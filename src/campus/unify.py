# SPDX-License-Identifier: GPL-3.0-only
"""R20. Recover the flower/branch pairs of the seasonal library, use detailed roofs on nonresidential buildings, and ground the wider site."""
import os,sys,csv,random,math
import numpy as np
from pathlib import Path
import bpy
from mathutils import Vector
root=Path(__file__).resolve().parent;os.chdir(root)
sys.path[:0]=[str(root),str(root/'arena'),str(root/'landmarks')]
from arena.gym import Fabric,FINISH
import roofwork,hinterland,green,freshbank
D=bpy.data
base=D.collections['五山 · 全域共用']
def group(key):
 c=D.collections.new(key);base.children.link(c);return c
c=group('五山 · 林缘与水际')
print('BORDERS',hinterland.build(c),flush=True)
print('SHORES',freshbank.build(c),flush=True)
r=random.Random(692);u=r.uniform
# Keep authored study trees untouched. Combine matching morphology layers, including leaning cultivars.
pairs={};count=0
for o in list(D.objects):
 if not o.name.startswith(('宫粉与白花 · 花径','花径增植 · 庭树','片区补植 · 春梢')) or not o.instance_collection:continue
 k=o.instance_collection.name
 if 'bloom.f' not in k:continue
 if k not in pairs:
  b=D.collections[k.replace('bloom.f','bloom.b')]
  comp=D.collections.new('春植 · 完整株 '+k.split('bloom.f')[1])
  comp.children.link(b);comp.children.link(D.collections[k])
  pairs[k]=comp
 o.instance_collection=pairs[k];count+=1
print('Paired trees',count,len(pairs),flush=True)
# Move tree clear of the western facade. Move the same well and groundcover with it.
def near(x,y):return abs(x-46.3)<1.36 and abs(y+555.37)<1.36
for ob in list(D.objects):
 if ob.name.startswith(('花径增植 · 庭树','庭树 · 展叶')) and near(ob.location.x,ob.location.y):ob.location.x+=2.89;ob.location.y+=2.55
 if ob.name.startswith(('庭院与泳馆 · 石砌树池','树池 ∙ 林下')):
  for v in ob.data.vertices:
   x,y,z=v.co+ob.location
   if near(x,y):v.co+=Vector((2.89,2.55,0))
  ob.data.update()
 if ob.name.startswith('全域 · flame'):
  for v in ob.data.vertices:
   x,y,z=v.co
   if abs(x+1216)<13 and abs(y-60)<12:v.co.x-=9.4;v.co.y+=1.7
  ob.data.update()
 if ob.name.startswith('城中 · 路人') and -944<ob.location.x<-939:ob.location.y+=4.4 if ob.location.y>-22 else -4.6
 if ob.name.startswith('图书馆 · ') and ob.type=='MESH' and abs(ob.location.y+28)<4.5 and abs(ob.location.x+489)<5 and ob.dimensions.length<3.5:ob.hide_render=True
# Use trimmed verified roof modules on the remaining buildings. Exact vertex matches only.
ct=group('屋面 · 教学楼及附属建筑')
FINISH.update(roofwork.PALETTE)
rows={a['地理编码']:a for a in csv.DictReader(open(root/'build/建筑台账.csv',encoding='utf-8-sig')) if a['片区']!='校外环境' and a['类别'] in ('餐饮','配套','教学')}
roofs=[]
for o in list(D.objects):
 k=o.get('地理编码')
 if o.type!='MESH' or k not in rows or o.data.users!=1:continue
 a=rows[k];story=4.31 if '图书馆' in a['建筑'] or a['类别']=='餐饮' else 3.83 if a['类别']=='教学' else 3.52
 info=roofwork.housing(o,ct,story)
 if info:roofs.append(info)
print('OTHER_ROOFS',len(roofs),np.sum(roofs,axis=0),flush=True)
# Feet, anchors, handrail collars.
m=Fabric(c);m.part('三馆 · 踢脚压板及立杆连接')
for a,b,y,z in [(-45.95,-1.86,-558.66,3.18),(-1.76,19.6,-568.26,3.18),(44.85,96.58,-568.26,5.22),(46.74,96.3,-560.25,5.22),(109.53,213.5,-591.75,5.22)]:
 n=math.ceil((b-a)/1.48)
 for j in range(n+1):
  x=a+(b-a)*j/n;v=y+(1.58*j/n if a>107 else 0)
  m.box(x-.103,x+.103,v-.086,v+.086,z,z+.046,'机组深灰')
  for side in (-.071,.071):
   m.column(x+side,v,z+.042,z+.063,.016,'框架银',6)
  m.box(x-.042,x+.042,v-.039,v+.039,z+.044,z+.167,'烟灰粉末钢')
  m.box(x-.058,x+.058,v-.037,v+.037,z+1.027,z+1.088,'框架银')
m.flush()
# Plant shrub drifts around the small historic house, beneath canopy, leaving the approach open.
rel=np.load(root/'build/relief.npy',mmap_mode='r')
def height(x,y):
 i=(x+1780)/2-.5;j=(1270-y)/2-.5;a,b=int(i),int(j);f=i-a;g=j-b
 return float((1-g)*((1-f)*rel[b,a]+f*rel[b,a+1])+g*((1-f)*rel[b+1,a]+f*rel[b+1,a+1]))
for k,(kind,x,y,s) in enumerate([('PH_tree_small_02_LOD1',-1221.17,59.07,1.94),('PH_island_tree_01_LOD1',-1212,63.86,1.92),('PH_tree_small_02_LOD1',-1219.56,55.27,1.77)]):
 ob=D.objects.new('老园 · 庭荫',D.meshes[kind]);ob.location=(x,y,height(x,y)-.14);ob.scale=(s,s*.94,s*1.29);ob.rotation_euler.z=u(0,6.28);c.objects.link(ob)
pts=[]
for a,b in [(-1219,58.11),(-1219.51,56.2),(-1212.28,60.71),(-1212.9,59.43),(-1212.83,62.16),(-1220,60.4),(-1217.39,55.87),(-1211.4,61.29)]:
 for j in range(35):
  x=a+u(-1.08,.88);y=b+u(-.88,.88);s=u(.51,1.14)
  pts.append((x,y,height(x,y)-.069,u(0,6.28),s*.98,s*1.12,s*.88))
for i,k in enumerate(['PH_fern_02_c','PH_shrub_02_b_LOD1','PH_fern_02_b']):green.emitter('旧园 · 蕨群 '+str(i),D.meshes[k],pts[i::3],c,D.collections['种植原型'])
# Use an editable bounce card to open up the shaded west wall without changing the sun in the studies.
la=D.lights.new('五号楼 · 反光面','AREA');la.shape='DISK';la.size=15.;la.energy=2820;la.color=(1.,.887,.739)
lt=D.objects.new(la.name,la);lt.location=(-945,-24.17,10.87);lt.rotation_euler=(Vector((-928,-22,6.1))-lt.location).to_track_quat('-Z','Y').to_euler();c.objects.link(lt)
for sc in D.scenes:sc['五山全校版本']='R20'
txt=D.texts['先读我 · 五山.txt'];txt.from_string(txt.as_string().replace('R19','R20'))
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'build'/os.getenv('UNIFIED','Wushan_I.blend')),compress=True)
