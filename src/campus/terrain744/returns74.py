# SPDX-License-Identifier: GPL-3.0-only
"""When the door faces a downslope lane, turn the flight along the facade.
Dimensions chosen to avoid the road surface. No assertion of as-built entrance layout."""
from footings import *
from collections import Counter
external=Blocks();trim=Blocks();rail=Blocks();masonry=Blocks()
def seat(p):
 return get_surface()(p)
def beam(obj,a,b,lo,hi,width,index):
 obj.beam(a[None],b[None],lo,hi,width,index)
def capline(a,b,h1,h2,h=.921,post=True):
 # Separate metal rails attached to verticals. Leave the path beyond each landing free.
 for z,w in [(h,.049),(.492,.028)]:
  hh=np.array([h1+z,h2+z]);beam(rail,a,b,hh,hh+w,w,3)
 if post:
  count=max(1,int(np.ceil(np.linalg.norm(b-a)/1.06)))
  step=(b-a)/max(.03,np.linalg.norm(b-a))*.022
  for f in np.linspace(0,1,count+1):
   p=a+(b-a)*f;z=h1+(h2-h1)*f
   beam(rail,p-step,p+step,z-.141,z+h+.015,.044,3)
def steps(q,v,t,width,top,delta,dd,guard=True):
 pos=np.r_[0,np.cumsum(dd)]
 for j,d in enumerate(dd):
  g=q+(pos[j]+d*.5)*v
  a=g-width*.5*t;b=g+width*.5*t
  h=top-(j+1)*delta
  z=seat(np.stack([a,b]))
  beam(external,a,b,np.minimum(z-.23,h-.18),h-.019,d+.003,2)
  beam(trim,a-t*.013,b+t*.013,h-.029,h,d+.015,0)
  edge=v*(d*.5-.029)
  beam(trim,a+edge+t*.065,b+edge-t*.065,h-.003,h+.003,.025,1)
 if not guard:return
 k=0
 for j in list(np.flatnonzero(np.array(dd)>.61))+[len(dd)]:
  if j>k:
   for sign in [-1,1]:
    origin=q+sign*(width*.5-.064)*t
    capline(origin+v*pos[k],origin+v*pos[j],top-k*delta,top-j*delta)
    if j<len(dd):capline(origin+v*pos[j],origin+v*pos[j+1],top-j*delta,top-(j+1)*delta)
  k=j+1
def resolve():
 table=list(csv.reader(open(root/'thresholds.csv',encoding='utf-8-sig')))
 bykey={(k[0],round(float(k[2]),2),round(float(k[3]),2)):k for k in table[1:]}
 pads=read('model/pad.json')
 ext=[];stat=Counter();plans=[];warnings=[]
 forbidden=unary_union([LineString(ids[856284160]['xy']).buffer(1.978),drive.buffer(.08),water.buffer(.22),plaza,builds])
 sh.prepare(forbidden)
 for i,n,c,N,T,W in thresholds():
  row=bykey.get((i,round(c[0],2),round(c[1],2)))
  if row is None:continue
  rel=float(row[4]);H=pads[i][4]-.0705
  if row[-1]=='相邻楼体内，非独立外门':continue
  if row[-1]!='局促或高差突变':continue
  if rel<.174:
   row[-1]='落地一级';continue
  # When it is impossible to step off the original porch straight forward,
  # make a raised landing over it and choose the side that reaches grade.
  base=c-2.14*N;deck=H+.515;plan=None;score=800.
  for sign in [1.,-1.]:
   D=T*sign
   for b,r0 in [(1.32,1.483),(1.14,1.268),(1.03,1.191)]:
    start=base+D*(W*.5-.025)+N*r0
    ds=np.arange(.012,12.01,.12);m=start+D*ds[:,None]
    pts=m[:,None,:]+np.array([-.5,-.24,0.,.24,.5])[None,:,None]*(b+.065)*N
    bad=inside(forbidden,pts.reshape(-1,2)).reshape(len(ds),-1).any(1)
    end=ds[bad].min()-.14 if bad.any()else ds[-1]
    if end<.545:continue
    for dep in [.307,.281,.257,.232]:
     nn=np.arange(1,min(39,int(end/dep))+1)
     sidepad=(nn>=16)*(.841-dep)+(nn>=30)*(.841-dep)
     length=nn*dep+sidepad;ok=length<end
     if not ok.any():continue
     nn=nn[ok];length=length[ok]
     p=start+D*length[:,None];z=seat(p);r=(deck-z)/(nn+.503)
     left=seat(p-N*b*.46);right=seat(p+N*b*.46)
     # Reject buried or unrealistically steep flights. Prefer the gentler side.
     test=(r>.082)&(r<.185)
     if not test.any():continue
     sc=abs(r-.154)*2+np.abs(left-right)*.039+(.307-dep)*.43+nn*.00076+(1.32-b)*.121
     sc[~test]=1.e3
     for idx in np.argsort(sc)[:3]:
      if sc[idx]>=score:break
      k=int(nn[idx]);dd=np.full(k,dep)
      if k>=16:dd[13]=.841
      if k>=30:dd[27]=.841
      e=start+D*length[idx]
      polygon0=Polygon([start-N*b*.53,start+N*b*.53,e+N*b*.53,e-N*b*.53])
      if forbidden.intersects(polygon0) or any(pr.intersects(polygon0) for pr in plans):continue
      plan=start,D,b,k,dd,r[idx],sign,polygon0
      score=sc[idx]
  if plan:
   x,D,w,k,dd,rise,sign,new=plan
   plans.append(new)
   # Bridge over (rather than delete) the old step array. Return only to the open side.
   g=base+1.337*N
   a=g-D*W*.5;b=g+D*W*.5
   lo=np.minimum(seat(np.array([a,b]))-.22,H-.46)
   beam(masonry,a,b,lo,deck-.071,1.868,2)
   beam(masonry,a-D*.015,b+D*.015,deck-.082,deck,1.896,0)
   capline(a+.888*N,b+.888*N,deck,deck)
   capline(a+.88*N,a-.825*N,deck,deck)
   from hardtop import correct
   rise=correct(x,D,N,w,deck,rise,dd,True)
   steps(x,D,N,w,deck,rise,dd)
   row[-1]='沿墙转向';row[-2]=str(k);stat['turned']+=1
  else:
   warnings.append([i,n,c.round(1).tolist(),rel])
   stat['unresolved']+=1
  ext.append(row)
 print('flights',stat,flush=True);print('left',warnings[:14])
 out=external.save('R74 · 沿墙折返 · 台阶侧墙','returnW')|trim.save('R74 · 沿墙折返 · 石材踏步','returnT')|rail.save('R74 · 沿墙折返 · 扶手及立柱','returnR')|masonry.save('R74 · 沿墙折返 · 门廊平台','returnS')
 with open(root/'doorfinal.csv','w',encoding='utf-8-sig')as f:csv.writer(f).writerows(table)
 (root/'door_review.json').write_text(json.dumps(warnings,ensure_ascii=False))
 return out
if __name__=='__main__':
 out=read(root/'extras.json')|resolve()
 (root/'extras.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
