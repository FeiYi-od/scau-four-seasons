# SPDX-License-Identifier: GPL-3.0-only
import sys, pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from studio import *
up=V((0,0,1));ex=V((1,0,0))
def radial(a,h=0):return V((cos(a),sin(a),h))
def ortho(d):
 n=d.cross(ex if abs(d.z)>.9 else up).normalized()
 return n,d.cross(n)
def palm(seed):
 r=random.Random(seed);u=r.uniform;wood=Batch();green=Batch()
 H=u(8.7,11.1);lean=radial(u(0,tau))*u(.06,.44);head=up*H+lean
 pts=[up*H*t+lean*(1-(1-t)**2) for t in (-.025,.016,.075,.4,.68,.85,.9,.96,1,1.06)]
 wood.tube(pts,[.41,.385,.29,.235,.26,.221,.243,.24,.21,.11],22,[0]*6+[1]*3,.017)
 for i in range(72):
  t=.06+i*.0119;pt=up*(H*t)+lean*(1-(1-t)**2);w=.24+(.056*max(0,(.31-t)/.25))+.02*sin(t*9+1)
  wood.tube([pt,pt+up*.023],[w,w+.002],18,2)
 for i in range(27):
  a=i*2.4+u(-.5,.5);m=radial(a);n=radial(a+pi/2)
  t=i/26;L=u(3.4,4.2)*(1-.57*t**3);z=u(1.1,3)+4.2*t;dip=u(3.2,4.5)*(1-.54*t)
  def leaf(s):return head+up*(s*z-dip*s*s+.71*t-.42)+m*(s*L)+n*(s*s*.39*sin(a*2))
  wood.tube([leaf(j/12) for j in range(13)],[.056*(1-j/13)**1.2 for j in range(13)],5,1)
  for side in [-1,1]:
   for j in range(62):
    f=.095+.899*(j+u(0,.6))/62;sz=(sin(f*pi))**.44*u(.76,1.18)
    p=leaf(f);dr=n*side*u(.39,.83)*sz+m*(.29+f*.29);d=up*(u(.48,1.06)-.42*t)*sz
    q=up*u(-.11,.34)*sz;w=m*u(.018,.04)+up*.009;mi=r.randrange(4)
    green.grid([[p-w,p+w],[p+dr*.5+q-w*.92,p+dr*.5+q+w*.92],[p+dr-d-w*.055,p+dr-d+w*.055]],mi)
 return wood,green
