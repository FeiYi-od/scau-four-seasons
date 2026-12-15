# SPDX-License-Identifier: GPL-3.0-only
"""Run on the saved binary, not on the builder state."""
from pathlib import Path
import bpy as b,json,os,numpy as np,collections,sys,hashlib
T=Path(os.environ['T']);D=b.data;md=T/'model'
out=T/os.environ.get('DEST','checked');out.mkdir(parents=True,exist_ok=True)
def get(n):return json.loads(Path(n).read_text())
def verts(o):
 p=np.empty((len(o.data.vertices),3),'f');o.data.vertices.foreach_get('co',p.ravel())
 mt=np.asarray(o.matrix_world,dtype='f')
 return p if np.allclose(mt,np.eye(4)) else p@mt[:3,:3].T+mt[:3,3]
def tris(o):
 t=np.empty((len(o.data.loop_triangles),3),'i');o.data.loop_triangles.foreach_get('vertices',t.ravel())
 m=np.empty(len(t),'i');o.data.loop_triangles.foreach_get('material_index',m)
 return t,m
def export():
 report={}
 obs={ob.name:ob for ob in D.objects}
 old=get(T/'anchors.json')
 sc=D.scenes['00 · R74.3 五山地形巡看']
 b.context.window.scene=sc
 sc.frame_set(1);b.context.view_layer.update()
 missing=list(set(old)-set(o.name for o in D.objects))
 report.update(datafile=Path(b.data.filepath).name,version=b.app.version_string,scenes=len(D.scenes),objects=len(D.objects),lost_objects=missing,marked_views=len(sc.timeline_markers),opening_camera=sc.camera.name,external_libraries=len(D.libraries),images=len(D.images),unpacked_file_images=[a.name for a in D.images if a.source=='FILE'and not a.packed_file])
 report['unpacked_fonts']=[fp.name for fp in D.fonts if fp.filepath not in ('','<builtin>') and not fp.packed_file]
 report['font_count']=len(D.fonts)
 report['unpacked_sounds']=[snd.name for snd in D.sounds if not snd.packed_file]
 print('app',report,flush=True)
 paths=get(md/'roads.json')|get(md/'spans.json')
 if (md/'extras.json').exists():paths.update(get(md/'extras.json'))
 paths.update(get(md/'sediment.json'))
 rows={}
 for n,k in paths.items():
  o=obs[n];p=verts(o);t,m=tris(o)
  assert np.isfinite(p).all(),n
  np.savez(out/(k+'.npz'),p=p,t=t,m=m)
  v=np.load(md/(k+'.npz'))['p']
  rows[k]=[n,len(p),len(t),float(np.max(abs(v-p))),o.hide_render]
 report['mesh_diffs']=rows
 from mathutils import Vector
 port=obs['行政楼｜门廊柱与过梁'];iv=port.matrix_world.inverted()
 up=[]
 for x in [-502.71,-479.83]:
  for y in np.linspace(-214.08,-208.76,17):
   ok,pp,nn,idx=port.ray_cast(iv@Vector((x,y,7.65)),iv.to_3x3()@Vector((0.,0.,-1.)))
   if ok:up.append([x,y,(port.matrix_world@pp).z])
 report['portico']=up
 trims={}
 for k,v in paths.items():
  if not v.startswith('inlet'):continue
  ob=obs[k]
  weights=np.empty(len(ob.data.vertices),'f')
  ob.data.attributes['shore_moist'].data.foreach_get('value',weights)
  trims[v]=float(np.max(abs(weights-np.load(md/(v+'.npz'))['moist'])))
 report['shore_shader_difference']=trims
 o=D.objects['五山地貌 · DSM 滤波与场坪修正'];p=verts(o)
 a=p[:,2].reshape(1140,1780)
 assert np.allclose(p[0,:2],[-1779.,1269.]) and np.allclose(p[-1,:2],[1779,-1009])
 t,m=tris(o);assert np.all(t[0]==[0,1780,1]) and np.all(t[-1]==[len(p)-1781,len(p)-2,len(p)-1])
 report['terrain_max_error_m']=float(np.max(abs(a-np.load(md/'final.npz')['bed'])))
 np.save(out/'bed.npy',a)
 if 'rim'in rows:
  collar=np.load(out/'rim.npz')['p'];idx=np.load(md/'outerDEM.npz')['ring']
  first=np.vstack([p.reshape(1140,1780,3)[0,:-1],p.reshape(1140,1780,3)[:-1,-1],p.reshape(1140,1780,3)[-1,:0:-1],p.reshape(1140,1780,3)[:0:-1,0]])
  both=np.vstack([first,np.load(out/'outerDEM.npz')['p'][idx]])
  report['seams']={'near_points':len(first),'far_points':len(idx),'max_error_m':float(np.max(abs(collar[:len(both)]-both)))}
  assert report['seams']['max_error_m']<.0001
 report['shared']={s.name:[o.name in s.objects,D.objects['校园车行道'].name in s.objects]for s in D.scenes}
 water={}
 for o in sc.objects:
  if o.type!='MESH':continue
  if o.name in ('西湖','鄱阳湖 · 西','鄱阳湖湿地','昭阳湖','树木园池塘','北侧养殖水塘','竹园宾馆北侧水面','泰山水面','湖上风 · hongze','湖上风 · ningyin','湖上风 · ningyin · 夏荷','宁荫湖 · 水岸','宁荫湖 · 水岸.001'):
   p=verts(o);water[o.name]=[float(k)for k in [np.min(p[:,2]),np.median(p[:,2]),np.max(p[:,2])]]
 report['shore']=water
 for s in D.scenes:
  if s.name[0] in '春夏秋冬':assert '校园车行道'in s.objects
 op=get(md/'moves.json');actions=get(md/'tracks.json');bad=[];trees=get(md/'trunks.json')|get(md/'western.json')
 rooted=get(md/'newroots.json');trees.update(rooted)
 cloud=get(md/'newcloud.json')
 rn=sorted(rooted)
 q=np.array([np.array(obs[n].location)+np.array(obs[n].delta_location)for n in rn])
 ci=[];cc=[]
 for n in sorted(cloud):
  ids=np.array(cloud[n])[:,0].astype('i')
  ci.extend(ids);cc.append(verts(obs[n])[ids])
 np.savez(out/'roots742.npz',q=q,names=rn,cloud=np.vstack(cc),ids=np.array(ci))
 for n,(action,dz,why)in op.items():
  if action=='Z'and n not in actions and n not in trees:
   if n.startswith('黑天鹅 · Cygnus atratus'):
    if abs(obs[n].location.z-(dz-.58))>.065:bad.append((n,obs[n].location.z,dz))
   elif abs(obs[n].delta_location.z-dz)>.0001:bad.append((n,obs[n].delta_location.z,dz))
 report['unexpected_delta']=bad
 # Read back the actual 6 animated channels from the saved Blender actions.
 poses=[];names=list(get(md/'carOrientation.json'))
 for name in names:
  o=obs[name];ad=o.animation_data;arr=np.full((259,6),np.nan)
  for layer in ad.action.layers:
   for strip in layer.strips:
    if strip.type!='KEYFRAME':continue
    for bag in strip.channelbags:
     if bag.slot_handle!=ad.action_slot_handle:continue
     for fc in bag.fcurves:
      if fc.data_path not in ('location','rotation_euler'):continue
      col=(0 if fc.data_path=='location'else 3)+fc.array_index
      arr[:,col]=[fc.evaluate(j)for j in range(259)]
  assert np.isfinite(arr).all()
  poses.append(arr)
 np.savez(out/'carMotion.npz',names=names,poses=np.stack(poses))
 report['moving_cars']=len(names)
 # Compare buoyancy at four times after dependency graph evaluation.
 birds=[n for n in op if n.startswith('黑天鹅 · Cygnus atratus')]
 spring=D.scenes['春 · 五山'];b.context.window.scene=spring
 rides={}
 for frame in (1,73,154,250):
  spring.frame_set(frame);b.context.view_layer.update()
  rides[frame]={n:round(float(obs[n].matrix_world.translation.z-(op[n][1]-.55)),5) for n in birds}
 report['bird_origin_minus_water']=rides
 b.context.window.scene=sc;sc.frame_set(1)
 cr=[]
 for j,m in enumerate(sorted(sc.timeline_markers,key=lambda a:a.frame),1):
  sc.frame_set(j)
  if not sc.camera or sc.camera!=m.camera:cr.append(j)
 report['marker_mismatch']=cr
 sc.frame_set(1)
 print('geometry',len(rows),'terrain',report['terrain_max_error_m'],'other',max(q[3]for q in rows.values()),'delta',len(bad),flush=True)
 print('levels',water,flush=True)
 (out/'reopen.json').write_text(json.dumps(report,ensure_ascii=False,indent=1))
export()
import runpy
runpy.run_path(str(T/'cycleextract.py'))['export'](out,False)
runpy.run_path(str(T/'cyclecourt.py'))['custom'](out)
# Lower and upper treads are existing hand-authored meshes. Store real
# world-coordinate vertices, not inferred positions of their parent objects.
ee={n:verts(ob)for n,ob in D.objects.items()if n.startswith('教四东坪 · ') and ob.type=='MESH' and any(k in n for k in ('湿铺面层','灰缝与结合层','踢面与踏步','现浇基层','封边','景石挡边','中央带 · 收口端石'))}
np.savez_compressed(out/'east743.npz',**ee)
st={}
for n,o in D.objects.items():
 if n.startswith('教四东坪 · ')and o.type=='MESH'and ('踢面与踏步'in n or '湿铺面层'in n or '灰缝与结合层'in n):
  f,_=tris(o)
  st[n]=verts(o)[f]
np.savez_compressed(out/'stairfaces743.npz',**st)
