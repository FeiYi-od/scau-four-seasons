# SPDX-License-Identifier: MIT
"""R57 · 小黄（紫荆出行） · editable campus bike, metres, +X front, +Z up.

    blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
      -P build_yellow.py -- --out build/bikes

Keep bike_signs.py next to this file. All bicycle parts are constructed from
geometry here. Generated decals use the small stroke sketches by default.
An optional --font FILE controls the typeface. No font file is embedded.
Brand names, school emblems and marks belong to their respective owners.
No machine-readable payment or identification code is reproduced.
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
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
out = args.out.expanduser().resolve()
out.mkdir(parents=True, exist_ok=True)
model = 'yellow'
destination = out/(model+'.blend')
metadata = out/(model+'.json')
if destination.exists() or metadata.exists():
    raise FileExistsError('Output already exists. Select another --out directory.')
font_path = args.font.expanduser().resolve(strict=True) if args.font else None
if font_path is None:
    lettering = runpy.run_path(str(Path(__file__).with_name('bike_signs.py')))['lettering']

from math import sin,cos,pi,tau,sqrt,atan2,copysign
from random import Random
from mathutils import Vector as V,Matrix
import bpy as b,bmesh,json
b.ops.wm.read_factory_settings(use_empty=True)
D=b.data;S=b.context.scene
C=D.collections.new('小黄 · 紫荆出行');S.collection.children.link(C)
R=Random(570125);s=.0022;M={};prefix='小黄 · '
def rgb(col):return tuple(((int(col[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])+(1,)
def mat(n,col,r,m=0,g=0,c=0):
 a=M[n]=D.materials.new(prefix+n);a.use_nodes=True;a.diffuse_color=rgb(col)
 nt=a.node_tree;lk=nt.links.new;bs=nt.nodes['Principled BSDF']
 p=bs.inputs;p['Base Color'].default_value=rgb(col);p['Roughness'].default_value=r;p['Metallic'].default_value=m;p['Coat Weight'].default_value=c
 p['Coat Roughness'].default_value=.21
 if g:
  tc=nt.nodes.new('ShaderNodeTexCoord');no=nt.nodes.new('ShaderNodeTexNoise');ra=nt.nodes.new('ShaderNodeValToRGB');bu=nt.nodes.new('ShaderNodeBump')
  no.inputs['Scale'].default_value=g;no.inputs['Detail'].default_value=4;no.inputs['Roughness'].default_value=.73
  lk(tc.outputs['Object'],no.inputs['Vector']);lk(no.outputs['Fac'],bu.inputs['Height']);lk(no.outputs['Fac'],ra.inputs['Fac'])
  f=.55 if n not in ('黄漆','亮黄') else .894
  ra.color_ramp.elements[0].color=tuple(x*f for x in rgb(col)[:3])+(1,)
  ra.color_ramp.elements[1].color=tuple(x*1.15 for x in rgb(col)[:3])+(1,)
  bu.inputs['Distance'].default_value=.00017 if n=='黄漆' else .00045;bu.inputs['Strength'].default_value=.375
  lk(ra.outputs[0],p['Base Color']);lk(bu.outputs[0],p['Normal'])
  tc.location=(-950,0);no.location=(-715,0);bu.location=(-315,-340);ra.location=(-370,0)
 return bs
mat('黄漆','FFBE01',.299,.028,103,.296);mat('亮黄','FFE343',.27,.03,126,.36)
mat('框','282A30',.36,.33,146,.15);mat('壳','313238',.42,.08,381)
mat('筐','25282B',.48,.09,553);mat('踏垫','1A1B1F',.63,0,426);mat('橡胶','16191D',.645,0,296)
mat('胎纹','222326',.64,0,512);mat('皮','24242A',.464,.01,621,.078)
mat('缝线','484444',.71);mat('黑钢','202125',.309,.64,245)
mat('轴钢','777981',.265,.82,246);mat('拉丝','BDC1C6',.22,.85,630);mat('黑胶','121316',.41,0,381)
mat('红灯','D00A18',.185,.26,0,.62);mat('透橙','FF9617',.239,.231,0,.65)
mat('灯珠','F8F5D8',.26,.47);mat('绿','007649',.43,.03);mat('白','F8F8F5',.44)
mat('屏','212936',.171,.28,0,.52);mat('字','8D8982',.61);mat('磨光','535252',.59,.29,312)
mat('灯罩','DEECEC',.113,.033,0,.48).inputs['Transmission Weight'].default_value=.843
def pt(v):return ((385-v[0])*s,v[1]*s,0. if v[2]>=509.999 else (510-v[2])*s)
X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
def cub(a,c,d,e,n=11):
 a,c,d,e=map(V,(a,c,d,e));return [a*(1-t)**3+3*t*(1-t)**2*c+3*t*t*(1-t)*d+t**3*e for t in [j/n for j in range(n+1)]]
def bez(v,n=7):
 return sum((cub(*v[i:i+4],n)[:-1] for i in range(0,len(v)-1,3)),[])+[V(v[-1])]
def roundpoly(arr,k=.156,steps=4):
 pts=[];arr=list(map(V,arr))
 for i,p in enumerate(arr):
  a=arr[i-1];b=arr[(i+1)%len(arr)]
  pts+=cub(p.lerp(a,k),p,p,p.lerp(b,k),steps)
 return pts
def sgpow(x,n):return copysign(abs(x)**n,x)
def ring(x,y,z,w,d,n=36,p=.42):
 return [(x+w*sgpow(cos(j*tau/n),p),y+d*sgpow(sin(j*tau/n),p),z) for j in range(n)]
def xz(a):return V((cos(a),0,sin(a)))
def radial(a,c,r,y=0):return V((c,y,423))+r*xz(a)
class Part:
 def __init__(q):q.v=[];q.f=[];q.m=[];q.sm=[]
 def add(q,pts,faces,m,sm=False):
  off=len(q.v);q.v.extend(pt(p) for p in pts);q.f.extend(tuple(off+j for j in f) for f in faces);q.m.extend([m]*len(faces));q.sm.extend([sm]*len(faces))
 def loft(q,rows,m,close=True,end=True,sm=True,loop=False):
  n=len(rows[0]);w=len(rows);faces=[]
  for i in range(w-1+loop):
   for j in range(n-1+close):
    a=i*n+j;b=i*n+(j+1)%n;faces.append((a,b,(b+n)%(n*w),(a+n)%(n*w)))
  q.add([v for row in rows for v in row],faces,m,sm)
  if end and not loop and close:
   off=len(q.v)-n*w;q.f.extend([tuple(off+i for i in range(n-1,-1,-1)),tuple(off+(w-1)*n+i for i in range(n))]);q.m.extend([m,m]);q.sm.extend([False,False])
 def tube(q,a,b,r,m,n=12,r2=None):
  a=V(a);b=V(b);d=(b-a).normalized();e=d.cross(Y if abs(d.y)<.85 else X).normalized();f=d.cross(e)
  norm=[e*cos(tau*i/n)+f*sin(tau*i/n) for i in range(n)]
  q.loft([[p+k*off for off in norm] for p,k in [(a,r),(b,r if r2==None else r2)]],m,sm=n>7)
 def bar(q,v,r,m,n=10,loop=False):
  path=list(map(V,v));rows=[];last=None
  for i,P in enumerate(path):
   d=(path[(i+1)%len(path) if loop else min(i+1,len(path)-1)]-path[i-1 if loop else max(0,i-1)]).normalized()
   if last==None:last=d.cross(Y if abs(d.y)<.88 else Z)
   f=d.cross(last).normalized();e=f.cross(d);last=e
   rows.append([P+r*(e*cos(tau*j/n)+f*sin(tau*j/n)) for j in range(n)])
  q.loft(rows,m,loop=loop)
 def box(q,x,y,z,w,l,h,m):
  a=w/2;d=l/2;e=h/2
  q.loft([[(x+i*a,y+j*d,z+k*e) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for k in (-1,1)],m,sm=False)
 def plate(q,xz,y,d,m):
  q.loft([[(x,y1,z) for x,z in xz] for y1 in (y+d/2,y-d/2)],m,sm=False)
 def obj(q,name,bev=0,fix=True):
  me=D.meshes.new(prefix+name);me.from_pydata(q.v,[],q.f)
  names=list(dict.fromkeys(q.m))
  for k in names:me.materials.append(M[k])
  me.polygons.foreach_set('material_index',[names.index(m) for m in q.m]);me.polygons.foreach_set('use_smooth',q.sm);me.update()
  if fix:
   bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
  o=D.objects.new(prefix+name,me);C.objects.link(o)
  if bev:
   md=o.modifiers.new('高光倒角','BEVEL');md.width=bev*s;md.segments=3;md.harden_normals=True;md.limit_method='ANGLE';md.angle_limit=.60
  return o
def torus(q,c,r,e,cy,m,n=80):
 q.loft([[radial(i*tau/n,c,r+e*cos(j*tau/8),cy+e*sin(j*tau/8)) for j in range(8)] for i in range(n)],m,loop=True)
def bolt(q,p,axis,r=2.7,m='轴钢'):
 p=V(p);q.tube(p,p+axis*.48,r*1.15,m,12);q.tube(p+axis*.44,p+axis*1.7,r*.9,m,6);q.tube(p+axis*1.72,p+axis*1.78,r*.41,'黑胶',6)
# Pairs of cast spokes join a slim front drum and a larger geared rear hub.
for c,lab in [(144,'前'),(626,'后')]:
 rear=c==626;q=Part();f=Part()
 def lathe(prof,m,n=96):
  q.loft([[radial(tau*i/n,c,r,y) for r,y in prof] for i in range(n)],m,loop=True)
 lathe([(60,-10),(65,-13),(69,-14.2),(75,-14.6),(79,-13.7),(82,-12.5),(84.5,-9),(86.47,-5),(86.92,0),(86.47,5),(84.5,9),(82,12.5),(79,13.7),(75,14.6),(69,14.2),(65,13),(60,10)],'橡胶',128)
 # Tread in 80 broad offset chevrons, shaped around shoulder. Tire radius exactly 87.
 for i in range(80):
  for sg in [-1,1]:
   a=tau*i/80+sg*.0035
   rows=[]
   for dr in (-.94,0):
    row=[]
    for rr,dy,dt in [(87,.35,0),(86.69,5.7,.024),(85.46,8.97,.017),(83.12,12.2,.031),(81.21,13.47,.04),(81.21,13.47,.073),(83.12,12.2,.062),(85.46,8.97,.051),(86.69,5.7,.063),(87,.35,.037)]:row.append(radial(a+dt,c,rr+dr,sg*dy))
    rows.append(row)
   q.loft(rows,'胎纹',sm=False)
 lathe([(57,-7),(58,-9.7),(60,-11),(64,-11.8),(65,-11.6),(65,11.6),(64,11.8),(60,11),(58,9.7),(57,7)],'框')
 for sg in [-1,1]:
  for r,off,v,m in [(65.24,12.42,.52,'磨光'),(71.51,14.38,.59,'胎纹'),(77.72,14.121,.42,'胎纹'),(59.8,10.88,.57,'磨光')]:torus(q,c,r,v,sg*off,m)
 hub=40 if rear else 24
 q.tube((c,-17,423),(c,17,423),hub,'黑钢',56)
 for sg in [-1,1]:
  for k,(a,d,r,m) in enumerate([(16.8,18.44,hub-1,'壳'),(18.44,19.1,hub-4,'框'),(19.1,19.99,hub-8,'黑钢'),(19.9,21.65,13,'轴钢'),(21.65,29.55,7,'轴钢')]):q.tube((c,sg*a,423),(c,sg*d,423),r,m,36)
  for i in range(8):bolt(q,radial(tau*i/8,c,hub-6,sg*19),Y*sg,1.28)
  bolt(q,(c,sg*29.4,423),sg*Y,4.74)
 for k in range(5):
  a=tau*k/5+(.33 if rear else .946)
  for g in [1,-1]:
   d=xz(a);e=xz(a+pi/2)
   vertices=[d*t+e*g*j for t,j in [(hub-3,4.2),(58,6.8),(59,10.8),(hub-3,8.65)]]
   f.plate([(c+v.x,423+v.z) for v in vertices],0,10.8,'框')
 a=2.92 if rear else 4.85;q.tube(radial(a,c,58),radial(a,c,49),1.48,'黑胶',7)
 q.obj(lab+'轮 · 橡胶胎与轮毂');f.obj(lab+'轮 · 五对合金辐条',1.46)
# Fenders with tapered shoulders and rolled edge bead.
def shell(c,aa,ab,r,w,p,dye,name):
 q=Part();rows=[];edges=[[],[]]
 for i in range(51):
  f=i/50;th=aa+(ab-aa)*f
  row=[]
  for dy,dr in [(-1,-10),(-.94,-6),(-.787,-2.4),(-.616,-.75),(-.2,0),(.2,0),(.616,-.75),(.787,-2.4),(.94,-6),(1,-10),(.901,-10),(.84,-6.7),(.737,-4),(.555,-2.85),(.2,-2),(-.2,-2),(-.555,-2.85),(-.737,-4),(-.84,-6.7),(-.901,-10)]:
   row.append(radial(th+.038*dy*dy*(1-2*f),c,r+dr+sin(f*pi)*p,w*dy*(.825+.175*sin(pi*f))))
  rows.append(row)
  for j in range(2):edges[j].append(row[j*9])
 q.loft(rows,dye)
 for e in edges:q.bar(e,1.22,dye,7)
 q.obj(name)
shell(144,-2.103,.043,105,20.6,2.14,'黄漆','迎风黄泥瓦')
# Injection-molded rear arch. The web closely follows the outside radius
# of the tire. The rear tab retains the same original overall X extent.
q=Part();t=Part();a=Part();joins=Part()
path=[radial(-2.823+(-.433+2.823)*j/70,626,101.1) for j in range(71)]
path+=bez([path[-1],(725.83,0,397.43),(743.4,0,383.1),(749.82,0,391.82)],18)[1:]
path+=cub(path[-1],(750.97,0,393.43),(751.76941,0,394.36),(751.76941,0,395.13),5)[1:]
edges=[[],[]];rows=[]
for j,p in enumerate(path):
 d=(path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized();norm=V((-d.z,0,d.x))
 f=max(0,min(1,(p.x-583)/36));f=f*f*(3-2*f)
 g=max(0,min(1,(j-61)/27));g=g*g*(3-2*g)
 w=16.99+3.98*f-.825*g
 depth=(14.9+3.02*f)*(1-g)+2.12*g
 # Symmetric rolling at the back corners.
 cut=((j-73)/20)**4*5.8 if j>73 else 0
 row=[]
 for v,z in [(-1,1),(-1,.706),(-.984,.501),(-.948,.39),(-.88,.262),(-.75,.135),(-.61,.068),(-.426,.021),(-.17,0),(0,0),(.17,0),(.426,.021),(.61,.068),(.75,.135),(.88,.262),(.948,.39),(.984,.501),(1,.706),(1,1),(.914,1),(.914,.727),(.89,.55),(.837,.413),(.704,.289),(.529,.186),(.317,.13),(0,.113),(-.317,.13),(-.529,.186),(-.704,.289),(-.837,.413),(-.89,.55),(-.914,.727),(-.914,1)]:
  q0=p+norm*(z*depth)+v*w*Y-X*cut*abs(v)**4
  if j>=71 and len(row)>=19:q0+=norm*g*1.45
  row.append(q0)
 rows.append(row)
 for i,o in enumerate([row[0],row[18]]):
  if j<83:edges[i].append(o)
q.loft(rows,'壳')
for edge in edges:q.bar(edge,.662,'框',7)
# Thin ribs curve down to the axle. Lower fixing points remain exposed.
for sg in [-1,1]:
 v=bez([(661,0,337.4),(670,0,342.4),(666,0,349.7),(661,0,356.2),(654,0,367),(644,0,399),(636.2,0,418),(634,0,423),(622,0,420),(623.12,0,412),(625,0,397),(637,0,365),(638,0,353),(639,0,346),(634,0,339),(628,0,338),(628,0,328),(644,0,329),(661,0,337.4)],8)
 t.plate([(p.x,p.z) for p in v[:-1]],sg*20.48,3.36,'壳')
 t.tube((628,sg*18,412),(628,sg*26,412),4.37,'黑钢',14)
 bolt(q,(628,sg*25.9,412),sg*Y,2.77)
 q.bar(bez([(657,sg*21.89,343),(649,sg*21.89,357),(638,sg*21.89,393),(632,sg*21.89,408)]),.724,'壳',7)
 # Offset spacers keep dampers outboard of the arch shoulder, without floating.
 for x,z,y0,y1,r in [(559,311,20.05,34.45,7.86),(613,405,24.5,34.45,8.19)]:
  joins.tube((x,sg*y0,z),(x,sg*y1,z),r,'黑钢',18)
 joins.tube((614,sg*31,408),(614,sg*31,416),7.18,'壳',14)
# Lens pod above arch, shallow recess for the anonymous rental patch.
v=bez([(599,0,329),(605,0,316),(667,0,320),(684,0,323.74),(688,0,329),(688,0,340),(685,0,344.12),(674,0,346),(668,0,342),(656,0,339),(638,0,333),(609,0,333),(599,0,329)],9)
t.plate([(p.x,p.z) for p in v[:-1]],0,31.55,'壳')
t.plate(roundpoly([(655.92,321.61),(682.3,321.61),(682.61,328.67),(655.92,327.3)],.236),0,24,'黑胶')
a.box(687,0,333.83,4.715,28.14,18.637,'红灯')
for j in range(-8,9):a.box(689.36,j*1.448,333.83,.594,.87,16.7,'红灯')
# Thin raised skirt on the sloping back, no vehicle identity or plate.
v=bez([(688.9,0,347.82),(692.7,0,346.2),(696.5,0,346.9),(698.7,0,349.2),(703.1,0,354.4),(717.2,0,371.5),(719.2,0,377.41),(715.8,0,376.8),(712.3,0,375.3),(711.8,0,374.7),(701,0,357.3),(693.6,0,354.3),(688.9,0,347.82)],6)
a.plate([(p.x,p.z) for p in v[:-1]],0,27.64,'黑胶')
for k in (-1,1):bolt(q,(704,8.8*k,356),V((.759,0,-.65)),1.28)
q.obj('后挡泥板 · 贴轮薄壳和卷边')
t.obj('后挡泥板 · 灯座及弧形支腿',1.37)
a.obj('后反光片 · 透镜与外沿',.54)
q=Part()
for sg in [-1,1]:
 q.bar([radial(-2.066+.640*i/15,144,95.9,sg*18.06) for i in range(16)],3.625,'黄漆',10)
 q.plate(roundpoly([(93,338),(142,381),(158,385),(164,331),(139,324),(115,327)],.182),sg*20.1,3.7,'黄漆')
 for x,z in [(145,357),(139,371)]:bolt(q,(x,22.1*sg,z),Y*sg,2.28)
q.obj('前泥瓦固定护片',1.26)
# Twin steel lower rails, walk-through deck, ribbed rubber, kickstand.
q=joins;f=Part();a=Part()
for side in [-1,1]:
 y=side*33
 line=bez([(236,y,261),(269,y,354),(262,y,428),(307,y,429),(362,y,429),(463,y,428),(521,y,428),(560,y,429),(563,y,407),(557,y,379),(547,y,336),(543,y,303),(529,y,267)])
 q.bar(line,9.58,'框',14)
 q.tube((529,y,266),(532,y,275),10.5,'黑胶',14)
 q.bar([(t.x,y+side*8.976,t.z-1.94) for t in line[3:-3]],.955,'磨光',6)
q.plate(roundpoly([(536,254),(565,256),(576,307),(546,315)],.261),0,60,'框')
a.plate(roundpoly([(230,269),(251,266),(287,391),(296,397),(521,397),(539,408),(535,427),(282,426)],.097),0,55,'框')
a.plate(roundpoly([(250,348),(279,341),(292,391),(303,396),(462,396),(454,419),(291,419),(274,407)],.125),0,74,'壳')
a.plate(roundpoly([(254,348),(281,343),(294,392),(306,395),(444,395),(444,400),(299,402),(292,396)],.083),0,67,'踏垫')
for j in range(11):q.tube((302,(j-5)*5.55,394.6),(407,(j-5)*5.55,394.6),1.157,'踏垫',7)
for sg in [-1,1]:
 for i in range(12):q.tube((292+8.77*i,-19*sg,394),(299+8.77*i,-26*sg,394),.81,'磨光',6)
 for x in (311,392):bolt(q,(x,sg*28.3,395),-Z,1.714)
 # Rear swingarm and coil-over shocks.
 a.plate(roundpoly([(515,400),(542,402),(625,417),(632,425),(624,433),(533,417)],.128),sg*24.61,8.2,'黑钢')
 a.plate(roundpoly([(582,412),(620,413),(641,419),(643,434),(597,433)],.179),sg*31.8,6.2,'框')
 bolt(q,(626,sg*35,423),Y*sg,5.14)
 v0=V((559,sg*34.45,311));v1=V((613,sg*34.45,405));up=(v1-v0).normalized();u=up.cross(Y)
 q.tube(v0,v1,4.88,'拉丝')
 for ini,end,rr,mm in [(0,.131,10,'壳'),(.112,.156,12.1,'黑钢'),(.792,.825,12,'轴钢'),(.823,.975,10,'黑钢')]:q.tube(v0.lerp(v1,ini),v0.lerp(v1,end),rr,mm,18)
 q.bar([v0.lerp(v1,.145+i*.661/127)+10.42*(u*cos(i*tau/16)+Y*sin(i*tau/16)) for i in range(128)],2.27,'黑钢',8)
 for v in (v0,v1):q.tube(v-Y*5.6,v+Y*5.6,8.7,'框',14);bolt(q,v+sg*Y*5.6,sg*Y,3.5)
 q.tube((454,sg*32,429),(457,sg*48.1,507),3.26,'黑钢')
 a.box(456,sg*49.4,507.87,19,10.6,4.26,'踏垫')
 q.tube((455,sg*43,483),(470,sg*36,434),1.27,'轴钢')
 q.bar([(455+1.88*cos(i*tau/9)+i*.14,sg*(42+1.97*sin(i*tau/9)-i*.055),478-i*.385) for i in range(90)],.624,'轴钢',6)
 q.tube((451,sg*29,433),(451,sg*39,433),6.1,'黑钢')
q.tube((455,-45,493),(455,45,493),3.21,'黑钢')
q.bar([(455,-48,501),(450,-60,504),(437,-67,504)],2.92,'黑钢',9)
q.tube((455,-46,429),(455,46,429),4.89,'轴钢')
q.obj('钢骨架 · 避震、支架与防滑纹');a.obj('踏板 · 悬臂与铰链',2.16)
# Battery box and saddle, eased perimeter with top seams.
q=Part();a=Part()
a.plate(roundpoly([(437,248),(550,245),(562,295),(546,315),(555,391),(543,417),(404,417),(431,342)],.162),0,63,'框')
a.plate(roundpoly([(444,259),(503,256),(522,264),(547,357),(532,373),(413,376),(425,295),(429,267)],.218),0,78,'黑胶')
a.plate(roundpoly([(447,262),(495,262),(515,268),(533,353),(528,367),(514,375),(424,375),(419,369),(432,269)],.19),0,80.46,'黄漆')
for sg in (-1,1):
 a.plate(roundpoly([(422,340),(427,277),(432,264),(440,264),(433,278)],.24),sg*37.88,4,'壳')
 a.plate(roundpoly([(517,268),(532,274),(544,347),(533,348)],.19),sg*34.3,2,'黑胶')
 q.tube((569,16*sg,274),(572,16*sg,288),3.56,'透橙',9)
 for i in range(4):a.box(521+i*.93,sg*32.49,379.5+i*2.84,12,1.17,1.44,'黑胶')
 bolt(q,(543,sg*32,395),Y*sg,2.4)
 for i in range(6):q.tube((435+i*.173,sg*40.3,271+i*2.77),(436+i*.19,sg*40.3,272+i*2.882),.24,'亮黄',6)
for i in range(7):q.tube((423,.79*i-2,352),(430,.79*i-2,298),.715,'框',5)
# Rear passenger grip, folded crank and pedal reflector.
q.bar(bez([(550,-24,271),(590,-24,253),(580,-24,248),(588,-24,214),(590,-24,203),(590,-18,202),(590,0,202),(590,18,202),(590,24,203),(588,24,214),(580,24,248),(590,24,253),(550,24,271)]),5.73,'框',12)
for sg in (-1,1):
 q.tube((591,sg*18,204),(591,0,204),4.77,'黑胶',10)
 x0=455 if sg==1 else 455;z0=401;xe=x0-48*sg;ze=z0-3*sg
 q.tube((x0,sg*29,z0),(x0,sg*47,z0),8.1,'黑钢',14)
 q.tube((x0,sg*46,z0),(xe,sg*46,ze),5.13,'壳',10,4.05)
 q.tube((xe,sg*45,ze),(xe,sg*78,ze),2.28,'轴钢',9)
 a.box(xe,sg*64,ze,29,26,7.52,'黑胶')
 for j in range(-3,4):a.box(xe+3.95*j,64*sg,ze-4.01,1.03,23.5,1.466,'踏垫')
 a.box(xe-14.638,sg*64,ze,1.23,20,3.47,'透橙')
 bolt(q,(x0,sg*47,z0),Y*sg,2.68)
a.obj('换电舱 · 黄罩及双脚蹬',2.05);q.obj('后提把 · 反光与曲柄')
q=Part()
levels=[(258,499,69,47),(255,498,74,52),(250,498,75,54),(241,498,75,55.65),(216,501,72,55.9),(203,505,66,54),(193,508,58,50),(188,512,52,44),(186.5,513,48,40),(186,516,33,25),(185.87,520,14,11)]
def seat(z,x,w,d):
 return [(x+u,y*(1+.247*u/w),z+1.84*cos((u/w)*pi)*max(0,(245-z)/59)) for u,y,_ in ring(0,0,0,w,d,64,.539)]
q.loft([seat(*p) for p in levels],'皮')
q.bar(seat(254,498,74.68,52.7),1.33,'黑胶',8,True)
q.bar(seat(201,505.2,65.56,54.22),.72,'黑胶',7,True)
pts=list(map(V,seat(200,505.24,65.36,54.12)))
for j in range(64):
 a=pts[j];b1=pts[(j+1)%64];n=int((b1-a).length/2.32)+1
 for k in range(n):q.tube(a.lerp(b1,k/n),a.lerp(b1,(k+.6)/n),.167,'缝线',5)
q.obj('单人软鞍 · 压线与包边')
# Steering tube and telescopic suspension, front box and lamp assembly.
q=Part();f=Part();a=Part()
for sg in [-1,1]:
 e=V((144,sg*25,423));t=V((195,sg*25,294))
 for lo,hi,w,k in [(0,.122,9,'框'),(.111,.561,11.35,'框'),(.559,.614,12.29,'黑胶'),(.604,.927,6.71,'拉丝'),(.895,1,11.1,'黑钢')]:
  q.tube(e.lerp(t,lo),e.lerp(t,hi),w,k,18)
 bolt(q,(144,sg*32.5,423),sg*Y,4.37)
 a.plate(roundpoly([(148,388),(157,365),(162,364),(157,389)],.29),sg*35.99,2.1,'透橙')
 q.bar(bez([(220,sg*14,261),(204,sg*23,296),(196,sg*30,303),(187,sg*32,313),(175,sg*30,341),(111,sg*28,405),(130,sg*27,437)]),1.21,'黑胶',7)
 q.tube((130,sg*25.9,423),(118,sg*26.5,445),2.36,'拉丝',9)
 q.tube((117,sg*26.5,447),(110,sg*26.5,455),1.31,'轴钢',6)
 q.tube((132,sg*23.2,422),(112,sg*24,445),2.66,'黑钢',8)
q.tube((195,-31,300),(195,31,300),9.47,'黑钢',18)
q.tube((192,0,300),(249,0,155),10.12,'框',17)
q.tube((195,0,299),(205,0,275),16.21,'框',14)
q.tube((217,0,253),(257,0,260),13.12,'框',12)
f.plate(roundpoly([(248,145),(283,158),(258,218),(222,205)],.22),0,62,'筐')
f.plate(roundpoly([(212,209),(254,218),(260,267),(217,292),(194,282)],.212),0,55,'框')
f.plate(roundpoly([(189,264),(195,224),(211,220),(217,209),(240,212),(211,287),(193,281)],.215),0,61,'黄漆')
f.plate(roundpoly([(226,176),(214,201),(199,189),(204,162),(229,163)],.199),0,46,'黑胶')
q.tube((226,0,207),(222,0,215),18.7,'轴钢',24)
q.tube((242,0,204),(239,0,217),19.62,'黑胶',24)
q.tube((259,0,223),(262,0,251),4.257,'黑胶',12)
q.tube((259,0,226),(251,0,225),4.126,'黑胶',12)
q.tube((262,0,250),(251,0,249),4.726,'黑胶',12)
# Profile around a small square LED headlamp, facing forward.
def lightshape(x,y,z,r,t,offset=0):
 a=ring(0,0,0,r,t,40,.49)
 return [(x-w*.128,y+v,z+w) for v,w,_ in a]
for k,mm in [([(202,22.7),(193,23.4),(190,20.62)],'黄漆'),([(192,20.57),(188,18.73),(188,16.1)],'框'),([(189,16.4),(188,16.28),(191,12.22)],'拉丝')]:
 rows=[lightshape(x,0,247,w,w*.904) for x,w in k];q.loft(rows,mm,end=False)
q.loft([lightshape(191,0,247,13,12),lightshape(190,0,247,12,11)],'灯珠')
for i in range(-2,3):
 for j in (-1,1):
  x0=189-j*.586;q.tube((x0,i*4.61,247+4*j),(x0+.8,i*4.61,247+4*j),1.886,'拉丝',8)
q.loft([lightshape(188.2,0,247,16.1,14.5),lightshape(187.4,0,247,16,14.48)],'灯罩')
for j in range(-6,7):q.tube((188.67,j*1.812,237),(186.1,j*1.812,257),.272,'灯罩',6)
f.obj('黄头罩 · 转向柱壳',3.24);a.obj('前叉边反光片',.48);q.obj('前叉避震 · 鼓刹和前大灯')
# Molded open basket. Slots through front, back and side walls, slatted floor.
q=Part();a=Part()
def rim(z,delta=0):
 t=(z-147)/60;x=171.4-1.4*t;w=56.6-13.4*t+delta;d=70-15*t+delta;rr=13+delta
 controls=[(w-rr,d-rr,0),(-w+rr,d-rr,1),(-w+rr,-d+rr,2),(w-rr,-d+rr,3)]
 ps=[]
 for i,(xx,yy,t) in enumerate(controls):
  ps.extend([(x+xx+rr*cos(pi*.5*(t+j/6)),yy+rr*sin(pi*.5*(t+j/6)),z) for j in range(7)])
  P=V(ps[-1]);xx,yy,t=controls[(i+1)%4];Q=V((x+xx+rr*cos(pi*.5*t),yy+rr*sin(pi*.5*t),z))
  ps.extend([P.lerp(Q,j/20) for j in range(1,20)])
 return list(map(V,ps))
for z0,z1 in [(146.9,153.5),(159.5,168.5),(177,184),(193,198),(203,206)]:
 q.loft([rim(z0),rim(z1),rim(z1,-3.1),rim(z0,-3.1)],'筐',loop=True,sm=False)
for z0,z1,gap in [(153.5,159.5,1),(168.5,177,2),(184,193,3),(198,203,4)]:
 for j in range(4):
  mid=j*26+3;w=3+gap
  I=[t%104 for t in range(mid-w,mid+w+1)]
  sect=[]
  for z,k in [(z0,0),(z1,0),(z1,-3.1),(z0,-3.1)]:sect.append([rim(z,k)[u] for u in I])
  q.loft(list(zip(*sect)),'筐',sm=False)
q.bar(rim(146.8),2.255,'筐',9,True)
for i in (-2,-1,0,1,2):a.box(171,i*21.6,205.28,68,6,3.5,'筐')
for d in [-1,1]:
 a.box(170,d*50,205.4,67,9,3.4,'筐')
 a.box(170+d*37,0,205.13,11,94,3.3,'筐')
 for j in [-1,1]:a.box(172+d*19,24.6*j,205,8,46,3.26,'筐')
 a.plate(roundpoly([(214,156),(242,160),(222,200),(207,200)],.175),d*18,7.3,'框')
 q.tube((199,16*d,213),(227,18*d,186),3.48,'框',9)
 q.tube((193,16*d,206),(199,16*d,213),3.37,'框',10)
 for z in [168,185]:bolt(q,(223-(z-168)*.22,d*22,z),Y*d,2.68)
a.box(114.74,0,148.8,2.26,63.37,9.87,'黑胶')
a.box(113.33,0,148.8,1.18,61.63,7.53,'黄漆')
a.box(235,0,211,19,27,14,'黑胶')
a.obj('前筐底格与挂件',.61);q.obj('前筐 · 四面镂空及加强筋')
# Headset, bars, grips, brake levers and housings.
q=Part();f=Part();a=Part()
q.bar(bez([(234,0,163),(249,0,140),(243,0,114),(259,0,109),(270,0,104),(282,0,97),(286,0,89)]),8.567,'框',16)
q.tube((235,0,159),(239,0,148),10.85,'框',20)
q.tube((240,0,149),(242,0,142),10.42,'黑胶',18)
q.tube((272,0,101),(281,0,93),11.65,'壳',16)
for g in [-1,1]:
 path=bez([(285,0,89),(278,18*g,86),(285,44*g,79),(295,62*g,78),(298,67*g,77),(301,72*g,77),(305,76*g,77)])
 q.bar(path,6.28,'框',14)
 ax=V((.346,g,-.036)).normalized();org=V((304,75*g,77))
 for lo,hi,r,k in [(0,9,10,'壳'),(8,15,10.55,'黑胶'),(13,17,11.37,'橡胶'),(17,54,8.41,'橡胶'),(53,55,8.62,'轴钢'),(55,57,8.667,'框')]:
  q.tube(org+ax*lo,org+ax*hi,r,k,24)
 q.tube(org+ax*57,org+ax*57.5,4.53,'黑胶',24)
 bolt(q,org+ax*57.2,ax,2.62)
 for i in range(19):
  lo=17+i*1.92
  q.tube(org+ax*lo,org+ax*(lo+.627),8.813,'踏垫',16)
 f.box(297,73*g,85,24,16,11.6,'黑钢')
 bolt(q,(292,74*g,79),-Z,3.2)
 q.bar(bez([(292,72*g,85),(280,77*g,84),(276,78*g,85),(276,88*g,88),(276,97*g,89),(284,111*g,92),(282,119*g,95)]),2.44,'框',9)
 q.tube((282,120*g,94),(282,116*g,94),3.48,'框',9)
 q.tube((288,67*g,88),(277,57*g,95),2.41,'轴钢',10)
 q.bar(bez([(277,57*g,95),(245,36*g,98),(226,67*g,138),(244,56*g,181),(257,48*g,211),(241,19*g,194),(220,11*g,232)]),1.216,'黑胶',9)
 q.bar(bez([(302,76*g,84),(298,61*g,113),(255,77*g,123),(258,43*g,155),(258,28*g,171),(237,33*g,170),(230,28*g,187)]),.886,'黑胶',7)
 q.tube((299,79*g,85),(297,75*g,88),3.52,'红灯' if g>0 else '透橙',10)
 f.box(302,63*g,78,8,4,5,'黑胶')
 if g>0:
  q.tube((291,50,82),(291,50,65),8.61,'框',20)
  q.tube((291,50,66),(291,50,61.3),9.76,'黑钢',20,5.5)
  bolt(q,(291,50,61.14),-Z,2.8)
  q.tube((295,51,72),(304,53,68),2.4,'黑钢',8)
  q.tube((304,53,69),(304,51,66),4.29,'黑胶',10)
f.box(286,0,84,38,53,29,'壳')
f.box(289,0,70,37,48,11,'黑胶')
f.box(289,0,65,31,42,5.1,'屏')
for g in [-1,1]:
 for v in [-1,1]:bolt(q,(289+15*v,20*g,65),-Z,1.04)
 q.tube((282,26*g,87),(286,41*g,83),7.606,'黑钢',14)
 q.tube((290,27*g,79),(294,39*g,77),6.353,'壳',12)
# Non-scannable raised marker: six bars framing an empty center, no encoded payload.
for x,y,z,w in [(293,0,62.18,20.3),(669,0,321.37,19.4)]:
 a.box(x,y,z,w,w,.33,'白')
 for j in range(8):
  for k in range(8):
   if 1<j<6 and 1<k<6:continue
   if (j+2*k)%4:
    a.box(x+w*(j-3.5)*.104,y+w*(k-3.5)*.104,z-.223,1.73,1.73,.15,'框')
 a.box(x,y,z-.234,3.79,3.79,.218,'绿')
for i in range(5):a.box(278.5,8-3.89*i,62.31,2.68,2.64,.422,'绿' if i<3 else '磨光')
f.obj('车把夹具与解锁屏',2.23);q.obj('双闸把 · 线束、指拨与车铃');a.obj('借车贴 · 无编码几何纹样',.064)
# Relief printing. White knock-out emblem is built from editable outlines.
# Roundel and lettering are visual reconstructions of the 2021 vehicle graphic.
from mathutils import Matrix
font=D.fonts.load(str(font_path)) if font_path else None
outlines={}
def letter(q,txt,org,right,up,w,h,m,font=font):
 if txt not in outlines and font is None and not txt.isascii():
  outlines[txt]=lettering(txt)
 if txt not in outlines:
  cu=D.curves.new('glyph','FONT');cu.body=txt;cu.font=font or cu.font;cu.align_x='CENTER';cu.align_y='CENTER';cu.resolution_u=4;cu.extrude=.003
  ob=D.objects.new('glyph',cu);C.objects.link(ob)
  b.context.view_layer.update();ev=ob.evaluated_get(b.context.evaluated_depsgraph_get());me=D.meshes.new_from_object(ev)
  v=[a.co.copy() for a in me.vertices];f=[tuple(j.vertices) for j in me.polygons]
  x1,x2=min(a.x for a in v),max(a.x for a in v);y1,y2=min(a.y for a in v),max(a.y for a in v)
  outlines[txt]=([( (a.x-(x1+x2)*.5)/(x2-x1), (a.y-(y1+y2)*.5)/(y2-y1), a.z) for a in v],f)
  D.objects.remove(ob,do_unlink=True);D.meshes.remove(me);D.curves.remove(cu)
 v,f=outlines[txt];out=right.cross(up)
 q.add([V(org)+right*(x*w)+up*(y*h)+out*(z*h) for x,y,z in v],f,m)
q=Part();f=Part()
for sg in [-1,1]:
 x0=480.38;z0=307.4
 def crestpt(x,z,y=40.691):return V((x0+x*sg,sg*y,z0+z))
 def badge(x,z,r,m,y):
  f.tube(crestpt(x,z,y),crestpt(x,z,y+.025),r,m,72 if r>5 else 20)
 for j,(r,m) in enumerate([(32.55,'绿'),(32.16,'白'),(31.13,'绿'),(29.81,'白'),(29.49,'绿'),(20.38,'白'),(20,'绿')]):badge(0,0,r,m,40.219+j*.046)
 for j in range(4):
  y=40.679+j*.011;w=.373
  path=[crestpt(x,z+j*1.82,y) for x,z in [(-19.55,.71),(-13.85,.71),(-12.41,.06),(-.76,-16.8),(0,-17.48),(.76,-16.8),(12.41,.06),(13.85,.71),(19.55,.71)]]
  f.bar(path,w,'白',6)
 badge(0,.264,2.886,'白',40.664)
 for side in [-1,1]:
  leaf=bez([(1.18,0,13.99),(1.4,0,8.12),(.123,0,3.6),(3.884,0,3.6),(7.91,0,3.6),(7.72,0,8.04),(5.64,0,9.674),(3.261,0,11.31),(1.96,0,12.44),(1.18,0,13.99)],5)[:-1]
  f.plate([(x0+p.x*side*sg,z0+p.z) for p in leaf],sg*40.688,.039,'白')
 for i,txt in enumerate('华南农业大学'):
  a=(i-2.5)*.427;point=crestpt(sin(a)*25.056,-cos(a)*25.056,40.645)
  letter(q,txt,point,V((sg*cos(a),0,sin(a))),V((sg*sin(a),0,-cos(a))),4.386,4.596,'白')
 for i,txt in enumerate('SOUTH CHINA AGRICULTURAL UNIVERSITY'):
  if txt==' ':continue
  a=(i-17)*.0794;point=crestpt(sin(a)*24.828,cos(a)*24.828,40.653)
  letter(q,txt,point,V((sg*cos(a),0,-sin(a))),V((-sg*sin(a),0,-cos(a))),1.312,2.948,'白')
 letter(q,'1909',crestpt(0,16.953,40.685),X*sg,-Z,6.533,1.912,'白')
 letter(q,'校园电动车',(482,40.449*sg,356),sg*X,-Z,88.94,13.211,'绿')
 letter(q,'紫荆出行',(505.6 if sg>0 else 487.33,32.2*sg,399 if sg>0 else 383.748),sg*X,-Z,57.19,12.656,'黄漆')
 # Caution strip, no operable code.
letter(q,'限载 5 kg',(112.572,0,148.8),-Y,-Z,25.94,5.355,'框')
f.obj('黄花风铃木色标 · 校园圆徽');q.obj('双面车身贴字 · 紫荆出行',0,False)
S.unit_settings.system='METRIC';S.unit_settings.scale_length=1
b.context.view_layer.update()
pts=[p.co[:] for o in C.objects for p in o.data.vertices]
lo=list(map(min,zip(*pts)));hi=list(map(max,zip(*pts)))
data=dict(wheelbase=482*s,length=round(hi[0]-lo[0],5),width=round(hi[1]-lo[1],5),height=round(hi[2],5),rad_front=.1914,rad_rear=.1914,minimum=lo,maximum=hi,unit='m',collection=C.name,estimated=True,front_axis=[241*s,0,87*s],rear_axis=[-241*s,0,87*s])
print('METADATA',data)
C['尺寸取样']='原型为华农2021年投放的黄色共享电动车。按侧视图及轮径换算，未经实测，借车贴不含机器码。'
for key in ['wheelbase','length','width','height','rad_front','rad_rear']:C[key]=data[key]
print('MESHES',len(C.objects),len(pts))
assert not [x for x in C.objects if x.type!='MESH' or x.parent]
S.name='停放 · 紫荆出行'
if font is not None:D.fonts.remove(font,do_unlink=True)
for screen in D.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   area.spaces.active.region_3d.view_location=(0,0,.5);area.spaces.active.region_3d.view_distance=2.38
   area.spaces.active.region_3d.view_rotation=V((-1.94,-2.32,-.81)).to_track_quat('-Z','Y')
   area.spaces.active.shading.color_type='MATERIAL'
b.context.preferences.filepaths.save_version=0

data['labels'] = 'local typeface' if font_path else 'procedural strokes'
pieces = len(D.objects)
assert pieces == 24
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
