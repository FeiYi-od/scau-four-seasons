# SPDX-License-Identifier: GPL-3.0-only
"""Take the actual lower hardscape of the original close-up plazas.
Old paving varies with the site, sometimes by more than one storey."""
from pathlib import Path
import os,json,bpy as b,numpy as np
def take(o):
 mt=np.array(o.matrix_world)
 p=np.empty((len(o.data.vertices),3),'f');o.data.vertices.foreach_get('co',p.ravel())
 p=p@mt[:3,:3].T+mt[:3,3]
 t=np.empty((len(o.data.loop_triangles),3),'i');o.data.loop_triangles.foreach_get('vertices',t.ravel())
 a=p[t]
 c=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])
 valid=(np.abs(c[:,2])>.86*np.linalg.norm(c,axis=1))&(np.abs(c[:,2])>1.e-8)
 return a[valid].astype('f')
def custom(out):
 parts={}
 for o in b.data.scenes['春 · 五山'].objects:
  if o.type!='MESH'or o.hide_render or not len(o.data.polygons):continue
  n=o.name
  if n.startswith(('R57 · 侧坪','B56 · 三角市 · 接','C1 · 北侧铺装','C1 · 西北平台','东实 · 台基','R60 · 图书馆 · 南入口｜前坪','东实 · 斜坡 · 面层','三馆 · 地面分格','南广场 · 倒角块石','农学与化学馆之间庭院','华山 · 泳池铺装','总馆 · 前坪','教三41 · 入楼台阶','教四 ∙ 庭院','数信 · 天井 · 铺地','树伞广场 / 花池、铺地','棕榈庭 · 宅间曲径','泰九 · 入口铺装','泰山 · 泳池铺装','绿榕园 · 外场','三角市 / 门厅地砖','三角市 / 入口 · 水平','教五56 · A座 · 弧檐与入口台阶','西坡 · 顺坡面层'))or (n.startswith('教四东坪') and any(x in n for x in ('湿铺面层','结合层','现浇基层'))) or any(n.startswith(q)for q in ('场坪 · ','教学楼 · 庭院','院门 · 硬地')):
   a=take(o)
   if len(a):parts[n.replace('/','｜')]=a
 print('plaza patches',len(parts),sum(map(len,parts.values())),flush=True)
 np.savez_compressed(out/'courts743.npz',**parts)
if __name__=='__main__':custom(Path(os.environ['T'])/'curbbase')
