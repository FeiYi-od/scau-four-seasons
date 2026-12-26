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
  if o.type!='MESH' or o.name.startswith(('摄影棚地面','Door_','Shell_Slide_')):continue
  m=o.data;f=np.empty(3*len(m.loop_triangles),dtype='i4');m.loop_triangles.foreach_get('vertices',f)
  p=np.empty(3*len(m.vertices),dtype='f4');m.vertices.foreach_get('co',p)
  P=p.reshape(-1,3)@np.array(o.matrix_world.to_3x3()).T+np.array(o.matrix_world.translation)
  tris.append((P*[1,-1,1])[f.reshape(-1,3)])
 np.save(D/'tri.npy',np.vstack(tris).astype('f4'))
 print('Written walk surfaces',len(tris))
else:
 from PIL import Image,ImageDraw
 T=np.load(D/'tri.npy');x,y,z=T.transpose(2,0,1)
 masks=[]
 for upper in (False,True):
  left=-26 if upper else -60
  W,H=(260 if upper else 3000),300
  grid=Image.new('L',(W,H),255);d=ImageDraw.Draw(grid)
  def uv(p):return [(round((a-left)*25),round((b+6)*25)) for a,b in p]
  def poly(p,v=0):d.polygon(uv(p),v)
  if upper:
   h=10.046
   poly([(-25.71,-2.74),(-22.75,-2.74),(-22.08,-3.34),(-17.07,-3.34),(-17.07,-2.59),(-16.16,-2.59),(-16.16,2.59),(-17.07,2.59),(-17.07,3.34),(-22.08,3.34),(-22.75,2.74),(-25.71,2.74)])
  else:
   profile=[(-58,.14),(-53,1.89),(-47,3.08),(-40,4.095),(-33,4.72),(-26,5.12),(-16,5.376),(-7,5.4),(10,5.4),(23,5.31),(34,5.03),(44,4.57),(50,4.13),(54,3.73),(56,3.41),(57.45,2.875),(58.54,2.05),(59,1.23)]
   poly([(a,b-.17) for a,b in profile]+[(a,.17-b) for a,b in profile[::-1]])
   h=np.where(x<-15.3,5.1+1.65*(np.maximum(0,-x-30)/29.25)**2,2.8+.37*(np.maximum(0,x-46)/13.25)**2)
   h=np.where((x>=-15.302)&(x<-12.605)&(np.abs(np.abs(y)-3.57)<.48),5.11-(x+15.296)*.859,h)
  dh=z-h
  ok=(dh.max(1)>.245)&(dh.min(1)<(1.76 if upper else 1.722))&(x.max(1)>left)&(x.min(1)<left+W/25)
  if not upper:ok &= ~((x.min(1)<-15.3)&(x.max(1)>-15.31)&(x.max(1)<-15.26))
  for tri in np.rint((T[ok,:,:2]-[left,-6])*25).astype(int).reshape(-1,6).tolist():d.polygon(tri,255)
  if not upper:
   poly([(-15.39,-6),(-15.25,-6),(-15.25,6),(-15.39,6)],255)
   for s in (-1,1):poly([(-15.41,s*3.26),(-12.6,s*3.26),(-12.6,s*3.88),(-15.41,s*3.88)])
  # Chamfer distance from obstacles, measured in hundredths of a metre.
  A=np.where(np.asarray(grid)==0,56,0).astype('i2');A[[0,-1],:]=0;A[:,[0,-1]]=0
  for _ in range(14):
   B=np.minimum(A,np.minimum(np.roll(A,1,0),np.roll(A,-1,0))+4)
   B=np.minimum(B,np.minimum(np.roll(A,1,1),np.roll(A,-1,1))+4)
   C=np.minimum(np.roll(A,1,0),np.roll(A,-1,0))
   A=np.minimum(B,np.minimum(np.roll(C,1,1),np.roll(C,-1,1))+6)
  img=Image.fromarray(np.uint8(np.where(A>=16,105+A*2,A*5)))
  img.save(D/('upper.png' if upper else 'lower.png'))
  A=np.select([A>=24,A>=16,A>=12],[24,16,12],default=0)
  masks.append(dict(left=left,w=W,h=H,rows=[[[int(i),int(row[i])] for i in np.flatnonzero(np.diff(row,prepend=-1))] for row in A]))
 # run length encoding
 (D.parent/'前端'/'floors.json').write_text(json.dumps(masks,separators=(',',':')))