def broadleaf(seed,kind):
 # Flowering panicles carried only on terminal twigs. Independent summer flush.
 r=random.Random(seed);u=r.uniform;c=kind=='silk';wood=Batch();leaf=Batch();pet=Batch();tips=[]
 lean=radial(u(0,tau))*u(.1,.43)
 pivot=up*u(2,2.85)+lean
 wood.tube([up*-.18,up*.08,pivot*.21,pivot*.52+ex*.035,pivot*.85,pivot],[.31,.25,.18,.168,.15,.15],18,0,.075)
 rr=random.Random(seed*177)
 for j in range(13):
  d=radial(j*.49+rr.uniform(-.2,.2));w=radial(j*.49+1.57)
  h=rr.uniform(.09,.33);R=rr.uniform(.29,.63);r0=rr.uniform(.022,.07)
  wood.tube([up*h+d*.153,d*.226+up*.066,d*.275+up*.016+w*.028,d*R-up*.023+w*rr.uniform(-.155,.14),d*(R+.22)-up*.092],[r0*.7,r0,r0*.78,r0*.42,r0*.17],9,0,.08)
 def spray(p,dir,L,rad,level):
  w=dir.normalized();lat=ortho(w)[0];bulge=lat*u(-.26,.26)-up*u(.03,.21)
  path=[p,p+w*L*.35+bulge*L*.66,p+w*L*.72+bulge*L*.45,p+w*L]
  wood.tube(path,[rad,rad*.82,rad*.69,rad*.46],max(3,10-level*2),0,.03 if level<2 else 0)
  if level<4:
   count=[r.randint(3,4),r.randint(3,4),3,3][level]
   base=u(0,tau);q,k=ortho(w)
   for j in range(count):
    a=base+j*2.4;along=[3,2,1,2][j];turn=(q*cos(a)+k*sin(a))*u(.26,1.25)
    hd=w+turn+up*(u(-.08,.35) if level<3 else u(-.1,.27))
    if hd.z<-.53:hd.z=-.53
    spray(path[along],hd,L*u(.49,.76),rad*u(.36,.63),level+1)
  else:
   tip=path[-1];tips.append(tip)
   for j in range(9):
    t=u(.12,1);a=j*2.4
    q=p+(tip-p)*t
    d=(radial(a,u(-.56,.9))+.32*w).normalized();s=V((-d.y,d.x,0)).normalized()
    l=u(.102,.194);h=u(.028,.071);v=q+d*l*.57+up*.022
    mi=r.randrange(4);leaf.grid([[q,q+d*.018],[v-s*h,v+up*.014],[q+d*l-s*.015,q+d*l]],mi)
    leaf.grid([[q+d*.018,q],[v+up*.014,v+s*h],[q+d*l,q+d*l+s*.015]],mi)
   if r.random()<.07:return
   base=r.choice([0,1,1,2,3])
   for j in range(r.randint(7,10)):
    a=j*2.4+u(-.46,.46);d=radial(a,u(-.26,1.6)).normalized();q,k=ortho(d)
    center=tip+d*u(.02,.181);size=u(.046,.062) if not c else u(.062,.095);mi=base if r.random()<.71 else r.randrange(4)
    # Lobed corolla. Thin double-sided curved faces carry light.
    for i in range(5):
     a=i*1.2566+u(-.16,.16);f=q*cos(a)+k*sin(a);s=q*sin(a)-k*cos(a)
     mid=center+size*(f*.62+d*.42);end=center+size*(f+d*u(.15,.65))
     # Rib and alternating rolled margins; the silk flower has a pale throat.
     pet_width=.32 if c else .42
     v=s*size*pet_width
     pt=mid+f*size*.25
     basep=center+f*size*.25+d*size*.24
     if c:
      pet.face([center,basep-v*.52,basep+d*.002,basep+v*.52],6)
     pet.grid([[center if not c else basep-v*.52,center if not c else basep+v*.52],[mid-v,mid+v+d*size*.13],[pt-v*.85,pt+v*.87],[end-v*.14,end+v*.14]],mi)
    if j<3:
     d2=radial(a,u(-.1,.27))*.134;v=tip+d2*.53+up*.027;s=radial(a+1.57)*.044
     pet.face([tip,v-s,tip+d2,v+s],4+j%2)
 for k in range(8):
  a=k*2.4+u(-.34,.34);s=k/7
  d=radial(a,.11+.64*s+1.73*s*s+u(-.05,.26))
  spray(pivot*(1-.31*(1-s)),d,u(1.75,2.45)*(.84+s*.44),u(.071,.115),0)
 return wood,leaf,pet,tips
