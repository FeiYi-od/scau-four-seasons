# SPDX-License-Identifier: GPL-3.0-only
"""Read-back checks with explicit scopes. Same-location pairs are kept separate
from adjusted alignments. Only top-surface triangles are used for double-height spans."""
from roadcheck import *
from contacts import check,heightbed
from design import Road
from trend import gps
from collections import Counter
def series(a):
 a=np.array(a);a=a[np.isfinite(a)]
 if not len(a):return {'n':0}
 return dict(n=len(a),median=float(np.median(a)),p95=float(np.percentile(a,95)),p99=float(np.percentile(a,99)),peak=float(np.max(a)),over2=int((a>2).sum()),over3=int((a>3).sum()),over5=int((a>5).sum()),over8=int((a>8).sum()))
def file(src,k):return np.load(ROOT/src/(k+'.npz'))
def extract(loaded,idx=None,toponly=False):
 p,t=loaded['p'],loaded['t']
 if idx is not None:t=t[loaded['m']==idx]
 if toponly:
  pts=p[t]
  no=np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0])
  # Strips are wound outwards. Asphalt bottom is 57 mm below its top.
  return p,t[no[:,2]>.76*np.linalg.norm(no,axis=1)]

 return p,t
def recheck(q,d,L):
 uv,v,n=path(L,np.asarray(d),1.65)
 w=width(q)
 return np.stack([uv+n*.39*w,uv-n*.39*w,uv,uv+v*1.45,uv-v*1.45],1),v
def onroad(src,mode='drive',campus=True):
 # The same station is registered by its fraction along the source way
 # if that way's geometry changed. Same-XY comparisons exclude all moved ways.
 info,x=probes(mode,campus);idx=defaultdict(list);J=[]
 for j,row in enumerate(info):idx[row[0]].append(j)
 trial=x.copy();info1=[list(row) for row in info]
 for q,l in lines(mode,campus):
  k=q['id']
  if not idx[k] or (str(k)not in alignment and k not in fitwidth):continue
  l1=asbuilt(q,l);q1=fitted(q);r=idx[k]
  ds=np.array([info[t][2] for t in r])*(l1.length/l.length)
  trial[r],T=recheck(q1,ds,l1)
  for i,j in enumerate(r):info1[j][2:8]=[ds[i],width(q1),*trial[j,2],*T[i]]
 P=initial('校园车行道'if mode=='drive'else '人行道与连通路径')
 oldmat=evalset(P['p'],P['t'],info,x)
 p,t=extract(file(src,mode));a=evalset(p,t,info1,trial)
 types=np.full(len(info),'普通行车道' if mode=='drive'else'慢行基底',object)
 if mode=='drive':
  # In R60 the intersection island was modelled with a separate detailed object.
  # Do not infer a road where the imported line crosses the masonry island.
  for i in levels:
   if len(idx[i]):
    r=idx[i];p,t=extract(file(src,'span_'+str(i)),0,True)
    a[r]=evalset(p,t,[info1[j]for j in r],trial[r]);types[r]='分层桥面'
  r=[i for k in [614119176,854849167] for i in idx[k] if not np.isfinite(a[i,1])]
  if r:
   p,t=extract(file(src,'gate'),0)
   z=evalset(p,t,[info1[j]for j in r],trial[r])
   a[r]=z;types[r]='牌坊门精模'
  # The authored service lane is above the general wearing course on the western slope.
  if (ROOT/src/'west0.npz').exists() and 't' in file(src,'west0'):
   r=[i for i in idx[858352688] if -622.8<trial[i,2,0]<-600.30]
   p,t=extract(file(src,'west0'),0)
   if r:
    v=evalset(p,t,[info1[j] for j in r],trial[r]);ok=np.isfinite(v[:,1])
    t0=np.array(r)[ok]
    a[t0]=v[ok];types[t0]='西坡精模'
 else:
  types[[i for i,q in enumerate(info)if q[8]=='steps']]='台阶线基底'
 same=(np.max(abs(trial-x),axis=(1,2))<1.e-7)&np.isfinite(a[:,1])&np.isfinite(oldmat[:,1])&(types!='分层桥面')
 valid=np.isfinite(a[:,1])
 direct=np.array([k[8]!='steps' for k in info])
 def stat(arr,mask):
  return {name:series(arr[mask,i]) for i,name in enumerate(('height_dif','cross','long','crown'))}
 out={'total':len(info),'areas':dict(Counter(types)),'coverage':dict(Counter(types[valid])),'initial':stat(oldmat,np.ones(len(a),bool)),'new':stat(a,np.ones(len(a),bool)),'matched_old':stat(oldmat,same),'matched_new':stat(a,same),'nonstep_new':stat(a,direct),'uncovered':dict(Counter(str(info[i][0])for i in np.where(~valid)[0]))}
 if mode=='drive':
  out['ordinary']=stat(a,(types=='普通行车道')|(types=='西坡精模'))
  out['moved']=stat(a,~same&valid)
 h1=['边差m','横坡%','纵坡%','路拱%','左Z','右Z','中Z','前Z','后Z']
 h2=['沿线m','路宽m','X','Y','切向x','切向y']
 with open(ROOT/src/('路面复测_'+mode+'.csv'),'w',encoding='utf-8-sig')as fp:
  wr=csv.writer(fp);wr.writerow(['底图编号','名称','分类','新版表面','同位置配对']+[s+h for s in ['原','新']for h in h2+h1])
  for j,row in enumerate(info):
   wr.writerow([row[0],row[1],row[8],types[j],int(same[j])]+[round(float(r),6) if np.isfinite(r)else ''for r in [*row[2:8],*oldmat[j],*info1[j][2:8],*a[j]]])
 np.savez(ROOT/src/(mode+'qa.npz'),old=oldmat,new=a,xy=x,xy_new=trial,same=same)
 for key in ('matched_old','matched_new','new','nonstep_new'):
  j=out[key]
  print(mode,key,j['cross']['n'],np.round([j[q]['p95']for q in ['height_dif','cross','long']],3),np.round([j[q]['peak']for q in ['height_dif','cross','long']],3),j['cross']['over5'],flush=True)
 print('uncovered',out['uncovered'],'areas',out['areas'],'covered',out['coverage'],flush=True)
 for j in np.argsort(-np.nan_to_num(a[:,1]))[:4]:
  print('cross',info[j][0],types[j],trial[j,2].round(2),np.round(a[j,:3],2),flush=True)
 return out
