# SPDX-License-Identifier: GPL-3.0-only
"""Planar collision checks, preserving clear vertical separations. All solids
are real beam blocks. No texture mask or view-dependent removal."""
from pathlib import Path
import numpy as np,shapely as sh,sys,csv,json
from headroom import deck,levels
def topdata(folder):
 allroad=[];names=[]
 for f in sorted(folder.glob('span_*.npz')):
  k=int(f.stem.split('_')[1])
  _,road,_=deck(f)
  allroad.append(road)
  names.extend([k]*len(road))
 return np.concatenate(allroad),np.array(names)
def targets(folder):
 d,ids=topdata(folder)
 q=sh.polygons(d[:,:,:2])
 return d,ids,q,sh.STRtree(q)
def overlap(a,fixture,limit=4.3,margin=.00001,buffer=0.):
 d,ids,q,tree=a
 out=[]
 for start in range(0,len(fixture),24000):
  block=fixture[start:start+24000]
  bb=sh.polygons(block[:,:4,:2])
  i,j=tree.query(bb)
  if not len(i):continue
  cr=sh.intersection(bb[i],q[j])
  mask=sh.area(cr)>margin
  if not mask.any():continue
  xy,ix=sh.get_coordinates(cr[mask],return_index=True)
  k=i[mask][ix];w=j[mask][ix]
  diff=levels(d[w],xy)
  hi=levels(block[k,4:7],xy)
  low=levels(block[k,:3],xy)
  filt=(hi-diff>buffer)&(low-diff<limit)
  if filt.any():
   for p in np.flatnonzero(filt):
    out.append((int(start+k[p]),int(ids[w[p]]),*np.round(xy[p],4),round(hi[p]-diff[p],4),round(low[p]-diff[p],4)))
 if not out:return []
 return list({(r[0],r[1]):r for r in out}.values())
def ground_for(block,folder):
 # Gather actual top triangles near each candidate, respecting the computed
 # elevations and lane curves. Do not classify the island as carriageway.
 src=np.load(folder/'drive.npz')
 d=src['p'][src['t']].astype('d')
 r=d[:,:,:2];shape=sh.polygons(block[:,:4,:2]);tree=sh.STRtree(shape)
 uniq=[]
 for j in range(0,len(r),50000):
  p=r[j:j+50000]
  c,k=tree.query(sh.box(*p.min(1).T,*p.max(1).T))
  if len(c):uniq.extend(c+j)
 a=d[np.unique(np.asarray(uniq,dtype=int))]
 q=sh.polygons(a[:,:,:2])
 return a,np.zeros(len(a),'i')-9000,q,sh.STRtree(q)
def screen(folder,change=False):
 a=targets(folder);all_rows=[]
 for key in ['kerb','walled','fence','caps','flumeRail','courtW','courtS','courtM']:
  raw=np.load(folder/(key+'.npz'));data=dict(raw)
  block=raw['p'].astype('d').reshape(-1,8,3)
  t=raw['t'];assert len(t)==len(block)*12
  out=overlap(a,block,buffer=-.08 if change else .006)
  for r in out:all_rows.append([key,*r])
  if not out:continue
  print(key,len(out),list(set(r[1] for r in out))[:28])
  if change and key in ('kerb','walled','fence','caps','flumeRail'):
   m=np.ones(len(block),bool);m[[r[0]for r in out]]=False
   tri=t[:12];expected=t.reshape(-1,12,3)-np.arange(len(block))[:,None,None]*8
   assert (tri==expected).all()
   data['p']=block[m].astype('f').reshape(-1,3)
   data['t']=(tri+np.arange(m.sum())[:,None,None]*8).astype('i').reshape(-1,3)
   data['m']=raw['m'].reshape(-1,12)[m].ravel()
   np.savez(folder/(key+'.npz'),**data)
 filename='approach_cut.csv'if change else 'roadside.csv'
 with open(folder/filename,'w',encoding='utf-8-sig')as f:
  w=csv.writer(f);w.writerow(['构件','原单元','相交桥段','X','Y','顶部高于路面','底部高于路面']);w.writerows(all_rows)
 if not change:print('deck + edges',len(all_rows))
if __name__=='__main__':screen(Path(sys.argv[1]) if len(sys.argv)>1 else Path('model'),len(sys.argv)==1)
