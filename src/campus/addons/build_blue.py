# SPDX-License-Identifier: MIT
"""R57 · 小蓝（哈啰） · editable campus bike, metres, +X front, +Z up.

    blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
      -P build_blue.py -- --out build/bikes

Keep bike_signs.py next to this file. All bicycle parts are constructed from
geometry here. Generated decals use the small stroke sketches by default.
An optional --font FILE controls the typeface. No font file is embedded.
Brand names, school emblems and marks belong to their respective owners.
No machine-readable payment or identification code is reproduced.
Use --green to build the green decal variant without the raised sign.
"""
import argparse
import sys
import runpy
from pathlib import Path
import bpy

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError('Use Blender background mode with a blank startup file.')
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--out', type=Path, required=True, help='Directory for the blend and dimension report')
parser.add_argument('--font', type=Path, help='Optional local typeface with simplified Chinese coverage')
parser.add_argument('--green', action='store_true', help='Green decal variation of the same bike')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
out = args.out.expanduser().resolve()
out.mkdir(parents=True, exist_ok=True)
model = 'green' if args.green else 'blue'
destination = out/(model+'.blend')
metadata = out/(model+'.json')
if destination.exists() or metadata.exists():
    raise FileExistsError('Output already exists. Select another --out directory.')
font_path = args.font.expanduser().resolve(strict=True) if args.font else None
if font_path is None:
    lettering = runpy.run_path(str(Path(__file__).with_name('bike_signs.py')))['lettering']

import math,json
from math import pi,tau,sin,cos,sqrt,radians
from mathutils import Vector as V,Matrix
from mathutils.geometry import tessellate_polygon
D=bpy.data
assert not D.filepath,'Run only on a blank, unsaved Blender session.'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.unit_settings.system='METRIC';sc.unit_settings.scale_length=1
root=D.collections.new('小蓝 · 哈啰');sc.collection.children.link(root)
M={}
def mat(name,code,r,m=0,grain=0):
 a=D.materials.new('蓝57 · '+name);a.use_nodes=True
 v=tuple(((i/255+.055)/1.055)**2.4 for i in bytes.fromhex(code))
 a.diffuse_color=(*v,1);t=a.node_tree;bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
 b=bs.inputs;b['Base Color'].default_value=(*v,1);b['Roughness'].default_value=r;b['Metallic'].default_value=m
 if r<.35:b['Coat Weight'].default_value=.29;b['Coat Roughness'].default_value=.144
 if grain:
  t1=t.nodes.new('ShaderNodeTexNoise');t1.location=(-550,30);t1.inputs['Scale'].default_value=grain;t1.inputs['Detail'].default_value=2
  geo=t.nodes.new('ShaderNodeTexCoord');geo.location=(-780,20);t.links.new(geo.outputs['Object'],t1.inputs[0])
  q=t.nodes.new('ShaderNodeBump');q.location=(-250,-50);q.inputs['Distance'].default_value=.00038;q.inputs['Strength'].default_value=.32
  t.links.new(t1.outputs[0],q.inputs['Height']);t.links.new(q.outputs['Normal'],b['Normal'])
 M[name]=a
for row in [('胎','181b20',.73,0,450),('胎纹','1f2328',.68),('铝','9fa9b2',.26,.72),('钢','526174',.32,.77),('毂','252933',.29,.58),('亮黑','161c25',.245,.24),('壳','384450',.44,.06,710),('垫','1f2531',.36,0,880),('边','121722',.38),('蓝','007bdf',.264,.16),('蓝影','046fcb',.29,.09),('青','00b3fa',.29),('白','f5fafb',.35),('灯','e0efef',.16,.29),('绿','82ffcb',.24),('橙','ffa326',.24),('红','d71e31',.22,.24),('灯芯','ff4f30',.17),('屏','06191f',.13,.27),('文','074684',.38),('黄','ffda34',.31),('翠','00b686',.4)]:
 mat(*row)
names=list(M);verts=[];faces=[];ids=[];smooth=[]
def F(v,k,s=False):
 faces.append(v);ids.append(names.index(k));smooth.append(s)
def skin(grid,k,loop=False,caps=False,sm=True):
 i=len(verts);n=len(grid[0]);l=len(grid)
 for row in grid:verts.extend(row)
 for a in range(l if loop else l-1):
  j=i+a*n;h=i+((a+1)%l)*n
  for b in range(n):
   t=(b+1)%n;F((j+b,j+t,h+t,h+b),k,sm)
 if caps:F(tuple(range(i+n-1,i-1,-1)),k);F(tuple(range(i+(l-1)*n,i+l*n)),k)
