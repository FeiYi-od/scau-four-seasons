# SPDX-License-Identifier: MIT
"""Blender background export for the campus yellow bike, metre-space attributes."""
from pathlib import Path
import bpy, gzip, hashlib, json, struct
import numpy as np
out=Path(__file__).resolve().parent / "source/web/yellow.gz"
dg=bpy.context.evaluated_depsgraph_get()
batches=[]
def srgb(c):
 v=np.array(c[:3])
 return np.round(np.clip(1.055*v**(1/2.4)-.055,0,1)*255).astype(np.uint8)
for o in bpy.context.scene.objects:
 if o.type!='MESH' or o.hide_render or not o.name.startswith('小黄 · '):continue
 name=o.name
 # Preserve the actual bar, basket, controls and unlock panel in the near view.
 wheel='前轮' in name or '后轮' in name
 if wheel or '后挡泥板' in name or '贴字' in name or '软鞍' in name or '钢骨架' in name:
  dec=o.modifiers.new('Web mesh','DECIMATE')
  dec.ratio=.12 if '贴字' in name else .26 if wheel else .36
  dec.use_collapse_triangulate=True
bpy.context.view_layer.update()
for o in bpy.context.scene.objects:
 if o.type!='MESH' or o.hide_render or not o.name.startswith('小黄 · '):continue
 name=o.name
 eo=o.evaluated_get(dg)
 m=eo.to_mesh();m.calc_loop_triangles()
 v=np.empty(len(m.vertices)*3,np.float32);m.vertices.foreach_get('co',v)
 xf=np.asarray(eo.matrix_world)
 v=v.reshape(-1,3)@xf[:3,:3].T+xf[:3,3]
 # Rider eye coordinates, +X right, +Y forward, +Z up
 v=np.stack([-v[:,1],v[:,0],v[:,2]-1.52763],1)
 t=np.empty(len(m.loop_triangles)*3,np.int32)
 m.loop_triangles.foreach_get('vertices',t)
 tris=v[t.reshape(-1,3)]
 ma=np.empty(len(tris),np.int32)
 m.loop_triangles.foreach_get('material_index',ma)
 colors=np.array([srgb(mat.diffuse_color) for mat in m.materials])
 rgb=colors[ma]
 p=tris.mean(1)
 kind=29 if '前轮' in name else 21 if '后轮' in name else 27 if '前筐' in name else 22 if any(token in name for token in ('双闸把','前叉','车把夹具','黄头罩','迎风','前泥瓦')) else 20
 tags=np.full(len(tris),kind,np.uint8)
 if '双闸把' in name:
  # Connected pieces isolate the two brake blades from brake cables and grips.
  parent=list(range(len(v)))
  def find(i):
   while parent[i]!=i:
    parent[i]=parent[parent[i]];i=parent[i]
   return i
  for a,b,c in t.reshape(-1,3):
   parent[find(a)]=parent[find(b)]=find(c)
  ids=np.array([find(i) for i in t[::3]])
  for k in np.unique(ids):
   pts=tris[ids==k].reshape(-1,3);x,y,z=pts.mean(0)
   if abs(x)>.15 and .205<y<.25 and -.64<z<-.575 and pts[:,1].min()>.188:
    tags[ids==k]=28
    print('blade',pts.min(0).round(3),pts.max(0).round(3))
 elif '借车贴' in name or '贴字' in name: tags[p[:,1]>.13]=27
 n=np.cross(tris[:,1]-tris[:,0],tris[:,2]-tris[:,0])
 n/=np.maximum(np.linalg.norm(n,axis=1)[:,None],1.e-12)
 a=np.zeros((len(tris),3,14),np.uint8)
 assert np.abs(tris).max()<1.638
 a[:,:,:6]=np.rint(tris*20000).astype('<i2').view('u1')
 a[:,:,6:9]=rgb[:,None,:];a[:,:,9]=tags[:,None]
 a[:,:,10:13]=np.rint(n*127).astype('i1')[:,None,:].view('u1')
 batches.append(a.reshape(-1,14))
 eo.to_mesh_clear()
raw=np.concatenate(batches)
assert 28 in raw[:,9] and 29 in raw[:,9]
# Compress repeated corners and colours by keeping each attribute lane together.
payload=raw.T.copy().tobytes()
out.write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
print('vertices',len(raw),'bytes',out.stat().st_size,'source sha256',hashlib.sha256(Path(bpy.data.filepath).read_bytes()).hexdigest())
