# SPDX-License-Identifier: GPL-3.0-only
"""Yukikaze, an original late-war silhouette study. Blender, metres. No crew."""
import sys,math,random,json
from pathlib import Path
D=Path(__file__).resolve().parent;home=D.parent;sys.path.insert(0,str(D))
import bpy as b
import parts as p
from parts import B,tx,ty,tz,tube,pipe,poly,mesh,material,Vector,rgb,pi,sin,cos,np
from math import radians,sqrt
from functools import lru_cache
def start(name):p.start('Shell_'+name)
def end():return p.done()
def init():
 global scene
 b.ops.wm.read_factory_settings(use_empty=True);scene=b.context.scene
 p.scene=scene;p.cols={}
 p.pal=[('Sasebo grey','5D676B',.30),('Whaleback','495458',.31),('Antifouling','8C3931',.12),('Boot','242932',.22),('Dark steel','374047',.44),
 ('Linoleum','876048',.05),('Metal coping','838889',.52),('Brass','B68F55',.62),('Salt white','D9D4BF',.035),('Sight glass','1B373E',.6),
 ('Black','171C20',.19),('Wire','2A2A27',.45),('Life ring','BD4D34',.07),('Running lamp','236350',.21),('Teak','93663D',.12),
 ('Locker','70797C',.24),('Cast iron','414445',.53),('Non skid','4A5051',.23),('Propeller','967143',.69),('Gunmetal','212A2F',.58),
 ('Deck stain A','815A43',.085),('Deck stain B','936748',.092),('Hull shadow','565F64',.274),('Hull light','636C70',.30),
 ('Canvas','BEB9A4',.05),('Bottom fade','712E2A',.093),('Dulled blue','3D5159',.25),('Off white','E8E3D0',.05)]
 p.mats=[material(*r) for r in p.pal]
 for i in [0,1,2,4,5,8,17,20,21,22,23,24,25]:
  mat=p.mats[i];t=mat.node_tree;n=t.nodes;bs=n.get('Principled BSDF')
  co=n.new('ShaderNodeTexCoord');noise=n.new('ShaderNodeTexNoise')
  noise.inputs['Scale'].default_value=3.4 if i not in [8,24] else 26;noise.inputs['Detail'].default_value=5
  t.links.new(co.outputs['Object'],noise.inputs['Vector'])
  bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.28;bump.inputs['Distance'].default_value=.013
  t.links.new(noise.outputs[0],bump.inputs['Height']);t.links.new(bump.outputs[0],bs.inputs['Normal'])
  bs.inputs['Roughness'].default_value=.58 if i in [5,20,21] else .49
  # Vary roughness without losing the exported GLB base colour.
  m=n.new('ShaderNodeMapRange');m.inputs[3].default_value=.31;m.inputs[4].default_value=.72
  t.links.new(noise.outputs[0],m.inputs[0]);t.links.new(m.outputs[0],bs.inputs['Roughness'])
def beam_func(t):
 # Smooth shape-preserving interpolation at sheer line.
 q=[(-59.25,.034),(-57,.735),(-53,1.89),(-47,3.08),(-40,4.095),(-33,4.72),(-26,5.12),(-16,5.376),(-7,5.4),(10,5.4),(23,5.31),(34,5.03),(44,4.57),(50,4.13),(54,3.73),(56,3.41),(57.45,2.875),(58.54,2.05),(59.02,1.23),(59.25,.055)]
 i=max(0,min(len(q)-2,sum(x<=t for x,y in q)-1))
 def slope(j):
  x0,y0=q[max(0,j-1)];x1,y1=q[min(len(q)-1,j+1)]
  if j!=0 and j!=len(q)-1 and (q[j-1][1]==q[j][1] or q[j][1]==q[j+1][1]):return 0
  return (y1-y0)/(x1-x0)
 a,w=q[i];c,v=q[i+1];d=c-a;u=max(0,min(1,(t-a)/d))
 return w+(v-w)*(3-2*u)*u*u+d*u*(1-u)*(slope(i)*(1-u)-slope(i+1)*u)
W=lru_cache(None)(beam_func)
def Z(x):return 5.1+max(0,(-x-30)/29.25)**2*1.65 if x<-15.3 else 2.8+.37*max(0,(x-46)/13.25)**2
def depth(x):return -3.80+max(0,(x-27)/32.25)**2*3.39+max(0,(-x-42)/17.25)**2*1.1
def form(x,h):
 z=Z(x)+(depth(x)-Z(x))*h
 # Give both sides of the forecastle break identical submerged sections.
 if x<-15.3:
  f=min(1,max(0.,(-15.3-x)/16));f=f*f*(3-2*f)
  h=h*f+(1-f)*max(0,(2.8-z)/(2.8-depth(x)))
 flare=max(0,min(1,(-x-21)/34))
 pinch=1-(.028+.27*flare)*sin(h*pi*.8)-.055*h*max(0,min(1,(x-20)/38))
 width=W(x)*pinch*max(.005,1-h**(4.55-2.26*flare))**.47
 # Fair the aft underbody inboard to leave unobstructed propeller discs.
 blend=max(0,min(1,(x-38)/12.5));sub=max(0,min(1,(.92-z)/2.28))
 width*=1-.945*(blend*blend*(3-2*blend))*(sub*sub*(3-2*sub))
 return (x+4.26*h**1.71*flare**3-1.9*h**2*max(0,(x-45)/14.25)**3,width,z)
