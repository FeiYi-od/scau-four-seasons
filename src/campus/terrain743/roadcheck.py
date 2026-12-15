# SPDX-License-Identifier: GPL-3.0-only
"""Evaluate cross-sections on rendered mesh triangles, not on the design spline."""
from base74 import *
from time import time
from collections import defaultdict
from scipy.spatial import cKDTree
import csv
def height(p,t,a,n=32):
 # index triangles by their centroid. Barycentric tests verify footprint, no extrapolation.
 t=t.astype('i')
 xy=p[:,:2].astype('d')
 q=xy[t]
 A=q[:,0];U=q[:,1]-A; V=q[:,2]-A
 def cr(a,b):return a[...,0]*b[...,1]-a[...,1]*b[...,0]
 det=cr(U,V);use=np.flatnonzero(np.abs(det)>1.e-9)
 tree=cKDTree(q.mean(axis=1)[use]);z=np.full(len(a),np.nan)
 for j in range(0,len(a),9000):
  ii=use[tree.query(a[j:j+9000],k=min(n,len(use)),workers=5)[1]]
  w=a[j:j+9000,None,:]-A[ii]
  s=cr(w,V[ii])/det[ii];r=cr(U[ii],w)/det[ii]
  ok=np.logical_and((s>=-1e-7)&(r>=-1e-7),s+r<=1.0000001)
  row=np.flatnonzero(ok.any(axis=1));col=ok.argmax(axis=1)[row]
  ta,tb,tc=t[ii[row,col]].T
  z[j+row]=p[ta,2]+(p[tb,2]-p[ta,2])*s[row,col]+(p[tc,2]-p[ta,2])*r[row,col]
 return z
def probes(mode='drive',campus=True):
 x=[];infos=[]
 for q,L in lines(mode,campus):
  if L.length<3:continue
  d=np.arange(1.5,L.length,3.0)
  if not len(d):continue
  p,T,n=path(L,d,1.65);w=width(q)
  for u,v,s,r,t in zip(p,n,d,T,np.arange(len(d))):
   if not zone.contains(Point(u)) or (campus and not domain2.covers(Point(u))):continue
   infos.append([q['id'],q['name'],s,w,*u,*r,q['tags']['highway']])
   x.append([u+v*.39*w,u-v*.39*w,u,u+r*1.45,u-r*1.45])
 return infos,np.array(x)
def evalset(p,t,info,x):
 y=x.reshape(-1,2);H=height(p,t,y)
 # A long slender triangle can have a distant centroid beside a dense adjacent path.
 miss=~np.isfinite(H)
 if miss.any():
  H[miss]=height(p,t,y[miss],n=2048)
 H=H.reshape(-1,5)
 w=np.array([k[3] for k in info])
 sections=np.stack([np.abs(H[:,0]-H[:,1]),np.abs(H[:,0]-H[:,1])/(.78*w)*100,np.abs(H[:,3]-H[:,4])/2.9*100,100*(H[:,2]-(H[:,0]+H[:,1])*.5)/(.39*w)],axis=1)
 return np.c_[sections,H]
def describe(x):
 out={}
 for i,name in enumerate(['dz','cross','grade','crown']):
  a=x[:,i];a=a[np.isfinite(a)]
  out[name]=dict(n=len(a),p=percent(a),above2=int((a>2).sum()),above3=int((a>3).sum()),above5=int((a>5).sum()),above8=int((a>8).sum()),above12=int((a>12).sum()))
 return out
def run(tag,level='drive',campus=True):
 info,x=probes(level,campus)
 q='校园车行道' if level=='drive' else '人行道与连通路径'
 f=initial(q)
 res=evalset(f['p'],f['t'],info,x)
 val=[res]
 if tag!='old':
  f=np.load(tag+'/'+level+'.npz')
  val.append(evalset(f['p'],f['t'],info,x))
 key=tag+'-'+level+(''if campus else '-all')
 cols=['边差m','横坡%','纵坡%','路拱%','左高','右高','中高','前高','后高']
 with open(key+'.csv','w',encoding='utf-8-sig')as file:
  W=csv.writer(file);W.writerow(['OSM','名称','沿线m','路宽m','x','y','tx','ty','类别']+[s+t for s in ['原始','新版'][:len(val)] for t in cols])
  for i,u in enumerate(info):W.writerow(u+np.round(np.concatenate([v[i]for v in val]),5).tolist())
 stats=[]
 for unit in val:
  D=describe(unit);stats.append(D)
  print(key,'locations',len(info),'lateral',D['cross'],'longitudinal',D['grade'])
  ix=np.argsort(-np.nan_to_num(unit[:,1]))
  shown=set()
  for i in ix:
   if info[i][0] in shown:continue
   shown.add(info[i][0]);print(info[i][0],info[i][1],np.round(info[i][4:6],1),np.round(unit[i,:3],2))
   if len(shown)==6:break
 Path(key+'.json').write_text(json.dumps(stats,indent=1))
 return info,x,val
if __name__=='__main__':
 run(sys.argv[1],sys.argv[2]if len(sys.argv)>2 else 'drive',len(sys.argv)<=3)
