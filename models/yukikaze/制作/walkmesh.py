# SPDX-License-Identifier: GPL-3.0-only
"""Blender stage dumps triangles. Python + Pillow bakes a 4 cm walk mask per deck."""
import numpy as np,sys,json,base64
from pathlib import Path
D=Path(__file__).resolve().parent
if 'bpy' in sys.modules:
 import bpy as b,os
 folder={'mosaic':'','original':'原旗版','red':'教官团红旗版','white':'教官团白旗版'}[os.environ.get('YUKI_EDITION') or 'mosaic']
 b.ops.wm.open_mainfile(filepath=str(D.parent/folder/'雪风号.blend'))
 sc=b.context.scene;sc.frame_set(1)
 tris=[]
 for o in sc.objects:
  if o.type!='MESH' or o.name.startswith(('摄影棚地面','Door_','Shell_Slide_','Rig_M1','Rig_M2')):continue
  # Duck under protruding barrels along narrow outboard walkways. Pedestal,
  # seat and shield geometry remain obstructions.
  if o.name.startswith('Rig_A') and '_Barrel' in o.name:continue
  m=o.data;f=np.empty(3*len(m.loop_triangles),dtype='i4');m.loop_triangles.foreach_get('vertices',f)
  p=np.empty(3*len(m.vertices),dtype='f4');m.vertices.foreach_get('co',p)
  P=p.reshape(-1,3)@np.array(o.matrix_world.to_3x3()).T+np.array(o.matrix_world.translation)
  tris.append((P*[1,-1,1])[f.reshape(-1,3)])
 np.save(D/'tri.npy',np.vstack(tris).astype('f4'))
 print('Written walk surfaces',len(tris))