def at(x,z):
 t=x
 for _ in range(5):
  u=max(0,min(1,(Z(t)-z)/(Z(t)-depth(t))));xx,width,h=form(t,u)
  t+=x-xx
 return width
def ring(center,r,style,m,thick=.025,N=20):
 x,y,z=center
 def pt(i):
  u=r*cos(2*pi*i/N);v=r*sin(2*pi*i/N)
  return [(x,y+u,z+v),(x+u,y,z+v),(x+u,y+v,z)][style]
 for j in range(N):tube(pt(j),pt(j+1),thick,m,6)
def arc(a,b,drop=.10,r=.02,m=11,n=12):
 pipe([(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t-4*t*(1-t)*drop) for t in np.linspace(0,1,n+1)],r,m,5)
def hull():
 start('01_Hull')
 # Port and starboard strakes share the same station curve.
 st=sorted(set([round(float(x),4) for x in np.linspace(-59.25,59.25,315)]+[-15.31,-15.3,58.54,59.01,59.16,59.22]))
 def station(x):
  z=Z(x);bed=depth(x)
  stack=[z,z-.115,z-.266]
  stack.extend([z-(z-.26)*u for u in (.26,.45,.65,.81,1)])
  stack.extend([.108,-.109]+[-.109+(bed+.109)*u for u in (.18,.36,.52,.65,.76,.85,.91,.95,.98,.994,.999,1.)])
  pts=[]
  for j,h in enumerate(stack):
   a,w,v=form(x,(z-h)/(z-bed))
   if j==len(stack)-1:w=.001
   pts.append((a,w,v))
  return pts
 rings=[station(a) for a in st];N=len(rings[0])
 for side in [-1,1]:
  pts=[(x,side*w,z) for row in rings for x,w,z in row]
  fs=[];mi=[]
  for i in range(len(st)-1):
   for j in range(N-1):
    k=i*N+j;face=(k,k+N,k+N+1,k+1)
    fs.append(face if side==1 else face[::-1])
    mi.append(1 if j==0 else (22 if j in [1,6] else 0) if j<7 else 3 if j<=8 else 2 if j<15 else 25)
  p.mesh('Shell_Port' if side<0 else 'Shell_Starboard',pts,fs,mi,[(i%(N-1))!=0 for i in range(len(fs))])
 for j in (0,-1):
  f=rings[j]
  for (x,u,z),(a,v,h) in zip(f,f[1:]):poly([(x,-u,z),(x,u,z),(a,v,h),(a,-v,h)],[(0,1,2,3) if j==0 else (3,2,1,0)],0 if h>0 else 2)
 # brass-seamed linoleum, exposed steel at bow and fantail
 for i,(a,c) in enumerate(zip(st,st[1:])):
  x=(a+c)/2;z=Z(x);w=W(x)
  if abs(c-a)<.04 and abs(Z(a)-Z(c))>2:
   B(x,0,3.945,.025,2*w,2.31,0);continue
  for side in (-1,1):
   for q,r in [(0,1)] if w<1.4 else [(0,.915),(.915,1)]:
    poly([(e,t*W(e)*side,Z(e)) for e,t in [(a,q),(c,q),(c,r),(a,r)]],[(0,1,2,3) if side==1 else (0,3,2,1)],17 if x< -44.5 or x>46 or r==1 else [5,5,20,5,21,5,5,20,5][int((x+46)//1.55)%9])
  if w>1:
   for side in (-1,1):
    tube((a,side*(W(a)-.052),Z(a)+.027),(c,side*(W(c)-.052),Z(c)+.027),.059,1,7)
 for x in np.arange(-44.1,45.8,1.45):
  ty(x,0,Z(x)+.006,W(x)*1.827,.018,7,6)
 for sg in (-1,1):
  for y in (1.46,2.91,4.20):
   for a,c in [(-44 if y<2.6 else -39 if y<3 else -33,-15.32),(-15.29,43)]:
    xs=np.linspace(a,c,34);pipe([(x,y*sg,Z(x)+.009) for x in xs],.015,16,5)
 end()
 start('02_Freeboard')
 for side in (-1,1):
  # Pronounced stringers, portholes and capped scuppers
  for h in [1.16,1.9]:
   xs=np.linspace(-52.3,57.2,134)
   pipe([(x,side*at(x,h),h) for x in xs],.025,22,6)
  for x in np.arange(-48,55.9,1.884):
   for h in ([2.17,3.91] if x<-15.43 else [1.988]):
    z=h+max(0,(-x-38)*.042)
    y=side*at(x,z)
    ty(x,y,z,.063,.155,6,16);ty(x,y+.041*side,z,.041,.116,10,16)
    pipe([(x+.168*cos(a),y+side*.067,z+.157*sin(a)) for a in np.linspace(.22,pi-.22,8)],.021,1,5)
  for x in np.arange(-46.5,54.9,3.71):
   z=Z(x)-.326;B(x,side*at(x,z),z,.31,.063,.088,4,.027)
  for a,c in [(-57.2,-15.4),(-15.1,58.3)]:
   xs=np.linspace(a,c,math.ceil((c-a)/1.57)+1)
   for x in xs:
    y=(W(x)-.17)*side
    tz(x,y,Z(x)+.467,.935,.03,6,7);tz(x,y,Z(x)+.065,.13,.057,4,8)
   for x,t in zip(xs,xs[1:]):
    for h in [.37,.884]:arc((x,(W(x)-.17)*side,Z(x)+h),(t,(W(t)-.17)*side,Z(t)+h),.042,.017,6,3)
  for x in (-46,-41,-22.8,11,37,47.2,52.2):
   y=side*(W(x)-.58);z=Z(x)
   B(x,y,z+.074,1.21,.5,.13,1,.05)
   for dx in (-.32,.32):
    tz(x+dx,y,z+.29,.37,.119,16);tz(x+dx,y,z+.48,.077,.165,4)
  for k in range(2):
   off=k*.3
   pipe([(x,side*at(x,-2.19-off),-2.19-off) for x in np.arange(-27,32,1.8)],.072,25,7)
 end()
def screws():
 # Twin shafts and a single spade rudder. These roots stay unrotated so
 # exported local axes are X for the two screws and glTF Y for the helm.
 start('03_Propulsion')
 axis_x,axis_y,axis_z=51.46,2.183,-2.295
 for s in (-1,1):
  y=s*axis_y
  tube((28,1.35*s,-2.11),(47.46,y,axis_z),.162,4,32)
  tx(49.16,y,axis_z,3.40,.162,4,32)
  for x in (42.1,48.6):
   k=min(1,(x-28)/(47.46-28));yy=s*(1.35+(axis_y-1.35)*k);z=-2.11+(axis_z+2.11)*k
   tx(x,yy,z,.94,.247,25,32)
   for d in (-1,1):
    tx(x+d*.431,yy,z,.082,.262,2,32)
    tx(x+d*.489,yy,z,.034,.213,16,28)
    tube((x-.429,yy+d*.641,.079),(x+.052,yy,z),.197,25,16,.131)
    tube((x-.238,yy+d*.641,.079),(x+.148,yy,z),.121,2,16,.083)
  for u,w,r,m in [(-.838,.17,.199,25),(-.698,.111,.231,4),(-.626,.066,.249,18)]:
   tx(axis_x+u,y,axis_z,w,r,m,32)
 # A fixed pintle and a bronze thrust washer end just above the blade.
 tz(55.2,0,-.772,.84,.219,25,40)
 tz(55.2,0,-1.179,.101,.291,2,40)
 tz(55.2,0,-1.246,.033,.233,18,40)
 end()
 for s in (-1,1):
  start('Screw_'+('Starboard' if s>0 else 'Port'))
  # Lathed boss, root collar and recessed hex fasteners.
  shape=[(-.587,.219),(-.549,.255),(-.451,.277),(-.273,.294),(.246,.294),(.341,.265),
         (.358,.258),(.438,.256),(.565,.205),(.651,.135),(.702,.059),(.706,.028)]
  for i,((x0,r0),(x1,r1)) in enumerate(zip(shape,shape[1:])):
   tube((x0,0,0),(x1,0,0),r0,7 if i in (1,5,9) else 18,48,r1)
  ring((.437,0,0),.255,0,16,.006,40)
  for i in range(9):
   a=2*pi*i/9
   tube((.411,.236*cos(a),.236*sin(a)),(.445,.26*cos(a),.26*sin(a)),.019,7,8)
   tube((.431,.253*cos(a),.253*sin(a)),(.448,.263*cos(a),.263*sin(a)),.009,16,6)
  # The three blades use cambered oval sections with radial twist, rake
  # and swept, rounded tips. Mirroring the pitch gives opposite hands.
  for i in range(3):
   a=2*pi*i/3+.21
   pts=[];faces=[];N=32;K=26
   for n in range(N+1):
    u=sin(n*pi/(2*N));r=.219+1.338*u;ang=a+(.112*u+.253*u*u)*s
    chord=(.194+.311*sin(pi*u*.773)**1.36)*sqrt(max(.000021,1-u**6))
    thick=(.071-.049*u)*sqrt(max(.000021,1-u**5))
    for j in range(K):
     b0=2*pi*j/K
     t=cos(b0);d=t*chord
     h=thick*sin(b0)*(1-.25*t*s)+.103*chord*(1-t*t)
     pts.append((h+d*(.988-.635*u)*s+.106*u*u,r*cos(ang)-d*sin(ang),r*sin(ang)+d*cos(ang)))
     if n:
      j0=n*K+j;j1=n*K+(j+1)%K;faces.append((j0-K,j1-K,j1,j0))
   poly(pts,faces+[tuple(range(K-1,-1,-1)),tuple(range(N*K,(N+1)*K))],18,len(faces))
  ob=end();ob.location=(axis_x,s*axis_y,axis_z)
  ob['aheadSign']=-s;ob['axis']='X'
 start('Rudder')
 tz(0,0,-1.432,.316,.226,25,40)
 tz(0,0,-1.309,.071,.254,2,40)
 # Taper the chord at the bottom and relieve the upper edge under the counter.
 # Each closed section is a rounded nose with a narrow trailing edge.
 rings=[];N=28
 for h,lead,trail,scale in [(-3.49,-.688,2.212,.72),(-3.443,-.823,2.318,.89),(-3.279,-.992,2.418,.97),
                           (-2.75,-1.097,2.488,1),(-1.737,-1.216,2.535,1),(-1.706,-1.213,2.534,1),(-1.578,-1.127,2.528,.96),
                           (-1.537,-1.088,2.50,.91)]:
  ringpts=[]
  for j in range(N*2):
   u=(1-cos(j*pi/N))*.5
   x=lead+u*(trail-lead)
   width=(.236*sqrt(max(0,1-(1-u)**4))*(1-.97*u**1.2) if j!=N else 0)*scale
   top=max(0,(h+3.49)/1.953)
   ringpts.append((x,width*(1 if j<N else -1),h+.615*u*top))
  rings.append(ringpts)
 for k,(a,c) in enumerate(zip(rings,rings[1:])):
  n=len(a)
  poly(a+c,[(j,j+n,n+(j+1)%n,(j+1)%n) for j in range(n)],25 if k in (0,4) else 2,n)
  if not k:poly(a,[tuple(range(n))],25)
  if k==len(rings)-2:poly(c,[tuple(range(n-1,-1,-1))],25)
 for s in (-1,1):
  ty(0,.163*s,-1.94,.079,.168,25,36)
  ty(0,.206*s,-1.94,.015,.124,2,36)
  for j in range(6):
   a=j*pi/3;ty(.134*cos(a),.216*s,-1.94+.134*sin(a),.028,.015,16,6)
 ob=end();ob.location=(55.2,0,0);ob['maxAngleDeg']=35;ob['axis']='Y'
def rail_line(a,c,height=.87,spacing=1.31):
 q=Vector(a);v=Vector(c);n=max(1,math.ceil((v-q).length/spacing))
 for i in range(n+1):
  x,y,z=q.lerp(v,i/n);tz(x,y,z+height*.5,height,.025,6,6)
 for dz in (.48*height,height):tube(q+Vector((0,0,dz)),v+Vector((0,0,dz)),.019,6,6)
def ladder(x,y,z,h):
 for i in [-.26,.26]:tz(x+i,y,z+.5*h,h,.035,6,7)
 for j in np.arange(.17,h,.292):tx(x,y,z+j,.54,.026,15,6)
def steps(x,y,z,x2,z2):
 n=max(3,int(abs(z2-z)/.239))
 for j in range(n):
  a=(j+.5)/n;B(x+a*(x2-x),y,z+a*(z2-z),abs(x-x2)/n+.06,.786,.081,6)
 for s in (-1,1):
  yy=y+s*.395
  tube((x,yy,z),(x2,yy,z2),.065,1,7)
  tube((x,yy,z+.791),(x2,yy,z2+.791),.027,6,7)
  for a in [0,.5,1]:tz(x+a*(x2-x),yy,z+a*(z2-z)+.398,.796,.025,6)
def cabin(x,z,l,w,h,top=True):
 from quarters import house
 house(x,z,l,w,h,top)
def hatch(x,y,z,l=1.21,w=.94):
 B(x,y,z+.183,l,w,.36,1,.061);B(x,y,z+.379,l+.11,w+.067,.065,15,.024)
 for j in (-.25,.25):
  ty(x+l*j,y-.5*w,z+.28,.111,.046,7,8)
  B(x+l*j,y,z+.419,.049,w*.96,.036,6)
  # Twin dog handles, strap hinges and bolted feet. Keep the tread clear.
  q=x+l*j
  for s in (-1,1):
   tz(q,y+s*w*.424,z+.441,.008,.014,4,6)
   B(q,y+s*(w*.5+.006),z+.296,.098,.023,.134,6,.009)
   ty(q,y+s*(w*.5+.025),z+.267,.019,.018,16,6)
  tx(q,y+.5*w+.027,z+.371,.142,.026,16,12)
  for i in (-1,1):tx(q+.054*i,y+.5*w+.027,z+.371,.029,.029,6,12)
  tx(q,y-.5*w-.044,z+.28,.163,.015,4,10)
 B(x,y,z+.341,l+.018,w+.018,.016,4,.04)
 for s in (-1,1):
  B(x+s*l*.478,y,z+.416,.017,w*.89,.011,1,.004)
  for j in (-1,1):tz(x+s*l*.428,y+j*w*.416,z+.417,.012,.016,16,6)
 pipe([(x-.074,y-.3*w,z+.412),(x-.068,y-.3*w,z+.434),(x+.068,y-.3*w,z+.434),(x+.074,y-.3*w,z+.412)],.009,4)
def boxvent(x,y,z,w=.78,h=.98):
 B(x,y,z+h/2,w,.73,h,0,.06);B(x,y,z+h,w+.15,.83,.1,6)
 for s in [-1,1]:
  B(x,y+s*.372,z+.635*h,w*.8,.027,h*.413,10)
  for i in range(6):B(x,y+s*.396,z+h*(.45+.07*i),w*.84,.098,h*.032,1)
def funnel(x,z,rx,ry,h,q):
 # oval, raked stack with open cap and a separate spark screen
 N=44
 def pt(j,u,f):
  a=pi*2*j/N
  return (x+u*.137+rx*f*cos(a),ry*f*sin(a),z+u)
 tiers=[(0,1.08,1),(.23,1.06,0),(.64,1,0),(h-2.56,.965,0),(h-2.48,.973,10),(h-.43,.971,10),(h-.27,1.011,4),(h-.074,1.02,10),(h,.971,10),(h,.877,10),(h-1.95,.863,10)]
 for (a,r,m),(c,w,_) in zip(tiers,tiers[1:]):
  poly([pt(i,t,f) for t,f in [(a,r),(c,w)] for i in range(N)],[(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)],m,N)
 poly([pt(j,h-1.93,.874) for j in range(N)],[tuple(range(N))],10)
 for u in np.arange(.41,h-.16,1.02):
  pipe([pt(j,u,1.012 if u<h-2.49 else .987)for j in range(N+1)],.033,6 if u<h-2.51 else 16,6)
 for i in range(0,22,2):
  a=Vector(pt(i,h,.949));c=Vector(pt(i+22,h,.949))
  pipe([a.lerp(c,t)+Vector((0,0,.207*(1-(2*t-1)**2))) for t in np.linspace(0,1,7)],.036,16)
 for side in [-1,1]:
  for u in (0,.521,.93):
   x0=x-rx*.46+u;yy=side*(ry+.154)
   tube((x0,yy,z-.14),(x0+h*.137-.059,yy,z+h-.48),.102 if u==0 else .068,1 if u==0 else 6,12)
   for ht in np.arange(1,h-1,1.59):tz(x0+ht*.137,yy,z+ht,.069,.133,16)
  for xx in [x+rx+.32,x+rx+.88]:
   pipe([(xx,side*.531,z-.3),(xx+.81,side*.531,z+3.46),(xx+h*.141,side*.531,z+h-.72),(xx+h*.147+.23,side*.531,z+h-.46)],.155 if xx<x+rx+.5 else .106,0,10)
  ox=x-rx-.019
  tube((ox,side*.24,z),(ox+h*.137,side*.24,z+h-.2),.032,6)
 for dz in np.arange(.088,h-.32,.281):ty(x-rx-.027+dz*.137,0,z+dz,.539,.027,6,7)
def launcher(x,z,flip):
 # Non-operating banks and wind shields as deck dressing.
 tz(x,0,z+.333,.638,1.54,4,42)
 tz(x,0,z+.685,.146,1.671,0,48)
 B(x,0,z+.918,6.54,3.062,.39,1,.14)
 for yy in [-1.096,-.366,.366,1.096]:
  tx(x,yy,z+1.29,7.107,.331,0,18)
  for u in [-3.51,-2.4,0,2.21,3.51]:tx(x+u,yy,z+1.29,.111,.365,6,16)
  tx(x+3.59*flip,yy,z+1.29,.08,.302,4,18)
  tx(x+3.64*flip,yy,z+1.29,.034,.261,1,18)
 B(x-.68*flip,0,z+1.834,4.39,3.064,1.38,0,.324)
 for i in range(7):B(x-.68*flip+(i-3)*.619,0,z+1.842,.061,3.099,1.389,1,.023)
 B(x-1.41*flip,0,z+2.668,1.671,1.743,.499,15,.12)
 for s in (-1,1):
  B(x-1.42*flip,s*.874,z+2.704,1.276,.108,.186,9)
  tx(x-.67*flip,s*1.576,z+1.797,4.17,.047,6)
def access(side):
 # Lead the two service lines above the door heads and inboard of the
 # ladder. Preserve the clear landing and the full-width door traverse.
 s=side
 for k in (0,1):
  h=7.487+.214*k
  q=3.041
  line=[(-22.485,2.659,5.497+.192*k),(-22.485,q,5.497+.192*k),(-22.485,q,7.173+.192*k),
    (-22.443,q,h-.148),(-22.328,q,h-.038),(-22.173,q,h),(-18.217,q,h),
    (-17.948,2.983,h),(-17.762,2.913,h),(-17.565,2.671,h),(-17.497,2.62,h),
    (-15.896,2.62,h),(-15.527,2.62,h-.117),(-14.62,2.33,6.36+.192*k),(-11.34,1.47,5.07+.192*k)]
  pipe([(x,y*s,z) for x,y,z in line],.069,0,14)
  for x in (-21.889,-20.634,-18.307):
   tx(x,s*q,h,.077,.089,1,18)
   tx(x,s*q,h,.031,.094,6,18)
   B(x,s*2.865,h,.056,.262,.086,1)
  joint=-21.258+k*.271
  tx(joint,s*q,h,.091,.119,4,28)
  for t in (-1,1):tx(joint+t*.023,s*q,h,.042,.123,6,28)
  for j in range(8):
   a=pi*j/4
   tx(joint,s*q+.094*cos(a),h+.094*sin(a),.122,.017,16,6)
 # Caged bulkhead service lamp on a projecting enamel bracket.
 x=-20.082;y=s*2.876;h=7.027
 ty(x,2.694*s,h+.063,.133,.116,1,20)
 ty(x,2.789*s,h+.063,.182,.033,6,14)
 tz(x,y,h+.067,.054,.114,4,24)
 tz(x,y,h-.041,.171,.064,8,24)
 tz(x,y,h-.142,.043,.074,6,24)
 for j in range(6):
  a=pi*j/3
  pipe([(x+r*cos(a),y+r*sin(a),h+z) for r,z in [(.087,.049),(.087,-.099),(.056,-.147)]],.008,7,6)
 ring((x,y,h-.058),.087,2,7,.006,18)
 # Deck treads at the threshold and the foot of the stair, flush fasteners
 # and painted edge stripes. Keep the lens and landing over the deck.
 for x,y,w,l in [(-19.06,3.241,1.086,.864),(-18.293,3.074,.609,.577)]:
  B(x,s*y,5.12,w,l,.028,17)
  for d in (-1,1):
   B(x+d*(w/2-.035),s*y,5.135,.031,l-.024,.006,24)
   for f in (-1,1):tz(x+d*(w/2-.068),s*y+f*(l/2-.037),5.135,.009,.015,6,6)
  for i,a in enumerate(np.arange(x-w/2+.122,x+w/2-.089,.079)):
   for u in np.arange(y-l/2+.09,y+l/2-.04,.105):
    z=5.134
    tube((a-.017,s*u-.031*(-1)**i,z),(a+.017,s*u+.031*(-1)**i,z),.008,6,5)
 # Heel plates and rows of rivets on the exposed forecastle bulwark.
 for xx in (-21.302,-20.45,-19.762,-18.448):
  for j in range(8):ty(xx,s*2.66,5.338+.241*j,.035,.018,15,7)
 for xx in (-17.84,-16.71,-15.694):
  y=s*(W(xx)-.339)
  for u in (-.127,.127):tz(xx+u,y,5.109,.022,.026,6,8)
  for k in range(5):B(xx+.049*(k-2),y,5.106,.026,.139,.012,4)

def foredetail(side):
 # Small metalwork catches the light on the foredeck close-ups.
 for x in (-44.74,-46.25):
  h=Z(x);y=side*1.19
  for s in (-1,1):tz(x,y,h+.383+s*.094,.042,.361,4,40)
  for j in range(16):
   a=j*pi/8
   tz(x+.478*cos(a),y+.478*sin(a),h+.26,.054,.025,6,6)
   tz(x+.329*cos(a),y+.329*sin(a),h+.383,.154,.028,6,8)
  tz(x,y,h+.853,.052,.192,16,36)
  tz(x,y,h+.899,.054,.097,7,8)
  ring((x,y,h+.708),.401,2,6,.019,32)
 # Stud links and hawse lips.
 for i,x in enumerate(np.arange(-54.19,-46.47,.201)):
  y=side*(.882+.039*(x+54.2));z=Z(x)+.103
  if i%2:ty(x,y,z,.168,.022,4,8)
  else:tz(x,y,z,.172,.022,4,8)
 x=-54.19;y=.882*side;z=Z(x)
 tz(x,y,z+.039,.057,.245,1,32)
 tz(x,y,z+.069,.011,.187,10,32)
 ring((x,y,z+.083),.205,2,6,.032,30)
 for j in (0,1,2):
  x=-42.882+j*1.696;y=side*1.641;z=Z(x)+.413
  for t in (-1,1):
   tx(x,y+t*.401,z,.995,.015,4,8)
   for u in (-1,1):
    tz(x+u*.477,y+t*.339,z,.052,.039,16,8)
    tz(x+u*.477,y+t*.339,z+.027,.018,.027,7,6)
  pipe([(x,y+d,z+h) for d,h in [(-.125,0),(-.125,.077),(.125,.077),(.125,0)]],.023,6,10)
def superstructure():
 start('04_MachineryDeck')
 cabin(-10.181,2.8,7.7,4.42,2.067)
 cabin(7.998,2.8,8.52,4.142,2.142)
 cabin(31.62,2.8,10.736,5.68,2.109)
 cabin(21.934,2.8,5.4,3.543,1.933)
 for side in [-1,1]:
  steps(-15.293,side*3.57,5.111,-12.605,2.8)
  steps(37.045,side*2.726,4.992,38.798,2.803)
  for x in (-14.3,11.6,24.899,28.37,35.12):
   boxvent(x,side*(3.31 if x>25 else 2.786),2.812,.753,.968 if x<26 else 1.379)
  access(side)
  for x,h in [(-13.2,4.84),(5.,4.94),(27.41,4.926),(33.1,4.95)]:ladder(x,(2.386 if x<15 else 3.031)*side,2.831,h-2.831)
  for a,c,h,y in [(-13.87,-6.47,4.93,2.35),(3.84,11.96,5.01,2.21),(26.28,36.91,4.979,2.93)]:
   from access import service_rail
   service_rail(rail_line,a,c,y*side,h)
 funnel(-10.182,4.906,2.36,1.365,9.172,0)
 funnel(6.391,4.944,1.706,1.203,7.899,1)
 launcher(-1.116,2.808,1);launcher(15.87,2.805,-1)
 for side in (-1,1):
  from rescue import boat
  boat(-9.542,3.72*side,5.132,6.282,1.612)
  boat(.455,3.616*side,3.43,5.459,1.473)
  tx(21.72,side*2.93,3.605,6.86,.344,1,16)
  tx(21.72,side*3.69,3.605,6.86,.344,0,16)
  for xx in (18.84,20.681,22.959,24.487):
   B(xx,side*3.35,3.068,.173,1.713,.554,1)
   B(xx,side*3.35,3.967,.156,1.714,.086,6)
  for x in (-4.82,5.84,12.73,16.21,40.501,43.71,48.602):
   hatch(x,side*(3.281 if x<40 else 2.18),Z(x))
 end()

def rigging():
 start('05_Aerials')
 # Tapered tripod, signal stays and halyards
 mast=(24.27,0,17.38)
 tube((23.802,0,4.701),mast,.211,0,15,.086)
 tube(mast,(24.48,0,21.252),.094,16,12,.043)
 for sign in [-1,1]:
  tube((21.54,sign*1.295,4.738),(24.021,0,11.78),.113,0,11,.06)
  tube((24.219,0,15.227),(24.349,sign*2.639,16.422),.04,0,8)
  arc((-16.51,sign*2.90,19.55),(24.352,sign*2.577,16.418),.927,.018,11,36)
  arc((-16.42,sign*1.52,23.72),(24.399,sign*1.41,18.82),.721,.015,11,36)
  for t in (0,1):
   arc((24.35,sign*(2.391-t*.397),16.42),(22.3+t,sign*1.612,5.73),.282,.014,11)
  arc((24.46,0,20.632),(56.73,0,5.924),.64,.017,11,26) if sign<0 else None
  arc((-16.42,0,24.52),(-57.67,0,8.49),1.238,.012,11,32) if sign==-1 else None
 arc((-16.42,0,24.52),(24.471,0,20.76),.889,.023,11,30)
 ty(24.35,0,16.422,5.34,.071,0)
 ty(24.39,0,18.832,3.01,.063,16)
 for i in range(8):ty(24.32,0,17.19+i*.297,.871,.018,6,7)
 tz(24.18,0,13.04,.126,.97,17,28)
 for j in range(14):
  a=j*2*pi/14
  tz(24.18+.93*cos(a),.93*sin(a),13.455,.802,.026,6,6)
 ring((24.18,0,13.84),.93,2,6,.024,28)
 for i in range(29):ty(23.754+i*.012,0,5.23+i*.254,.503,.026,6,7)
 tz(56.73,0,4.56,3.163,.066,0)
 tz(-57.67,0,7.535,2.13,.052,0)
 # Wire haulage cranes
 for s in (-1,1):
  for x0 in (-6.009,11.381):
   y=s*4.405
   tz(x0,y,3.933,2.219,.115,0)
   pipe([(x0,y,5.04),(x0,y,5.74),(x0-.29,y,6.232),(x0-.924,y,6.446)],.095,0)
   ty(x0-.924,y,6.446,.156,.142,6)
   tube((x0-.924,y,6.446),(x0-.924,y,5.08),.029,11)
   tz(x0-.924,y,5.059,.229,.093,16)
 end()
def fittings():
 start('06_Foredeck')
 for side in (-1,1):
  foredetail(side)
  # Pair of anchor cables on the foredeck with alternating links
  for xx in (-44.74,-46.25):
   yy=side*1.19
   for h,r,j in ((.131,.521,4),(.382,.336,1),(.606,.415,15),(.723,.231,1)):
    tz(xx,yy,Z(xx)+h,.246,r,j,22)
   for a in range(10):tz(xx+.36*cos(pi*a/5),yy+.36*sin(pi*a/5),Z(xx)+.726,.078,.035,16,6)
  for i,x in enumerate(np.arange(-54.19,-46.47,.201)):
   y=side*(.882+.039*(x+54.2))
   pts=[(x+.151*cos(t),y+(.086*sin(t) if i%2 else 0),Z(x)+.103+(.094*sin(t) if i%2==0 else 0)) for t in np.linspace(0,2*pi,9)]
   pipe(pts,.032,16,6)
  x=-53.08;z=4.621;yy=side*at(x,z)
  ty(x,yy,z,.271,.392,4,22);ty(x,yy+side*.057,z,.233,.295,10,20)
  tube((x,yy+side*.211,z),(x+.583,yy+side*.355,z-1.338),.106,16)
  pipe([(x-.054,yy+side*.266,z-.668),(x+.072,yy+side*.367,z-1.105),(x+.583,yy+side*.355,z-1.338),(x+1.125,yy+side*.481,z-1.124),(x+1.313,yy+side*.51,z-.731)],.129,16,10)
  for j in (0,1,2):hatch(-42.882+j*1.696,side*1.641,Z(-42.882+j*1.696),1.158,.825)
 # raised stem, brass chrysanthemum omitted on a destroyer
 for x in (-55.52,-49.873,-42.076,45.228,47.184,53.111):
  hatch(x,0,Z(x),1.44,.94)
 end()
 start('07_Fantail')
 for s in (-1,1):
  for u in (1.41,2.26):
   y=s*u
   for j in range(8):
    xx=49.8+j*.796
    ty(xx,y,Z(xx)+.539,.658,.33,1,16)
    for t in [-.29,.29]:ty(xx,y+t,Z(xx)+.539,.056,.354,6,14)
   for t in [-.39,.39]:
    pipe([(x,y+t,Z(x)+.374) for x in np.arange(49.32,56.85,.538)],.052,15)
    pipe([(x,y+t,Z(x)+.654) for x in np.arange(49.32,56.85,.538)],.037,6)
    for j in range(5):
     xx=49.32+j*1.626;tz(xx,y+t,Z(xx)+.361,.673,.039,6)
  for xx in [44.79,47.846]:
   y=s*3.16;tz(xx,y,Z(xx)+.413,.83,.219,0)
   ty(xx,y,Z(xx)+.862,.673,.323,1)
   tz(xx,y,Z(xx)+1.101,.117,.207,6)
 # louvred air trunks and ready-use boxes off the gun positions
 for x,y in [(-31.18,3.077),(-27.3,2.68),(9.964,3.78),(13.44,2.639),(29.116,3.719),(35.296,3.44),(37.725,3.873),(43.24,2.88)]:
  for ss in [-1,1]:
   zz=Z(x);B(x,ss*y,zz+.342,1.077,.561,.66,0,.087);B(x,ss*y,zz+.701,1.116,.637,.077,15,.027)
   for xx in (x-.249,x+.249):B(xx,ss*(y+.29),zz+.606,.08,.049,.172,16)
 end()
def mounts_all():
 import mounts
 bases=[]
 def register(k,n,x,y,z,rot,limit):
  name=('M'+str(n)) if k=='M' else ('A%02d'%n)
  ob=mounts.build(k,name,(x,y,z),radians(rot))
  yaw=b.data.objects['Rig_'+name+'_Yaw']
  if name=='A01':
   for t in (1,2,3):
    barrel=b.data.objects['Rig_'+name+'_Pitch'+str(t)]
    barrel['minPitch']=22
    barrel.rotation_euler.y=radians(22)
   b.data.objects['Rig_'+name+'_Sight'].rotation_euler.y=radians(22)
  yaw['minYaw']=-limit;yaw['maxYaw']=limit
  bases.append([name,x,y,z,rot,limit])
 start('08_Plinthe')
 for j,x in enumerate([-33.82,40.68],1):
  tz(x,0,Z(x)+.19,.417,1.751,1,48)
  tz(x,0,Z(x)+.411,.134,1.647,6,48)
  register('M',j,x,0,Z(x)+.476,0 if j==1 else 180,112)
 points=[(-28.673,0,5.54,0,83),(7.23,-3.511,6.34,90,72),(7.23,3.511,6.34,-90,72),(33.11,-1.642,5.81,117,62),(33.11,1.642,5.81,-117,62)]
 for j,(x,y,z,a,lim) in enumerate(points,1):
  if j==1:tz(x,y,5.32,.46,1.131,0,32)
  else:
   z0=2.8 if j<4 else 4.973
   for dx in [-.796,.796]:
    for dy in [-.612,.612]:
     tz(x+dx,y+dy,(z0+z)*.5,z-z0,.096,0)
     tube((x+dx,y+dy,z0+.084),(x-dx,y+dy,z-.118),.045,1)
   if j in [2,3]:
    from access import platform_ladder
    platform_ladder(x,y,z0,z)
    B(x-.566,y*.754,z-.186,3.532,1.944,.142,0)
  tz(x,y,z-.074,.148,1.524,1,42)
  ring((x,y,z),1.489,2,6,.044,40)
  for i in range(16):
   r=pi/8*i;tz(x+1.485*cos(r),y+1.485*sin(r),z+.277,.559,.027,6,6)
  ring((x,y,z+.536),1.488,2,6,.024,40)
  register('T',j,x,y,z,a,lim)
 j=6
 for x,w in [(-30.26,3.772),(-17.92,4.254),(4.145,4.171),(13.991,4.317),(17.25,4.232),(30.818,3.996),(46.17,3.516),(-42.437,3.04)]:
  for side in (-1,1):
   y=w*side;z=Z(x)
   tz(x,y,z+.056,.124,.521,1,24)
   register('S',j,x,y,z+.124,-90*side,54)
   j+=1
 end()
 (D/'bases.json').write_text(json.dumps(bases,indent=1))
 return bases
def make():
 init();hull();screws();superstructure();fittings();rigging()
 import bridge
 bridge.build()
 bases=mounts_all()
 b.context.view_layer.update()
 return bases
