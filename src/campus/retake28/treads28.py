# SPDX-License-Identifier: GPL-3.0-only
"""Return stair and paving to the actual diagonal line of the pool facade.
All computations in master world coordinates. Point-contact check runs separately.
"""
import bpy,bmesh,math,random
from mathutils import Vector as V
from plaza28 import Part,finish,TITLE
D=bpy.data;tag='三馆 · 28 幕墙收边及踏步'
normal=V((49.,29.15,0)).normalized()
ref=V((46.85,-552.50,0.))
def left(y,delta=0):return ref.x+(-1.409+delta-normal.y*(y-ref.y))/normal.x
def trim(o):
 m=o.data;M=o.matrix_world
 bm=bmesh.new();bm.from_mesh(m)
 n=len(bm.verts)
 r=bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),plane_co=M.inverted()@(ref-normal*1.409),plane_no=(M.to_3x3().transposed()@normal).normalized(),dist=.00035,clear_inner=True,clear_outer=False)
 cut=[e for e in r['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
 if cut and o.name==TITLE:
  fs=bmesh.ops.holes_fill(bm,edges=cut,sides=0)['faces']
  for f in fs:
   if (M.to_3x3()@f.normal).dot(normal)>0:f.normal_flip()
 bm.to_mesh(m);bm.free();m.update()
 assert len(m.vertices)>0
 clear=min((M@v.co-ref).dot(normal)+1.58 for v in m.vertices)
 assert clear>.164,(o.name,clear)
 return dict(before=n,after=len(m.vertices),glass_separation=clear)
def apply():
 if tag in D.collections:return {'exists':True}
 col=D.collections.new(tag);D.objects[TITLE].users_collection[0].children.link(col)
 rep={n:trim(D.objects[n]) for n in (TITLE,'入口 · 斜切锈钢花池及压边','入口 · 台阶旁的沿阶草')}
 m=Part('三馆 · 五级麻石与防滑刻槽')
 dark=finish('深缝砂浆','504f49',.89,.017,'80796c')
 grey=finish('烧面浅石','92938f',.726,.011,'b9b5a9')
 pt=finish('踢脚氧化铝','5b5e60',.46,.61,'777978')
 steel=finish('喷砂不锈钢','959796',.46,.581,'b4b4ae')
 # 5 x .128 rise, .36 in plan. Tread bars and scored breaks do not extend inside the curtain wall.
 for j in range(5):
  y=-548.456+.36*j;z=.239+.128*j
  for k in range(3):
   start=y+.046+.023*k
   m.box(left(start,.035),47.677,start,start+.009,z-.00155,z+.001,dark)
  x=47.7-1.147
  while x>left(y)+.064:
   m.box(x,x+.005,y,y+.285,z-.002,z+.0013,dark)
   m.box(x,x+.006,y+.032,y+.037,z-.131,z-.017,dark)
   x-=1.147
  def band(t,w):
   def p(Y,Z):return (left(Y,w),Y,Z)
   return [p(y,.099),p(y+.36,.099),p(y+.36,t),p(y,t)]
  m.solid(band(z+.155,-.123),band(z+.155,.025),pt)
  m.rod((left(y),y,z+.155),(left(y+.36),y+.36,z+.155),.012,.012,steel)
 # Metal flashing between the slanted window wall and the landing.
 def end(y):
  return [(left(y,x),y,z) for x,z in [(-.134,.204),(-.134,.856),(.0,.856),(.0,.204)]]
 m.solid(end(-546.657),end(-543.083),pt)
 # Small drainage joints, no lettering placed on a guessed entrance.
 for j in range(9):
  y=-546.51+j*.393
  m.box(left(y,.035),47.69,y,y+.004,.754,.758,dark)
 m.build(col,.0012)
 # Inlaid base against the turf, fine irregularity along the line where strips of sod meet.
 curb=Part('题名 · 收边和轮廓小灯座')
 for j in range(9):
  x=47.72+j*.933
  curb.box(x,x+.925,-548.463,-548.394,.062,.122,grey)
 for x in (49.23,51.955,54.56):
  curb.box(x-.223,x+.223,-548.466,-548.391,.096,.13,pt)
  curb.box(x-.199,x+.199,-548.462,-548.397,.13,.135,steel)
 curb.build(col,.0019)
 return rep
