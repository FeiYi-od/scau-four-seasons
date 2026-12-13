# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild the open triangular teaching block across Zijing Rd from the pool.
Meters, X east Y north. Only geometry. Retained R27 components are hidden, not erased.
"""
from math import sin,cos,hypot,pi,atan2
from random import Random
from mathutils import Vector as V
import bpy
from plaza28 import Part,finish
D=bpy.data
key='经济管理学院 ｜ 205486720'
label='经管 · 28 三角内院与退台'
def apply():
 if label in D.collections:return {'exists':True}
 orig=D.objects[key];old=[orig]+list(orig.children)
 assert len(old)==3 and all('205486720' in o.name for o in old)
 col=D.collections.new(label);orig.users_collection[0].children.link(col)
 for ob in old:ob.hide_render=True;ob.hide_set(True);ob.hide_viewport=True
 datum=orig.location.z;r=Random(205486720)
 brick,light,dark,cream,grey,shade,black,clay,alum,pebble=[finish('经管 '+k,c,v,m,d) for k,c,v,m,d in [
  ('赭砖','884539',.71,.012,'b46b52'),('白石','b7afa6',.63,.08,'e1ded4'),('积水痕','55514d',.72,.04,'726f68'),
  ('廊板','d6d3c8',.48,.13,'e4e3db'),('卷材','8f8c87',.78,.02,'b6afa5'),('阴角','464746',.67,.054,'5a5046'),
  ('风口','272d32',.54,.27,None),('旧砖','764436',.68,.022,'914d3e'),('包边','a1a4a4',.38,.44,'bcc1bc'),('屋面防晒层','aaa49c',.82,.05,'c5b9aa')]]
 glass=[finish('经管 玻璃'+str(i),c,.197,.54) for i,c in enumerate(('3b4d53','536770','6a858b','455861','829494','2d3a43'))]
 eq=finish('经管 空调机壳','c4c7bd',.51,.28,'e5e2d6')
 parts=[]
 def new(n):
  o=Part('经管 · '+n);parts.append(o);return o
 class Axis:
  def __init__(self,m,x,y,dx=1.,dy=0.):
   self.m=m;L=hypot(dx,dy)
   self.x=x;self.y=y;self.a=dx/L;self.b=dy/L
  def pt(self,u,v,z):return (self.x+self.a*u-self.b*v,self.y+self.b*u+self.a*v,datum+z)
  def bld(self,u1,u2,v1,v2,z1,z2,mt):
   def ring(z):return [self.pt(u,v,z) for u,v in ((u1,v1),(u2,v1),(u2,v2),(u1,v2))]
   self.m.solid(ring(z1),ring(z2),mt)
  def back(self,u,v):
   x,y,_=self.pt(u,v,0);return Axis(self.m,x,y,-self.a,-self.b)
 def ac(f,x,z):
  box=f.bld
  box(x-.494,x+.494,-.583,-.113,z,z+.727,r.choice([eq,light,eq,alum]))
  box(x-.57,x+.57,-.675,.013,z-.095,z,alum)
  f.m.rod(f.pt(x-.077,-.607,z+.37),f.pt(x-.077,-.577,z+.37),.278,.278,shade)
  for i in [-.13,0.,.13]:box(x-.306,x+.153,-.616,-.60,z+.364+i,z+.386+i,alum)
 def windows(f,start,end,z,step,ny,prob=.16,wall=None,small=False):
  box=f.bld;n=max(1,round((end-start)/step));step=(end-start)/n
  for j in range(ny):
   sill=z+j*3.83+(.92 if not small else 1.74)
   ht=1.993 if not small else .78
   box(start,end,-.065,.014,z+j*3.83-.072,z+j*3.83+.04,wall or light)
   for i in range(n):
    x1=start+i*step+step*.132;x2=x1+step*.72
    box(x1-.081,x2+.081,-.123,.024,sill-.101,sill+ht+.07,shade)
    box(x1,x2,-.149,-.115,sill,sill+ht,r.choice(glass))
    box(x1-.147,x2+.147,-.267,-.012,sill-.166,sill-.042,light)
    for x in (x1,x1+.41*(x2-x1),x2):box(x-.032,x+.031,-.194,-.148,sill,sill+ht,cream)
    if not small:box(x1,x2,-.182,-.148,sill+1.39,sill+1.46,alum)
    if r.random()<prob and not small:ac(f,x2-.469,sill-.846)
 def edge(f,L,depth,h):
  box=f.bld
  box(-.13,L+.13,-.15,depth+.15,h-.12,h+.09,light)
  box(.23,L-.23,.20,depth-.20,h+.088,h+.113,pebble)
  for x in (0,L-.15):box(x,x+.18,0,depth,h,h+.792,light)
  for y in (0,depth-.15):box(0,L,y,y+.174,h,h+.87,light)
  for x in range(4,int(L),5):box(x,x+.031,.21,depth-.24,h+.109,h+.117,dark)
  for j in range(1,int(L/7)+1):
   for y in (.16,depth-1.02):
    x=6.4*j+.39;box(x-1.5,x,y,y+.58,h+.1,h+.59,alum);box(x-1.43,x-.07,y-.042,y,h+.14,h+.52,shade)
  for t in (1.2,1.6,2.0):
   box(1.7,L-2.9,t,t+.12,h+.151,h+.29,alum)
   for i in range(2,int(L-2.7),4):box(i,i+.25,t-.023,t+.144,h+.11,h+.19,dark)
 # North wing and open galleries toward the courtyard.
 north=Axis(new('北翼开敞走廊'),-43.98,-396.91,75.36,.764);B=north.bld
 B(0,75.36,0,10.30,-3.29,26.81,brick)
 edge(north,75.36,10.3,26.8)
 windows(north,3.,72.,0,3.07,7,.12);windows(north.back(75.36,10.3),1.1,74.,0,3.12,7,.4)
 for k in range(1,8):
  z=k*3.83
  B(3.61,71.95,-2.31,.102,z-.29,z+.039,light)
  B(3.61,71.95,-2.255,-2.071,z+.034,z+.962,brick if k<7 else light)
  B(3.61,71.95,-2.293,-2.04,z+.948,z+1.013,cream)
 for x in (6.15,69.64):B(x-1.8,x+1.8,-2.3,3.97,-2.85,29.23,light);B(x-2,x+2,-2.45,4.05,29.22,29.47,grey)
 # West stair projection, uneven roof heights and AHUs. Local positive normal points east.
 west=Axis(new('西翼窗间墙和楼梯间'),-44.02,-395.68,.132,-76.88);B=west.bld
 for p,q,h,w in ((0,6.62,26.7,14.6),(6.62,24.1,26.76,18.7),(24.1,30.3,24.05,21.05),(30.3,53.8,22.94,15.4),(53.8,65.34,19.14,10.8)):
  B(p,q,.0,w,-3.25,h,brick if p!=24.1 else clay)
  windows(west,p+.36,q-.26,0,3.51,int(round(h/3.83)),.12 if p!=6.62 else .74,light if p==6.62 else None,small=p==24.1)
  B(p-.062,q+.09,-.209,w+.22,h-.219,h,light)
  B(p+.11,q-.11,.13,w-.13,h,h+.052,grey if p<=6.62 else pebble)
  for y in (.0,w-.155):B(p,q,y,y+.16,h,h+.79,brick if p>23 else light)
  for x in (p,q-.15):B(x,x+.16,.0,w,h,h+.9,light)
 windows(west.back(24.,18.7),.29,16.91,.0,3.28,7,.51)
 for x in (8,12,16,20,23):
  B(x-.168,x+.15,-.3,.086,.0,26.69,light)
 for k in range(7):
  z=k*3.83;B(0,4.8,-1.41,.0,z,z+.184,grey)
  for x in (.0,2.4,4.57):B(x,x+.1,-1.36,-1.24,z+.18,z+1.32,alum)
  B(0,4.8,-1.4,-1.26,z+1.24,z+1.32,light)
 B(1.15,6.49,-.35,7.31,-3.28,28.94,brick)
 B(1.,6.66,-.56,7.51,28.86,29.16,grey)
 for x,y in [(17.,5.7),(17.,11.9),(12.71,6.08),(11.8,13.05)]:
  B(x-1.33,x+1.43,y-1.32,y+1.13,26.81,27.09,shade)
  B(x-1.19,x+1.33,y-1.19,y+1,27.08,28.44,eq);B(x-1.,x+1.15,y-1.22,y-1.174,27.25,28.28,shade)
  for u in (-.58,.58):west.m.rod(west.pt(x+u,y,28.43),west.pt(x+u,y,28.48),.47,.47,dark)
 # South elevation follows a shallow arc. Flat roof lattice is straight in plan.
 ax=Axis(new('南翼弧面带窗'),-43.91,-463.51,78.58,46.25);L=hypot(78.58,46.25)
 def inset(u):return .43+2.2*(2*u/L-1)**2
 for k in range(13):
  u=k*L/13;v=(k+1)*L/13
  x,y,_=ax.pt(u,inset(u),0);xx,yy,_=ax.pt(v,inset(v),0);d=hypot(xx-x,yy-y)
  q=Axis(ax.m,x,y,xx-x,yy-y);b=q.bld
  b(-.038,d+.027,.002,11.56,3.54,22.96,brick)
  b(-.013,d+.016,2.92,11.45,-3.29,3.55,shade)
  b(-.109,.465,.12,.78,-3,3.77,cream)
  b(-.2,d+.207,-.34,11.82,22.84,23.21,light)
  b(0,d,-.38,-.04,23.21,23.94,brick)
  b(0,d,-.42,.02,23.86,24.02,light)
  windows(q,.16,d-.2,3.83,3.5,5,.13)
  for k2 in (1,5):b(0,d,-.41,.05,k2*3.83-.18,k2*3.83+.18,light)
  if k in (1,2,3,9,10):
   b(.03,d-.03,-.087,.015,14.73,18.87,clay)
  windows(q.back(d,11.56),.27,d-.31,3.83,3.36,5,.05)
 # Terrace returns, short walls and tower stair.
 scrub=Axis(new('内院退台和东端楼梯'),-43.91,-463.51,78.58,46.25);B=scrub.bld
 B(5.22,46.9,6.05,11.91,23.193,23.248,dark)
 B(14.66,29.68,11.3,11.58,22.96,24.72,brick)
 B(24.7,39.81,12,13.4,21.27,21.62,light)
 B(38.9,43.7,7.3,11.87,23.16,26.27,brick)
 B(39.23,43.46,7.61,11.81,26.26,26.35,dark)
 B(66.69,73.21,5.66,12.45,23.14,29.23,light)
 B(66.44,73.45,5.61,12.66,29.2,29.51,grey)
 B(80.2,84.81,7.12,14.01,2.04,33.1,brick)
 B(79.97,80.43,6.73,14.44,.0,33.49,cream)
 B(84.51,85.15,6.53,15.,.0,33.92,light)
 B(80.25,84.77,7.63,13.41,33.02,33.18,grey)
 B(78.5,88.2,10,22.61,-3.1,22.99,brick)
 windows(scrub.back(88.,22.62),.34,9.5,0,3.17,6,.21)
 # inner bridge and windscreen ridge
 walk=Axis(scrub.m,-27.6,-414.82,20.,-8.3);W=walk.bld
 W(-2.04,24.56,-1.62,1.63,18.77,19.21,cream)
 W(-1,23,-1.62,-1.42,19.2,20.43,brick);W(-1,23,1.41,1.62,19.2,20.43,brick)
 for x in [1.,8.3,15.8,22.3]:W(x,x+.394,-.23,.23,-3.36,18.8,grey)
 # Short eastern return links the service tower to the north wing.
 back=Axis(scrub.m,17.1,-410.9,1.,0.);P=back.bld
 P(.02,14.01,.02,14.12,-3.25,21.51,brick)
 P(-.16,14.25,-.12,14.36,21.51,21.81,light)
 windows(back,.13,13.6,.0,3.2,5,.11)
 for step in range(2):
  h=18.88+3.83*step
  P(-.21,14.38,-.22,1.24,h,h+.22,cream)
 # Water runoff at the west setbacks, masonry rooftop plant enclosures.
 for u,v,h in [(26.4,7.3,24.05),(19.9,3.51,26.76),(32.52,6.43,22.94)]:
  west.bld(u-1.37,u+1.39,v-.8,v+1.18,h+.05,h+1.29,brick)
  west.bld(u-1.47,u+1.51,v-.96,v+1.33,h+1.29,h+1.49,grey)
  for k in range(4):west.bld(u-1.18,u+1.2,v-.841,v-.768,h+.21+.196*k,h+.32+.196*k,shade)
 for xv in (7.017,23.76,30.56,49.08):
  west.m.rod(west.pt(xv,-.354,.09),west.pt(xv,-.354,22.96),.088,.088,alum)
  for h in range(1,23,3):west.bld(xv-.102,xv+.102,-.427,.061,h,h+.071,dark)
 # East-west slatted crown and the landmark vertical fins on the west gable.
 top=Axis(new('南立面遮阳架和白色片墙'),-43.91,-463.51,78.58,46.25);B=top.bld
 for v in (.18,2.27,5.28,8.03,10.31):B(-.76,L+.61,v-.113,v+.12,28.12,28.47,cream)
 for k in range(15):
  u=L*k/14
  B(u-.135,u+.135,.12,10.58,28.05,28.48,light)
  if k in (0,14):continue
  B(u-.26,u+.26,1.07,1.72,22.972,28.35,cream)
  if k%3==1:B(u-.202,u+.214,9.14,9.79,22.97,28.29,light)
 for k in range(97):
  u=-.74+(L+1.36)*k/96
  B(u-.087,u+.076,-.041,10.55,28.454,28.724,cream)
 for u in (-.54,L-.26):
  for k,v in enumerate((.123,2.68,4.18,5.68,7.18,8.68)):
   w=1.96 if not k else .836 if k<5 else 1.76
   B(u-.218,u+.09,v,v+w,-3.38,28.45,light)
   B(u-.108,u+.32,v+w-.163,v+w,-3.45,28.47,cream)
 for k in (0,2,5,9,12):
  B(L*k/13,L*(k+1)/13,10.63,11.39,23.12,23.96,brick)
 # Small west identification, letters cut as true relief mesh from a local font.
 from entrance import typeface,raised_text
 oldfonts={font.as_pointer() for font in D.fonts}
 font=typeface(False);panel=new('西端院名');panel.col=col
 assert font,'A CJK typeface is required to create the relief.'
 try:
  ink=finish('经管 院名','784237',.41,.3,'87493c')
  for i,ch in enumerate('经济管理学院'):
   before=len(panel.f)
   raised_text(panel,ch,top.pt(-.792,1.083,25.24-i*1.959),atan2(top.b,top.a)-pi/2,1.46,ink,font,.044,1.53)
   assert len(panel.f)>before,(ch,before)
 finally:
  if font.as_pointer() not in oldfonts:D.fonts.remove(font,do_unlink=True)
 output={}
 for part in parts:
  if not part.f:continue
  obj=part.build(col);obj['造型依据']='经济管理学院 · 设计院体育馆航拍 10 和 20，OSM 205486720。分跨与高差为推算。'
  output[obj.name]=len(obj.data.polygons)
 return {'retired':[ob.name for ob in old],'datum':datum,'span':L,'roof_fins':97,'mesh_faces':output}
