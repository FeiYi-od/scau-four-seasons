# SPDX-License-Identifier: GPL-3.0-only
"""Check upper/lower supports and pavement intrusions in the inner roadway.
Checks the actual vertices including vertical edges, then ordinary face intersections."""
from approaches import *
def lane(f):
 m=[];ids=[]
 for path in sorted(f.glob("span_*.npz")):
  i=int(path.stem.split('_')[1])
  data=np.load(path)
  k=np.flatnonzero(data['m']!=1)[0];n=(k-4)//8
  p=data['p'].astype('d')[k//2+2:k//2+2+4*(n+1)].reshape(-1,4,3)
  w=p[:,2:,:]
  center=w.mean(1)[:,None,:]
  wide=np.linalg.norm(w[:,0,:]-w[:,1,:],axis=1)
  clip=np.clip(1.-1.18/np.maximum(2,wide),.55,.862)
  u=center+clip[:,None,None]*(w-center)
  m.append(np.vstack([np.stack([u[:-1,0],u[1:,0],u[:-1,1]],1),np.stack([u[:-1,1],u[1:,0],u[1:,1]],1)]))
  ids.extend([i]*len(m[-1]))
 v=np.vstack(m);q=sh.polygons(v[:,:,:2]);return v,np.array(ids),q,sh.STRtree(q)
def audit(f,exclude_road=False):
 d,ids,q,tr=lane(f);res=[];rpt=json.loads((f/'reopen.json').read_text())['mesh_diffs'] if (f/'reopen.json').exists() else {k:[]for k in list(json.loads((f/'extras.json').read_text()).values())+['lamp','edrive','everge','efoot','verge','foot','drive','paving','portal','gate','marks']}
 for k in rpt:
  if k in ('rim','outerDEM') or k.startswith(('span_','river_')):continue
  if exclude_road and k in ('drive','verge','foot','edrive','efoot','everge','paving','marks'):continue
  z=np.load(f/(k+'.npz'));p=z['p'].astype('d')
  if 't'not in z:continue
  t=z['t'];reports=[]
  for piece in range(0,len(t),220000):
   tri=p[t[piece:piece+220000]]
   pt=np.mean(tri,axis=1)
   i,j=tr.query(sh.box(*tri[:,:,:2].min(1).T,*tri[:,:,:2].max(1).T))
   if not len(j):continue
   # Coarse reject before intersection.
   sel=(tri[i,:,2].max(1)>d[j,:,2].min(1)+.028)&(tri[i,:,2].min(1)<d[j,:,2].max(1)+4.48)
   i=i[sel];j=j[sel]
   if not len(i):continue
   pp=sh.polygons(tri[i,:,:2]);m=sh.area(pp)>1.e-7
   if not m.all():pp[~m]=sh.linestrings(tri[i[~m],:,:2])
   cr=sh.intersection(pp,q[j])
   xy,b=sh.get_coordinates(cr,return_index=True)
   if not len(b):continue
   ii=i[b];jj=j[b]
   h=levels(d[jj],xy)
   u=m[b]
   lo=tri[ii,:,2].min(1);hi=tri[ii,:,2].max(1)
   lo[u]=hi[u]=levels(tri[ii[u]],xy[u])
   # A depth range for a vertical triangle at the actual XY intersection,
   # not the envelope at its far endpoint, which overestimates steep kerbs.
   if (~u).any():
    nt=tri[ii[~u]];q0=xy[~u]
    a0=np.full(len(nt),np.inf);a1=-a0
    for m0 in range(3):
     a=nt[:,m0];edge=nt[:,(m0+1)%3]-a
     dd=np.sum(edge[:,:2]**2,axis=1)
     r=np.sum((q0-a[:,:2])*edge[:,:2],axis=1)/np.maximum(dd,1.e-14)
     valid=(dd>1.e-12)&(r>=-1.e-6)&(r<=1+1.e-6)
     h0=a[:,2]+edge[:,2]*r
     a0[valid]=np.minimum(a0[valid],h0[valid]);a1[valid]=np.maximum(a1[valid],h0[valid])
    g=np.flatnonzero(~u);k0=np.isfinite(a0)
    lo[g[k0]]=a0[k0];hi[g[k0]]=a1[k0]
   flag=(lo-h<4.48)&(hi-h>.028)
   if flag.any():
    for code in np.unique(ids[jj[flag]]):
     y=np.flatnonzero(flag&(ids[jj]==code))
     row=[k,int(code),len(np.unique(ii[y])),float((lo-h)[y].min()),float((hi-h)[y].max()),*xy[y].min(0),*xy[y].max(0)]
     reports.append(row)
  if reports:
   for r in reports:print(r[0],r[1],r[2],np.round(r[3:],2).tolist(),flush=True)
   res.extend(reports)
 with open(f/'underqa.csv','w',encoding='utf-8-sig')as fp:
  w=csv.writer(fp);w.writerow(['构件','路段','三角形数','最小Z差','最大Z差','西','南','东','北']);w.writerows(res)
if __name__=='__main__':audit(Path(sys.argv[1]))
