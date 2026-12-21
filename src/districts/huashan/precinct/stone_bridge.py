# SPDX-License-Identifier: GPL-3.0-only
# Blender 5.3. X follows way 613986242, Y faces east. Generate the bridge collection for export_huashan.py.
import bpy,sys,math,random,json
from pathlib import Path
from math import sin,cos,pi,sqrt,asin,atan2
from mathutils import Vector,Matrix
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
import parts as L
L.M={}
from parts import Part as P
# © OpenStreetMap contributors, ODbL. Use the mapped centre line and length.
geo = json.loads((root.parents[3] / "src/campus/terrain74/inputs/geo/base.json").read_bytes())
way = next(r for r in geo["roads"] if r["id"] == 613986242)
s = bpy.context.scene
a,b=map(Vector,way['xy'])
T=Matrix.Translation((*(a+b)/2,0))@Matrix.Rotation(atan2(b.y-a.y,b.x-a.x),4,'Z')
H=(a-b).length/2
sys.path.insert(0, str(root.parents[3] / "tools/gamekit"))
from huashan_bridge import HALF_WIDTH as W, SPAN as span, TOE, RISE as rise, SOFFIT, top
wall_start = span + .78
R=(span**2+rise**2)/(2*rise)
C=SOFFIT-R
alpha=asin(span/R)
def soffit(x):return C+sqrt(R*R-x*x)
def polar(t,offset):return (R+offset)*sin(t),C+(R+offset)*cos(t)
assert min(top(j/100)-soffit(j/100) for j in range(round(span*100)+1))>.75
assert abs(top(H)-.015)<1e-6
print("path",H*2,W*2,"crown",top(0)-soffit(0),"spring",soffit(span),flush=True)
rng=random.Random(32181)
def stone(k,v,low,scale,depth,rough=.77,metal=0):
 L.M[k]=L.material(k,v,rough,metal,0,(low,scale,depth))
for i,(t,l) in enumerate([(0xd3bda4,0x846e60),(0xd8cbbb,0x867462),(0xcbbbb0,0x756c69),(0xe4d7c1,0x918272),(0xc9b195,0x846858)]):
 stone('拱石'+str(i),t,l,(6,8,6),.016)
for i,(t,l) in enumerate([(0x817467,0x443a36),(0x948275,0x685849),(0x7d827a,0x50514a),(0xb39e85,0x7f705f),(0x988979,0x514b4a),(0x978273,0x55493d)]):
 stone('垒石'+str(i),t,l,(4,5,6),.029)
stone("灰缝",0x74695e,0x322c26,(22,22,22),.006)
stone("湿痕",0x544f3e,0x262d23,(5,7,19),.022)
stone("路面",0xcabcaa,0x837564,(35,25,20),.005)
stone("压顶",0xe8ddc6,0x94897b,(11,11,11),.007)
stone("石柱",0xe3d5ba,0x998472,(16,13,9),.011)
stone("铁链",0x5c4735,0x181c1e,(19,21,26),.002,.46,.69)
stone("青苔",0x66703a,0x252b13,(6,7,12),.013)
L.COL=bridge=bpy.data.collections.new('星湖｜单孔石拱桥 · 独立试样')
s.collection.children.link(bridge)
def finish(p):
 obj=p.finish()
 obj.matrix_world=T
 return obj
def extrude(p,outline,y1,y2,k):
 n=len(outline)
 verts=[(x,y,z) for y in (y1,y2) for x,z in outline]
 faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
 for i in range(n):
  j=(i+1)%n
  faces.append((i,i+n,j+n,j))
 p.add(verts,faces,k)
def band(p,a,b,f,g,y1,y2,k):
 extrude(p,[(a,f(a)),(b,f(b)),(b,g(b)),(a,g(a))],y1,y2,k)
def ash():return '拱石'+str(rng.randrange(5))
def rubble():return '垒石'+str(rng.randrange(6))

