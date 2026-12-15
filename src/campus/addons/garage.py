# SPDX-License-Identifier: MIT
"""Build the 14 discoverable bikes procedurally in Blender, dimensions in metres.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  -P src/campus/addons/garage.py -- --out build/addons

The default configuration is the R47 finds data. The optional --finds argument
reads a compatible JSON instead. The game speeds and plates are fictional.
"""
from pathlib import Path
import numpy as np, bpy, gzip, struct, json
import math
from math import pi,sin,cos
from collections import defaultdict
import argparse, sys

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--out', type=Path, required=True, help='Output directory')
parser.add_argument('--finds', type=Path, help='Optional override for the embedded R47 finds data')
parser.add_argument('--web', action='store_true', help='Also export the runtime fleet.gz buffer')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
directory = args.out.expanduser().resolve()
directory.mkdir(parents=True, exist_ok=True)
out = directory/'Wushan-Garage.blend'
runtime = directory/'fleet.gz'
if out.exists() or (args.web and runtime.exists()):
    raise FileExistsError('Output already exists. Select another --out directory.')

DEFAULT_FLEET = {
    'types': [
        {'id': 'commute', 'name': '深远 T90', 'color': '#f0f3ed', 'accent': '#b21f32', 'top': 50, 'drive': 3.54, 'lamp': 0.826, 'wheelbase': 1.2, 'frontR': 0.2032, 'rearR': 0.2032, 'referenceKmh': 25, 'seat': 0.759, 'length': 1.68, 'width': 0.725, 'height': 1.066, 'bar': 1.037},
        {'id': 'round', 'name': '雅迪 Omee P', 'color': '#ede7d6', 'accent': '#4f8b78', 'top': 48, 'drive': 3.41, 'lamp': 1.005, 'wheelbase': 1.22, 'frontR': 0.22225, 'rearR': 0.22225, 'referenceKmh': 48, 'seat': 0.76, 'length': 1.75, 'width': 0.69, 'height': 1.07, 'bar': 1.015},
        {'id': 'sport', 'name': '九号 B110S', 'color': '#d83234', 'accent': '#292e33', 'top': 45, 'drive': 3.33, 'lamp': 0.595, 'wheelbase': 1.125, 'frontR': 0.206, 'rearR': 0.1905, 'referenceKmh': 45, 'seat': 0.779, 'length': 1.62, 'width': 0.725, 'height': 1.06, 'bar': 0.997},
        {'id': 'mint', 'name': '薄荷单车', 'color': '#4f9782', 'accent': '#ebcf84', 'pedal': True, 'wheelbase': 1.04006, 'frontR': 0.323, 'rearR': 0.323, 'referenceKmh': 20, 'seat': 0.883, 'length': 1.686, 'width': 0.632, 'height': 1.08, 'bar': 1.016},
        {'id': 'halo', 'name': '小牛 NQi Sport', 'color': '#b2c2cb', 'accent': '#e34528', 'top': 45, 'drive': 3.629038, 'lamp': 0.776, 'wheelbase': 1.335, 'frontR': 0.2588, 'rearR': 0.2658, 'referenceKmh': 45, 'seat': 0.81, 'length': 1.9, 'width': 0.774, 'height': 1.224, 'bar': 1.093},
        {'id': 'cargo', 'name': '雅迪 Ezeego', 'color': '#225743', 'accent': '#d8bc80', 'top': 45, 'drive': 3.19, 'lamp': 0.628, 'wheelbase': 1.305, 'frontR': 0.2244, 'rearR': 0.2244, 'referenceKmh': 45, 'seat': 0.788, 'length': 1.82, 'width': 0.675, 'height': 1.21, 'bar': 1.052},
    ],
    'units': [
        {'key': 'commute', 'model': 'commute', 'stop': 9, 'side': 2.6, 'dist': 8, 'fast': True, 'plate': None},
        {'key': 'round', 'model': 'round', 'stop': 5, 'side': -2.3, 'dist': 9, 'fast': True, 'plate': '07'},
        {'key': 'sport', 'model': 'sport', 'stop': 7, 'side': -1.65, 'dist': 10, 'fast': True, 'plate': None},
        {'key': 'mint', 'model': 'mint', 'stop': 17, 'side': -2.6, 'dist': 8, 'fast': False, 'plate': None},
        {'key': 'halo', 'model': 'halo', 'stop': 16, 'side': 1.82, 'dist': 12, 'fast': True, 'plate': '23'},
        {'key': 'cargo', 'model': 'cargo', 'stop': 11, 'side': -2.3, 'dist': 9, 'fast': True, 'plate': '41'},
        {'key': 'c01', 'model': 'commute', 'stop': 3, 'side': 2.6, 'dist': 12, 'fast': False, 'plate': '12'},
        {'key': 'c02', 'model': 'round', 'stop': 2, 'side': -2.3, 'dist': 11, 'fast': False, 'plate': '09'},
        {'key': 'c03', 'model': 'sport', 'stop': 13, 'side': 2.45, 'dist': 9, 'fast': False, 'plate': '36'},
        {'key': 'c04', 'model': 'halo', 'stop': 21, 'side': -2.9, 'dist': 13, 'fast': False, 'plate': '52'},
        {'key': 'c05', 'model': 'cargo', 'stop': 14, 'side': 2.3, 'dist': 8, 'fast': False, 'plate': '17'},
        {'key': 's01', 'model': 'commute', 'stop': 8, 'side': -3.18, 'dist': 166, 'fast': True, 'plate': '63'},
        {'key': 's02', 'model': 'sport', 'stop': 12, 'side': 1.61, 'dist': 12, 'fast': True, 'plate': None},
        {'key': 's03', 'model': 'round', 'stop': 6, 'side': 1.22, 'dist': 9, 'fast': True, 'plate': None},
    ],
}

