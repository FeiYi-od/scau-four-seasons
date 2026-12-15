# SPDX-License-Identifier: GPL-3.0-only
"""Independent sub-metre holdout sections, including the first and last metre.
Tests transversals on both the travelled strip and the margins. Isolated
junctions can have a different tangent from the way crossing them."""
from audit74 import file,extract,height,lines,asbuilt,fitted,width,levels,path,domain2,zone,series
from base74 import sh,np,Path,sys,json
import csv
from collections import defaultdict
def summary(a):
 good=a[np.isfinite(a)]
 if not len(good):return dict(valid=0,missing=len(a))
 return {**series(good),'missing':len(a)-len(good)}
def evaluate(folder,kind):
 grouped=defaultdict(list);ts=[];raw=[];details=[]
 for q,l in lines(kind,True):
  i=q['id'];name=q['name'];g=asbuilt(q,l);w=width(fitted(q))
  if g.length<.31:continue
  n=max(1,int(np.ceil(g.length/.5)))
  ds=(np.arange(n)+.445)*g.length/n
  uv,t,normal=path(g,ds,1.87)
  ok=sh.contains_xy(domain2,*uv.T)&sh.contains_xy(zone,*uv.T)&(np.linalg.norm(normal,axis=1)>.99)
  ds=ds[ok];uv=uv[ok];t=t[ok];normal=normal[ok]
  p=uv[:,None,:]+((w*normal)[:,None,:]*np.array([-.46,-.38,-.30,0.,.30,.38,.46])[None,:,None])
  for j,z in enumerate(ds):
   grouped[i].append(len(ts))
   src='高架' if i in levels else '台阶线' if q['tags']['highway']=='steps'else '平面'
   ts.append([i,name,src,z,w,*uv[j],*t[j]])
  raw.extend(p)
 xyz=np.array(raw);n=len(xyz);idx=np.arange(n)
 def blend(key,rows,k=None,top=False):
  pp,tt=extract(file(folder,key),k,top)
  if not len(rows):return np.empty((0,7))
  xy=xyz[rows].reshape(-1,2);out=height(pp,tt,xy,n=42)
  miss=~np.isfinite(out)
  if miss.any():out[miss]=height(pp,tt,xy[miss],n=min(len(tt),1024))
  return out.reshape(len(rows),-1)
 z=blend(kind,idx)
 if kind=='drive':
  for i in levels:
   r=grouped[i]
   if r:z[r]=blend('span_'+str(i),r,0,True)
  r=[a for i in [614119176,854849167] for a in grouped[i]]
  if r:
   out=blend('gate',r,0)
   z[r]=np.where(np.isfinite(z[r]),z[r],out)
  r=[a for a in grouped[858352688]if -622.80<ts[a][5]<-600.30]
  if r:
   out=blend('west0',r,0);z[r]=np.where(np.isfinite(out),out,z[r])
 tag=np.array([r[2] for r in ts]);widths=np.array([r[4] for r in ts]);out={}
 for frac,i in ((.30,2),(.38,1),(.46,0)):
  edge=np.abs(z[:,i]-z[:,6-i])
  g=edge*100/(widths*2*frac)
  half=np.maximum(np.abs(z[:,3]-z[:,i]),np.abs(z[:,6-i]-z[:,3]))*100/(widths*frac)
  for mode,flag in [('全部',np.ones(n,bool)),('仅平面',tag=='平面')]:
   a=summary(g[flag]);b=summary(edge[flag]);c=summary(half[flag])
   out[str(frac)+mode]=dict(slope=a,edge=b,half_slope=c)
   print(kind,mode,frac,'total',np.sum(flag),'miss',a.get('missing'),'p95 peak',round(a['p95'],3),round(a['peak'],3),'over3/5',a['over3'],a['over5'],'max height',round(b['peak'],3),'half',round(c['peak'],3),flush=True)
  for j in np.flatnonzero((g>2.55)|(half>4.25)|~np.isfinite(g)):
   details.append([*ts[j],frac,edge[j],g[j],half[j],z[j,i],z[j,3],z[j,6-i]])
  if frac==.38:
   for a in np.argsort(-np.nan_to_num(g))[:6]:print(ts[a][:3],np.round(ts[a][3:7],2),round(g[a],3))
 with open(Path(folder)/('密测关注_'+kind+'.csv'),'w',encoding='utf-8-sig')as f:
  w=csv.writer(f);w.writerow('底图编号 道路 面层 沿路m 名义路宽m X Y 切向X 切向Y 离中线占全宽比例 高差m 双侧坡度% 较大半幅坡度% 右Z 中Z 左Z'.split())
  w.writerows(details)
 return out
if __name__=='__main__':
 f=sys.argv[1];out={k:evaluate(f,k) for k in ['drive','foot']}
 (Path(f)/'加密采样.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
