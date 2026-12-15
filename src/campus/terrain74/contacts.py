# SPDX-License-Identifier: GPL-3.0-only
"""Sub-grade contact, road cross-sections against the actual indexed terrain.
All samples use the diagonal of the saved R60 triangles, not a bilinear DEM."""
from base74 import *
from scipy.ndimage import grey_dilation
root=ROOT/'model'
def grid(p):
 u=(p[:,0].astype('d')+1779)*.5;v=(1269.-p[:,1].astype('d'))*.5
 x=np.floor(u).astype('i').clip(0,nc-2);y=np.floor(v).astype('i').clip(0,nr-2)
 u=np.clip(u-x,0,1);v=np.clip(v-y,0,1)
 a=(y*nc+x)
 m=(u+v)>1
 return np.column_stack([np.where(m,a+nc+1,a),a+1,a+nc]),np.column_stack([np.abs(1-u-v),np.where(m,1-v,u),np.where(m,1-u,v)])
def heightbed(b,pt):
 ind,w=grid(pt)
 return (b.ravel()[ind]*w).sum(axis=1)
def pts(key,src='model',thorough=False):
 f=np.load(ROOT/src/(key+'.npz'))
 p,t=f['p'],f['t'];yield p
 for i in range(0,len(t),160000):
  x=p[t[i:i+160000]]
  yield x.mean(1)
  if thorough:
   for j in range(3):yield (x[:,j]+x[:,(j+1)%3])*.5
def check(key,b,src='model',fix=False,thorough=False):
 results=[]
 for p in pts(key,src,thorough):
  ind,w=grid(p);h=(b.ravel()[ind]*w).sum(1)
  space=p[:,2]-h
  results.append(space)
  if fix:
   tol=.028 if key=='foot' else .022 if key=='paving' else .047
   lo=space<tol
   if lo.any():
    idx=ind[lo]
    # subtract from all three vertices of every failing terrain triangle
    loss=np.zeros_like(b).ravel()
    np.maximum.at(loss,idx.ravel(),np.repeat((tol-space[lo])+.005,3))
    b-=loss.reshape(b.shape)
 a=np.concatenate(results)
 print(key,len(a),np.sum(a<=0),'collisions, margin',np.percentile(a,[0,1,5,50,95,99.9,100]).round(3),flush=True)
 return dict(samples=len(a),intersect=int((a<=0).sum()),min=float(a.min()),p50=float(np.median(a)),p99=float(np.percentile(a,99)))
def refine():
 fields=np.load(root/'grade.npz')
 cut=np.load(root/'cut.npz')
 bed=cut['bed'];z=cut['z']
 # Pavers inherit a local seat; this avoids bringing the old half-buried slab to the surface.
 for key in ['drive','verge','foot','paving']:check(key,bed,fix=True,thorough=True)
 result={'bed':bed,'z':z,'diff':z-old,'previous':old,'oldbed':fields['oldBed']}
 for key in ('drive','foot','sport','pitch','wet','lake','road','bp','blocks'):result[key]=fields[key]
 np.savez(root/'final.npz',**result)
 print('after')
 for key in ['drive','verge','foot','paving']:check(key,bed,thorough=False)
if __name__=='__main__':refine()
