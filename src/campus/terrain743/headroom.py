# SPDX-License-Identifier: GPL-3.0-only
"""Check vertical separation in overlap polygons of actual road triangles.
The minimum of a linear height difference within a polygon occurs at a vertex.
Excludes guardrails, edge beams, haunches, columns and sign envelopes."""
import numpy as np,shapely as sh,sys,csv
from pathlib import Path
def levels(q,p):
 n=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
 return q[:,0,2]-np.sum(n[:,:2]*(p-q[:,0,:2]),axis=1)/n[:,2]
def clearance(hi,lo,pt,rad=20):
 def trim(q):
  a=q[:,:,:2]
  return q[((a.min(1)<pt+rad)&(a.max(1)>pt-rad)).all(1)]
 hi=trim(hi);lo=trim(lo)
 if not len(lo)or not len(hi):return None
 pp=sh.polygons(hi[:,:,:2]);qq=sh.polygons(lo[:,:,:2])
 i,j=sh.STRtree(qq).query(pp)
 cr=sh.intersection(pp[i],qq[j]);k=sh.area(cr)>1.e-8
 if not k.any():return None
 p,h=sh.get_coordinates(cr[k],return_index=True)
 dz=levels(hi[i[k][h]],p)-levels(lo[j[k][h]],p)
 u=np.argmin(dz)
 return [float(np.min(dz)),float(np.max(dz)),*p[u],float(sh.area(cr[k]).sum())]
def deck(path):
 data=np.load(path);p,t=data['p'].astype('d'),data['t']
 # The soffit and the rolling surface are the first two strips in Kit.
 k=np.flatnonzero(data['m']!=1)[0]
 n=(k-4)//8
 assert k==8*n+4
 soff=p[t[:2*n]];surface=p[t[k+4*n:k+6*n]]
 assert np.max(np.abs(soff[:,:,:2]-surface[:,[1,0,2],:2]).mean())<3.0
 edge=p[k//2+2:k//2+2+4*(n+1)].reshape(-1,4,3)[:,2:];center=edge.mean(1)
 ds=np.linalg.norm(np.diff(center[:,:2],axis=0),axis=1)
 grade=np.diff(center[:,2])/ds
 edgeZ=edge[:,:,2]
 return (soff,surface,[np.sum(ds),center[:,2].min(),center[:,2].max(),max(abs(grade))*100,max(abs(np.diff(edgeZ,axis=1).ravel()))])
def run(f):
 folder=Path(f);d={int(k.stem.split('_')[1]):deck(k)for k in folder.glob('span_*.npz')}
 rows=[]
 with open("model/gaps.csv",encoding="utf-8-sig")as fp:
  for i,k,x,y,h,b,diff in list(csv.reader(fp))[1:]:
   i,k=int(i),int(k);pt=np.array([float(x),float(y)])
   if float(h)<float(b):i,k=k,i
   z=clearance(d[i][0],d[k][1],pt,32)
   if z:rows.append([i,k,*pt,float(diff),*z])
   else:print('MISS',i,k)
 # Additional connections to ordinary surface roads.
 from profiles import ls,surface_lines,r,func
 F=np.load(folder/'drive.npz');p=F['p'].astype('d');t=F['t'];q=p[t].astype('d')
 centers=q[:,:,:2].mean(1)
 from scipy.spatial import cKDTree
 tree=cKDTree(centers);rw=[(w,l)for w,l in surface_lines()]
 for i in d:
  line=ls[i]
  for w,l in rw:
   if not l.intersects(line):continue
   for pt in sh.get_coordinates(l.intersection(line)):
    u=line.project(sh.Point(pt))
    if min(u,line.length-u)<2.5:continue
    delta=float(func(i)(np.array([u]))[0]-r(*pt)-.132)
    # Mapped ground connector terminates on an actual through ramp.
    # Do not count its same-height merge as a bridge crossing.
    enddist=min(l.project(sh.Point(pt)),l.length-l.project(sh.Point(pt)))
    if delta<1.0 and (i==0 or enddist<.08): continue
    if delta<0.0 and i in (-106,-107,-108,-109):
     src=q[tree.query_ball_point(pt,20)]
     z=clearance(src,d[i][1],pt,9)
     if z:rows.append(['ground_'+str(w['id']),i,*pt,-delta,*z])
     continue
    idx=tree.query_ball_point(pt,21)
    z=clearance(d[i][0],q[idx],pt,10)
    if z:rows.append([i,'ground_'+str(w['id']),*pt,delta,*z])
 rows=sorted(rows,key=lambda x:x[5])
 print('slabs',len(d),'nominal crossings/ground+slab',len(rows),flush=True)
 for v in rows[:10]:print(v[:2],np.array(v[2:]).round(3).tolist())
 profile=[[i,*m[2]]for i,m in d.items()]
 print('steep',[(x[0],round(x[4],2))for x in profile if x[4]>7.95])
 with open(folder/'桥下高差.csv','w',encoding='utf-8-sig')as fp:
  w=csv.writer(fp);w.writerow(['上层编号','下层编号','路心交点X','交点Y','路心处表面高差m','桥底至下层路面最小值m','最大值m','最小处X','最小处Y','检验面积m²']);w.writerows(rows)
 with open(folder/'桥面纵横坡.csv','w',encoding='utf-8-sig')as fp:
  w=csv.writer(fp);w.writerow(['编号','中心线长度','路面最小Z','路面最大Z','最大纵坡%','最大左右差m']);w.writerows(profile)
if __name__=='__main__':run(sys.argv[1])