cfg = json.loads(args.finds.expanduser().read_text(encoding='utf-8')) if args.finds else DEFAULT_FLEET
if len({u['key'] for u in cfg['units']}) != len(cfg['units']):
    raise ValueError('Duplicate vehicle key')
if {u['model'] for u in cfg['units']} != {t['id'] for t in cfg['types']}:
    raise ValueError('Every model must have a matching unit and type')

bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.name='五山 · 路边的十四辆车'
s.unit_settings.system='METRIC'
ink='212834'; rubber='202029'; alu='aeb9bc';steel='536069';chalk='eee9d6';light='ffe8b3';dark='151c23';red='b62b32';gold='cba365'
labels={20:'车架与后座',21:'后轮',22:'车把与前叉',27:'车筐与头灯',28:'左右刹把',29:'前轮'}
def part(tag,color,vertices,faces):
 target=data[tag];off=len(target[0]);target[0].extend(vertices)
 for face in faces:
  for j in range(len(face)-2):
   target[1].append((off+face[0],off+face[j+1],off+face[j+2]));target[2].append(color)
def tube(a,b,r,c,k=20,n=9,r2=None):
 a=np.array(a,float);b=np.array(b,float)
 w=b-a;w=w/np.linalg.norm(w)
 u=np.cross(w,[0,1,0] if abs(w[2])>.9 else [0,0,1]);u/=np.linalg.norm(u);v=np.cross(w,u)
 ring=np.asarray([u*cos(i*2*pi/n)+v*sin(i*2*pi/n) for i in range(n)])
 vs=list(a+r*ring)+list(b+(r if r2 is None else r2)*ring)
 faces=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]+[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]
 part(k,c,vs,faces)
def path(nodes,r,c,k=20,n=8):
 for v,w in zip(nodes,nodes[1:]):tube(v,w,r,c,k,n)
def box(x,y,z,w,d,h,c,k=20,r=.012):
 r=min(r,w*.46,d*.46,h*.46)
 verts=[]
 for height,edge in [(-h/2,r),(-h/2+r*.6,0),(h/2-r*.6,0),(h/2,r)]:
  for i in range(4):
   a=i*pi*.5
   for j in range(4):
    t=a+pi/6*j
    verts.append((x+(w*.5-r)*(1 if i in(0,3) else -1)+(r-edge*.73)*cos(t),y+(d*.5-r)*(1 if i<2 else -1)+(r-edge*.73)*sin(t),z+height))
 faces=[(j*16+i,j*16+(i+1)%16,(j+1)*16+(i+1)%16,(j+1)*16+i) for j in range(3) for i in range(16)]
 part(k,c,verts,faces+[tuple(range(15,-1,-1)),tuple(range(48,64))])
def hoop(y,z,r,thick,c,k,n=32,m=7,x=0):
 pts=[]
 for i in range(n):
  a=2*pi*i/n
  for j in range(m):
   b=2*pi*j/m
   pts.append([x+thick*sin(b),y+(r+thick*cos(b))*cos(a),z+(r+thick*cos(b))*sin(a)])
 idx=lambda i,j:(i%n)*m+j%m
 part(k,c,pts,[(idx(i,j),idx(i+1,j),idx(i+1,j+1),idx(i,j+1)) for i in range(n) for j in range(m)])
def mat(c):
 if c not in materials:
  b=bpy.data.materials.new('材质 · '+c)
  b.diffuse_color=tuple(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])+(1,)
  b.roughness=.34 if c not in [rubber,ink,dark] else .71
  b.metallic=.6 if c in [alu,steel,gold] else .1
  materials[c]=b
 return materials[c]
