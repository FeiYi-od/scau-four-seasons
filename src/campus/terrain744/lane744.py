# SPDX-License-Identifier: GPL-3.0-only
"""Clear the remaining mapped footpath flights, including vertical kerb returns."""
from toes import *
from hardtop import Ground
from threshold744 import clear
def series(src):
 f=np.load(src/'steps.npz')
 p=f['p'].reshape(-1,8,3)[:,4:].astype('d')
 a=read(M/'steps.json')
 ways=np.repeat([b[0]for b in a],[b[-1] for b in a])
 assert len(ways)==len(p)
 return p,ways
def entries(p,ways):
 # Preserve the exact rectangular tread boundary, whether it is the up or downhill end.
 out=[]
 for j,r in enumerate(p):
  v=r[1,:2]-r[0,:2];w=np.linalg.norm(v)
  h=r[3,:2]-r[0,:2];depth=np.linalg.norm(h);t=v/w;d=h/depth
  s=NS(tip=r[2:4,:2].mean(0),D=d,T=t,w=w,length=depth,Z=r[:1,2],H=float(r[0,2]),i=ways[j])
  out.append(s)
 return out
def make(src):
 p,ways=series(src)
 f=Ground(src,p[:,:,:2].mean(1),True,rad=3.)
 lim=f.maximum(p[:,:,:2],.002,True)
 k=np.isin(f.names,['steps','caps','fence','kerb','walled'])
 # At a small paved overlap adjust the last levels gradually within the same flight.
 want=np.maximum(lim[~k].max(0)+.012-p[:,0,2],0.)
 offsets=want.copy()
 for j in np.flatnonzero(want>0):
  ix=np.flatnonzero((ways==ways[j])&(abs(np.arange(len(p))-j)<=3))
  offsets[ix]=np.maximum(offsets[ix],want[j]*np.interp(abs(ix-j),[0,1,2,3],[1,.67,.33,.08]))
 assert offsets.max()<.045
 for key in ['steps','nosing']:
  path=src/(key+'.npz');b=dict(np.load(path))
  v=b['p'].reshape(-1,8,3)
  assert len(v)==len(offsets)
  if key=='steps':v[:,4:,2]+=offsets[:,None]
  else:v[:,:,2]+=offsets[:,None]
  b['p']=v.reshape(-1,3)
  np.savez(path,**b)
 p,ways=series(src)
 nodes=entries(p,ways)
 changes=[]
 for k in ('caps','walled','kerb','fence'):
  changes.append(clear(nodes,k,src,iswalk=True))
 log=dict(ways=len(set(ways)),treads=len(p),lifted=int((offsets>.00001).sum()),max_lift_m=round(float(max(offsets)),6),cut=changes)
 print('walk',log)
 (src/'步道接级.json').write_text(json.dumps(log,ensure_ascii=False,indent=1))
if __name__=='__main__':make(M)