else:
 from PIL import Image,ImageDraw
 T=np.load(D/'tri.npy');x,y,z=T.transpose(2,0,1)
 # Extract the actual planar top faces of the hatches and ready lockers.
 # Width and lid-to-deck height uniquely distinguish these from similarly
 # high seats, gun bases, davits, stairs and safety rails.
 xmin,xmax=x.min(1),x.max(1)
 ymin,ymax=y.min(1),y.max(1)
 zmin,zmax=z.min(1),z.max(1)
 cx=(xmin+xmax)*.5
 hull=np.where(cx<-15.3,5.1+1.65*(np.maximum(0,-cx-30)/29.25)**2,2.8+.37*(np.maximum(0,cx-46)/13.25)**2)
 steps=[]
 for depth,height,bevel in ((.637,.7395,.027),(.892,.4115,.024),(1.007,.4115,.024)):
  select=((zmax-zmin)<.001)&(np.abs(zmax-hull-height)<.002)&(np.abs(ymax-ymin-depth)<.002)&((xmax-xmin)>1.)
  lids=np.column_stack([cx,(ymin+ymax)/2,(xmax-xmin)*.5+bevel,(ymax-ymin)/2,zmax])
  steps.extend(np.unique(np.round(lids[select].astype('f8'),4),axis=0).tolist())
 # Mark only the matched object's own sides, lid, handle and battens as
 # traversable. Preserve neighbouring railings, tall objects and bulkheads.
 low=np.zeros(len(T),dtype=bool)
 overhead=[]
 for u,v,rx,ry,top in steps:
  # The six narrow foredeck covers also carry a 10 cm lifting handle.
  trim=.11 if abs(ry-.446)<.001 else .038
  low|=(xmin>=u-rx-.051)&(xmax<=u+rx+.051)&(ymin>=v-ry-.074)&(ymax<=v+ry+.074)&(zmax<=top+trim)
  # Clip overhead faces to the area where the step actually raises the
  # player. One triangle of an overhanging roof may span an entire cabin.
  bounds=(u-rx-.24,v-ry-.24,u+rx+.24,v+ry+.24)
  a,b,c,d=bounds
  above=(xmin<c)&(xmax>a)&(ymin<d)&(ymax>b)&(zmax>top+.038)&(zmin<top+1.782)
  overhead.append((bounds,np.flatnonzero(above)))
 masks=[]
 # Each roof has its own collision field. Preserve overhead clearances, e.g.
 # below the AA platforms, without carving holes in the deck underneath.
 extra = {
   'engine':(-14.18,-6.17,2.4,4.93), 'power':(3.57,12.42,2.27,5.01),
   'aft':(26.08,37.145,3.04,4.98), 'stores':(19.08,24.798,1.97,4.795),
   'roof':(-25.71,-20.907,3.31,12.275), 'foreLow':(-18.475,-16.45,1.015,13.473),
   'foreHigh':(-18.74,-16.31,1.04,15.862)
 }
 for name in ('deck','bridge',*extra):
  upper=name=='bridge'
  if name in extra:
   a,c,b,h=extra[name]
   left=a-.1
   W=round((c-a+.22)*25)
  else:
   left=-26 if upper else -60
   W=260 if upper else 3000
  H=300
  grid=Image.new('L',(W,H),255);d=ImageDraw.Draw(grid)
  def uv(p):return [(round((a-left)*25),round((b+6)*25)) for a,b in p]
  def poly(p,v=0):d.polygon(uv(p),v)
  if name in extra:
   if name=='roof':
    poly([(-20.91,-3.31),(-22.07,-3.31),(-22.29,-2.79),(-23.2,-2.79),
          (-24.8,-2.05),(-25.7,-.58),(-25.7,.58),(-24.8,2.05),
          (-23.2,2.79),(-22.29,2.79),(-22.07,3.31),(-20.91,3.31)])
   else:
    poly([(a,-b),(a,b),(c,b),(c,-b)])
  elif upper:
   h=10.046
   poly([(-25.71,-2.74),(-22.75,-2.74),(-22.08,-3.34),(-17.07,-3.34),(-17.07,-2.59),(-16.16,-2.59),(-16.16,2.59),(-17.07,2.59),(-17.07,3.34),(-22.08,3.34),(-22.75,2.74),(-25.71,2.74)])
  else:
   profile=[(-58,.14),(-53,1.89),(-47,3.08),(-40,4.095),(-33,4.72),(-26,5.12),(-16,5.376),(-7,5.4),(10,5.4),(23,5.31),(34,5.03),(44,4.57),(50,4.13),(54,3.73),(56,3.41),(57.45,2.875),(58.54,2.05),(59,1.23)]
   poly([(a,b-.17) for a,b in profile]+[(a,.17-b) for a,b in profile[::-1]])
   h=np.where(x<-15.3,5.1+1.65*(np.maximum(0,-x-30)/29.25)**2,2.8+.37*(np.maximum(0,x-46)/13.25)**2)
   h=np.where((x>=-15.4)&(x<=-14.89)&(np.abs(y)<=2.32),5.11,h)
   h=np.where((x>=-15.302)&(x<-12.605)&(np.abs(np.abs(y)-3.57)<.48),5.11-(x+15.296)*.859,h)
  dh=z-h
  ok=(dh.max(1)>.245)&(dh.min(1)<(1.76 if upper else 1.722))&(x.max(1)>left)&(x.min(1)<left+W/25)
  if name=='deck':
   ok &= ~((xmin<-15.3)&(xmax>-15.31)&(xmax<-15.26))
   ok &= ~low
  for tri in np.rint((T[ok,:,:2]-[left,-6])*25).astype(int).reshape(-1,6).tolist():d.polygon(tri,255)
  if name=='deck':
   for (x0,y0,x1,y1),idx in overhead:
    idx=idx[~(low[idx]|ok[idx])]
    if not len(idx):continue
    (i,j),(u,v)=uv([(x0,y0),(x1,y1)])
    ceiling=Image.new('L',(u-i+1,v-j+1),0)
    cover=ImageDraw.Draw(ceiling)
    faces=np.rint((T[idx,:,:2]-[left,-6])*25).astype(int)-[i,j]
    for tri in faces.reshape(-1,6).tolist():cover.polygon(tri,255)
    grid.paste(255,(i,j,u+1,v+1),ceiling)
   poly([(-15.39,-6),(-15.25,-6),(-15.25,6),(-15.39,6)],255)
   for s in (-1,1):poly([(-15.41,s*3.26),(-12.6,s*3.26),(-12.6,s*3.88),(-15.41,s*3.88)])
   # Shelf behind the chart room, stair throat and working faces of AA ladders.
   # Keep the handrail and tripod posts as obstacles.
   poly([(-15.54,-2.13),(-15.139,-2.13),(-15.139,2.13),(-15.54,2.13)])
   for s in (-1,1):
    poly([(-15.55,s*1.98),(-15.149,s*1.98),(-15.149,s*2.54),(-15.55,s*2.54)])
  # Chamfer distance from obstacles, measured in hundredths of a metre.
  A=np.where(np.asarray(grid)==0,56,0).astype('i2');A[[0,-1],:]=0;A[:,[0,-1]]=0
  for _ in range(14):
   B=np.minimum(A,np.minimum(np.roll(A,1,0),np.roll(A,-1,0))+4)
   B=np.minimum(B,np.minimum(np.roll(A,1,1),np.roll(A,-1,1))+4)
   C=np.minimum(np.roll(A,1,0),np.roll(A,-1,0))
   A=np.minimum(B,np.minimum(np.roll(C,1,1),np.roll(C,-1,1))+6)
  img=Image.fromarray(np.uint8(np.where(A>=16,105+A*2,A*5)))
  if name in ('deck','bridge'):img.save(D/('upper.png' if upper else 'lower.png'))
  A=np.select([A>=24,A>=16,A>=12],[24,16,12],default=0)
  masks.append(dict(name=name,height=extra[name][3] if name in extra else None,left=left,w=W,h=H,rows=[[[int(i),int(row[i])] for i in np.flatnonzero(np.diff(row,prepend=-1))] for row in A]))
 masks[0]['steps']=steps
 print('Walkable hatch / locker lids:',len(steps))
 # run length encoding
 (D.parent/'前端'/'floors.json').write_text(json.dumps(masks,separators=(',',':')))