def levels0(src):
 p,t=extract(file(src,'drive'))
 abc=height(p,t,gps[:,:2]);det=heightbed(np.load(ROOT/src/'bed.npy'),gps[:,:2])
 use=np.isfinite(abc)
 # Only control points actually located on Yuehan Street are roadway ties.
 x=gps[:,0];y=gps[:,1]
 use &= np.abs(x+596.)<3.5
 arr=np.where(use,abc,det)+30
 with open(ROOT/src/'粤汉路控制点.csv','w',encoding='utf-8-sig')as fp:
  wr=csv.writer(fp);wr.writerow(['X估值','Y估值','参考标注','取样面','模型对应值','模型减参考'])
  for i,(u,v,h)in enumerate(gps):
   wr.writerow([round(u,3),round(v,3),h,'车道表面'if use[i]else'地形网格（含场地改造）',round(arr[i],3),round(arr[i]-h,3)])
 print('Yuehan',np.round(arr[use],2),np.round(gps[use,2],2),flush=True)
 return {'target':gps[use,2].tolist(),'measured_in_model':arr[use].tolist()}
def main(src):
 report={}
 for name in ['drive','foot']:report[name]=onroad(src,name)
 report['station']=levels0(src)
 Z=np.load(ROOT/src/'bed.npy')
 report['contacts']={k:check(k,Z,src=src,thorough=True)for k in ['drive','verge','foot','paving']}
 (ROOT/src/'metrics.json').write_text(json.dumps(report,ensure_ascii=False,indent=1))
if __name__=='__main__':main(sys.argv[1])
