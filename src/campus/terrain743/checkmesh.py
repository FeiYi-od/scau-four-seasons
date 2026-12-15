# SPDX-License-Identifier: GPL-3.0-only
"""Direct signed height checks for objects encroaching into travel lanes on reopen."""
from audit74 import *
from shapely import STRtree
def interact(src):
 fa=np.load(ROOT/src/'driveqa.npz')
 # From 11 to 89 percent, including the nominal wheel tracks.
 q=fa['xy_new'];a=fa['new']
 use=np.isfinite(a[:,1]);a=a[use];q=q[use]
 xyz=np.stack([q[:,1]+u*(q[:,0]-q[:,1]) for u in [0.,.21,.5,.79,1.]],axis=1)
 A=xyz.reshape(-1,2);base=np.interp([0,.42,1,1.58,2],[0,1,2],[0,1,2])
 H=np.stack([a[:,5],.58*a[:,5]+.42*a[:,6],a[:,6],.58*a[:,4]+.42*a[:,6],a[:,4]],axis=1).ravel()
 # Project onto candidate faces then filter to geometry above the road and under roof.
 P=sh.points(A);tree=STRtree(P)
 ref=read(ROOT/src/'reopen.json');info,_=probes()
 avoid={'outerDEM','rim','marks','drive','edrive','verge','everge','sportsPaint','west0','gate','reclipGate1','reclipGate2','reclipPort','west1'}
 out=[];summ={}
 for k,row in ref['mesh_diffs'].items():
  if k in avoid or k.startswith('river'):continue
  data=file(src,k);p=data['p'].astype('d');t=data['t']
  if np.any(np.ptp(p[t[:20]],axis=1)>500):print('huge',k)
  cnt=0;worst=0;seen=set()
  for idx in range(0,len(t),50000):
   tri=p[t[idx:idx+50000]]
   # Intersect horizontal/oblique faces. Upright faces are represented by their end caps.
   U=tri[:,1]-tri[:,0];V=tri[:,2]-tri[:,0]
   det=U[:,0]*V[:,1]-U[:,1]*V[:,0]
   m=np.flatnonzero(abs(det)>1e-8)
   # Fast coarse filter by overlapped rectangle in the candidate XY tree.
   lo=tri[m,:,:2].min(1);hi=tri[m,:,:2].max(1)
   if not len(m):continue
   w,j=tree.query(sh.box(lo[:,0],lo[:,1],hi[:,0],hi[:,1]))
   if not len(j):continue
   i=m[w]
   delta=A[j]-tri[i,0,:2]
   s=(delta[:,0]*V[i,1]-delta[:,1]*V[i,0])/det[i]
   r=(U[i,0]*delta[:,1]-U[i,1]*delta[:,0])/det[i]
   dz=tri[i,0,2]+s*U[i,2]+r*V[i,2]-H[j]
   test=np.flatnonzero((s>=0)&(r>=0)&(r+s<=1)&(dz>.047)&(dz<3.96))
   if not len(test):continue
   for it in test:
    J=j[it]//5
    if J in seen:continue
    seen.add(J);worst=max(worst,float(dz[it]));cnt+=1
    out.append([k,row[0],int(J),info[J][0],*np.round(A[j[it]],3),round(float(dz[it]),3)])
  if cnt:print(k,cnt,round(worst,2),out[-1][3:],flush=True);summ[k]=cnt
 (ROOT/src/'obstacles.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
 print('summary',summ)
if __name__=='__main__':interact(sys.argv[1])