p=P('01  拱腹 · 通长石券与灰缝',.003)
q=P('02  券脸 · 39 道放射形楔石',.009)
for i in range(39):
 lo=alpha*(2*i/39-1);hi=alpha*(2*(i+1)/39-1)
 band(p,R*sin(lo),R*sin(hi),lambda x:soffit(x)+.023,lambda x:top(x)-.094,-W,W,'灰缝')
 t0,t1=lo+.00050,hi-.00050
 for k in range(4):
  y=-W+k*W/2
  extrude(q,[polar(t0,0),polar(t1,0),polar(t1,.13),polar(t0,.13)],y+.004,y+W/2-.004,ash())
 for sign in (-1,1):
  thickness=.46 if i!=19 else .515
  y1,y2=sorted((sign*(W-.019),sign*(W+.096+rng.uniform(-.008,.009))))
  extrude(q,[polar(t0,-.008),polar(t1,-.008),polar(t1,thickness),polar(t0,thickness)],y1,y2,ash())
  a1=polar(t0,.459)[0];b1=polar(t1,.459)[0]
  def crown(t):return C+sqrt((R+.459)**2-t*t)
  band(p,a1,b1,crown,lambda u:top(u)-.132,*sorted((sign*(W-.008),sign*(W+.025))),ash())
finish(p);finish(q)
p=P('03  桥台 · 垂直拱脚和浸水基座',.012)
for d in (-1,1):
 for j in range(6):
  y=-2.4+j*.244
  p.box(d*(span+0.38),0,y+.120,.79,2*W+.19,.234,'湿痕' if j<=2 else ash())
 p.box(d*(span+0.37),0,-.997,.84,2*W+.28,.142,'垒石1')
 p.box(d*(span+0.42),0,-1.86,.98,2*W+.35,.17,'湿痕')
 for j in range(3):
  base=-.93+j*.266
  p.box(d*(span+0.42),0,base+.129,.78,2*W+.06,.258,ash())
 p.box(d*(span+0.73),0,-1.166,.48,2*W+.31,2.128,'拱石1')
 for j in range(8):
  dx=(TOE-span)/8
  a1,b1=sorted((d*(span+j*dx),d*(span+(j+1)*dx)))
  band(p,a1,b1,lambda x:-.145,lambda x:top(x)-.098,-W-.03,W+.03,"拱石1")
 for y in [-W-.15,W+.15]:
  p.box(d*(span+0.726),y,-1.06,.322,.15,2.136,"拱石1")
finish(p)

def wall(p,x1,x2,width,head):
 for sign in [-1,1]:
  for row in range(8):
   z0=-2.40+row*.291
   x=x1
   while x<x2-.06:
    nxt=min(x2,x+rng.uniform(.39,.92))
    if x2-nxt<.22:nxt=x2
    z1=z0+.277
    y=sign*(width+rng.uniform(.018,.076))
    side=sign*(width-.04)
    k='湿痕' if row<=1 else rubble()
    t=rng.uniform(.018,.068)
    pts=[(x+.008+t,z0),(nxt-.045,z0+.006),(nxt-.006,z0+.045),(nxt-.015,z1-.046),(nxt-.065,z1),(x+.049,z1-.002),(x+.006,z1-t),(x+.006,z0+.053)]
    extrude(p,pts,min(y,side),max(y,side),k)
    x=nxt
p=P('04  两岸石砌翼墙 · 错缝与水线',.008)
for sign in (-1,1):
 lo,hi=sorted([sign*wall_start,sign*H])
 p.box((lo+hi)/2,0,-1.3,hi-lo,2*W+.76,2.4,'灰缝')
 wall(p,lo,hi,W+.38,0)
 p.box(sign*(wall_start+.24),0,-1.24,.19,2*W+.88,2.35,'垒石2')
 p.box(sign*(wall_start+.16),0,-1.886,.4,2*W+1.04,.155,'湿痕')
 for i in range(11):
  x=sign*(wall_start+(H-wall_start)*(i+.5)/11)
  p.box(x,0,-.132,(H-wall_start)/11-.01,2*W+1.0,.112,ash())
  for yy in [-W-.319,W+.319]: p.box(x,yy,-.036,(H-wall_start)/11-.01,.363,.11,'压顶')
finish(p)
p=P('05  桥面石板 · 分块压顶',.005)
for i in range(66):
 x0=H*(i/33-1);x1=H*((i+1)/33-1)
 for k in range(4):
  a=-W+k*W/2
  band(p,x0+.002,x1-.002,lambda x:top(x)-.148,top,a+.002,a+W/2-.002,'路面')
 for d in [-1,1]:
  band(p,x0+.004,x1-.004,lambda x:top(x)-.149,lambda x:top(x)+.042,*sorted((d*(W-.198),d*(W+.142))),'压顶')
