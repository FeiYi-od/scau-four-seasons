# SPDX-License-Identifier: GPL-3.0-only
"""Run with Blender -b --factory-startup FILE.blend -t 4 --python-exit-code 1 -P verify_seasons.py -- result.json
No file save, no rendering. Frame changes and the temporary add-on live only in this Blender process.
"""
import bpy as b,sys,json,re,math
from collections import defaultdict,Counter
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
import seasons as panel
D=b.data
result=Path(sys.argv[sys.argv.index('--')+1])
if result.exists():raise FileExistsError(result)
result.parent.mkdir(exist_ok=True,parents=True)
common=D.collections['五山 | 四季共享']
cams=sorted(o.name for o in common.all_objects if o.type=='CAMERA')
report={'file':Path(D.filepath).name,'blender':b.app.version_string,'shared_cameras':cams,
 'method':'按本场景启用渲染的集合统计。每个树冠、花木实例计一项。叶面指标为各网格原型中叶材质多边形单面面积乘以出现次数，未按不同树的缩放加权，不等于实测叶面积。落英按批对象和面数分别统计。位移来自依赖图求值后的两帧，单位米。结果不代表摄影真实度。',
 'seasons':{},'checks':{},'errors':[]}
def check(name,ok):
 report['checks'][name]=bool(ok)
 if not ok:report['errors'].append(name)
def renderable(layer):
 if layer.exclude or layer.collection.hide_render:return
 for ob in layer.collection.objects:
  if not ob.hide_render:yield ob
 for child in layer.children:yield from renderable(child)
def kname(m):
 return re.sub(r'\.\d{3}$','',m)
def group(mesh):
 n=kname(mesh.name)
 if n.startswith('cedar.'):return {'l':'杉绿叶','w':'杉冬羽','b':'杉干'}.get(n[6])
 if n.startswith('bloom.'):
  plant=['宫粉','黄花','异木棉','白花','宫粉'][int(n[7])]
  return plant+{'b':'干','l':'叶','f':'花'}[n[6]]
 if n.startswith('宫粉羊蹄甲 · 春梢'):return '宫粉微距'
 if n.startswith('荷叶·'):return '荷叶'
 if n.startswith(('莲丛·','莲 · ')):return '莲花与莲蓬'
 if n=='卷边落瓣':return '落英或落杉'
 if n=='随风花瓣':return '飘瓣批'
 if n.startswith('黑天鹅'):return '黑天鹅'
cache={}
def leaftotal(m):
 if m.name not in cache:
  size=len(m.polygons)
  a=np.empty(size,'f');m.polygons.foreach_get('area',a)
  if m.name.startswith('bloom.f'):
   mid=np.empty(size,'i');m.polygons.foreach_get('material_index',mid)
   a=a[(mid==4)|(mid==5)]
  cache[m.name]=float(a.sum(dtype='d'))
 return cache[m.name]
def measure(ob,inst,dg):
 ev=ob.evaluated_get(dg);mx=np.array(ev.matrix_world,dtype='d')
 if inst is not None:mx=np.array(inst.evaluated_get(dg).matrix_world)@mx
 v=ev.data.vertices
 # deterministic sparse sample of evaluated vertices
 pts=np.array([tuple(v[int(j)].co) for j in np.linspace(0,len(v)-1,min(131,len(v)))],dtype='d')
 return pts@mx[:3,:3].T+mx[:3,3]
def matcam(ob,dg):
 ev=ob.evaluated_get(dg)
 return np.array(ev.matrix_world),ev.data.lens, ev.data.dof.focus_distance
def matrixdata(ob,dg):
 m,f,d=matcam(ob,dg)
 return {'id':ob.name,'world_matrix':m.tolist(),'lens_mm':f,'horizontal_fov_deg':math.degrees(ob.data.angle_x),'focus_m':d}
def sky(scene):
 nodes=scene.world.node_tree.nodes
 env=[Path(n.image.filepath).name for n in nodes if n.type=='TEX_ENVIRONMENT' and n.image]
 strength=panel.find_socket(scene.world.node_tree,'BACKGROUND','Strength')
 mat,d=panel.atmosphere(scene)
 return {'world':scene.world.name,'hdr':env,'strength':strength.default_value if strength else None,
 'exposure_EV':scene.view_settings.exposure,'scatter_density':d.default_value if d else None,
 'mapping_z_deg':[math.degrees(n.inputs['Rotation'].default_value[2]) for n in nodes if n.type=='MAPPING'],
 'sun':[]}
