# SPDX-License-Identifier: GPL-3.0-only
"""Fit the explicitly mapped service underpass (OSM 914297533).
The campus volume is a procedural mass. Replace only intersected triangles, in
world space. The portico section and finishes below are design estimates."""
from reclip import *
from shapely.ops import substring
u0=71.526;slope=-.501/97.626
def axis(y):
 y=np.asarray(y)
 return np.stack((u0+slope*(y-423.741),y),-1)
plaza=LineString(axis([471.04,503.22])).buffer(4.12,cap_style='flat')
def split(poly,normal,d):
 side=poly@normal+d;positive=[];negative=[]
 for i,point in enumerate(poly):
  if (side[i-1]<0)!=(side[i]<0):
   t=side[i-1]/(side[i-1]-side[i]);q=(1-t)*poly[i-1]+t*point
   positive.append(q);negative.append(q)
  if side[i]<0:negative.append(point)
  else:positive.append(point)
 return np.array(positive),np.array(negative)
def breach():
 n='科技资环大楼 ｜ 914297532';k='reclipPort'
 F=ref(n);p,t,m=F['p'].astype('d'),F['t'],F['m']
 pad=read('model/pad.json')['914297532'];p[:,2]+=pad[4]-pad[3]
 # Keep only geometry outside the street envelope in each plane of the shell.
 ph=12.69;radius=3.98
 cc=u0-slope*423.741
 planes=[([1.,-slope,0.],-cc-radius),([-1.,slope,0.],cc-radius),([0,-1.,0],471.51),([0,1.,0],-502.55),([0.,0.,1.],-ph)]
 incut=np.ones(len(t),bool)
 for normal,d in planes:incut&=~(((p@normal+d)[t]>=0).all(1))
 tris=[];mat=[]
 for idx in np.where(incut)[0]:
  v=p[t[idx]]
  for normal,d in planes:
   if len(v)<3:break
   outside,v=split(v,normal,d)
   for k0 in range(1,len(outside)-1):
    r=outside[[0,k0,k0+1]]
    if np.linalg.norm(np.cross(r[1]-r[0],r[2]-r[0]))<1.e-7:continue
    tris.append(r);mat.append(m[idx])
 tri=np.array(tris).reshape(-1,3)
 keep,idx=np.unique(t[~incut],return_inverse=True)
 newp=np.vstack((p[keep],tri));newt=np.vstack((idx.reshape(-1,3),len(keep)+np.arange(len(tri)).reshape(-1,3)))
 newm=np.r_[m[~incut],mat].astype('i')
 print('portal faces',int(incut.sum()),len(tris))
 out=put(n,'reclipPort',newp,newt,newm)
 # Portal lining, coping, plinth, ties and ribbed soffit. All walls are closed.
 G=Blocks();Q=Blocks();emit=Blocks()
 mats.append('R74 · 通道嵌灯面')
 def sl(y0,y1,a,w,lo,hi,ix,b=G):
  e=axis(np.array([y0,y1]))+[a,0.];h=top(e[None])[0]
  L=np.array(lo) if not callable(lo)else lo(h)
  H=np.array(hi) if not callable(hi)else hi(h)
  b.beam(e[:1],e[1:],L,H,w,ix)
 for sign in [-1,1]:
  sl(474.68,499.73,3.896*sign,.49,2.76,12.84,0)
  for j in range(14):
   a=474.69+j*1.787
   sl(a,a+1.775,3.61*sign,.115,lambda h:h-.24,lambda h:h+.72,2)
   sl(a,a+1.775,3.61*sign,.128,lambda h:h+.71,lambda h:h+.765,1,Q)
   sl(a,a+1.775,3.65*sign,.068,lambda h:h+.747,12.53,5,Q)
  for j in range(2):
   a=474.52+j*24.34
   sl(a,a+.826,3.96*sign,.77,3.45,13.13,1)
   sl(a-.018,a+.847,3.957*sign,.817,lambda h:h-.05,lambda h:h+.86,2)
  sl(474.82,499.51,2.486*sign,.124,lambda h:h-.08,lambda h:h+.161,0)
 sl(474.6,499.75,0,8.11,12.475,12.84,0)
 for j in range(8):
  v=474.67+3.54*j
  sl(v,v+.204,0,7.46,12.27,12.49,3,Q)
  for sign in [-1,1]:
   sl(v+.05,v+.135,2.18*sign,.74,12.225,12.28,4,Q)
   if j%2==1 or j in (2,4,6):sl(v+.054,v+.134,2.18*sign,.68,12.211,12.226,8,emit)
 for a in (474.47,499.66):
  sl(a,a+.227,0,8.37,12.262,13.15,1)
  sl(a-.023,a+.247,0,8.45,13.11,13.26,6)
 out.update(emit.save('R74 · 科技资环大楼 · 嵌灯','portLight'))
 out.update(G.save('R74 · 科技资环大楼 · 跨路门洞与墙基','portShell'))
 out.update(Q.save('R74 · 科技资环大楼 · 通道顶板与墙裙','portRib'))
 return out
if __name__=='__main__':
 out=read(root/'extras.json')|breach()
 (root/'extras.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