def emit(label,bevel=0):
 if not verts:return
 name='蓝57 · '+label
 mesh=D.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
 for m in M.values():mesh.materials.append(m)
 mesh.polygons.foreach_set('material_index',ids);mesh.polygons.foreach_set('use_smooth',smooth)
 ob=D.objects.new(name,mesh);root.objects.link(ob)
 if bevel:
  mod=ob.modifiers.new('注塑圆角','BEVEL');mod.width=bevel;mod.segments=3;mod.angle_limit=.65;mod.harden_normals=True
  mod=ob.modifiers.new('倒角法线','WEIGHTED_NORMAL');mod.keep_sharp=True
 verts.clear();faces.clear();ids.clear();smooth.clear()
def tube(points,r,k,N=10,loop=False):
 pts=[V(x) for x in points];grid=[];U=None
 for i,p in enumerate(pts):
  d=(pts[(i+1)%len(pts)] if loop or i+1<len(pts) else p)-(pts[i-1] if loop or i else p);d.normalize()
  if U is None:U=d.orthogonal().normalized()
  else:U=(U-d*U.dot(d)).normalized()
  W=d.cross(U);rad=r[i] if isinstance(r,list) else r
  grid.append([p+rad*(U*cos(tau*j/N)+W*sin(tau*j/N)) for j in range(N)])
 skin(grid,k,loop,not loop)
def T(a,b,r,k,n=12):tube([a,b],r,k,n)
def lerp(a,b,t):return V(a).lerp(V(b),t)
def cable(a,b,c,d,r,k='边',N=14):
 tube([V(a)*(1-t)**3+V(b)*3*t*(1-t)**2+V(c)*3*t*t*(1-t)+V(d)*t**3 for t in [i/N for i in range(N+1)]],r,k,8)
def rounded(w,h,r,n=6):
 return [(sx*(w*.5-r)+r*cos((q+j/n)*pi/2),sy*(h*.5-r)+r*sin((q+j/n)*pi/2)) for q,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))) for j in range(n+1)]
X=V((1,0,0));Y=V((0,1,0));Z=V((0,0,1))
def B(o,w,h,d,r,k,U=X,W=Y):
 # U x W is the extrusion normal.
 A=U.cross(W);o=V(o)
 skin([[o+u*U+v*W+s*A for u,v in rounded(w,h,min(r,min(w,h)*.495))] for s in (-d*.5,d*.5)],k,caps=True,sm=False)
def bolt(o,U,r=.008):
 o=V(o);T(o,o+U*.004,r*1.35,'钢',16);T(o+U*.003,o+U*.009,r,'铝',6);T(o+U*.009,o+U*.0096,r*.38,'毂',6)
def tor(x,R,y,a,b,k,N=64,Q=9):
 skin([[(x+(R+a*cos(tau*j/Q))*cos(tau*i/N),y+b*sin(tau*j/Q),.19+(R+a*cos(tau*j/Q))*sin(tau*i/N)) for j in range(Q)] for i in range(N)],k,True)
def radial(x,r,a,y=0):return V((x+r*cos(a),y,.19+r*sin(a)))
def drum(x,y,z):return x,y,.19+z
def RY(x,v,r,k,n=32):T((x,-v,.19),(x,v,.19),r,k,n)