def wheels():
 for y,k in [(.51072,29),(-.52934,21)]:
  t=.016 if pedal else .037
  hoop(y,R,R-t,t,rubber,k,40,9)
  hoop(y,R,R-t*2,.008,alu if pedal else steel,k)
  hoop(y,R,R-t*2-.011,.005,accent,k)
  tube((-.058,y,R),(.058,y,R),.021 if pedal else .058,steel,k,14)
  for x in [-1,1]:
   tube((x*.025,y,R),(x*.04,y,R),.034 if pedal else .072,ink,k,16)
   tube((x*.055,y,R),(x*.071,y,R),.014,alu,k,6)
   for i in range(16 if pedal else 6):
    a=2*pi*i/(16 if pedal else 6)+x*.19
    tube((x*.025,y+.022*cos(a+.4),R+.022*sin(a+.4)),(0,y+(R-2*t)*cos(a),R+(R-2*t)*sin(a)),.0019 if pedal else .011,alu if pedal else steel,k,5)
  if not pedal or k==21:
   f=22 if k==29 else 20
   for x in [-1,0,1]:
    path([(.024*x,y+(R+.035-.01*abs(x))*cos(a),R+(R+.035-.01*abs(x))*sin(a)) for a in np.linspace(.28,2.99,13)],.016,paint if k==29 else ink,f,6)
def handlebar():
 tube((0,.41,.404),(0,.291,.832),.023 if pedal else .032,paint,22,14)
 tube((0,.29,.822),(0,.28,.969),.016,alu,22)
 tube((0,.28,.947),(0,.28,.977),.031,ink,22)
 for h in [-1,1]:
  x=lambda n:h*n
  tube((x(.048),.51,R),(x(.048),.41,.447),.017 if pedal else .025,paint,22)
  tube((x(.048),.51,R),(x(.048),.48,R+.079),.021,steel,22)
  tube((0,.412,.428),(x(.048),.412,.432),.027,steel,22)
  path([(0,.28,.966),(x(.073),.31,.977),(x(.127),.303,1.02),(x(.19),.29,1.02)],.013,alu if pedal or index==1 else steel,22,11)
  tube((x(.175),.291,1.023),(x(.313),.267,1.009),.018,rubber,22,18)
  tube((x(.298),.27,1.012),(x(.316),.267,1.01),.019,paint,22,14)
  tube((x(.169),.293,1.023),(x(.193),.289,1.021),.025,paint,22,14)
  box(x(.156),.303,1.027,.045,.049,.059,ink,22,.009)
  box(x(.157),.29,1.055,.022,.02,.008,red if h<0 else accent,22)
  tube((x(.154),.306,1.03),(x(.154),.34,1.034),.01,steel,22)
  path([(x(.154),.34,1.034),(x(.185),.357,1.038),(x(.254),.358,1.033),(x(.273),.35,1.032)],.005,alu,28)
  tube((x(.27),.353,1.032),(x(.277),.346,1.032),.008,steel,28)
  path([(x(.16),.33,1.02),(x(.119),.368,.942),(x(.056),.372,.808),(0,.333,.763)],.0036,dark,22,6)
  if not pedal:
   box(x(.095),.404,.828,.06,.043,.029,'f2a238',27)
 if pedal or index==1:
  tube((-.124,.306,1.03),(-.124,.306,1.062),.012,ink,22)
  tube((-.124,.306,1.061),(-.124,.306,1.08),.024,gold,22,14,.019)
def basket():
 for z in [.647,.748,.82]:
  path([(x,y,z) for x,y in [(-.168,.37),(.168,.37),(.168,.63),(-.168,.63),(-.168,.37)]],.006,steel,27)
 for a in np.linspace(-1,1,10):
  for x,y in [(.168*a,.37),(.168*a,.63),(-.168,.5+a*.13),(.168,.5+a*.13)]:
   tube((x,y,.647),(x,y,.82),.0025,steel,27,5)
  tube((.168*a,.37,.647),(.168*a,.63,.647),.0028,ink,27,5)
 box(0,.64,.744,.14,.017,.056,paint,27)
 tube((0,.337,.627),(0,.5,.641),.015,steel,27)
# SPDX-License-Identifier: MIT
# Dimensions in metres. The side elevations below were measured at wheel centres
# in the reference views described in 车型与速度.md. No photograph is in the mesh.
def ringMesh(rings,c,k):
 n=len(rings[0])
 faces=[]
 for j in range(len(rings)-1):
  for i in range(n):
   a=j*n+i;b=j*n+(i+1)%n;faces.append((a,b,b+n,a+n))
 u=(len(rings)-1)*n
 part(k,c,sum(rings,[]),faces+[tuple(reversed(range(n))),tuple(range(u,u+n))])
def shell(rows,col,k=20,roundness=.6,steps=20):
 # Horizontal section loft, continuous tangents along the moulded fairing.
 rings=[]
 for j in range(len(rows)-1):
  a,b,c,d=[np.array(rows[i]) for i in [max(0,j-1),j,j+1,min(j+2,len(rows)-1)]]
  for t in ([0,.5,1] if j==len(rows)-2 else [0,.5]):
   z,front,back,w=.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3)
   f=lambda x:math.copysign(abs(x)**roundness,x)
   rings.append([(w*f(cos(v)),.5*(front+back+(front-back)*f(sin(v))),z) for v in [2*pi*i/steps for i in range(steps)]])
 ringMesh(rings,col,k)
def panel(rows,c,k=20,roundness=.56):
 shell([(Z(y),Y(l),Y(r),w/1000) for y,l,r,w in reversed(rows)],c,k,roundness)
