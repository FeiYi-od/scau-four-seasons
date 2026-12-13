# SPDX-License-Identifier: GPL-3.0-only
"""Track the nine characters and the walking passenger against the actual pose at every exposure."""
import bpy,numpy as np,sys,json,os
from pathlib import Path
from mathutils.bvhtree import BVHTree
from mathutils import Vector as V
D=bpy.data;base=Path(__file__).resolve().parent
sys.path.insert(0,str(base))
from north28 import tag
def points(o):
 d=o.data.vertices;p=np.empty((len(d),3),np.float32);d.foreach_get('co',p.ravel());m=np.array(o.matrix_world)
 return p@m[:3,:3].T+m[:3,3]
def corners(p,cam):
 pos=(p-np.array(cam.location))@np.array(cam.rotation_quaternion.to_matrix())
 proj=pos[:,:2]/-pos[:,2:3]*cam.data.lens/36
 proj[:,0]+=.5-cam.data.shift_x;proj[:,1]+=.28125-cam.data.shift_y
 return np.r_[proj.min(0),proj.max(0)]*1920
def measure(out):
 s=bpy.context.scene
 title=D.objects[tag];vv=points(title)
 ob=D.objects['三馆 · 课间.013']
 platform=D.objects['C1 · 西北平台和五级花岗岩']
 floor=BVHTree.FromPolygons(points(platform),[list(f.vertices) for f in platform.data.polygons])
 cams=[next(o for o in s.objects if o.name.startswith(k+' · ')) for k in ('J18','G04')]
 data=[]
 for f in range(34,170):
  s.frame_set(f)
  p=points(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
  feet=[]
  for x,y,z in p[p[:,2]<p[:,2].min()+.005]:
   hit=floor.ray_cast((x,y,z+.12),(0,0,-1),.36)[0]
   if hit is None:raise ValueError((x,y,z))
   feet.append(z-hit.z)
  margins=[]
  for c in cams:
   l,b,r,t=corners(vv,c)
   margins.extend((min(l,1920-r,b,1080-t),l-corners(p,c)[2]))
  data.append([f,min(feet),*margins])
 a=np.array(data)
 res=dict(cols=['frame','feet_m','edge18_px','actor18_px','edge04_px','actor04_px'],min=a.min(0).tolist(),max=a.max(0).tolist(),samples=a.tolist())
 print('NORTH RANGE',res['min'],res['max'],flush=True)
 assert a[:,1].min()>-.004 and a[:,1].max()<.003 and min(a[:,2])>10 and min(a[:,4])>10 and min(a[:,3])>6
 (out/'contacts.json').write_text(json.dumps(res,indent=1))
if __name__=='__main__':
 with D.libraries.load(str(base.parent/'build'/os.getenv('SOURCE28','Wushan_28c.blend'))) as (src,dst):
  dst.objects=[n for n in src.objects if n.startswith((tag,'J18 ·','G04 ·','C1 · 西北平台和五级花岗岩','三馆 · 课间.013'))]
 for o in dst.objects:bpy.context.scene.collection.objects.link(o)
 bpy.context.scene.frame_set(101);measure(base/'work/log')