def wheel(x,front):
 tag='前轮' if front else '后轮'
 tor(x,.154,0,.0348,.034,'胎',96,20)
 for s in [-1,1]:
  tor(x,.148,s*.033,.0018,.002,'胎纹')
  tor(x,.138,s*.03,.0014,.0016,'胎纹')
  tor(x,.133,s*.024,.004,.003,'钢')
 tor(x,.128,0,.008,.025,'毂',80)
 for j in range(72):
  a=tau*j/72
  for s in [-1,1]:
   # Offset shoulder sipes and continuous centreline.
   t=a+s*.032
   grid=[]
   for f in [0,.42,.83,1.08]:
    pts=[]
    for da,dr in [(-.032,-.002),(.032,-.002),(.032,.000),(-.032,.000)]:
     pts.append(radial(x,.154+(.036+dr)*cos(f),t+da+.044*f,s*.034*sin(f)))
    grid.append(pts if s==1 else pts[::-1])
   skin(grid,'胎纹',caps=True,sm=False)
 for s in [-1,1]:tor(x,.183,s*.019,.001,.001,'胎纹',72,6)
 emit(tag+'轮胎与轮辋')
 for j in range(6):
  a=tau*j/6
  for s in (-1,1):
   pts=[radial(x,r,a+s*q,0) for r,q in ((.032,0),(.072,.04),(.105,.129),(.128,.217))]
   tube(pts,[.0115,.0098,.0071,.0082],'毂',9)
 RY(x,.039,.035 if front else .089,'毂',48)
 for s in [-1,1]:
  def axle(lo,hi,r,k,n=24):T((x,lo*s,.19),(x,hi*s,.19),r,k,n)
  axle(.031,.042,.047 if front else .084,'亮黑')
  axle(.039,.046,.032 if front else .072,'壳')
  axle(.044,.064,.018,'钢');axle(.046,.052,.03,'毂')
  for j in range(6):
   z=tau*j/6
   a=radial(x,.025 if front else .062,z,.046*s);T(a,a+Y*s*.003,.0038,'钢',6)
  bolt((x,.078*s,.19),s*Y,.0105)
 tor(x,.12,0,.002,.012,'毂')
 T(radial(x,.105,.74),radial(x,.128,.74),.0028,'钢')
 emit(tag+'铸造辐条与'+('鼓刹' if front else '电机'))
 # Crown with curved sides and curled return at both lips.
 lo,hi=(51,192) if front else (17,164)
 cross=[(-.05,.198),(-.049,.213),(-.044,.22),(-.034,.225),(0,.228),(.034,.225),(.044,.22),(.049,.213),(.05,.198),(.046,.198),(.043,.213),(.032,.219),(0,.223),(-.032,.219),(-.043,.213),(-.046,.198)]
 grid=[]
 for i in range(41):
  a=radians(lo+(hi-lo)*i/40)
  grid.append([radial(x,r,a,y) for y,r in cross])
 skin(grid,'蓝',caps=True);emit(tag+'弧形蓝泥瓦')
def running():
 for s in [-1,1]:
  a=(.52,s*.061,.19);b=(.438,s*.058,.412)
  for i,j,r,k in [(0,.53,.021,'亮黑'),(.48,.587,.024,'壳'),(.58,.86,.015,'铝'),(.85,1,.022,'毂')]:
   T(lerp(a,b,i),lerp(a,b,j),r,k,18)
  T((.438,s*.058,.412),(.407,0,.448),.026,'毂')
  T((.52,s*.061,.19),(.405,s*.057,.222),.010,'蓝影')
  T((.414,s*.056,.22),(.464,s*.057,.323),.011,'蓝')
  c=lerp(a,b,.322)
  T(c+s*Y*.017,c+s*Y*.022,.025,'边',18)
  T(c+s*Y*.022,c+s*Y*.027,.021,'橙',22)
  T((-.522,s*.058,.19),(-.116,s*.058,.212),.023,'毂')
  T((-.51,s*.06,.195),(-.714,s*.048,.267),.021,'蓝')
  T((-.686,.045*s,.257),(-.673,.037*s,.339),.006,'毂')
  B((-.718,s*.044,.238),.09,.092,.029,.026,'蓝',X,Z)
  a=V((-.472,s*.059,.228));b=V((-.376,s*.059,.466));v=(b-a).normalized();u=v.cross(Y)
  T(a,b,.015,'铝')
  T(a,lerp(a,b,.44),.022,'壳')
  for f in [.067,.924]:
   T(a+(b-a)*f-v*.009,a+(b-a)*f+v*.009,.033,'毂',20)
  tube([a.lerp(b,.098+.791*i/153)+.026*(Y*sin(i*tau/17)+u*cos(i*tau/17)) for i in range(154)],.0056,'亮黑',8)
  for pt in (a,b):
   T(pt-Y*.018,pt+Y*.018,.022,'毂',16);bolt(pt+s*Y*.016,s*Y)
  T((-.52,s*.065,.19),(-.55,s*.071,.137),.007,'铝')
  cable((-.55,s*.071,.137),(-.447,s*.07,.107),(-.24,s*.064,.119),(-.132,s*.06,.21),.0028)
 B((-.754,0,.211),.055,.135,.016,.019,'蓝')
 B((-.771,0,.247),.09,.043,.009,.011,'红',Y,Z)
 emit('双后避震 · 前叉及后摇臂',.001)
 # axle, cranks and chaincase
 T((-.094,-.131,.202),(-.094,.131,.202),.022,'钢')
 for s in [-1,1]:
  a=V((-.094,s*.106,.202));b=a+s*V((.116,.004,-.058))
  T(a,b,.012,'钢')
  T(b,b+s*Y*.093,.009,'铝')
  for p in [-1,1]:
   B(b+s*Y*.063+X*.034*p,.02,.085,.022,.008,'胎')
   B(b+s*Y*.063+X*.045*p,.004,.055,.011,.001,'橙')
  for j in [-1,1]:B(b+s*Y*(.063+j*.036),.074,.015,.023,.006,'胎')
 B((-.284,-.077,.206),.404,.077,.025,.031,'壳',X,Z)
 T((-.094,-.093,.202),(-.094,-.055,.202),.054,'亮黑',28)
 # Standing on both tires with side stand planted on grade.
 T((-.225,.043,.203),(-.193,.105,.138),.017,'毂')
 T((-.193,.105,.138),(-.259,.22,.009),.011,'钢')
 B((-.262,.22,.005),.058,.031,.01,.009,'毂')
 bolt((-.192,.108,.139),Y)
 a=V((-.225,.077,.195));d=V((-.234,.182,.06))
 tube([a.lerp(d,j/90)+.007*(X*cos(tau*j/9)+V((0,.77,.63))*sin(tau*j/9)) for j in range(91)],.0018,'钢',6)
 emit('中轴脚蹬 · 侧撑与回位簧',.0017)