def outline(points,c,d=.005,k=20):
 for h in [-1,1]:path([(h*w/1000,Y(x),Z(y)) for x,y,w in points],d,c,k,7)
def disk(p,d,r,t,col,k=22):
 a=np.array(p);b=a+t*np.array(d)
 tube(a,b,r,col,k,32)
def head(y,z,size,ring=True,k=20):
 # Slightly tilted cowl, bezel, lens and halo.
 axis=(0,.989,.149)
 if k==20:
  # Tapered cowl returns into the sloped shield above the headlight.
  tube((0,y-.157,z-.015),(0,y-.035,z-.004),size*1.13,paint,k,36,size*1.064)
 disk((0,y-.054,z-.006),axis,size*1.08,.054,ink,k)
 disk((0,y,z),axis,size,.009,alu,k)
 disk((0,y+.009,z+.0014),axis,size*.898,.006,light,k)
 if ring:
  disk((0,y+.015,z+.0024),axis,size*.738,.005,'333c40',k)
  disk((0,y+.02,z+.0032),axis,size*.438,.008,light,k)
def mkWheels():
 for isFront,k in [(True,29),(False,21)]:
  y=wb/2 if isFront else -wb/2
  r=spec['frontR' if isFront else 'rearR']
  width=[.076,.07,.063,.032,.09 if isFront else .11,.09][index]
  rim=[.127,.1524,.1524 if isFront else .127,.285,.1778,.1524][index]
  m=48
  tyre=[(-.36,rim-.003),(-.482,rim+.017),(-.5,r-.026),(-.398,r-.010),(-.254,r-.003),(0,r),(.254,r-.003),(.398,r-.010),(.5,r-.026),(.482,rim+.017),(.36,rim-.003)]
  rings=[[(x*width,y+q*cos(a),r+q*sin(a)) for a in [i*pi*2/m for i in range(m)]] for x,q in tyre]
  # A closed tyre profile uses a ring seam, without solid sidewalls.
  part(k,'22252a',sum(rings,[]),[(i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j) for j in range(m) for i in range(len(rings)-1)])
  alloy=alu if index in (0,1) else '353942'
  hoop(y,r,rim,.011,alloy,k,48,7)
  for h in [-1,1]:
   hoop(y,r,rim+.002,.004,alloy,k,40,5,h*.32*width)
   hoop(y,r,rim+.018,.0015,'373a3c',k,42,4,h*.49*width)
   for j in range([6,8,6,9,5,7][index]):
    a=2*pi*j/[6,8,6,9,5,7][index]
    p=(.014*h,y+.038*cos(a),r+.038*sin(a))
    for offset in (0,.19):
     tube(p,(.014*h,y+rim*cos(a+offset),r+rim*sin(a+offset)),.007,alloy,k,6,.005)
  disk((-.05,y,r),(1,0,0),.03 if isFront else rim*.8,.1,'31353a',k)
  for h in [-1,1]:
   disk((.05*h,y,r),(h,0,0),.017,.026,alu,k)
   tube((h*.077,y,r),(h*.082,y,r),.011,steel,k,6)
  if isFront or index not in (1,):
   br=.09 if isFront else .077
   disk((-.049,y,r),(1,0,0),br,.004,'a4a7a9',k)
   disk((-.050,y,r),(-1,0,0),br*.59,.004,steel,k)
   for j in range(20):
    a=pi*j/10
    diskx=(-.05,y+br*.87*cos(a),r+br*.87*sin(a))
    tube(diskx,(-.052,*diskx[1:]),.0032,ink,k,6)
  # Mudguards are swept, hollow curved panels, attached to the fork or chassis.
  vertices=[];faces=[]
  for i in range(29):
   a=(.45 if isFront else -.11)+i*(2.86 if isFront else 3.24)/28
   if isFront:a=.5+2.45*i/28
   for j in range(9):
    b=pi*(j-4)/9
    z=r+.016+.034*cos(b)
    vertices.append(((.024+width*.51)*sin(b),y+z*cos(a),r+z*sin(a)))
    idx=i*9+j
    if i*j:faces.append((idx-10,idx-9,idx,idx-1))
  part(22 if isFront else 20,('b2192d' if index==0 else paint) if isFront else ink,vertices,faces)
 for h in [-1,1]:
  x=.063*h
  r=spec['frontR'];y=wb*.5
  tube((x,y,r),(x,y-.117,r+.344),.02,steel,22,12)
  tube((x,y-.02,r+.056),(x,y-.062,r+.184),.022,alu,22,12)
  tube((x,y-.03,r+.089),(x,y,r),.027,ink,22,12)
  tube((x,y,r),(x*1.38,y,r),.009,alu,22,6)
  tube((x*1.32,y-.038,r+.113),(x*1.39,y-.038,r+.113),.017,'f19932',22,12)
  r=spec['rearR'];y=-wb*.5
  tube((x*1.32,y,r),(x*1.23,-.123,.262),.046,ink if index!=0 else alu,20,8,.032)
  tube((x*1.43,y+.009,r+.011),(x*1.57,y+.135,.522),.013,steel)
  path([(x*1.54+.022*cos(t),y+.045+.022*sin(t)+t*.00125,r+.078+t*.00328) for t in np.linspace(0,14*pi,60)],.0046,ink,20,5)
  tube((x*1.45,y+.012,r),(x*1.45,y+.048,r+.087),.026,alu)
  if index in [0,4,5]:box(h*.161,-.275,.29,.024,.112,.032,steel,r=.009)
