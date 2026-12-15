# SPDX-License-Identifier: GPL-3.0-only
"""Straddle bents over the parallel lower link, checked against actual traffic space."""
from pierfit import boxset,blockers,surfaces,targets,ls,path_deck,local,np,sh,Kit,root,read,json,Path,heightbed,func
from approaches import overlap
def solve():
 h0=np.load(root/'final.npz')['bed']
 key=123630276
 s=np.arange(26.,94.,1.03);d=np.arange(2.7,11.9,.43)
 J=np.arange(len(s));K=np.arange(len(d))
 a,b,c=np.meshgrid(J,K,K,indexing='ij')
 u,v,z=path_deck(key,s)
 z-=local(key)[2];z-=.014
 m=len(d)
 # Deliberately restrict shadows and footprint of the columns below.
 candidate=np.repeat(u,2*m,axis=0)
 N=np.repeat(v,2*m,axis=0);Z=np.repeat(z,2*m)
 candidate+=N*np.tile(np.r_[-d,d],len(s))[:,None]
 low=heightbed(h0,candidate)-.61
 col=boxset(candidate,N,low,np.full(len(N),2.16),np.full(len(N),1.69),Z-.735)
 surfaces0=[targets(root)]+[surfaces(root,candidate,n) for n in ['drive','foot','paving']]
 bad=np.logical_or.reduce([blockers(col,e)for e in surfaces0])
 bad=bad.reshape(-1,2,m)
 i,L,R=np.where(~bad[a,0,b]&~bad[a,1,c]&((d[b]+d[c])<17.70))
 # Smooth the bearing centres. A straddle frame can shift off the local
 # centre as the shared lower roadway curves beneath the structure.
 centre=u[i]+v[i]*(d[R]-d[L])[:,None]*.5
 W=d[L]+d[R]+1.44
 cross=boxset(centre,v[i],z[i]-.84,np.full(len(i),2.19),W,z[i]+.118)
 valid=~np.logical_or.reduce([blockers(cross,e)for e in surfaces0])
 g=Kit();keep=[]
 for target in (34.,56.,80.):
  obj=(s[i]-target)**2+.38*(W-9.7)**2+.006*(d[L]-d[R])**2
  obj[~valid]=1.e6
  if keep:
   obj[abs(s[i]-keep[-1])<12.]=1.e6
  j=obj.argmin();k=i[j]
  print('twin',target,'at',round(float(s[k]),2),'width',round(W[j],2),'obj',round(obj[j],2))
  if obj[j]>250:continue
  keep.append(s[k])
  U=np.array([u[k]-v[k]*d[L[j]],u[k]+v[k]*d[R[j]]])
  base=heightbed(h0,U)-.62
  g.boxes(U,np.tile(v[k],(2,1)),base,1.80,1.26,z[k]-.769-base,1)
  g.boxes(centre[j:j+1],v[k:k+1],np.array([z[k]-.83]),1.94,W[j],np.array([.89]),1)
  for off in (-1,1):
   g.boxes((u[k]+v[k]*off*1.4)[None],v[k:k+1],np.array([z[k]-.126]),1.24,.66,np.array([.248]),4)
 if keep:
  orig=read(root/'extras.json');orig.update([g.output('R74 · 北段立交 · 跨下层道路的门式桥墩','straddle')])
  (root/'extras.json').write_text(json.dumps(orig,ensure_ascii=False,indent=1))
  (root/'straddle.json').write_text(json.dumps([key,keep]))
if __name__=='__main__':solve()
