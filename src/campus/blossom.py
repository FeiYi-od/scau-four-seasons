# SPDX-License-Identifier: GPL-3.0-only
"""R21. Ground contacts for new courtyards. Retain actual scene cameras and the approved four areas."""
import os,sys,bpy,random,numpy as np
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin,cos,tau
root=Path(__file__).resolve().parent;os.chdir(root)
sys.path.insert(0,str(root))
from arena.gym import Fabric,FINISH
D=bpy.data
r=random.Random(712986)
# The offset intended for the gatehouse tree also selected a second nearby flame tree.
changed=[]
for obj in D.objects:
 if obj.name.startswith('全域 · flame'):
  for pt in obj.data.vertices:
   x,y,z=pt.co
   if abs(x+1212.7)<.45 and abs(y-52.8)<.45:
    pt.co.x+=9.4;pt.co.y-=1.7;changed.append(obj.name)
  obj.data.update()
 elif obj.name.startswith('城中 · 路人') and -944<obj.location.x<-939 and obj.location.y<-22:
  obj.location=(-946.4,-31.88,2.45);obj.hide_render=True
print('RELOCATED',changed,flush=True)
assert len(changed)==2
D.lights['五号楼 · 反光面'].energy=975
for mat in D.materials:
 if '钟体石材' not in mat.name or not mat.node_tree:continue
 n=mat.node_tree.nodes.get('石英斑驳')
 if not n:continue
 n.inputs['Scale'].default_value=2.09
 for link in n.outputs[0].links:
  if link.to_node.type=='VALTORGB':
   for e,color in zip(link.to_node.color_ramp.elements,[(.35,.34,.303,1),(.47,.457,.413,1),(.587,.571,.519,1)]):e.color=color
# New-season fallen flowers. Trace down onto the actual paving, respecting stairs, roofs and undersides.
ground=[]
for ob in D.objects:
 if ob.type!='MESH' or not ob.name.startswith(('三馆 · 地面分格','入口铺地与校道侧缘','树伞广场 / 花池','泳馆 · 入口石阶','人行道与连通','老舍、竹园、饭堂','路缘石及慢行','教四 · ','教四 ∙ ','庭院与泳馆 · 石砌树池')):continue
 if not len(ob.data.polygons):continue
 a=ob.matrix_world
 verts=[a@v.co for v in ob.data.vertices]
 lo=np.array([a@Vector(v) for v in ob.bound_box])
 ground.append((lo.min(0),lo.max(0),BVHTree.FromPolygons(verts,[p.vertices[:] for p in ob.data.polygons])))
c=D.collections.new('春归 · 花落庭前');D.collections['春 · 物候与光照'].children.link(c)
cols={'花堆淡绛':'c55f85','花堆浅粉':'edbec9','花堆失水':'98556a','花堆米白':'ece4dc','黄叶':'976a29','褐叶':'60402a','樟叶':'6e713b'}
FINISH.update({key:(k,.66,.0) for key,k in cols.items()})
m=Fabric(c);m.part('三馆与教四 · 石阶花雨')
count=0
for obj in list(D.objects):
 if not obj.name.startswith('花径增植 · 庭树'):continue
 X,Y,Z=obj.location
 for j in range(42):
  a=r.uniform(0,tau);dist=r.uniform(1.42,4.76)
  x=X+dist*cos(a)-.7;y=Y+dist*sin(a)
  for k in range(r.randint(2,18)):
   u=x+r.gauss(0,.37);v=y+r.gauss(0,.278)
   if (u-X)**2+(v-Y)**2<1.47:continue
   top=-999
   for low,high,bvh in ground:
    if low[0]<u<high[0] and low[1]<v<high[1] and low[2]<Z+.96 and high[2]>Z-.56:
     hit=bvh.ray_cast((u,v,Z+1.11),(0,0,-1),1.69)[0]
     if hit:top=max(top,hit[2])
   if top<-998:continue
   z=top+.0026;al=r.uniform(0,tau);ca=cos(al);sa=sin(al)
   leaf=r.random()<.19;size=r.uniform(.023,.049) if not leaf else r.uniform(.041,.101)
   key=r.choice(list(cols)[4:]) if leaf else r.choice(list(cols)[:4])
   def vertex(t,w,h):return (u+size*(ca*t-sa*w),v+size*(sa*t+ca*w),z+h*size)
   width=.223 if leaf else .415
   mesh=[(0,0,.17),(.44,width,.035),(.84,width*.94,.11),(1,0,.144),(.81,-width,.144),(.38,-width*.86,.06)]
   hub=vertex(.57,.016,0);p=[vertex(*q) for q in mesh]
   for k in range(len(p)):m.face([hub,p[k],p[k-1]],key)
   count+=1
m.flush()
print('Seasonal scatter',count,'on',len(ground),'surfaces',flush=True)
txt=D.texts['先读我 · 五山.txt'];txt.from_string(txt.as_string().replace('R20','R21'))
for sc in D.scenes:sc['五山全校版本']='R21'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'build'/'Wushan_J.blend'),compress=True)
