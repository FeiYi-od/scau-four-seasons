# SPDX-License-Identifier: GPL-3.0-only
"""Vertical masonry at the edges of all new stone landings, physical access
between the two distinct gym platforms and at Building Five, not ramped triangles."""
from details import *
def support():
 V=Blocks();stone=Blocks();metal=Blocks();lines=Blocks()
 q=np.load('model/terrace_edges.npz');p=q['p'][q['e']]
 e=p[:,:,:2];z=p[:,:,2];g=bedheight(e)
 t,n,d=tangent(e);mid=e.mean(1)
 V.beam(e[:,0],e[:,1],np.minimum(z-.23,g-.21),z-.014,.069,2)
 stone.beam(e[:,0],e[:,1],z-.06,z+.007,.093,0)
 keep=~sh.contains_xy(builds,*mid.T)&~sh.contains_xy(drive,*mid.T)
 protect=((z-g).mean(1)>.90)&(d>.08)&keep
 gym=box(213,-591,223,-499);fifth=box(738,251,777,260)
 protect&=~inside(gym,mid)&~inside(fifth,mid)
 for rise in [.546,.984]:
  metal.beam(e[:,0],e[:,1],z+rise,z+rise+.054,.052,3,protect)
 metal.beam(e[:,0]-.028*t,e[:,0]+.028*t,z[:,0,None]-.032,z[:,0,None]+1.024,.057,3,protect)
 def plate(a,b,h,w,rib=False):
  a,b=np.array([a]),np.array([b]);h=np.broadcast_to(h,(1,2))
  z=bedheight(np.stack([a,b],1))
  V.beam(a,b,np.minimum(z-.48,h-.32),h-.068,w,2)
  stone.beam(a,b,h-.071,h,w+.007,0)
  if rib:
   u=b-a;u/=np.linalg.norm(u);dest=np.c_[u[:,1],-u[:,0]]*(w/2-.037)
   lines.beam(a+dest,b+dest,h-.002,h+.003,.022,1)
 def fence(a,b,z1,z2):
  a=np.asarray(a);b=np.asarray(b);u=b-a;l=np.linalg.norm(u);u/=l
  for s in [.487,.927]:
   z=np.array([z1,z2])+s
   metal.beam(a[None],b[None],z,z+.042,.043,3)
  for s in np.linspace(0,1,1+int(np.ceil(l/1.6))):
   p=(1-s)*a+s*b;z=(1-s)*z1+s*z2
   metal.beam((p-u*.023)[None],(p+u*.023)[None],z-.183,z+.955,.047,3)
 # Broad north-south stair link within the gap between the existing gym halls.
 def north(y):return np.clip((y+546)*.0008,-.04,.022)+6.228
 for a,b in [(-521.6,-514.5),(-579.6,-572.4)]:
  z0=np.array([north(b),north(a)]);rise=2.086/13.
  plate((215.52,b),(215.52,a),z0+.002,1.091)
  for i in range(13):
   x=216.06+.34*(i+.5);plate((x,b),(x,a),z0+(i+1)*rise,.341,True)
  plate((220.798,b),(220.798,a),z0+2.089,.67)
  for y in (a+.094,b-.094):
   fence([215.87,y],[220.38,y],north(y)+.08,north(y)+2.12)
 # The upper plinth continues between the flights. Guardrails do not close an entrance.
 for y0,y1 in [(-586.,-579.69),(-572.29,-521.74),(-514.32,-503.)]:
  for u in np.linspace(y0,y1,max(2,math.ceil((y1-y0)/1.2)+1))[:-1]:
   v=min(y1,u+1.2)
   a=np.array([[221.07,u]]);b=np.array([[221.07,v]])
   V.beam(a,b,5.45,np.array([north(u),north(v)])+2.092,.26,2)
  fence([220.95,y0],[220.95,y1],north(y0)+2.079,north(y1)+2.079)
 # Fifth teaching building. Treads approach the south apron at the actual
 # oblique tangent of its bottom edge and stop at the pedestrian strip.
 def edge(x):return 254.636-(x-724.378)*.719/(781.937-724.378)
 def level(x):return -3.548+.032*(edge(x)-271.)+.0042*(x-750.)
 for a,b in [(742.3,749.2),(749.29,756.3),(766.1,775.4)]:
  count=6 if a<760 else 6
  dx=np.array([a,b]);y=edge(dx)
  bottom=R(dx,251.64)+.146
  upper=level(dx)+.001
  def row(offset,width,top,rib):
   plate([a,y[0]-offset],[b,y[1]-offset],top,width,rib)
  row(.063,.194,upper,False)
  for j in range(count):row(.16+.329*(j+.5),.33,upper+(bottom-upper)*j/count,True)
  extra=y.mean()-251.60-.16-.329*count
  row(.16+.329*count+extra*.5,extra+.07,bottom+.003,False)
  for i,x in enumerate(dx):
   fence([x,y[i]+.06],[x,y[i]-2.23],upper[i]+.052,bottom[i]+.125)
 return V.save('R74 · 场坪 · 台阶基座与分层侧壁','courtW')|stone.save('R74 · 场坪 · 开口踏步与铺地收边','courtS')|metal.save('R74 · 场坪 · 台地与坡脚扶手','courtM')|lines.save('R74 · 场坪 · 防滑线','courtR')
if __name__=='__main__':
 old=read(root/'extras.json');old.update(support())
 (root/'extras.json').write_text(json.dumps(old,ensure_ascii=False,indent=1))