def body():
 # Rolled, low step-through chassis shells.
 path=[(-.282,.297,.086),(-.202,.277,.104),(-.145,.252,.112),(-.091,.238,.114),(.18,.238,.114),(.217,.242,.113),(.24,.254,.111),(.253,.278,.105),(.274,.344,.093),(.315,.473,.082),(.345,.548,.074)]
 for shift,k,r in [(-.022,'亮黑',.042),(.008,'壳',.036)]:
  grid=[]
  for i,(x,z,w) in enumerate(path):
   a=path[max(0,i-1)];b=path[min(len(path)-1,i+1)]
   d=V((b[0]-a[0],0,b[1]-a[1])).normalized();up=d.cross(Y)
   grid.append([V((x,0,z+shift))+t*Y+h*up for t,h in rounded(w*2,r*2,.022)])
  skin(grid,k,caps=True)
 for s in [-1,1]:
  B((.345,s*.057,.644),.177,.033,.028,.009,'壳',V((.306*s,0,-.952*s)).normalized(),V((-.952,0,-.306)).normalized())
  u=V((.306*s,0,-.952*s)).normalized()
  text('支付宝',(.33,s*.0712,.682),.016,u,u.cross(Y*-s),'白')
  text('哈啰',(.345,s*.0712,.635),.016,u,u.cross(Y*-s),'白')
 B((.053,0,.283),.333,.215,.016,.026,'胎')
 for i in range(13):B((-.093+i*.024,0,.292),.009,.18,.0034,.004,'垫')
 T((.418,0,.414),(.302,0,.753),.047,'亮黑',26)
 T((.383,0,.52),(.31,0,.748),.063,'壳',32)
 T((.39,0,.493),(.383,0,.518),.064,'边',32)
 emit('低跨踏板 · 防滑胶条及转向管',.0015)
 # Battery, seat bucket and lock hatch.
 B((-.276,0,.464),.339,.374,.213,.078,'蓝',X,Z)
 B((-.262,0,.453),.296,.338,.246,.072,'蓝',X,Z)
 B((-.406,0,.543),.138,.202,.194,.043,'蓝')
 B((-.255,0,.644),.327,.214,.044,.047,'蓝')
 B((-.255,0,.654),.325,.216,.012,.047,'边')
 for s in [-1,1]:
  T((-.196,.064*s,.22),(-.282,.064*s,.326),.016,'毂')
  T((-.367,.103*s,.608),(-.467,.111*s,.619),.011,'毂')
  cable((-.467,.111*s,.619),(-.502,.111*s,.631),(-.488,.112*s,.698),(-.513,.096*s,.702),.009,'亮黑')
 T((-.513,-.096,.702),(-.513,.096,.702),.009,'亮黑')
 B((-.48,0,.551),.073,.133,.035,.031,'亮黑',Y,Z)
 B((-.499,0,.554),.051,.115,.016,.025,'红',Y,Z)
 for i in range(8):B((-.508,0,.518+i*.01),.036,.003,.002,.001,'灯芯',Y,Z)
 for j in [-1,1]:
  for n in range(4):B((-.477,j*(.047+n*.011),.486),.004,.046,.005,.001,'钢',Y,Z)
 emit('换电箱体 · 车尾灯与护把',.004)
 # Upholstered saddle profile.
 grid=[]
 for z,w,d,dx in [(.658,.344,.236,0),(.665,.36,.253,0),(.684,.372,.26,0),(.724,.362,.254,-.004),(.752,.338,.238,-.008),(.767,.29,.194,-.016),(.771,.186,.12,-.014)]:
  ring=[]
  for x,y in rounded(w,d,.057,9):
   ring.append((-.256+x+dx,y*(1-.19*sin(8*x)),z+.008*cos(18*x+.7)-.014*x))
  grid.append(ring)
 skin(grid,'垫',caps=True)
 tube(grid[1],.0024,'边',7,True)
 emit('皮纹单座与滚边')