finish(p)
p=P('06  石望柱 · 束脚圆帽',.006)
q=P('07  双道垂链 · 交错链环',0)
def chain(a,b):
 v=b-a; length=v.length
 n=int(length/.074)
 def at(t):return a+v*t-Vector((0,0,.59*t*(1-t)))
 for i in range(n):
  t=(i+.5)/n; h=at(t);u=(at(t+.01)-at(t-.01)).normalized()
  w=Vector((0,1,0)) if i%2 else u.cross(Vector((0,1,0))).normalized()
  nrm=u.cross(w)
  pts=[];faces=[]
  for k in range(12):
   f=k*pi/6
   c=h+u*(.047*cos(f))+w*(.020*sin(f))
   normal=(u*(.02*cos(f))+w*(.047*sin(f))).normalized()
   for j in range(6):
    th=j*pi/3
    pts.append(c+.0068*(normal*cos(th)+nrm*sin(th)))
    b0=6*k; b1=6*((k+1)%12)
    faces.append((b0+j,b1+j,b1+(j+1)%6,b0+(j+1)%6))
  q.add(pts,faces,'铁链')
for d in (-1,1):
 y=d*W
 for i in range(23):
  x=(i-11)*(H-.14)/11
  z=top(x)+.035
  for z0,z1,r0,r1 in [(0,.079,.144,.144),(.079,.118,.143,.115),(.118,.951,.115,.108),(.951,.971,.112,.112),(.971,1.014,.112,.086),(1.014,1.035,.086,.054)]:
   p.bar((x,y,z+z0),(x,y,z+z1),r0,'石柱',12,r1)
  for h in [.49,.876]:
   p.bar((x-.13,y,z+h),(x+.13,y,z+h),.023,'铁链',8)
   if i:chain(Vector((prev+.115,y,top(prev)+.035+h)),Vector((x-.115,y,z+h)))
  prev=x
finish(p);finish(q)

for i,(col,low) in enumerate([(0x5b8039,0x254723),(0x689e44,0x355426),(0xc43a4d,0x811031),(0xf37992,0xbe364f),(0xc92a68,0xa9062a)]):
 stone('花'+str(i),col,low,(44,44,44),.002)
p=P("08  两端花槽与花丛",.002)
for d in [-1,1]:
 for side in [-1,1]:
  y=side*(W+.315)
  for j in range(5):
   x=d*(H-5.315+j*1.02)
   p.pad(x,y,.17,1,.336,.299,.033,"垒石1")
   p.pad(x,y,.309,1.007,.352,.052,.031,"压顶")
   for k in range(18):
    cx=x+rng.uniform(-.50,.5);cy=y+rng.uniform(-.125,.125)
    cz=rng.uniform(.404,.564)
    p.bar((cx,cy,.324),(cx,cy,cz),.006,'花0',5)
    for j2 in range(9):
     ang=j2*2.4
     u=Vector((cos(ang),sin(ang),0));v=Vector((-sin(ang),cos(ang),0));a=Vector((cx,cy,cz-.04-j2*.01))
     b=a+u*rng.uniform(.07,.139)+Vector((0,0,rng.uniform(-.033,.054)))
     c=(a+b)*.5
     p.add([a,c+.032*v,b,c-.032*v,c+Vector((0,0,.018))],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],'花'+str(j2%2))
    for j2 in range(5):
     t=j2*1.256
     p.bar((cx,cy,cz),(cx+.046*cos(t),cy+.046*sin(t),cz+.037),.006,'花'+str(rng.randrange(2,5)),6,.033)
finish(p)
for o in bridge.objects:
 assert not o.data.validate(clean_customdata=False),o.name
print("Meshes checked",len(bridge.objects),sum(len(o.data.polygons) for o in bridge.objects),flush=True)


# Reopen once before exporting. Blender normalizes object transforms on load.
if "--" in sys.argv:
    output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    if output.suffix != ".blend" or output.exists():
        raise ValueError("Choose a new .blend path for the isolated bridge.")
    bpy.ops.wm.save_as_mainfile(filepath=str(output), compress=True)
