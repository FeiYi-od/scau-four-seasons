# SPDX-License-Identifier: GPL-3.0-only
"""Soft sealed pouches. Model-space label geometry follows the same sampled film as the print."""
from shopgeom62 import *
from math import exp
from bisect import bisect_right

U=(-1,-.989,-.956,-.911,-.856,-.786,-.716,-.643,-.566,-.485,-.398,-.302,-.205,-.106,0,.106,.205,.302,.398,.485,.566,.643,.716,.786,.856,.911,.956,.989,1)
VROW=(0,.018,.043,.076,.118,.179,.239,.305,.372,.439,.506,.573,.64,.703,.751,.787,.816,.842,.867,.889,.906,.921,.933,.943,.955,.969,.985,1)
def bell(t):return exp(-t*t)
def interp(v,points):
 for (a,p),(b,q)in zip(points,points[1:]):
  if v<=b:return p+(q-p)*(v-a)/(b-a)
 return points[-1][1]
def dcolor(k):return 'foil62_'+k
class Pouch:
 def __init__(self,g,it,style):
  rand=random.Random('foil '+it.key+'/'+str(style))
  self.w,self.h,self.d=it.w,it.h,it.d
  self.grain=it.kind=='grain';self.g=g
  self.A=rand.uniform(.0,6.28);self.B=rand.uniform(.0,6.28);self.C=rand.uniform(.0,6.28)
  self.side=1 if style%2 else -1;self.slump=rand.uniform(.21,.99)
  self.slope=self.side*(.011+rand.random()*.017)
  self.press=.46 if self.grain else 1.
  self.keys=[]
  for sv in (1,-1):
   for sv2 in (1,-1):
    for j in range(3):
     self.keys.append((sv,sv2,.395+.195*j+rand.uniform(-.062,.062),rand.uniform(.12,.30),rand.uniform(.031,.063),rand.uniform(.057,.154)))
  # Perimeter pairs retain the broad base; front and rear meet at the side seals.
  F=[[self.point(u,v,-1)for u in U]for v in VROW]
  R=[[self.point(u,v,1)for u in U]for v in VROW]
  self.front=F
  head=it.trim if int(it.key[-1])%3==0 else it.main
  side=dcolor(it.main)
  for rows,flip in [(F,False),(R,True)]:
   v0=len(g.v)
   for row in rows:g.v.extend(row)
   n=len(U)
   for j in range(len(VROW)-1):
    k=dcolor(head) if VROW[j]>=.943 else side
    for i in range(n-1):
     b=v0+j*n+i;face=(b,b+1,b+n+1,b+n)
     if flip:g.face(face[::-1],k,True)
     else:
      g.face((b,b+1,b+n+1),k,True);g.face((b,b+n+1,b+n),k,True)
  for i in [0,-1]:
   for j in range(len(VROW)-1):
    q=[F[j][i],R[j][i],R[j+1][i],F[j+1][i]]
    g.quad(q if i==0 else q[::-1],side)
  for j in [0,-1]:
   for i in range(len(U)-1):
    q=[F[j][i],F[j][i+1],R[j][i+1],R[j][i]]
    g.quad(q if j else q[::-1],side)
  # Thermally pressed ribs run across the folded seal instead of an attached cap.
  for i in range(37):
   u=(i-18)*.0532
   q=[self.face(u-.008,.950,.00003),self.face(u,.948,.00041),self.face(u+.008,.949,.00003),self.face(u-.008,.992,.00002),self.face(u,.996,.0004),self.face(u+.008,.993,.00002)]
   g.piece(q,[(0,1,4,3),(1,2,5,4)],dcolor(head),False)
  for m in [.938,.944]:
   self.ribbon(-.976,.976,lambda u:m,lambda u:m+.004,dcolor(head))
 def point(self,u,v,s):
  X=self.w*.488;Y=self.d*.482;H=self.h
  a,b,c=self.A,self.B,self.C;p=self.press
  shoulder=bell((v-.871)/.114);sole=bell((v-.073)/.109);foot=max(0.,1-v/.21)
  edge=abs(u)
  swing=sin(v*5.56+a)*.0124+sin(v*11.3+b)*.0032
  # Flatter lower gusset, rounded face, pinched shoulders and offset corners.
  width=interp(v,[(0,.777),(.076,.89),(.18,.933),(.49,.965),(.751,.944),(.842,.941),(.921,.963),(.943,.956),(1,.981)])
  twist=(.019*sin(v*8.11+b*s)+.013*sin(v*15+c))*edge**2
  collapse=bell((u-.83*self.side)/.29)*bell((v-.843)/.154)*self.slump
  ang=.012*sin(8*u+a)*shoulder+.012*sin(12.2*u+c)*sole
  dx=(swing*(1-.64*edge)+twist+ang-.038*self.side*collapse)*p
  x=X*max(-1,min(1,u*width+dx))
  amp=interp(v,[(0,.59),(.044,.773),(.117,.901),(.222,.944),(.492,.97),(.68,.954),(.764,.914),(.813,.846),(.867,.681),(.905,.409),(.933,.143),(.943,.013),(1,.011)])
  exponent=3.5 if self.grain else 2.31
  cross=max(.00001,1-edge**exponent)**.473 if edge<1 else 0
  pin=0.
  if shoulder>.073 or sole>.088:
   for sv,sv2,root,taper,spread,mag in self.keys:
    if sv*u<-.15:continue
    z=(.931-v)/.191 if sv2>0 else (v-.024)/.164
    dist=(sv*u-root-z*taper)/spread
    weight=bell((z-.426)/.53)
    pin+=mag*weight*(.56*bell(dist+1.26)-bell(dist))
  buckle=.016*sin(19*u+2.31*v+c)*sole+.011*sin(24*u+9.5*v+a)*shoulder
  face=.007*sin(2.75*u+4.23*v+b)+.005*sin(7.3*u-3.75*v+c)
  lim=max(0,min(1,(.943-v)/.032))
  ybody=amp*cross+(pin+buckle-.143*collapse+face)*min(1,cross*2.16)*lim*p
  yedge=(.023*sin(9*v+b)+.017*sin(24*v+c))*(1-cross)
  yseam=(.034*sin(3.28*u+c)+.016*sin(8.43*u+b)+.021*self.side)*max(0.,min(1.,(v-.854)/.085))
  y=Y*max(-1,min(1,yedge+yseam+s*(.008+max(.001,ybody))))
  # Keep a set of vertices on z=0 for a physically supported bottom.
  cr=.012+.012*abs(self.slope/.027)+.009*self.slump
  top=.999-cr+self.slope*u+.006*sin(u*4.513+a)+.0039*sin(u*11.4+b)
  top-=.021*collapse*p
  top=min(1.,top)
  z=v*(1-(1-top)*(.142+.858*v**3))
  z+=.014*edge**5*foot+.007*sin(2.28*u+v*4.32+c)*v*(1-v)
  if v==0 and edge<.566:z=0
  return x,y,H*max(0,min(1,z))
 def face(self,u,v,eps=.00017):
  u=max(-1.,min(1.,u));v=max(.0,min(1.,v))
  i=max(0,min(len(U)-2,bisect_right(U,u)-1))
  j=max(0,min(len(VROW)-2,bisect_right(VROW,v)-1))
  x=(u-U[i])/(U[i+1]-U[i]);y=(v-VROW[j])/(VROW[j+1]-VROW[j])
  a=self.front[j][i];b=self.front[j][i+1];c=self.front[j+1][i+1];d=self.front[j+1][i]
  p=[(1-x)*a[t]+(x-y)*b[t]+y*c[t]for t in range(3)]if x>=y else [(1-y)*a[t]+x*c[t]+(y-x)*d[t]for t in range(3)]
  p[1]-=eps
  return tuple(p)
 def project(self,poly,k,eps):
  # Clip each piece against the bag's *same* triangles, then displace microscopically.
  def inside(poly,f):
   out=[];a=poly[-1];da=f(a)
   for b in poly:
    db=f(b)
    if (da>=0)!=(db>=0):
     m=da/(da-db)
     out.append((a[0]+m*(b[0]-a[0]),a[1]+m*(b[1]-a[1])))
    if db>=0:out.append(b)
    a=b;da=db
   return out
  u,v=zip(*poly)
  for i in range(max(0,bisect_right(U,min(u))-1),min(len(U)-1,bisect_right(U,max(u)))):
   u0,u1=U[i:i+2]
   a=inside(poly,lambda t:t[0]-u0)
   if len(a)<3:continue
   a=inside(a,lambda t:u1-t[0])
   if len(a)<3:continue
   for j in range(max(0,bisect_right(VROW,min(v))-1),min(len(VROW)-1,bisect_right(VROW,max(v)))):
    v0,v1=VROW[j:j+2]
    b=inside(a,lambda t:t[1]-v0)
    if len(b)<3:continue
    b=inside(b,lambda t:v1-t[1])
    if len(b)<3:continue
    for sign in (-1,1):
     c=inside(b,lambda t:sign*((t[1]-v0)*(u1-u0)-(t[0]-u0)*(v1-v0)))
     if len(c)<3:continue
     pts=[]
     for q in c:
      if not pts or hypot(q[0]-pts[-1][0],q[1]-pts[-1][1])>1.e-7:pts.append(q)
     if hypot(pts[0][0]-pts[-1][0],pts[0][1]-pts[-1][1])<1.e-7:pts.pop()
     if len(pts)<3:continue
     area=sum(q[0]*r[1]-q[1]*r[0]for q,r in zip(pts,pts[1:]+pts[:1]))
     if abs(area)<1.e-9:continue
     self.g.piece([self.face(x,y,eps)for x,y in pts],[tuple(range(len(pts)))],k)
 def ribbon(self,l,r,lo,hi,k,eps=.00011):
  u=[l]+[x for x in U if l<x<r]+[r]
  for a,b in zip(u,u[1:]):
   self.project([(a,lo(a)),(b,lo(b)),(b,hi(b)),(a,hi(a))],k,eps)
 def oval(self,x,y,w,h,k,ang=.0,eps=.00025):
  # Film print, tessellated across the curvature. The drawing follows the pouch.
  q=[]
  for i in range(15):
   u=(i-7)/7
   for t in [-1,1]:
    v=t*sqrt(max(.008,1-u*u));du=w*u;dv=h*v
    aspect=self.h/(self.w*.5)
    q.append((x+du*cos(ang)-dv*aspect*sin(ang),y+dv*cos(ang)+du*sin(ang)/aspect))
  if y>.75:
   for j in range(0,len(q)-2,2):self.project([q[j],q[j+2],q[j+3],q[j+1]],k,eps)
  else:self.g.piece([self.face(x,y,eps)for x,y in q],[(j,j+2,j+3,j+1)for j in range(0,len(q)-2,2)],k,True)
 def text(self,s,uv,width,height,k):
  # Split long strokes at grid breaks so broad glyphs do not cut into the bag.
  x,y=uv;v,f,dx,dy=glyphs(s);self.g.labels.append(s)
  scale=min((self.w*.5*width)/dx,(self.h*height)/dy)
  uv=[(x+px*scale*2/self.w,y+py*scale/self.h)for px,py in v]
  vg=[self.face(u,v,.00033)for u,v in uv];fg=[]
  def half(poly,c,sign):
   out=[]
   a=poly[-1]
   for b in poly:
    ia=(a[0]-c)*sign>0;ib=(b[0]-c)*sign>0
    if ia!=ib:
     t=(c-a[0])/(b[0]-a[0]);out.append((c,a[1]+t*(b[1]-a[1])))
    if ib:out.append(b)
    a=b
   return out
  for tri in f:
   q=[uv[i]for i in tri];l=min(u for u,v in q);r=max(u for u,v in q)
   if r-l<.094:fg.append(tri);continue
   edges=[u for u in U if l+.00002<u<r-.00002]
   for u in edges+[1.]:
    part=half(q,u,-1);q=half(q,u,1)
    if len(part)>=3:
     m=len(vg);vg.extend(self.face(a,b,.00033)for a,b in part)
     for n in range(1,len(part)-1):fg.append((m,m+n,m+n+1))
  self.g.piece(vg,fg,k,False)