def realBody():
 global Y,Z,wb
 wb=spec['wheelbase']
 l,r,floor=[(109,642,526),(284,954,816),(169,898,867),None,(160,582,591),(114,676,590)][index]
 scale=wb/(r-l);Y=lambda x:((l+r)*.5-x)*scale;Z=lambda y:(floor-y)*scale
 mkWheels()
 # Board and rear cowl measured with the same wheelbase as the front shield.
 body,trim,deep=paint,accent,'242a31'
 if index==0:
  navy='102e50'
  panel([(237,441,534,105),(255,418,571,139),(280,412,588,151),(326,404,574,151),(398,387,541,138),(432,398,505,97)],navy)
  panel([(233,438,536,119),(258,418,570,148),(277,414,590,155),(304,412,584,155),(317,408,579,149)],body)
  panel([(304,412,584,155),(310,411,582,156),(314,408,580,152)],trim)
  panel([(110,202,219,78),(133,170,233,120),(198,131,192,157),(263,109,181,172),(338,148,209,146),(422,198,249,134)],body)
  panel([(340,148,208,151),(347,151,212,152),(356,155,216,149)],trim)
  panel([(348,151,213,149),(387,170,233,152),(437,205,292,141),(449,230,298,116)],navy)
  panel([(405,226,443,148),(426,188,513,149),(447,234,463,111)],navy)
  box(0,.109,.274,.295,.47,.026,ink,r=.011)
  head(Y(122),.819,.087,False)
  for h in [-1,1]:
   tube((h*.103,Y(120),.576),(h*.133,Y(141),.611),.011,steel)
   tube((h*.103,Y(117),.576),(h*.133,Y(138),.611),.007,light)
  panel([(222,627,711,75),(233,605,734,105),(247,600,740,113),(255,590,741,116)],ink)
  panel([(250,548,743,128),(270,573,710,114),(283,582,668,89)],steel)
  outline([(580,206,65),(598,203,97),(604,222,105),(558,232,136)],steel,.009)
  seat=(414,588,.147,.114)
  box(0,-.268,.638,.237,.276,.078,ink,r=.023)
 elif index==1:
  panel([(318,470,525,97),(392,403,491,137),(484,340,466,173),(535,361,474,177),(645,427,496,146),(706,462,547,114)],body,roundness=.85)
  panel([(422,721,981,104),(451,645,1022,151),(505,660,1070,185),(554,675,952,178),(617,674,838,149),(687,631,771,135)],deep,roundness=.78)
  panel([(435,814,971,128),(462,747,1024,169),(509,719,1070,199),(556,726,900,174),(587,794,846,159)],body,roundness=.88)
  panel([(651,446,773,155),(687,440,760,162),(726,469,702,143),(737,497,677,112)],deep)
  box(0,.099,.303,.274,.393,.023,ink)
  outline([(469,336,122),(407,447,166),(402,498,175),(453,641,146)],alu,.005)
  outline([(938,429,139),(1000,403,134),(1054,382,84)],alu,.011)
  outline([(783,667,155),(818,610,174)],trim,.016)
  seat=(622,1021,.163,.109)
 elif index==2:
  panel([(327,322,379,88),(377,297,370,111),(435,235,350,122),(486,249,331,118),(631,301,375,104),(696,327,416,97)],deep)
  panel([(319,318,345,77),(360,296,340,112),(431,231,311,128),(482,249,297,124),(636,303,352,117)],body)
  panel([(437,631,783,100),(480,582,816,142),(566,583,769,138),(646,554,723,122),(695,518,669,105)],deep)
  panel([(448,655,783,115),(473,623,810,153),(529,619,785,158),(579,661,751,151),(607,708,735,113)],body)
  panel([(656,348,683,123),(686,332,691,125),(703,355,643,107)],deep)
  head(Y(222),.595,.062,True)
  box(0,Y(909),Z(502),.257,.321,.046,ink)
  for h in (-1,1):tube((h*.121,Y(790),Z(567)),(h*.095,Y(845),Z(502)),.018,deep)
  seat=(564,807,.147,.095)
  box(0,-.297,.672,.25,.292,.074,ink,r=.029)
 elif index==4:
  panel([(267,267,290,118),(304,239,285,155),(380,168,259,188),(408,176,267,186),(470,216,298,165),(526,251,333,138)],deep,roundness=.67)
  panel([(267,265,281,117),(353,193,220,184),(386,164,201,190),(417,183,221,175),(465,219,253,155)],body)
  panel([(351,432,591,119),(380,382,610,169),(428,395,636,176),(448,386,547,161),(485,374,496,145)],deep)
  panel([(351,470,588,124),(365,448,608,163),(421,415,632,190),(438,430,601,177),(458,428,477,131)],body)
  panel([(469,245,495,166),(505,241,475,169),(530,269,451,144)],deep)
  head(Y(169),.764,.111)
  outline([(496,354,142),(519,330,156),(598,330,113)],ink,.013)
  outline([(599,368,138),(615,389,155)],red,.015)
  seat=(375,577,.166,.095)
  box(0,-.628,.687,.213,.221,.10,ink,r=.037)
 else:
  panel([(161,245,285,90),(196,191,299,122),(275,139,267,165),(338,111,260,173),(419,181,273,148),(492,220,305,136)],deep)
  panel([(163,238,273,98),(227,193,238,152),(312,116,205,183),(340,116,203,177),(390,157,175,166)],body)
  panel([(291,425,702,118),(335,401,715,159),(441,426,624,153),(497,430,584,136)],deep)
  panel([(286,587,719,116),(338,540,698,175),(418,473,649,178),(437,468,630,159)],body)
  panel([(436,257,609,148),(500,227,603,157),(536,281,481,137)],deep)
  outline([(558,298,143),(601,272,151),(736,248,91)],alu,.015)
  for h in (-1,1):
   tube((h*.014,Y(115),Z(318)),(h*.138,Y(140),Z(288)),.021,light)
   tube((h*.025,Y(117),Z(338)),(h*.13,Y(130),Z(316)),.009,alu)
  seat=(394,708,.171,.119)
  box(0,-.602,.645,.228,.196,.104,ink,r=.035)
  box(0,-.14,.316,.32,.295,.131,deep,r=.035)
 # Curved upholstered seat with a continuous welt and lower lip.
 a,b,w,thickness=seat
 u,v=Y(a),Y(b);z=spec['seat']
 shell([(z-thickness,u-.012,v+.036,w*.84),(z-thickness+.018,u,v+.006,w),(z-.031,u-.011,v,w),(z-.007,u-.024,v+.012,w*.90),(z,u-.05,v+.045,w*.72)],'282c31' if index!=1 else '50362b',roundness=.64)
 shell([(z-thickness+.015,u,v+.004,w*1.002),(z-thickness+.02,u+.001,v+.003,w*1.008)],'4a4b4c' if index!=1 else '906345')
 for i in range(7):
  x=.027*(i-3);tube((x,.005,[.29,.313,.33,.29,.39,.362][index]),(x,.223,[.29,.313,.33,.29,.39,.362][index]),.003,ink,20,5)
 cockpit()
