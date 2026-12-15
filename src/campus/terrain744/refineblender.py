# SPDX-License-Identifier: GPL-3.0-only
"""Conforming insert into the original terrain object. No stacked faces or proxy plane.
Only Blender, pathlib and NumPy are used here, including inside validation."""
import numpy as np
from pathlib import Path
C=1780;R=1140;B=R*C;Q=(R-1)*(C-1)
def unpack(folder):
 src=Path(folder)/'relief744.npz'
 d=dict(np.load(src))
 gid=d['gid']
 assert np.array_equal(gid[gid>=B],np.arange(B,B+(gid>=B).sum()))
 assert np.array_equal(np.unique(d['src']),d['removed'])
 return d,gid
def regular():
 i=np.arange(Q,dtype='i');i=i+i//(C-1)
 return np.vstack((i[:,None]+np.array([0,C,1],'i'),i[:,None]+np.array([1,C,C+1],'i')))
def combine(t,m,d):
 good=np.ones(Q*2,bool);good[d['removed']]=False
 return np.vstack([t[good],d['gid'][d['t']]]),np.r_[m[good],m[d['src']]]
def reshape_ground(ob,p,folder):
 import bpy as b
 old=ob.data
 assert len(old.vertices)==B and len(old.polygons)==Q*2 and old.users==1
 assert not old.uv_layers and not old.shape_keys and not ob.modifiers
 t=np.empty((Q*2,3),'i');old.loops.foreach_get('vertex_index',t.ravel())
 assert np.array_equal(t,regular())
 m=np.empty(len(t),'i');old.polygons.foreach_get('material_index',m)
 d,gid=unpack(folder)
 p2=np.empty((int(max(gid))+1,3),'f');p2[:B]=p;p2[gid]=d['p']
 assert np.allclose(p[:,:2],p2[:B,:2],rtol=0,atol=1e-6)
 faces,mat=combine(t,m,d)
 new=b.data.meshes.new('R74.4 · 五山地貌与建筑坡脚')
 new.vertices.add(len(p2));new.vertices.foreach_set('co',p2.ravel())
 new.loops.add(faces.size);new.loops.foreach_set('vertex_index',faces.ravel())
 new.polygons.add(len(faces));new.polygons.foreach_set('loop_start',np.arange(0,faces.size,3,dtype='i'))
 for s in old.materials:new.materials.append(s)
 new.polygons.foreach_set('material_index',mat)
 new.polygons.foreach_set('use_smooth',np.ones(len(faces),'?'))
 new.update(calc_edges=True)
 ob.data=new
 if not old.users:b.data.meshes.remove(old)
 ob['局部细分']='楼梯坡脚为连续加密三角面，保留原网格的材质分区。'
 print('sculpted',len(p2),len(faces),len(d['cells']),flush=True)
def measure_ground(p,t,m,folder,out):
 d,gid=unpack(folder)
 assert max(gid)+1==len(p)
 # Explicitly compare all triangles of the finished Blender mesh.
 m0=np.zeros(Q*2,'i')
 expected,_=combine(regular(),m0,d)
 assert np.array_equal(t,expected)
 patch=p[gid];delta=np.abs(patch-d['p']).max()
 assert delta<.0002
 pos=t[-len(d['t']):]
 v=p[pos,:2]
 a=v[:,1]-v[:,0];b=v[:,2]-v[:,0]
 area=.5*(a[:,0]*b[:,1]-a[:,1]*b[:,0]);assert np.all(area>0.)
 ids=np.searchsorted(d['removed'],d['src'])
 area_delta=np.max(np.abs(np.bincount(ids,weights=area)-2.))
 assert area_delta<1e-6
 n=len(d['removed'])
 # Every inserted edge has exactly two incidents, except at the original cavity perimeter.
 # Compare both undirected edge counts and directed orientation to the removed surface.
 def boundary(face):
  edges=np.concatenate((face[:,[0,1]],face[:,[1,2]],face[:,[2,0]]))
  h=edges.min(1).astype('int64')*(len(p)+1)+edges.max(1)
  keys,k,c=np.unique(h,return_index=True,return_counts=True)
  assert c.max()<=2
  e=edges[k[c==1]]
  return e
 cut=regular()[d['removed']]
 loop=boundary(cut);newloop=boundary(pos)
 assert np.array_equal(loop,newloop)
 d['p']=patch
 np.savez_compressed(out/'relief744.npz',**d)
 post=p[:B]
 assert np.array_equal(post[0,:2],[-1779,1269])and np.array_equal(post[-1,:2],[1779,-1009])
 check=np.load(folder/'final.npz')['bed'].ravel().copy()
 i=gid<B;check[gid[i]]=patch[i,2]
 err=float(np.max(abs(post[:,2]-check)))
 return post,err,dict(original_nodes=B,additional_nodes=len(p)-B,refined_cells=len(d['cells']),replaced_faces=n,added_faces=len(pos),perimeter_edges=len(loop),max_delta_m=float(delta),max_area_delta=float(area_delta))