def perforated(PP,edge,holes,k):
 # Exact polygonal apertures through the flared basket walls.
 loops=[edge]+holes
 def orientation(loop):
  return sum(a*d-b*c for (a,b),(c,d) in zip(loop,loop[1:]+loop[:1]))
 loops=[ring if (orientation(ring)>0)==(i==0) else ring[::-1] for i,ring in enumerate(loops)]
 poly=[[V((a,b,0)) for a,b in q] for q in loops]
 tri=tessellate_polygon(poly)
 first=len(verts);L=sum(map(len,loops))
 for side in [-1,1]:verts.extend([PP(x,y,side*.0028) for ring in loops for x,y in ring])
 for a,b,c in tri:
  F((first+c,first+b,first+a),k)
  F((first+L+a,first+L+b,first+L+c),k)
 for ring in loops:
  for j in range(len(ring)):
   a=first+j;b=first+(j+1)%len(ring);F((a,b,b+L,a+L),k)
  first+=len(ring)
def basket():
 for s in (-1,1):
  # actual slots in tapered sidewalls
  def P1(a,b,d):return (.56+s*a,s*(.124+.24*b+d),.476+b)
  holes=[[(s*(x+f+.9*v),v+z) for f,v in rounded(.040,.022,.009,4)] for x,z in [(-.083,.104),(.012,.104),(.084,.104),(.057,.048),(-.044,.048)]]
  perforated(P1,[(s*a,b) for a,b in ((-.117,0),(.116,0),(.156,.146),(-.158,.146))],holes,'壳')
  def P2(a,b,d):return (.56+s*(.117+.28*b+d),-s*a,.476+b)
  holes=[]
  for j in (-1,0,1):
   for h in [.041,.107]:
    if not j and s<0:continue
    holes.append([(j*.087+t+.49*v,h+v) for t,v in rounded(.04,.027,.009,4)])
  perforated(P2,[(-.123,0),(.123,0),(.16,.146),(-.16,.146)],holes,'壳')
  T((.42,s*.082,.473),(.474,s*.079,.461),.008,'毂')
  T((.388,s*.037,.419),(.538,s*.078,.474),.008,'毂')
  T((.399,s*.038,.425),(.428,s*.063,.552),.007,'毂')
  bolt((.4,s*.078,.577),-X,.006)
 B((.562,0,.476),.236,.253,.013,.011,'壳')
 tube([(.56+x,y,.623) for x,y in rounded(.317,.319,.009,4)],.0065,'亮黑',8,True)
 for x in (-1,1):
  for y in (-1,1):T((.56+x*.117,.123*y,.476),(.56+x*.158,.158*y,.622),.006,'壳')
 for i in range(7):B((.563,(i-3)*.033,.484),.219,.008,.005,.003,'边')
 emit('车篮 · 贯通排水孔与安装架',.0013)
