# SPDX-License-Identifier: GPL-3.0-only
"""Capture static bicycle groups and their true source meshes for ground contact.
No instance is made real. Only read on baseline, again after reopening."""
import bpy as b, os, numpy as np,json
from pathlib import Path
D=b.data;F=Path(os.environ['T'])
def vtx(o):
 x=np.empty((len(o.data.vertices),3),'f');o.data.vertices.foreach_get('co',x.ravel());return x
def attr(o,a):
 x=np.empty((len(o.data.vertices),3),'f');o.data.attributes[a].data.foreach_get('vector',x.ravel());return x
def whole(c):
 a=[]
 for o in c.all_objects:
  if o.type!='MESH' or o.hide_render:continue
  p=vtx(o);m=np.array(o.matrix_world)
  a.append(p@m[:3,:3].T+m[:3,3]-np.array(c.instance_offset))
 return np.vstack(a)
def export(out,raw=True):
 table=[];bases={};pl={};shown=[]
 for o in D.objects:
  n=o.name
  if n.startswith('校园 · 日常停放 '):
   ref=next(node for node in o.modifiers[0].node_group.nodes if node.type=='OBJECT_INFO' or node.bl_idname=='GeometryNodeObjectInfo').inputs['Object'].default_value
   k='mesh:'+ref.data.name
   if raw:bases[k]=vtx(ref)
   mat=np.array(o.matrix_world)
   assert np.allclose(mat,np.eye(4))
   pts=vtx(o);angles=attr(o,'Rotation');scales=attr(o,'Scale')
   for i,t in enumerate(pts):table.append([n,i,k,t.tolist(),angles[i].tolist(),scales[i].tolist()])
  elif (n.startswith('R57 · ')and o.instance_collection is not None) or n.startswith(('通勤单车','电动自行车','停驻 · 车列','廊下 · 课间停放','教三41 · 课间停驻','教四东坪 · 私人通勤单车','三角市 · 姜黄自行车','三角市 · 湖青自行车','三角市 · 炭黑电动自行车','三角市 · 陶红自行车')):
   if o.hide_render or o.type not in ['EMPTY','MESH']:continue
   if o.instance_collection:
    c=o.instance_collection;k='coll:'+c.name
    if raw and k not in bases:bases[k]=whole(c)
   else:
    k='mesh:'+o.data.name
    if raw and k not in bases:bases[k]=vtx(o)
   l,r,s=o.matrix_world.decompose()
   table.append([n,-1,k,list(l),list(r.to_euler('XYZ')),list(s)])
   if o.animation_data or o.parent or o.constraints:shown.append(n)
 print('bikes',len(table),len(shown),shown[:3],len(bases),flush=True)
 out.mkdir(exist_ok=True)
 if raw:
  for n,p in bases.items():
   if len(p):print('bbox',n,len(p),p.min(0).round(3),p.max(0).round(3),flush=True)
  np.savez_compressed(out/'cycle_hulls.npz',**bases)
 (out/'cycles.json').write_text(json.dumps(table,ensure_ascii=False,separators=(',',':')))
if __name__=='__main__':export(F/'curbbase')
