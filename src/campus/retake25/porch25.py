# SPDX-License-Identifier: GPL-3.0-only
"""West portico. Reconstruct bent iron and bracket painting from the campus newspaper front elevation."""
import bpy
from math import pi, sin,cos,tau
from random import Random
from clocktower import lm
from avenue24 import dust
D=bpy.data
def apply():
 port=D.objects['校史馆 ∙ 石阶、廊柱与飞檐彩画']
 group=port.users_collection[0]
 color={'退色花青':('555876',.76,.01),'暖金地':('ae783d',.63,.04),'描粉':('f0dcb0',.78,.01),'旧金':('d4a855',.53,.13),'墨漆':('362d28',.48,.12),'门筋':('6b5a4f',.46,.16),'绿心':('68704e',.68,.01),'香槟石':('ebd7b2',.84,0),'后堂':('211c20',.46,.01)}
 lm.LOOK.update(color)
 for k in color:
  mat=lm.shader(k);dust(mat,6.,107)
  for nd in mat.node_tree.nodes:
   if nd.type=='BUMP':nd.inputs['Distance'].default_value=.0019
 def commit(s):
  s.push()
  a=D.objects['校史馆 ∙ '+s.title];a.matrix_world=port.matrix_world.copy()
  a['照片参照']='华农校报 2022-06-30 张嘉雯。花饰线形与实际尺寸依立面比例估计'
  return len(s.faces)
 s=lm.Section('门窗 · 斗纹铁花与明窗','geo',group)
 # Inside the porch. The extant window bars are part of a different mesh.
 s.slab(0,-1.516,2.68,.095,5.975,7.47,'后堂')
 for i in range(9):
  x=(i-4)*.326
  s.slab(x,-1.586,.052 if i%4==0 else .027,.069,5.982,7.456,'墨漆')
 for k in range(6):
  z=6.004+k*.286
  s.slab(0,-1.584,2.676,.057,z-.019,z+.019,'墨漆')
 for w,lo,hi,y,c in [(3.02,4.352,5.635,-1.843,'砂岩'),(2.911,4.412,5.544,-1.872,'香槟石'),(2.752,4.473,5.413,-1.879,'石英')]:
  for z in (lo,hi):s.slab(0,y,w+.074,.036,z-.025,z+.025,c)
  for a in (-1,1):s.slab(a*w/2,y,.057,.036,lo,hi,c)
 def grill(x0,x1,z0,z1):
  y=-1.942
  s.slab((x0+x1)/2,y+.028,x1-x0,.021,z0,z1,'后堂')
  for x in [x0,x1]:s.slab(x,y,.041,.038,z0,z1,'墨漆')
  for z in [z0,z1]:s.slab((x0+x1)/2,y,x1-x0,.038,z-.023,z+.023,'墨漆')
  for side in [-1,1]:
   for i in range(-14,32):
    b=i*.103+z0
    lo=max(x0,min(x0+(z0-b)/(.556*side),x0+(z1-b)/(.556*side)))
    hi=min(x1,max(x0+(z0-b)/(.556*side),x0+(z1-b)/(.556*side)))
    def P(x):return(x,y-.009,b+(x-x0)*side*.556)
    if hi>lo+.004:s.wire(P(lo),P(hi),.010,'门筋',6)
 s.slab(0,-1.896,2.579,.052,3.577,4.352,'墨漆')
 for x0,x1 in [(-1.159,-.774),(-.533,.533),(.774,1.159)]:grill(x0,x1,3.692,4.237)
 for a in [-1,1]:grill(a*1.061-.188,a*1.061+.188,1.966,3.438)
 n=commit(s)
 for ob in D.objects:
  if ob.name.startswith('五号楼 · 五开间彩梁与金线'):ob.hide_render=True;ob.hide_set(True)
 s=lm.Section('藻饰 · 花心、旋纹与垂花','geo',group)
 rng=Random(624)
 def curve(p,y,r,c):
  s.link([(x,y,z) for x,z in p],r,c,5)
 def lotus(x,z,R,y,p=12):
  phase=rng.uniform(0,tau)
  for j in range(p):
   a=phase+j*tau/p;pts=[]
   for t in range(13):
    theta=t*tau/12
    u=R*(.643+.333*cos(theta));v=R*(.13*sin(theta)+.052*sin(2*theta))
    pts.append((x+u*cos(a)-v*sin(a),z+v*cos(a)+u*sin(a)))
   curve(pts,y,.0084,'描粉')
  for r,c in ((.34,'旧金'),(.21,'描粉')):
   curve([(x+r*R*cos(tau*j/24),z+r*R*sin(tau*j/24)) for j in range(25)],y-.004,.010,c)
  s.wire((x,y+.007,z),(x,y-.011,z),.179*R,'暖金地',12)
 # Painted longitudinal members with slim, slightly raised gilding.
 for a,b in zip((-9.30,-6.535,-2.31,2.31,6.535),(-6.535,-2.31,2.31,6.535,9.30)):
  x=(a+b)/2;w=b-a-.675;h=min(1.,w/3.822)
  s.slab(x,-6.045,w,.072,7.246,7.842,'退色花青')
  for z in (7.246,7.838):s.slab(x,-6.09,w,.031,z-.026,z+.025,'旧金')
  s.slab(x,-6.083,.92*h,.014,7.335,7.778,'绿心')
  for d in (-1,1):
   curve([(x+d*h*k,7.555+f) for k,f in [(0,-.221),(.4,-.221),(.542,-.126),(.606,0),(.542,.125),(.425,.226),(0,.226)]],-6.098,.014,'旧金')
   for i in range(2):
    dx=(.90+.611*i)*h;lotus(x+d*dx,7.541,.263*h,-6.098,12)
    for e in [-1,1]:
     cx=x+d*(dx-.296*h)
     curve([(cx+d*h*(.128-.00145*j)*cos(j*.256),7.544+e*h*(.135+(.126-.00145*j)*sin(j*.256))) for j in range(43)],-6.095,.009,'描粉')
   for inset in (.019,.064,.099):
    curve([(x+d*(w/2-inset),7.268),(x+d*(w/2-inset-.15),7.54),(x+d*(w/2-inset),7.82)],-6.109,.013,'旧金')
 for x in (-9.30,-6.535,-2.31,2.31,6.535,9.30):
  s.slab(x,-6.097,.652,.077,6.926,7.862,'暖金地')
  s.slab(x,-6.14,.555,.019,6.99,7.812,'退色花青')
  for z in (7.196,7.617):lotus(x,z,.208,-6.156,13)
  for d in (-1,1):
   p=[(.29,7.227),(.29,6.781),(.543,6.804),(.625,6.962),(.739,6.947),(.875,7.041),(1.06,7.024),(1.23,7.227)]
   s.sweep([[(x+d*u,y,v) for u,v in p] for y in [-6.023,-5.797]],'暖金地')
   curve([(x+d*u,v) for u,v in p],-6.041,.018,'描粉')
   curve([(x+d*u,v) for u,v in [(.37,6.857),(.507,6.892),(.55,7.035),(.723,7.080),(.829,7.128),(1.09,7.109)]],-6.040,.024,'退色花青')
 return dict(transom=n,motifs=commit(s))