def bars():
 T((.311,0,.724),(.272,0,.843),.037,'亮黑',32)
 T((.307,0,.743),(.298,0,.767),.044,'边',32)
 for s in [-1,1]:
  def handle(f):return V((.276-.059*f,.30*f*s,.896-.018*f))
  tube([(.272,0,.798),(.272,.052*s,.816),(.268,.074*s,.823),(.264,.086*s,.84),(.260,.093*s,.868),(.257,.102*s,.882),(.25,.116*s,.889),handle(.49),handle(.64)],.0128,'亮黑',17)
  tube([handle(f) for f in (.544,.61,.638)],[.026,.029,.024],'蓝',24)
  for j in range(18):
   q=V((.022*cos(j*tau/18),.004*cos(j*tau/18),.022*sin(j*tau/18)))
   T(handle(.554)+q,handle(.609)+q*1.18,.0025,'青')
  tube([handle(f) for f in (.636,.68,.963,.99,1)],[.023,.022,.0205,.022,.019],'胎',18)
  for i in range(23):
   t=.683+i*.0121;a=handle(t);b=handle(t+.005)
   T(a,b,.0224-i*.00006,'壳',16)
  T(handle(1),handle(1.005),.016,'边',20)
  a=handle(.515)+.038*X-.008*Z
  B(handle(.5)+.024*X,.078,.047,.032,.014,'毂')
  B(handle(.5)+.044*X+.016*Z,.025,.027,.001,.004,'黄')
  bolt(handle(.5)+.011*X+.016*Z,Z,.004)
  T(a-.014*Z,a+.022*Z,.009,'亮黑',16);bolt(a+.019*Z,Z,.005)
  cable(a,a+.048*X+.006*s*Y,a+.024*X+.082*s*Y,a+.024*X+.118*s*Y,.006,'毂')
  T(a+.022*X+.115*s*Y,a+.023*X+.118*s*Y,.009,'边')
  cable(a+.003*Z,(.392,.095*s,.831),(.411,.063*s,.745),(.342,.034*s,.657),.0037)
  cable((.352,.038*s,.63),(.355,.093*s,.442),(.466,.112*s,.458),(.511,.062*s,.172),.0029)
  cable(handle(.6),(.158,.14*s,.821),(.219,.052*s,.888),(.242,.039*s,.843),.0022)
 emit('裸把、刹把、双侧线束及转把',.0013)
def dashboard():
 U=-Y;W=V((.987,0,.161)).normalized();N=U.cross(W);o=V((.269,0,.894))
 def q(x,z,d):return o+U*x+W*z+N*d
 def plate(x,z,d,a,b,t,r,k):B(q(x,z,d),a,b,t,r,k,U,W)
 # Hypoid rounded rectangle housing.
 grid=[]
 for d,b,r in [(-.142,.094,.035),(-.136,.105,.039),(-.125,.108,.042),(-.061,.109,.039),(-.049,.119,.039),(-.041,.124,.042),(-.008,.124,.042),(-.003,.119,.043),(.000,.11,.04)]:
  grid.append([q(x,y,d) for x,y in rounded(b,b*.945,r,8)])
 skin(grid,'蓝',caps=True)
 plate(0,0,.001,.109,.104,.003,.035,'青')
 plate(0,0,.003,.103,.096,.003,.033,'屏')
 plate(0,-.005,.005,.047,.047,.001,.005,'白')
 for i in range(7):
  for j in range(7):
   if abs(i-j)<2 or (3*i+4*j)%5>2:continue
   plate((i-3)*.005,-.005+(j-3)*.005,.0056,.004,.004,.0004,.0005,'文')
 for x,y in ((-.001,.004),(.001,-.005),(-.001,-.014)):plate(x,y,.0059,.012,.007,.0008,.001,'蓝影')
 for i in range(5):plate(-.015+i*.0074,-.033,.005,.006,.003,.001,.001,'绿' if i<3 else '钢')
 text('扫码用车',q(0,.029,.006),.009,U,W,'白')
 B((.334,0,.855),.05,.042,.006,.013,'白',Y,Z)
 text('H',(.338,0,.855),.044,Y,Z,'蓝')
 for s in [-1,1]:
  a=q(.054*s,0,-.091)
  T(a-.01*N,a+.01*N,.016,'壳',24);bolt(q(.053*s,-.027,-.103),s*Y,.005)
 emit('小蓝 · 短蓝表头与上扫码面',.001)
 # Low headlamp, below the basket
 B((.413,0,.445),.098,.052,.076,.022,'亮黑',Y,Z)
 B((.454,0,.445),.082,.043,.012,.016,'钢',Y,Z)
 B((.461,0,.445),.072,.035,.009,.015,'灯',Y,Z)
 for j in range(6):B((.466,-.025+j*.010,.445),.005,.024,.0015,.002,'白',Y,Z)
 emit('头灯及配光棱',.002)
 # Decorative fleet plaque. No real ID.
 if args.green:return
 T((.247,.137,.887),(.247,.137,.946),.004,'亮黑')
 B((.253,.137,.963),.123,.063,.005,.004,'蓝',Y,Z)
 B((.249,.137,.945),.025,.025,.004,.004,'亮黑',Y,Z)
 for i in [-1,1]:bolt((.256,.137+.054*i,.938),X,.002)
 text('哈啰出行',(.256,.137,.972),.013,Y,Z,'白')
 text('HN - SCAU',(.256,.137,.951),.016,Y,Z,'白')
 emit('车把识别牌',.0008)