def test():
 from mathutils import Vector
 reference=None
 for i,name in enumerate(panel.SCENES):
  prev=b.context.scene
  prev.frame_set(1)
  if i==0:check('选择共享 C12',b.ops.wushan.view(camera='C12')=={'FINISHED'})
  check('切换 '+name,b.ops.wushan.view(season=i)=={'FINISHED'})
  scene=b.context.scene
  check('共享空间 '+name,scene.name==name and common.name in scene.collection.children and all(scene.objects.get(n)==D.objects[n] for n in cams))
  print('TEST',name,flush=True)
  objs=set(renderable(b.context.view_layer.layer_collection))
  dg=b.context.evaluated_depsgraph_get()
  cam=matrixdata(scene.camera,dg)
  if reference is None:reference=cam
  check('保留机位与焦距 '+name,cam==reference and scene.frame_current==1 and scene.camera==D.objects['C12'])
  stats=Counter();areas=Counter();faces=Counter();probe={}
  for o in sorted(objs,key=lambda ob:ob.name):
   inst=o.instance_collection if o.instance_type=='COLLECTION' else None
   sources=inst.all_objects if inst and not inst.hide_render else [o]
   for v in sources:
    if v.hide_render or v.type!='MESH':continue
    m=v.data;kind=group(m)
    if kind:
     stats[kind]+=1;faces[kind]+=len(m.polygons)
     if m.name.startswith(('bloom.f','bloom.l','cedar.l','cedar.w')):areas[kind]+=leaftotal(m)
     if kind in ('宫粉花','宫粉叶','异木棉花','杉冬羽','杉绿叶','宫粉微距','飘瓣批') and kind not in probe:probe[kind]=(v,o if inst else None)
     if kind=='黑天鹅':probe[v.name]=(v,None)
     if v.name.startswith('莲 · 单株'):probe[v.name]=(v,None)
    if o.name.startswith('湖上风 · '):probe[o.name]=(o,None)
  climate=sky(scene)
  climate['sun']=[{'energy':o.data.energy,'direction':list(o.matrix_world.to_3x3()@Vector((0,0,-1)))} for o in objs if o.type=='LIGHT' and o.data.type=='SUN']
  rec=report['seasons'][name]={'camera':cam,'sky':climate,'instances':dict(stats),'polygon_counts':dict(faces),'foliage_index_m2':dict(areas),'motion_1_120':{},'travelling_1_120':{}}
  check('实物与光源 '+name,stats['黑天鹅']>=4 and len([k for k in probe if k.startswith('湖上风')])==2 and climate['scatter_density']>0 and bool(climate['hdr']))
  for plant,j in [('宫粉',0),('黄花',0),('白花',0),('异木棉',2)]:
   check(name+' '+plant,stats[plant+'干']>0 and stats[plant+'干']==stats[plant+('花' if i==j else '叶')] and not stats[plant+('叶' if i==j else '花')])
  check('落羽杉 '+name,stats['杉干']>0 and stats['杉干']==stats['杉冬羽' if i==3 else '杉绿叶'] and not stats['杉绿叶' if i==3 else '杉冬羽'])
  check('莲塘 '+name,(stats['荷叶']>0)==(i==1) and (stats['莲花与莲蓬']>0)==(i==1))
  check('地表与落花 '+name,(stats['落英或落杉']>0)==(i!=1) and (stats['飘瓣批']>0)==(i in (0,2)))
  first={k:measure(*t,dg) for k,t in probe.items()}
  cams0={k:matcam(D.objects[k],dg)[0] for k in cams if k.startswith('T')}
  scene.frame_set(120);dg=b.context.evaluated_depsgraph_get()
  for k,t in probe.items():
   ds=np.linalg.norm(measure(*t,dg)-first[k],axis=1)
   rec['motion_1_120'][k]={'source':t[0].name,'vertices':len(ds),'max_m':float(ds.max()),'mean_m':float(ds.mean())}
   check(name+' 动态 '+k,ds.max()>1e-7)
  for k,mat in cams0.items():
   tm=matcam(D.objects[k],dg)[0]
   move=float(np.linalg.norm(tm[:3,3]-mat[:3,3]))
   rec['travelling_1_120'][k]=move
   check(name+' '+k,move>1.e-6)
  rec['sky_mapping_120_deg']=sky(scene)['mapping_z_deg']
  check('固定镜头 '+name,cam==matrixdata(scene.camera,dg))
  check('天空旋转 '+name,climate['mapping_z_deg']!=rec['sky_mapping_120_deg'])
  _,socket=panel.atmosphere(scene);orig=socket.default_value
  ok=b.ops.wushan.haze(factor=.5)=={'FINISHED'} and abs(socket.default_value-.5*orig)<1.e-8
  check('散射复位 '+name,ok and b.ops.wushan.haze(factor=1)=={'FINISHED'} and socket.default_value==orig)
  for opt in (1,2,3,0):
   original=[q.get('五山_天况') for q in D.scenes if q!=scene]
   ok=b.ops.wushan.weather(choice=opt)=={'FINISHED'}
   newvals=[q.get('五山_天况') for q in D.scenes if q!=scene]
   optname,cover,rain,mist,light=panel.WEATHER[opt]
   ok=ok and original==newvals and scene['五山_天况']==optname
   ok=ok and abs(scene['五山_雨后湿度']-rain)<1e-5 and abs(socket.default_value-orig*mist)<1e-7
   ok=ok and abs(scene.world.node_tree.nodes['五山 · 云层'].inputs[0].default_value-cover)<1e-5
   check('天况 '+name+' '+optname,ok)
 check('独立世界',len(set(r['sky']['world'] for r in report['seasons'].values()))==4)
 for groupname in ('TREES','WATER'):
  keys=list(panel.motion_keys(groupname))
  report[groupname+'_key_count']=len(keys)
  for mute in (True,False):
   check(groupname+' mute='+str(mute),bool(keys) and b.ops.wushan.motion(group=groupname,mute=mute)=={'FINISHED'} and all(k.mute==mute for k in keys))
panel.register()
try:test()
finally:
 panel.unregister()
 result.write_text(json.dumps(report,indent=2,ensure_ascii=False))
print('CHECKS',len(report['checks']),'ERRORS',report['errors'],flush=True)
if report['errors']:raise AssertionError(report['errors'])