def softpack(g,it,style):
 p=Pouch(g,it,style);a,b,c=it.main,it.trim,it.mark
 phase=int(it.key[-1])%4
 p.ribbon(-.831,.834,lambda u:.185+.021*sin(phase+u*2.15),lambda u:.213+.021*sin(phase+u*2.15),c)
 p.ribbon(-.827,.837,lambda u:.708+.021*sin(phase+u*2.84),lambda u:.733+.032*sin(phase+u*2.84),b)
 p.text(it.name,(0,.579),1.465,.136,b)
 p.text(it.line,(0,.474),.986,.047,b)
 p.text(it.size,(0,.265),.584,.036,b)
 if it.key.startswith('chip'):
  p.oval(0,.369,.512,.063,c if phase%2 else b,eps=.00023)
  for j in [-1,1,0]:
   p.oval(j*.253,.358+.018*(j==0),.215,.032,'sweet'if j else'orange',-.61*j,.00047 if j else .00059)
   p.oval(j*.257-.023,.37+.018*(j==0),.128,.0054,'cream'if j else 'sweet',-.61*j,.00072)
 elif it.key.startswith('spice'):
  for j in [-1,0,1]:
   p.oval(j*.222,.372,.062,.066,'biscuit'if j else'orange',.53)
 else:
  for j in [-1,1,0]:p.oval(j*.268,.361+.02*(j==0),.143,.034,c if j else b,-.52*j)
 if p.grain:
  p.oval(0,.869,.262,.018,'ink')
  p.oval(0,.869,.208,.009,'kraft',eps=.00047)

def softback(g,it):
 # Simplified rear stock keeps the same silhouette and a crimped, non-rectangular top.
 x=it.w*.47;y=it.d*.466;h=it.h;n=12;phase=int(it.key[-1])*.911
 rows=[]
 for z,u,v in [(0,.789,.641),(.092,.944,.879),(.411,1,1),(.725,.982,.962),(.849,.933,.681),(.928,.952,.054),(.975,.964,.036)]:
  row=[]
  for j in range(n):
   a=j*2*pi/n;xx=cos(a);yy=sin(a)
   X=x*u*xx;Y=y*v*yy;Z=h*z
   if z>.91:
    Y+=y*.041*sin(xx*4.51+phase)
    Z+=h*(.0065*sin(xx*3.81+phase)-.005*xx)
   row.append((X,Y,Z))
  rows.append(row)
 g.loft(rows,[dcolor(it.main)]*5+[dcolor(it.trim if int(it.key[-1])%3==0 else it.main)],True,True)