def helmet():
 c=V((.562,.002,.568))
 def loc(theta,phi,k=1):
  return c+V((.129*k*sin(theta)*cos(phi),.112*k*sin(theta)*sin(phi),.132*k*cos(theta)-.012*k*cos(phi)*sin(theta)))
 edge=1.91
 grid=[[loc(t,tau*i/64) for i in range(64)] for t in [edge*(1-j/28) for j in range(28)]+[.002]]
 skin(grid,'青',caps=True)
 tube(grid[0],.006,'壳',12,True)
 # Helmet lower lip and side decoration.
 for s in [-1,1]:
  for u in [.10,.25]:
   tube([loc(.76+.20*j/14,s*(1.7+u+.13*j/14),1.005)for j in range(15)],.0042,'白')
   tube([loc(.96+.20*j/14,s*(1.83+u-.13*j/14),1.005)for j in range(15)],.0042,'白')
  a=loc(1.42,s*1.4);T(a-Y*.006,a+Y*.006,.013,'边',24)
  a=loc(1.42,s*1.4);T(a-Y*.007,a+Y*.007,.007,'铝',20)
 for s in [-1,1]:
  tube([loc(.51+j*.025,s*.5,1.002) for j in range(12)],.0035,'蓝影')
 skin([[loc(.26+j*.023,pi+x*.05,1.007)for x in range(-6,7)]+[loc(.26+j*.023,pi+x*.05,.996)for x in range(6,-7,-1)] for j in range(14)],'蓝',caps=True)
 for i in range(3):
  tube([loc(.28+i*.084,pi+t*.038,1.008)for t in range(-5,6)],.0013,'白')
 cable((.503,.106,.536),(.408,.17,.747),(.453,.091,.489),(.419,.061,.559),.0035)
 emit('随车 · 蓝盔与弹力绳')
def text(s,o,size,U,W,k):
 if not s.isascii() and font is None:
  points,faces=lettering(s)
  mesh=D.meshes.new('示意 · '+s)
  front=U.cross(W)
  vertices=[V(o)+(size*len(s)*x)*U+(size*.92*y)*W+(z*.0433333)*front for x,y,z in points]
  mesh.from_pydata(vertices,[],faces);mesh.update();mesh.materials.append(M[k])
  root.objects.link(D.objects.new('蓝57 · '+s,mesh))
  return
 q=D.curves.new('示意 · '+s,'FONT');q.align_x=q.align_y='CENTER';q.body=s;q.size=size;q.extrude=.00013
 if not s.isascii():q.font=font
 ob=D.objects.new('蓝57 · '+s,q);root.objects.link(ob);ob.location=o
 ob.rotation_euler=Matrix([U,W,U.cross(W)]).transposed().to_euler();q.materials.append(M[k])
 texts.append(ob)
def graphics():
 for s in [-1,1]:
  U=-s*X;W=Z;N=Y*s;o=V((-.265,0,.458))
  def q(a,b,d):return o+a*U+b*W+d*N
  def card(a,b,d,x,y,z,r,k):B(q(a,b,d),x,y,z,r,k,U,W)
  card(0,.003,.124,.292,.337,.012,.046,'蓝影')
  card(0,.003,.131,.288,.333,.009,.044,'蓝')
  card(0,.004,.136,.242,.272,.001,.038,'翠' if args.green else '蓝')
  # Line-drawn campus mark
  for r in [.046,.042,.028]:
   tube([q(r*cos(i*tau/48),.045+r*sin(i*tau/48),.1367) for i in range(48)],.00085,'白',6,True)
  for j in range(4):
   tube([q(x,.045+y-j*.0027,.137) for x,y in ((-.027,0),(-.018,0),(0,.024),(.018,0),(.027,0))],.00084,'白',7)
  T(q(0,.045,.1365),q(0,.045,.1374),.004,'白',24)
  for j in [-1,1]:
   tube([q(x*j,.045+y,.1369) for x,y in ((.0017,-.019),(.0048,-.013),(.006,-.010),(.0061,-.007),(.0058,-.005))],[.0005,.003,.004,.004,.0027],'白',12)
  text('1909',q(0,.0225,.1373),.004,U,W,'白')
  for j in range(6):
   t=pi*.15+j*.14*pi
   text('华南农业大学'[j],q(-.035*cos(t),.045+.035*sin(t),.137),.007,U*cos(t-pi/2)-W*sin(t-pi/2),W*cos(t-pi/2)+U*sin(t-pi/2),'白')
  text('华南农业大学',q(0,-.027,.137),.029,U,W,'白')
  text('SOUTH CHINA AGRICULTURAL UNIVERSITY',q(0,-.052,.137),.0079,U,W,'白')
  text('安全骑行',q(0,-.09,.137),.012,U,W,'白')
  B((-.271,s*.141,.283),.328,.023,.017,.007,'白',U,W)
  tube([(-.412,s*.141,.283),(-.425,s*.141,.282),(-.439,s*.126,.269),(-.48,s*.082,.229)],.010,'白',16)
  T((-.123,s*.141,.282),(-.123,s*.066,.282),.010,'白',12)
  T((-.338,s*.141,.282),(-.321,s*.091,.301),.010,'白',12)
  bolt((-.12,s*.149,.285),s*Y,.0045)
  for x,z in [(-.126,-.115),(.126,.115)]:bolt(q(x,z,.135),N,.004)
  emit('右侧校名与电池' if s<0 else '左侧校名与电池')
  # Saddle lettering follows the flaring sidewall.
  for j,a in enumerate('H哈啰出行'):
   x=-.343-.015*s*(j-2)
   y=.1298*(1-.19*sin(8*(x+.256)))+.001
   tangent=V((-s,.173,0)).normalized()
   text(a,(x,y*s,.694),.019 if j==0 else .014,tangent,Z,'蓝' if j==0 else '白')
 # Anti-slip warning marks and rear fender fleet area
 B((-.534,0,.418),.046,.054,.003,.008,'亮黑')
 B((-.534,0,.420),.04,.046,.002,.005,'白')
 for j in range(6):
  for i in range(6):
   if (i+2*j)%3==0:B((-.534+.005*(i-2.5),.005*(j-2.5),.4211),.0045,.0045,.0005,.0004,'蓝影')
 emit('后泥瓦 · 示意贴')