def cypress(seed):
 r=random.Random(seed);u=r.uniform;wood=Batch();leaf=Batch();winter=Batch()
 H=u(15.6,18.7);a=u(0,6);slant=radial(a)*u(.22,.92)
 def trunk(t):return slant*(t+.14*sin(t*6))+up*t*H
 wood.tube([trunk(t) for t in [-.125,-.01,.018,.032,.081,.15,.28,.49,.69,.8,.95,1]],[.84,.60,.55,.49,.34,.281,.256,.20,.129,.089,.036,.007],42,0,.112)
 for i in range(96):
  t=(i+u(0,.9))/107+.1;a=i*2.39996+u(-.4,.42)
  d=radial(a);n=radial(a+1.571);p=trunk(t);size=(1-t)**.61*u(3,6.4);rise=u(.23,.64)+t*.36
  if i<5:size*=.42
  def axis(f):return p+size*(d*f+up*(rise*f-.27*sin(f*pi))+n*.12*f*sin(a*3))
  path=[axis(j/6) for j in range(7)]
  wood.tube(path,[(.007+.056*(1-t))*(1-j/7)**1.5 for j in range(7)],5)
  for j in range(19):
   f=u(.12,.99);v=axis(f);l=size*u(.37,.63)*(1-f*.67);k=n*((j%2)*2-1)*u(.35,.83)+d*.62
   drop=u(.05,.56);skew=u(.1,.4)
   def spr(t):return v+l*(k*t+up*(skew*sin(t*pi)-drop*t*t))
   wood.tube([v,spr(.55),spr(1)],[.012,.007,.0017],3)
   if i<5:continue
   m=r.choice([0,0,1,2,3]);late=r.random()>.27
   for h in range(17):
    tt=r.random();st=spr(tt);direction=radial(u(0,tau),u(-2.4,.3)).normalized()
    ln=u(.21,.51);top=st+direction*ln*.78-up*ln*.45;side=direction.cross(up).normalized()
    for g in range(6):
     u0=g/6;u1=u0+.32
     s0=st.lerp(top,u0)+up*(.044*sin(pi*u0));s1=st.lerp(top,u1)+up*(.044*sin(pi*u1))
     co=m if r.random()<.55 else r.randrange(4)
     lat=side*(.034*(1-.66*u0))*((-1)**g);q=direction*.066+lat*2
     pts=[s0,s0+q,s1+lat*.48,s1]
     leaf.face(pts,co)
     if late and r.random()<.82:winter.face(pts,co)
 return wood,leaf,winter
from taxodium import cypress
def make():
 b.ops.wm.read_factory_settings(use_empty=True)
 bark=surface('树皮 · 朴木与涂白','chinese_hackberry_bark',1.7,.85,.03,(.75,.75,.55),True)
 bark2=surface('树皮 · 羊蹄甲','japanese_camphor_bark',1.1,.83,.03,(.93,.93,.56),True)
 barkc=surface('树皮 · 杉木纵裂','metasequoia_bark',2,.81,.038,(.94,.94,.44))
 barkp=surface('树皮 · 大王椰','palm_tree_bark',1.4,.85,.02,(.71,.71,.64))
 greens=[foliage('复叶 · '+str(j),t) for j,t in enumerate(['497128','73862f','59742b','335524'])]
 winter=[foliage('冬羽 · '+str(j),t,.38) for j,t in enumerate(['a34519','d4781b','813414','c55a14','a29b28','d89422','993612','bd7826'])]
 shell=[barkp,basic('叶鞘','667133'),basic('叶痕','747262')]
 def save(batch,n,mats):
  print(n,len(batch.f),flush=True)
  m=batch.finish(n,mats,True);m.use_fake_user=True
 for i in range(2):
  a,c=palm(79+i);save(a,'palm.b'+str(i),shell);save(c,'palm.l'+str(i),greens)
 for i in range(3):
  a,c,d=cypress(i+12);save(a,'cedar.b'+str(i),[barkc]);save(c,'cedar.l'+str(i),greens);save(d,'cedar.w'+str(i),winter[:4] if i!=1 else winter[4:])
  del a,c,d
 pots=[['f3b4d3','ffdeec','fff4ef','ee91c1'],['ffed28','ffdb15','fff66a','ffce12'],['f59dbd','f26b98','ffd2e3','e6558c'],['fff1ed','f8e7e9','f7e2ea','fdf5ef']]
 tips={}
 for i,kind in enumerate(('bau','yellow','silk','white','bau')):
  colors=[foliage('花序 · '+kind+str(j),t,.39) for j,t in enumerate(pots[i%4])]+greens[:2]+[foliage('乳白花心','ffedc5',.43)]
  a,c,d,ps=broadleaf(i+91,kind);save(a,'bloom.b'+str(i),[bark2 if i%2 else bark]);save(c,'bloom.l'+str(i),greens);save(d,'bloom.f'+str(i),colors)
  tips[i]=[list(p) for p in ps];del a,c,d
 (root/'stage/tips.json').write_text(json.dumps(tips))
 b.ops.wm.save_as_mainfile(filepath=str(root/'stage/arboretum.blend'),compress=True)
if __name__=='__main__':make()
