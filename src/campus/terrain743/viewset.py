# SPDX-License-Identifier: GPL-3.0-only
import bmesh,math
def viewset():
 # Spatial working set in render memory ONLY. Keep background elevation,
 # all buildings and every item inside a generous camera/occluder envelope.
 k='R74 · '
 keepers=['母株','五山地貌','天河 · 空气','湖盆散射','广州 · 外围','湖上风']
 frusta=[]
 for key in shots:
  label,p,z,v,lens=views[key]
  a=np.array(v[:2],'d');a/=np.linalg.norm(a)
  hh=z[0 if before else 1];aerial=hh>32
  frusta.append((np.array(p),a,max(18/lens,.45),hh,aerial))
 def seen(x,y,rad,cov=False,tall=False):
  out=False
  for p,t,r,h,air in frusta:
   dx=x-p[0];dy=y-p[1]
   dep=dx*t[0]+dy*t[1]
   lat=np.abs(dx*t[1]-dy*t[0])
   pad=rad+max(h*.27,58 if air else 75)
   mx=(max(590,3.9*h+325) if air else (580 if cov else 840))if tall else (max(428,2.64*h) if air else 267)
   if cov and not tall and air:mx=max(8, min(mx,383))
   out=out|((dep+pad>0)&(lat<dep*(r+.18)+pad)&(dep<mx+pad))
  return out
 count=0;sz=0;trim=0;processed=set();hidden=[]
 for o in S.objects:
  if o.hide_render or o.type not in ('MESH','EMPTY','CURVE','FONT','LIGHT') or o.name.startswith(tuple(keepers)):continue
  if o.type=='LIGHT' and o.data.type=='SUN':continue
  if o.type=='MESH' and 0<len(o.data.polygons)<1200 and not o.modifiers:continue
  if o.type in ('FONT','MESH','CURVE'):
   if o.type=='MESH'and o.modifiers and not len(o.data.polygons)and len(o.data.vertices)>0:
    m=o.data
    if m in processed or len(m.edges):continue
    processed.add(m)
    n=len(m.vertices)
    q=np.empty((n,3),'f');m.vertices.foreach_get('co',q.ravel())
    tr=np.asarray(o.matrix_world)
    xx,yy,zz=(q@tr[:3,:3].T+tr[:3,3]).T
    tall=any(tag in o.name for tag in ['乔木','林缘','flame','棕榈','palm','tree','cypress','林分','冠层','花径'])
    clear=~seen(xx,yy,12,True,tall)
    if clear.all():hidden.append(o);count+=1;continue
    if clear.any():
     bm=bmesh.new();bm.from_mesh(m);bm.verts.ensure_lookup_table()
     bmesh.ops.delete(bm,geom=[bm.verts[int(i)]for i in np.where(clear)[0]],context='VERTS')
     bm.to_mesh(m);bm.free();m.update()
     trim+=int(clear.sum())
    continue
   a=Vector(o.bound_box[0]);z=Vector(o.bound_box[6])
   rad=(o.matrix_world.to_3x3()@(z-a)).length*.5
   c=o.matrix_world@((a+z)*.5)
   tall=(rad>4.5)
   if rad>190 or (rad>14 and '｜'in o.name and '材'not in o.name):continue
  else:
   c=o.matrix_world.translation;rad=26;tall=True
  if not seen(c.x,c.y,rad,tall=tall):
   hidden.append(o);count+=1
   if o.type=='MESH':sz+=len(o.data.vertices)
 for o in hidden:o.hide_render=True
 b.context.view_layer.update()
 print('region culling',count,trim,sz,flush=True)
viewset()