def cockpit():
 bar=spec['bar'];off=spec['width']*.5-.3194;dy=wb*.5-.52
 # Transfer the controls using the location of the real grip and bar.
 saved={tag:len(data[tag][0]) for tag in (22,27,28)}
 handlebar()
 for tag,count in saved.items():
  for i in range(count,len(data[tag][0])):
   x,y,z=data[tag][0][i]
   if z>.85:
    x+=math.copysign(off*min(1,max(0,(abs(x)-.1)/.065)),x)
    z+=(bar-1.016)*min(1,(z-.85)/.1)
   elif z<.405:z+=(spec['frontR']-.19)*(.404-z)/.214
   data[tag][0][i]=(x,y+dy,z)
 yy=.302+dy
 tube((0,yy,bar-.1),(0,yy-.025,bar+.01),.024,ink,22,18)
 if index==1:
  box(0,yy+.025,bar,.295,.156,.116,paint,22,.05)
  head(yy+.111,bar,.079,False,22)
 elif index in [4,5]:
  box(0,yy+.038,bar-.006,.343,.147,.088,paint,22,.038)
  if index==5:
   for h in (-1,1):
    tube((h*.04,yy+.119,bar),(h*.143,yy+.107,bar-.013),.009,light,22)
 else:
  box(0,yy,bar-.037,.177,.104,.077,ink,22,.03)
 # The blue-green display is shaded dynamically by the web dashboard function.
 box(0,yy-.034,bar+.024,.176,.117,.038,'161e23',22,.018)
 box(0,yy-.034,bar+.044,.151,.099,.007,'1c3946',22,.003)
 for i in range(6):box((i-2.5)*.013,yy-.066,bar+.048,.009,.006,.002,'88be9d',22,.001)
 for h in [-1,1]:
  if index!=0:
   x=.206+off
   path([(h*(.145+off),yy+.014,bar+.018),(h*(x-.03),yy+.022,bar+.113),(h*(x+.035),yy+.04,bar+.169)],.007,steel,22)
   box(h*(x+.046),yy+.04,bar+.177,.105,.038,.074,ink,22,.026)
   box(h*(x+.046),yy+.021,bar+.177,.095,.008,.063,'93a5a5',22,.023)
  tube((h*.041,.373+dy,.794),(h*.089,.409+dy,.826),.009,ink,27)
  # housing fasteners and brake hoses
  tube((h*(.151+off),yy-.02,bar+.014),(h*(.151+off),yy-.024,bar+.014),.004,alu,22,6)
 # Brake lens with opaque mounting bracket.
 rear=-(spec['length']-wb/2-spec['frontR'])+.084
 tail=[.615,.571,.571,.5,.712,.667][index]
 box(0,rear+.053,tail,.21,.131,.046,ink,r=.018)
 box(0,rear-.018,tail,.178,.021,.035,'ae161b',r=.009)
 for h in [-1,1]:
  tube((h*.061,-wb*.5+.084,tail-.036),(h*.063,rear+.036,tail),.014,ink)
  tube((h*.059,rear+.02,tail),(h*.057,rear+.034,tail-.072),.008,steel)

