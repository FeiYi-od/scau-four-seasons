# SPDX-License-Identifier: GPL-3.0-only
"""R18. Bind ground-level additions to the same geographic model. In a separate pass to enable quick reassembly."""
import os,json,bpy,random,numpy as np
from pathlib import Path
from math import pi,sin,cos,tau
from mathutils import Vector
import sys
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
import green
from arena.gym import Fabric,FINISH
D=bpy.data
def install():
 if '五山清晨 · 完善' in D.collections:return
 r=random.Random(683);u=r.uniform
 rootgroup=D.collections['五山 · 全域共用']
 layer=D.collections.new('五山清晨 · 完善');rootgroup.children.link(layer)
 src=D.collections['种植原型']
 t=next(o for o in D.objects if o.name.startswith('树伞广场 / 花池'))
 changed=0
 for v in t.data.vertices:
  x,y,z=v.co+t.location
  if 44.49<x<52.28 and -549.97<y<-546.29 and z>.06:
   v.co.y+=6.6;v.co.x+=.32;changed+=1
 t.data.update()
 for o in D.objects:
  if not o.name.startswith('全域 · 林下'):continue
  for v in o.data.vertices:
   x,y,z=v.co
   if 44.85<x<51.95 and -549.63<y<-546.63 and .69<z<.753:
    v.co.y+=6.6;v.co.x+=.32;changed+=1
  o.data.update()
 print('Relocated planter & understorey',changed,flush=True)
 # Mechanical perforation also transmits light, with a proportional open area at distance.
 for m in list(D.materials):
  if not m.name.startswith('SCAU · 馆 / 浅香槟'):continue
  nt=m.node_tree;l=nt.links.new
  srcmix=next(n for n in nt.nodes if n.type=='MIX_RGB')
  hole=next(n for n in nt.nodes if n.type=='MATH' and n.operation=='GREATER_THAN')
  trans=nt.nodes.new('ShaderNodeBsdfTransparent');trans.location=(521,-213)
  mix=nt.nodes.new('ShaderNodeMixShader');mix.location=(777,171)
  orig=nt.nodes.get('Material Output');orig.location=(1040,151)
  val=nt.nodes.new('ShaderNodeMath');val.operation='MULTIPLY';val.location=(486,-47)
  l(hole.outputs[0],val.inputs[0]);val.inputs[1].default_value=.67
  l(val.outputs[0],mix.inputs[0]);l(orig.inputs[0].links[0].from_socket,mix.inputs[1]);l(trans.outputs[0],mix.inputs[2]);l(mix.outputs[0],orig.inputs[0])
 # Window reflections and subtle dirt layers.
 from finish import texture
 for m in list(D.materials):
  if not m.use_nodes:continue
  if m.name.startswith(('五山实景 ∙ ','五山 / ','SCAU · 馆 / ','五山 | 馆舍')):
   bs=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
   if bs and any(t in m.name for t in ('窗蓝','窗绿','宾馆窗','glassA','glassB','glassC','蓝釉窗','灰玻','阴影玻璃','中空','钢窗','馆舍玻','暗格')):
    bs.inputs['Metallic'].default_value=.42;bs.inputs['Coat Weight'].default_value=.43;bs.inputs['Roughness'].default_value=.104;bs.inputs['Coat Roughness'].default_value=.073
    tc=m.node_tree.nodes.new('ShaderNodeTexNoise');tc.location=(-1532,-1076);tc.inputs['Scale'].default_value=1.87;tc.inputs['Detail'].default_value=2.14
    p=m.node_tree.nodes.new('ShaderNodeNewGeometry');p.location=(-1775,-1076)
    b=m.node_tree.nodes.new('ShaderNodeBump');b.location=(-912,-1062);b.inputs['Distance'].default_value=.015;b.inputs['Strength'].default_value=.117
    l=m.node_tree.links.new;l(p.outputs['Position'],tc.inputs[0]);l(tc.outputs[0],b.inputs['Height']);l(b.outputs[0],bs.inputs['Normal'])
   elif m.name.startswith('五山实景 ∙ ') and any(t in m.name for t in ('水泥','麻石','灰铺砖','钟体','烧砖','粉刷','竹园红','象牙面砖','白釉','赭沿')):texture(m,.31,.93)
 # Clear occlusion at the entrances, preserve all actual buildings.
 def cam(i,p,q,f,shift=0):
  o=next(c for c in D.objects if c.name.startswith('W%02d · '%i));v=Vector(q)-Vector(p)
  o.location=p;o.data.lens=f;o.data.shift_y=shift;o.rotation_euler=v.to_track_quat('-Z','Y').to_euler();o.data.dof.focus_distance=v.length
 cam(74,(678.53,-570.6,36.43),(674.88,-552.0,40.45),66)
 cam(75,(-948.7,-21.76,2.17),(-923.1,-22.1,6.55),26)
 cam(71,(-964.23,-31.62,11.18),(-920.14,-21.03,9.48),27)
 cam(67,(1232.4,619.68,1.45),(1223.18,645.18,2.79),24,.037)
 cam(62,(669.3,-560.73,12.01),(702,-574.1,15.53),24)
 cam(57,(54.7,-559.23,1.64),(46.36,-537.33,5.49),23)
 cam(78,(54.88,-557.51,1.28),(51.82,-547.74,1.01),39,.032)
 cam(65,(-482.8,-22.45,1.41),(-484.62,-19.71,1.42),32)
 cam(64,(-488.96,-30.38,2.27),(-502.76,2.79,9.49),24,.03)
 cam(63,(720.25,-551.58,12.31),(695,-574.3,16.64),27)
 cam(70,(-686.2,-514.65,1.62),(-684.15,-486.14,4.14),28)
 cam(69,(1353,371,33),(1297,428,8.4),37)
 # Existing survey data anchors all new verge instances.
 edges,cycles=json.load(open(root/'build/fringe.json'))
 elevation=np.load(root/'build/relief.npy')
 def dem(x,y):
  i=(x+1780)/2-.5;j=(1270-y)/2-.5;a,b=int(i),int(j);f=i-a;g=j-b
  return float((1-g)*((1-f)*elevation[b,a]+f*elevation[b,a+1])+g*((1-f)*elevation[b+1,a]+f*elevation[b+1,a+1]))
 def inst(name,mesh,pts):
  if pts:green.emitter(name,D.meshes[mesh],pts,layer,src)
 for k,q in enumerate(['PH_shrub_02_a_LOD1','PH_shrub_02_b_LOD1','PH_fern_02_c']):
  inst('林缘 · 斑块 '+str(k),q,[(x,y,z,a,s,s*u(.71,1.29),s*u(.74,1.04)) for x,y,z,a,s in edges[k::3]])
 bikepool=[o.data.name for o in D.objects if o.name.startswith(('通勤单车','电动自行车')) and o.type=='MESH']
 for k,q in enumerate(bikepool):inst('校园 · 日常停放 '+str(k),q,[(x,y,z,a,1,1,1) for x,y,z,a in cycles[k::len(bikepool)]])
 clumps=[];small=[];flowers=[]
 for x,y,s in [(1203,635,.83),(1247,636,.91),(1205,624,1.05),(1250,624,.91),(-198,-238,.86),(-200,-245,1.04),(-218,-244,.97),(-236,-249,.98),(-225,-262,.72),(-200,-259,.64),(-572,-354,.59),(-588,-352,.82),(-938,-38,.86),(-938,-9,.87),(-710,-493,.94),(-701,-501,.73),(-660,-498,.83),(621,-576,1.15),(658,-572,.73)]:
  z=dem(x,y);clumps.append((x,y,z-.09,r.random()*tau,s*1.67,s*1.89,s*2.2))
  for j in range(30):small.append((x+u(-2.5,2.5),y+u(-1.22,1.22),z-.04,u(0,tau),u(.42,1.17),u(.53,1.17),u(.53,.92)))
 for x,y in [(1207,633),(1243,632),(-580,-353),(-561,-351),(-209,-237),(-221,-238),(-936,-3),(-936,-37),(-670,-493),(-698,-496)]:
  if x<-930:continue
  a=r.uniform(0,tau);z=dem(x,y)-.09
  c=D.objects.new('片区补植 · 春梢',None);c.instance_type='COLLECTION';c.instance_collection=D.collections['苗圃 · bloom.f0'];c.location=(x,y,z);c.rotation_euler.z=a;c.scale=(.84,.93,1.03)
  D.collections['春 · 物候与光照'].objects.link(c)
  a0=D.objects.new('片区补植 · 枝叶',D.meshes['PH_tree_small_02_LOD1']);a0.location=(x,y,z);a0.rotation_euler.z=a;a0.scale=(2.12,1.99,1.94)
  for tag in '夏秋冬':D.collections[tag+' · 物候与光照'].objects.link(a0)
 inst('庭院植株 · 散植','PH_island_tree_01_LOD1',clumps);inst('庭院植株 · 灌木','PH_shrub_02_a_LOD1',small)
 # Connect mapped additional courtyards to their respective threshold paths.
 FINISH.update({'砂岩步道':('a49b8a',.81,.02),'旧铺砖':('978f82',.79,.06),'灰粉砖':('9c8e7e',.73,.011),'庭院收边':('72675a',.82,.03)})
 m=Fabric(layer);m.part('老舍、竹园、饭堂与校史馆 ∙ 庭院步路')
 def tiled(x0,x1,y0,y1,dx,dy):
  for x in np.arange(x0,x1-.005,dx):
   for y in np.arange(y0,y1-.005,dy):
    z=u(.024,.027)
    xyz=[(a,b,dem(a,b)+z) for a,b in [(x,y),(min(x1,x+dx-.009),y),(min(x1,x+dx-.009),min(y1,y+dy-.009)),(x,min(y1,y+dy-.009)),(x,min(y1,y+dy-.009))]]
    m.prism([(a,b,h-.31) for a,b,h in xyz],xyz,r.choices(['砂岩步道','旧铺砖','灰粉砖','庭院收边'],[37,13,4,1])[0])
 tiled(1205.63,1246.23,634,644,1.4,.71);tiled(1216.86,1226.74,612,634,1.43,.71)
 tiled(-581,-577,-365,-342,1.,.5);tiled(-594,-558,-352,-349,.75,.5)
 tiled(-222,-203,-249,-237,1.,.47);tiled(-239,-190,-249,-245.39,.64,.75)
 tiled(-959,-930,-26.64,-18.33,.875,.645)
 m.flush()
 for k in ('砂岩步道','旧铺砖','灰粉砖','庭院收边'):texture(D.materials['SCAU · 馆 / '+k],.29,1.23)
 for j,k in enumerate([(-572,-352),(-586,-351),(1216,638),(1225,639),(1230,636),(-211,-244),(-216,-241),(-218,-242),(-940,-21),(-942,-24),(1219,628),(1222,629)]):
  x,y=k;person=[q for q in D.objects if q.name.startswith('访客') and q.type=='MESH'][j%12]
  q=person.copy();q.name='城中 · 路人';q.location=(x,y,dem(x,y)+.025);q.rotation_euler.z=u(0,tau);layer.objects.link(q)
 # Texture and edge shading on the tree wells.
 for key in ('地被','土陶','浅香槟 01','浅香槟 02','浅香槟 03'):
  m=D.materials.get('SCAU · 馆 / '+key)
  if m:texture(m,.24,.89)
 for scene in D.scenes:scene['近景修订']='树伞、连廊和体育馆入口，教四钟面，图书馆，五山老宿舍与支路。镜位以实际相机为准。'
if __name__=='__main__':
 install()
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(root/'build'/os.getenv('SETTLED','Wushan_G.blend')),compress=True)
