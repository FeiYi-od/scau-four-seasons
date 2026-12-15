# SPDX-License-Identifier: GPL-3.0-only
"""Export reusable low stem footprints from the untouched parent scene."""
from pathlib import Path
import bpy as b,os,numpy as np, json
D=b.data;out=Path(os.environ['T'])/'rootbase'
out.mkdir(exist_ok=True)
# Stable Blender data-block names for the original tree and grove prototypes.
classes=['PH_fern_02_b', 'PH_fern_02_c', 'PH_fern_02_d', 'PH_island_tree_01_LOD1', 'PH_island_tree_02_LOD1', 'PH_jacaranda_tree_LOD1', 'PH_shrub_02_a_LOD1', 'PH_shrub_02_b_LOD1', 'PH_shrub_03_a_LOD1', 'PH_shrub_03_b_LOD1', 'PH_tree_small_02_LOD1', 'cedar.b0', 'cedar.b1', 'cedar.b2', 'palm.b0', 'palm.b1', '草簇 0', '草簇 1', '草簇 2', '草簇 3', '草簇 4']
groves=['春植 · 完整株 0', '春植 · 完整株 0 · 侧展', '春植 · 完整株 3', '春植 · 完整株 3 · 侧展', '春植 · 完整株 3 · 垂枝', '春植 · 完整株 4', '春植 · 完整株 4 · 侧展', '苗圃 · bloom.b0', '苗圃 · bloom.b0 · 侧展', '苗圃 · bloom.b1', '苗圃 · bloom.b1 · 侧展', '苗圃 · bloom.b1 · 垂枝', '苗圃 · bloom.b2', '苗圃 · bloom.b2 · 侧展', '苗圃 · bloom.b2 · 垂枝', '苗圃 · bloom.b3', '苗圃 · bloom.b3 · 侧展', '苗圃 · bloom.b3 · 垂枝', '苗圃 · bloom.b4', '苗圃 · bloom.b4 · 侧展']
raw={};info={}
def get(mesh):
 p=np.empty((len(mesh.vertices),3),'f');mesh.vertices.foreach_get('co',p.ravel());return p
for n in sorted(classes):
 m=D.meshes[n];p=get(m);use=p[(p[:,2]<3.4)&(np.linalg.norm(p[:,:2],axis=1)<3.5)]
 if len(use):
  raw[n]=use
  print(n,len(use),np.round(use.min(0),2),np.round(use.max(0),2),flush=True)
for nm in groves:
 C=D.collections.get(nm)
 if not C:continue
 leaf=[]
 for ob in C.all_objects:
  if ob.type!='MESH':continue
  if not any(k in ob.name for k in ['枝','主干','树干','枝桠','末级','干和','干枝',' · b']):continue
  p=get(ob.data);L=np.array(ob.matrix_world)
  p=p@L[:3,:3].T+L[:3,3]-np.array(C.instance_offset)
  mask=(p[:,2]<3.4)&(np.linalg.norm(p[:,:2],axis=1)<3.5)
  if mask.any():leaf.append(p[mask])
 if leaf:raw[nm]=np.vstack(leaf).astype('f')
 print(nm,len(leaf),[o.name for o in C.all_objects][:3],flush=True)
np.savez_compressed(out/'plantfeet.npz',**raw)
