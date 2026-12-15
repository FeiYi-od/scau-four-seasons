# SPDX-License-Identifier: GPL-3.0-only
"""Road-aware support layout. All clearances and dimensions here are modelling
choices. Actual engineering drawings of the overhead roadway are not available."""
from decks import *
from approaches import targets,overlap
from contacts import heightbed
import csv,sys
def boxset(u,n,lo,L,W,hi):
 k=Kit();k.boxes(u,n,lo,L[:,None],W[:,None],hi-lo,1)
 return k.p[0].reshape(-1,8,3)
def blockers(blocks,a):
 d,ids,q,tree=a
 # Narrow filtering is done by the footprint, not by a circular bounding box.
 out=overlap(a,blocks,limit=4.61,margin=.00001,buffer=-.065)
 blocked=np.zeros(len(blocks),bool)
 if out:blocked[[i[0] for i in out]]=True
 return blocked
def surfaces(folder,block,name):
 src=np.load(folder/(name+'.npz'))
 d=src['p'][src['t']].astype('d')
 from scipy.spatial import cKDTree
 center=d[:,:,:2].mean(1);rad=np.max(np.linalg.norm((d[:,:,:2]-center[:,None,:]),axis=2),axis=1)
 z=cKDTree(block).query(center,workers=3)[0]
 sel=z<rad+7.1
 d=d[sel];q=sh.polygons(d[:,:,:2])
 return d,np.zeros(len(d),'i')-9000,q,sh.STRtree(q)
def plan(pos,stations,h,L,local_len):
 # Dynamic program for regular spacings conditioned on real collision-free
 # footprints. Grounded parts of a span count as fixed contact regions.
 if len(pos)==0:return np.array([],dtype=int)
 ds=stations[pos]
 want=local_len
 projected=stations[h<.31]
 j=np.searchsorted(ds,projected)
 # Solve each lifted run separately; abutments need no column impulse.
 use=[]
 prop=np.r_[0.,projected,L];lo,hi=prop[:-1],prop[1:]
 for u,v in zip(lo,hi):
  if v-u<want*.5:continue
  cand=np.flatnonzero((ds>u+1.8)&(ds<v-1.8))
  if not len(cand):continue
  seq=np.r_[u,ds[cand],v];cost=np.full(len(seq),1.e12);cost[0]=0;last=np.zeros(len(seq),'i')
  for k in range(1,len(seq)):
   length=seq[k]-seq[:k]
   # Shift on top of a datum, prefer centreline. A short end span is allowed.
   w=np.where((np.arange(k)==0)|(k==len(seq)-1),.83,1.)
   loss=((length-w*want)/want)**2+1.65*(np.maximum(0,length/want-1.21))**2
   loss+=np.where((length<.49*want)&(w>.96),.68,0)
   loss+=np.where(length<1.3,999.,0)
   val=cost[:k]+loss
   j=np.argmin(val);cost[k]=val[j]+.022;last[k]=j
  k=last[-1]
  while k>0:
   use.append(int(pos[cand[k-1]]));k=last[k]
 return np.sort(use).astype(int)