font=D.fonts.load(str(font_path)) if font_path else None;texts=[]
wheel(.52,True);wheel(-.52,False);running();body();basket();helmet();bars();dashboard();graphics()
# Convert only text to local editable meshes; preserve the mechanical part groups.
bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
for ob in texts:
 q=ob.data;n=ob.name;t=ob.matrix_world.copy()
 mesh=D.meshes.new_from_object(ob.evaluated_get(dg),depsgraph=dg);mesh.transform(t)
 D.objects.remove(ob,do_unlink=True);D.curves.remove(q);new=D.objects.new(n,mesh);root.objects.link(new)
if font is not None:D.fonts.remove(font)
bpy.context.view_layer.update()
pts=[ob.matrix_world@V(pt) for ob in root.objects for pt in ob.evaluated_get(dg).bound_box]
lo=[min(q[j] for q in pts) for j in range(3)];hi=[max(q[j] for q in pts) for j in range(3)]
print('BOUNDS',lo,hi,flush=True)
for ob in root.objects:
 if '轮胎与轮辋' in ob.name:
  ht=min(v.co.z for v in ob.data.vertices)
  print('Contact',ob.name,ht)
  assert abs(ht)<1e-5
assert abs(lo[-1])<.0002 and all(ob.type=='MESH' and not ob.parent for ob in root.objects)
assert not D.libraries and not D.cameras and not D.lights
info=dict(wheelbase=1.04,length=round(hi[0]-lo[0],6),width=round(hi[1]-lo[1],6),height=round(hi[2],6),rad_front=.19,rad_rear=.19,bounds=[lo,hi],units='m',front='+X',up='+Z')
root['建模说明']='华农2023南都实拍及同品牌高校电动版推定，图形非真实租借凭证。单位米，双轴中点投影为原点。'
for k in ['wheelbase','length','width','height','rad_front','rad_rear']:root[k]=info[k]
data=info

data['labels'] = 'local typeface' if font_path else 'procedural strokes'
pieces = len(D.objects)
assert pieces == (55 if args.green else 58)
if 'FINISHED' not in bpy.ops.wm.save_as_mainfile(filepath=str(destination),compress=True):
    raise RuntimeError('The Blender project could not be saved.')
bpy.ops.wm.open_mainfile(filepath=str(destination),load_ui=False,use_scripts=False)
assert not bpy.data.libraries and not bpy.utils.blend_paths()
assert len(bpy.data.objects)==pieces
assert all(o.type=='MESH' and len(o.data.vertices) and not o.parent for o in bpy.data.objects)
data['mesh_objects']=pieces
data['vertices']=sum(len(o.data.vertices) for o in bpy.data.objects)
metadata.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Reopened',destination.name,pieces,'mesh objects,',data['vertices'],'vertices',flush=True)
