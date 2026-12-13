# SPDX-License-Identifier: GPL-3.0-only
from studio import *
from botanical import radial,ortho,up
from lens import SHOTS
def specimen(seasons):
 # Attach the flowering branch to an actual southern tip, and use its real location to pull focus.
 g=section('花序标本　宫粉羊蹄甲',seasons[0]);rr=random.Random(9461);u=rr.uniform
 prototypes=json.loads((root/'stage/tips.json').read_text())
 twigs=[o for o in D.objects if o.instance_collection and o.instance_collection.name.endswith(('bloom.f0','bloom.f4')) and o.location.x< -510]
 twig=min(twigs,key=lambda o:(o.location-V((-516,-263,0))).length)
 def world(pt):return twig.location+twig.rotation_euler.to_matrix()@(V(pt)*twig.scale)
 origin=world(min(prototypes[twig.instance_collection.name[-1]],key=lambda pt:world(pt).y+.45*abs(world(pt).z-4)))
 position=origin+V((.21,-.446,.058))
 v=Batch()
 a=V((0,0,0));fr=V((.41,-.83,.36)).normalized();sx=V((1,0,0))
 stem=V((-.11,.094,-.043))
 v.tube([origin-position,stem*2+V((0,.044,.046)),stem,V((-.045,.061,-.021)),a],[.008,.0056,.004,.002,.0014],13,0,.041)
 colors=[basic('细枝','64422e'),foliage('细脉','839040'),foliage('花萼','82633d'),basic('花粉囊','c58c47'),foliage('花柱','fcdbc2'),foliage('嫩叶','638922'),foliage('叶脉','9bb53e'),foliage('花芽','e394b6')]
 def bloom(c,normal,scale,roll):
  s,t=ortho(normal);base=u(0,1)
  for j in range(5):
   d=roll+j*tau/5+u(-.13,.14)
   ex=s*cos(d)+t*sin(d);ey=normal.cross(ex)
   length=u(.038,.053)*scale*(1.14 if j==0 else 1)
   phase=rr.random()*tau
   curl=u(-.75,.25);lift=u(.58,.96);tilt=u(-.18,.23)
   def point(q,w):
    width=.43*(.09+.85*sin(pi*q)**.51)*(.16+1.23*q**.76)
    fold=.047*sin(w*7+q*5+phase)+(.01+.016*q)*sin(w*14-q*2+phase)+.028*sin(q*11+phase)
    x=q-.11*w*w*q**3+.018*sin(w*14+q)*q**3
    y=width*w+tilt*q**2
    z=q*lift-.48*q*q+q**3*curl*.58+q*(.101*w*w+fold)
    return c+length*(ex*x+ey*y+normal*z)
   # A backing tissue and forked strands share coordinates on the curved petal.
   n,m=(188,184) if scale>1 else (64,55)
   Q,W=np.meshgrid(np.arange(n+1)/n,np.arange(m+1)*2/m-1,indexing='ij')
   width=.455*(.035+.915*np.sin(pi*Q)**.56)*(.225+1.24*Q**.81)
   warp=W+.042*np.sin(6*Q+W*9+phase)+.016*np.cos(Q*11+W*17+phase)+.008*np.cos(17*Q+33*W)
   ribs=warp*(9+2*Q)+.37*np.sin(3*Q+phase)
   r0=np.exp(-np.sin(ribs)**2*104)
   r1=np.exp(-np.sin(3*ribs+2.5*np.sin(3*Q+phase)+.15*np.sin(23*Q+phase))**2*35)
   r2=np.exp(-np.sin(9*ribs+6*Q+np.sin(18*Q+W*6))**2*10)
   fork=.5+.5*np.sin(8*warp+phase+13*Q)
   width_r=.5+.5*np.cos(12*warp-3*Q+phase)
   split=2.6*ribs+2.3*np.sin(5*Q-3*W+phase)+.17*np.sin(Q*27)
   rr0=np.exp(-np.sin(split)**2*32)*fork
   vein=.35*r0*(.44+.65*width_r)+.16*r1+.13*r2+.147*rr0
   fold=.04*np.sin(W*7+Q*6+phase)+(.01+.018*Q)*np.sin(W*14-Q*2+phase)+.025*np.sin(Q*11+phase)
   edge=Q**3+W**6*Q
   flutter=.005*np.cos(W*36-Q*12+phase)+.0027*np.cos(66*W+15*Q+phase)+.0012*np.cos(99*W-36*Q)
   X=Q-.098*W*W*Q**3+.011*np.sin(W*10+Q)*Q**3+flutter*edge
   Y=width*W+tilt*Q**2+edge*.0035*np.sin(Q*45+phase)
   Z=Q*lift-.48*Q*Q+Q**3*curl*.58+Q*(.121*W*W+fold+.0038*r0+.0017*r1)+edge*flutter*1.47
   pt=np.array(c)+length*(X[...,None]*np.array(ex)+Y[...,None]*np.array(ey)+Z[...,None]*np.array(normal))
   k=len(v.v);v.grid(pt.tolist(),8+(j==0))
   deep=np.clip(.06+vein+Q**3*.31+abs(W)*.066+.071*np.sin(7*Q+phase)+.031*np.sin(W*61+Q*6),0,.9)
   hue=np.array((1.07,.771,.865))+deep[...,None]*np.array((-.126,-.673,-.37))
   if j==0:
    # Vary the broken purple streaks along the flag's vascular bundles.
    spread=np.exp(-W*W*4.2)*np.minimum(1,4*(1-Q))
    fleck=(np.sin(40*Q+21*W+phase)+np.cos(47*W-37*Q))*.25
    frac=(spread*(.7+vein*1.6+fleck*.46)+.42*r0*spread**.45)*np.minimum(1,Q*7)
    hue+=np.clip(frac,0,.986)[...,None]*(np.array((.43,.002,.114))-hue)
    hue+=np.clip((1-Q/.25)*np.exp(-W*W*4),0,1)[...,None]*(np.array((1,.52,.099))-hue)
   else:
    hue-=np.exp(-((Q-.32)/.24)**2)[...,None]*np.array((.053,.149,.05))
   # Local abrasion, lesions and yellowing follow a few points on the lip.
   rr1=np.random.default_rng(int(97132*scale+587*phase))
   spots=np.zeros_like(W)
   for spot in range(rr1.integers(4,13)):
    oq,ow=rr1.uniform(.44,.998),rr1.choice([-1.,1.])*rr1.uniform(.62,1.02)
    radius=rr1.uniform(.003,.014)
    spots+=np.exp(-((W-ow)**2*.235+(Q-oq)**2)/(radius*radius))
   age=np.clip(.5+.5*np.cos(phase+Q*7+W*4),0,1)
   brown=.22*age**5*(Q**28+W**38)+.64*spots
   hue=hue+np.minimum(1,brown)[...,None]*(np.array((.51,.148,.057))-hue)
   patches.append((k,hue.reshape(-1,3)))
  def filament(side,rot):
   pp=side.cross(normal).normalized()
   end=poll(1)
   axis=(side*.54+pp*.38+normal*.37).normalized()
   for flip in (-1,1):
    base=end+pp*.00029*flip
    v.tube([base+axis*(f-.5)*.0049+normal*.0003*sin(f*pi) for f in [0,.15,.5,.85,1]],[.00007,.00031,.00039,.00034,.00006],10,3,.052)
    for l in range(87 if scale>1 else 23):
     tt=u(.06,.94);q=u(0,tau);meshdir=(normal*cos(q)+pp*sin(q))
     pt=base+axis*(tt-.5)*.0049+normal*.0003*sin(tt*pi)+meshdir*(.00035*sin(tt*pi)**.57)
     w=u(.000036,.000084)
     v.tube([pt-axis*w,pt,pt+axis*w],[.000009,w,.00001],5,10+int(l%3==0))
  style=[c+normal*(.045*q)+t*(.018*q*q-.014*q)+s*(.009*q+.009*sin(2.5*q)) for q in np.linspace(0,1,27)]
  v.tube(style,[.00086-.00044*k/27 for k in range(27)],10,4)
  v.tube([style[-1]+normal*k*.00043 for k in range(4)],[.00048,.00083,.00095,.00041],10,11)
  for j in range(5):
   a=j*tau/5+u(-.3,.2);side=s*cos(a)+t*sin(a);length=scale*u(.028,.039)
   out=side*.36+normal
   def poll(x):return c+length*(x*out+t*(.31*x*x-.17*sin(pi*x)))
   v.tube([poll(x/13) for x in range(14)],[.00036*(1-i*.029) for i in range(14)],7,4)
   filament(side,a)
  v.tube([c-normal*.018,c-normal*.006,c],[.0012,.003,.0038],10,2)
 from math import exp
 patches=[]
 bloom(a,fr,1.07,-pi*.43)
 for pt,n,s,r in [(V((-.095,.068,.032)),V((-.74,-.36,.51)),.87,.8),(V((.076,.112,.027)),V((.71,-.43,.64)),.91,1.2),(V((-.057,.061,-.045)),V((-.28,-.65,-.64)),.74,1.9)]:
  v.tube([stem,pt*.75+stem*.42,pt],[.0024,.0018,.0013],8,1);bloom(pt,n.normalized(),s,r)
 for j in range(6):
  tip=stem+V((u(-.04,.195),u(-.059,.07),u(.005,.132)))
  v.tube([stem,tip*.44+stem*.56-V((0,.01,.006)),tip],[.0018,.0013,.0011],7,1)
  vec=V((u(-.014,.021),-.014,.026))
  v.tube([tip+vec*i/28+sx*.0014*sin(i*pi/28) for i in range(29)],[.00022+.0062*sin(pi*i/28)**.72 for i in range(29)],26,[1]*10+[7]*18,.024)
  axis=vec.normalized();xv,yv=ortho(axis)
  for q in range(5):
   d=xv*cos(q*tau/5)+yv*sin(q*tau/5);l=axis.cross(d)
   def sp(j,w):
    k=j/36*(.59+.11*sin(q*4+tip.x*42))*(1-.12*w*w)
    az=w*(.69-.43*(j/36)**2+.12*sin(w*4+j/11))+.21*k
    off=d*cos(az)+l*sin(az)
    return tip+vec*k+sx*.0014*sin(k*pi)+off*(.00046+.0064*sin(k*pi)**.72+.00012*cos(w*18+5*k)+.00028*k*w*w)
   v.grid([[sp(j,k/9-1) for k in range(19)] for j in range(37)],1)
   v.tube([sp(i,0)+d*.00008 for i in range(37)],[.000166*(1-i/41) for i in range(37)],6,6)
   for i in range(38):
    ff=(i*19+q)%35;ww=sin(61*i+q);p0=sp(ff,ww)
    v.tube([p0,p0+.00038*(d+ww*l+axis)],[.000027,.000008],3,4)
 for j in range(7):
  p=stem+(origin-position-stem)*u(.09,.51)
  d=radial(j*2.4,u(-.8,.65)).normalized();side=d.cross(up).normalized();base=p+d*.065
  v.tube([p.lerp(base,l/14)+up*.006*sin(l*pi/14) for l in range(15)],[.0019-.00071*sin(l*pi/22) for l in range(15)],10,1,.04)
  def pt(f,w):
   X=f*(.72+.244*sin(abs(w)*pi)-.44*w*w+.003*sin(w*71+j)+.006*sin(w*14+j)+.024*cos(4*w+j))
   return base+.12*(d*X+side*w*(.55+.07*sin(j*33))*(f**.63)*(1-.22*f**6)+up*((.14*abs(w)+w*.085*cos(j*32))*f-(.35+.12*cos(j))*X*X+.016*sin(9*w+X*6)+.0023*sin(w*56-X*11)+.005*cos(w*9+j)))
  v.grid([[pt(i/69,k/77-1) for k in range(155)] for i in range(70)],5)
  for k in range(-4,5):v.tube([pt(i/12,k/4)+up*.0003 for i in range(13)],[.00051*(1-i/14) for i in range(13)],5,6)
  for k in range(-4,4):
   for m in range(1,8):
    q0=.08+m*.096+.031*cos(7*j+4*k+21*m)
    for sg in (-1,1):
     vv=(k+.5+sg*.5)/4
     v.tube([pt(q0+.104*l/12,vv-sg*(l/12)*.121)+up*.00012 for l in range(13)],[.000119*(1-l/14) for l in range(13)],4,6)
 for idx in [1,5,7]:
  t=colors[idx].node_tree;tex=nod(t,'TexCoord',-1450,-720)
  n=noise(t,tex,'Object',392,-1200,-770,detail=5);f=noise(t,tex,'Object',31,-1200,-1280,detail=4)
  a=colorramp(t,[(.21,.32),(.73,1.41)],-920,-1230);wire(t,f,0,a,0)
  bump=nod(t,'Bump',-520,-730);bump.inputs['Strength'].default_value=.43;bump.inputs['Distance'].default_value=.00033;wire(t,n,0,bump,'Height')
  for nd in list(t.nodes):
   if nd.type in ['BSDF_PRINCIPLED','BSDF_TRANSLUCENT']:
    wire(t,bump,0,nd,'Normal')
    if nd.inputs[0].is_linked:
     rgb=mix(t,nd.inputs[0].links[0].from_node,0,a,0,x=-240,y=-1030);wire(t,rgb,0,nd,0)
 for nm in ['粉瓣 · 丝质','旗瓣 · 纵纹']:
  m=foliage(nm,'ffbfd9',.425);t=m.node_tree;vert=nod(t,'VertexColor',-520,-140);vert.layer_name='花脉'
  tex=nod(t,'TexCoord',-1460,-750)
  a=noise(t,tex,'Object',3960,-1160,-760,detail=2)
  x=colorramp(t,[(.19,.61),(.78,1.36)],-940,-760);wire(t,a,0,x,0)
  dye=mix(t,vert,0,x,0,x=-440,y=-410)
  bump=nod(t,'Bump',-240,-720);bump.inputs['Strength'].default_value=.36;bump.inputs['Distance'].default_value=.000057
  wire(t,a,0,bump,'Height')
  for nd in list(t.nodes):
   if nd.type in ['BSDF_PRINCIPLED','BSDF_TRANSLUCENT']:
    wire(t,dye,0,nd,0);wire(t,bump,0,nd,'Normal')
    if nd.type=='BSDF_PRINCIPLED':nd.inputs['Sheen Weight'].default_value=.14
  colors.append(m)
 colors.extend([basic('花粉 · 赭','ac5e27'),basic('花粉 · 金','ffb83e')])
 data=v.finish('宫粉羊蹄甲 · 春梢',colors,True);ca=data.color_attributes.new('花脉','FLOAT_COLOR','POINT')
 values=np.ones((len(v.v),4),np.float32)
 for k,patch in patches:values[k:k+len(patch),:3]=patch
 ca.data.foreach_set('color',values.ravel())
 ob=add('羊蹄甲 | 顶生花序',data,g,position)
 target=position+fr*.012+V((-.009,0,0))
 SHOTS['14']=(tuple(target+fr*.606+V((.139,0,-.072))),tuple(target),94,8)
 for j in range(16):
  ob.delta_rotation_euler.y=.031*sin(j*1.1)+.006*sin(j*2.7)
  ob.keyframe_insert('delta_rotation_euler',frame=j*16+1)