def build():
 wheels();handlebar()
 for h in [-1,1]:
  tube((h*.06,-.53,R),(h*.05,-.12,.298),.014 if pedal else .024,paint)
  tube((h*.06,-.53,R),(0,-.235,.62),.012 if pedal else .018,paint)
  if not pedal:
   tube((h*.077,-.513,.225),(h*.071,-.392,.53),.032,ink)
   tube((h*.077,-.513,.225),(h*.077,-.499,.261),.034,alu)
 if pedal:
  path([(-.004,-.238,.727),(0,-.102,.306),(0,.356,.53)],.023,paint)
  tube((0,-.203,.592),(0,.309,.733),.018,paint)
  tube((0,-.214,.683),(0,-.266,.846),.015,steel)
  box(0,-.25,.852,.176,.239,.063,'693b26',r=.03)
  box(0,-.473,.71,.263,.357,.019,alu)
  for x in [-.1,.1]:tube((x,-.465,.706),(x*.5,-.53,.327),.007,steel)
  hoop(-.102,.31,.095,.008,steel,20,27,6,.057)
  for h in [-1,1]:
   tube((h*.064,-.102,.31),(h*.064,-.102+.16*h,.31),.009,steel)
   box(h*.119,-.102+.16*h,.31,.094,.061,.022,ink)
   tube((.06,-.53,.323+.034*h),(.06,-.102,.31+.091*h),.004,dark)
  basket()
def registration(code):
 # Small fictional rear campus tag. Raised Chinese strokes and individual digits.
 for x in (-.057,.057):
  tube((x,-.509,.519),(x,-.704,.424),.006,steel)
 box(0,-.705,.432,.203,.012,.1,ink,r=.006)
 box(0,-.713,.432,.195,.008,.092,'127564',r=.004)
 for x in (-.085,.085):tube((x,-.717,.468),(x,-.721,.468),.004,alu,20,8)
 def strokes(center,lines,w,h):
  for line in lines:
   for a,b in zip(line,line[1:]):
    x0=center+w*(a[0]-.5);x1=center+w*(b[0]-.5)
    z0=.429+h*(.5-a[1]);z1=.429+h*(.5-b[1])
    v=((x1-x0)**2+(z1-z0)**2)**.5
    dx=(z1-z0)*.002/v;dz=(x0-x1)*.002/v
    part(20,'fffbe4',[(x0+dx,-.718,z0+dz),(x0-dx,-.718,z0-dz),(x1-dx,-.718,z1-dz),(x1+dx,-.718,z1+dz)],[(0,1,2,3)])
 strokes(-.069,[[(.34,0),(0,.36)],[(.22,.17),(.22,.51)],[(.55,0),(.55,.43),(.93,.43),(.97,.34)],[(.93,.05),(.4,.33)],[(0,.66),(1,.66)],[(.5,.5),(.5,1)]],.038,.048)
 strokes(-.023,[[(0,.33),(.06,.16),(.98,.16),(.9,.3)],[(.52,0),(.4,.35),(.05,.73)],[(.34,.43),(.34,.96),(.61,.8)],[(.5,.32),(.68,.7),(.97,.96)],[(.9,.39),(.67,.57)]],.038,.048)
 segments=[[(0,0),(1,0)],[(1,0),(1,.5)],[(1,.5),(1,1)],[(0,1),(1,1)],[(0,.5),(0,1)],[(0,0),(0,.5)],[(0,.5),(1,.5)]]
 for x,d in zip((.028,.069),code):
  strokes(x,[segments[i] for i in range(7) if [63,6,91,79,102,109,125,7,127,111][int(d)]&(1<<i)],.025,.052)
materials={};blocks=[]

blueprints={}
locations={}