def fit():
 base=np.load(root/'final.npz')['bed']
 data=read(root/'pierIndex.json')
 seas=[];bundle=[];metadata={};m=0
 for key,(start,num)in data.items():
  i=int(key);L=ls[i].length
  name,w,th=local(i)
  s=np.linspace(0,L,math.ceil(L/.93)+1)
  u,v,k=path_deck(i,s);h=k-th
  v/=np.maximum(np.linalg.norm(v,axis=1)[:,None],.01)
  bed0=heightbed(base,u)
  gap=h-bed0
  internal=np.minimum(s,L-s)>4.
  eligible=(gap>.65)&internal
  # Conventional rectangular shaft, then a wider cap beam. Separate
  # shallow bridge dimensions at the pedestrian and lake approaches.
  wide=min(2.36,max(.75,w*.238));long=1.16 if i in bridges else 1.68
  capW=max(1.44,w*.674);capL=1.54 if i in bridges else 2.10
  low=bed0-.81;top=h-.514
  # There can be no pier through a lower abutment, roof, or the connected
  # portal slab. Reject overlapping eaves just as we reject asphalt.
  a=np.flatnonzero(eligible)
  seas.append(u[a]);n=len(a)
  metadata[key]=(start,num,s,u,v,k,h,gap,low,top,L,long,wide,capL,capW,a,slice(m,m+n))
  m+=n
  if not n:continue
  arrs=[np.full(n,t)for t in (long+.37,wide+.39,capL+.10,capW+.17)]
  shaft=boxset(u[a],v[a],low[a],*arrs[:2],top[a])
  cap=boxset(u[a],v[a],top[a]-.12,*arrs[2:],h[a]+.097)
  bundle.append(np.concatenate([shaft,cap],1))
 obj=np.concatenate(bundle,0);a=np.vstack(seas);count=len(a);hit=np.zeros(count,bool)
 print('candidate stations',count,flush=True)
 for key in ['span','drive','foot','paving','portal']:
  if key=='span':q=targets(root)
  elif key=='portal':
   p=np.load(root/'portal.npz')
   tr=p['p'][p['t']].astype('d');mask=np.abs(np.cross(tr[:,1]-tr[:,0],tr[:,2]-tr[:,0])[:,2])>1e-6
   tr=tr[mask];poly=sh.polygons(tr[:,:,:2])
   q=tr,np.zeros(len(tr),'i'),poly,sh.STRtree(poly)
  else:q=surfaces(root,a,key)
  for i in [0,8]:
   idx=np.flatnonzero(~hit)
   hit[idx]|=blockers(obj[idx,i:i+8],q)
  print('removed after',key,hit.sum(),flush=True)
 out={};records=[];debug={};log=[]
 for key in data:
  i=int(key)
  start,n,s,u,v,k,under,gap,low,top,L,long,wide,capL,capW,chosen,m=metadata[key]
  clear=chosen[~hit[m]]
  target=14.4 if i in bridges else (22.6 if i in (188244779,853584765)else 25.2)
  idx=plan(clear,s,gap,L,target)
  debug[key]=[np.round(s[clear],2).tolist(),np.round(s[idx],2).tolist()]
  active=np.sort(np.r_[0.,s[gap<.31],s[idx],L])
  dist=np.diff(active);maxspan=dist.max()
  if maxspan>40.:print('span',key,round(maxspan,1),round(active[dist.argmax()],1),round(active[dist.argmax()+1],1),'available',len(clear),'selected',len(idx))
  records.append([i,round(L,2),n,len(idx),round(maxspan,2)])
  k0=Kit()
  k0.boxes(u[idx],v[idx],low[idx],long,wide,top[idx]-low[idx],1)
  k0.boxes(u[idx],v[idx],top[idx]-.12,capL,capW,np.full(len(idx),.719),1)
  f=root/('span_'+key+'.npz')
  q=dict(np.load(f))
  old=q['p'];t=q['t'];sel=np.all(t<start,axis=1)
  assert (t[~sel]>=start).all()
  if len(idx):
   q['p']=np.vstack([old[:start],*k0.p]).astype('f')
   q['t']=np.vstack([t[sel]]+[j+start for j in k0.t]).astype('i')
   q['m']=np.concatenate([q['m'][sel],*k0.m]).astype('i')
  else:
   q['p']=old[:start];q['t']=t[sel];q['m']=q['m'][sel]
  out[key]=[start,len(idx)];np.savez(f,**q)
 (root/'pierIndex.json').write_text(json.dumps(out))
 (root/'pierOptions.json').write_text(json.dumps(debug))
 with open(root/'pierPlan.csv','w',encoding='utf-8-sig')as f:
  w=csv.writer(f);w.writerow(['桥段','长度','原支柱数','本轮支柱数','离地连续段最大跨度估算']);w.writerows(records)
 print('totals',np.round(np.array(records)[:,2:4].sum(0)))
if __name__=='__main__':fit()