def packmesh(data,coll,name,root):
 blocks.append([])
 objects=[]
 for tag,(points,faces,colors) in data.items():
  mesh=bpy.data.meshes.new(labels[tag]);mesh.from_pydata(points,[],faces);mesh.update()
  mesh.set_sharp_from_angle(angle=math.radians(42))
  for poly in mesh.polygons:poly.use_smooth=True
  colorset=list(dict.fromkeys(colors))
  for c in colorset:mesh.materials.append(mat(c))
  for poly,c in zip(mesh.polygons,colors):poly.material_index=colorset.index(c)
  obj=bpy.data.objects.new(name+' · '+labels[tag],mesh);coll.objects.link(obj);obj.parent=root;objects.append(obj)
  pts=np.array(points)[np.array(faces)];pts[:,:,2]-=1.52763
  assert np.abs(pts).max()<1.638, (name,tag,np.abs(pts).max())
  ns=np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0])
  ns/=np.maximum(1.e-12,np.linalg.norm(ns,axis=1,keepdims=True))
  a=np.zeros((len(pts),3,14),np.uint8)
  a[:,:,:6]=np.rint(pts*20000).astype('<i2').view('u1')
  a[:,:,6:9]=np.array([list(bytes.fromhex(c)) for c in colors],np.uint8)[:,None,:]
  a[:,:,9]=tag;a[:,:,10:13]=np.rint(ns*127).astype('i1')[:,None,:].view('u1')
  blocks[-1].append(a.reshape(-1,14))
 return objects
for index,spec in enumerate(cfg['types']):
 name=spec['name'];paint=spec['color'][1:];accent=spec['accent'][1:]
 data=defaultdict(lambda:[[],[],[]]);pedal=spec.get('pedal',False);R=.323 if pedal else .19
 if pedal:
  build()
  # R69 centres were referenced to the rider, 9.31 mm off the axle midpoint.
  for vertices,_,__ in data.values():
   vertices[:]=[(x,y+.00931,z) for x,y,z in vertices]
 else:realBody()
 coll=bpy.data.collections.new('五山 · '+name);s.collection.children.link(coll)
 items=[u for u in cfg['units'] if u['model']==spec['id']]
 for k,u in enumerate(items):
  root=bpy.data.objects.new(name+' · '+u['key'],None);coll.objects.link(root)
  root.location=((index-2.5)*1.36,k*2.09,0)
  root['名义轴距 m']=spec['wheelbase'];root['前轮半径 m']=spec['frontR'];root['后轮半径 m']=spec['rearR']
  root['参考车速 km/h']=spec['referenceKmh']
  root['游戏极速 km/h']=spec['top'] if u['fast'] else 20 if pedal else 25
  root['游戏牌号']=u['plate'] or '无';locations[u['key']]=(coll,root)
  root['车辆编号']=u['key'];root['车型']=u['model']
  root['停靠点']=u['stop'];root['沿路偏移 m']=u['dist'];root['横向偏移 m']=u['side']
  if k==0:blueprints[name]=packmesh(data,coll,name,root)
  else:
   for ob in blueprints[name]:
    dup=ob.copy();coll.objects.link(dup);dup.parent=root
for u in cfg['units']:
 if not u['plate']:continue
 data=defaultdict(lambda:[[],[],[]]);registration(u['plate'])
 coll,root=locations[u['key']]
 item=next(v for v in cfg['types'] if v['id']==u['model'])
 rear=-(item['length']-item['wheelbase']/2-item['frontR'])+.022
 dz={'commute':.054,'round':.043,'sport':.024,'halo':.132,'cargo':.059}[u['model']]
 m=data[20][0]
 for i,(x,y,z) in enumerate(m):
  m[i]=(x,rear+(y+.705) if y<-.6 else rear+.096,z+dz)
 for x in [-.057,.057]:tube((x,rear+.096,.519+dz),(x,rear+.087,{'commute':.615,'round':.571,'sport':.571,'halo':.712,'cargo':.667}[u['model']]),.008,steel)

 packmesh(data,coll,'华农 '+u['plate'],root)
parts=[np.concatenate(b) for b in blocks]
binary=struct.pack('<%dI'%len(parts),*[len(q) for q in parts])+b''.join(q.T.copy().tobytes() for q in parts)
if args.web:
    runtime.write_bytes(gzip.compress(binary,compresslevel=9,mtime=0))
    print('Exported',len(parts),'runtime sections,',runtime.stat().st_size,'bytes')
s['描述']='五山来信 · 可发现的十三辆电动车和一辆单车，参考品牌风格的原创游戏道具，虚构校园牌和参数。各集合为单独车型，+Y 为车头，单位米。'
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(out),load_ui=False,use_scripts=False)
s=bpy.context.scene
units={o['车辆编号']:o for o in s.objects if '车辆编号' in o}
assert not bpy.data.libraries and set(units)=={u['key'] for u in cfg['units']}
assert len(s.collection.children)==len(cfg['types'])
for entry in cfg['units']:
    root=units[entry['key']]
    assert root['游戏牌号']==(entry['plate'] or '无')
    assert root['停靠点']==entry['stop']
    assert abs(root['横向偏移 m']-entry['side'])<.0001
    assert abs(root['沿路偏移 m']-entry['dist'])<.0001
    assert any(ob.type=='MESH' and len(ob.data.polygons) for ob in root.children)
print('Verified',len(units),'vehicles and',sum(bool(u['plate']) for u in cfg['units']),'plates',out.name)
