# SPDX-License-Identifier: GPL-3.0-only
"""Compare saved vegetation pivots to the exposed, re-opened bank and terrain.
A test of the anchors, not the outline of every leaf and branch."""
from shoreplants import *
def measure(path):
 V=Triangles(path)
 raw=np.load(path/'bed.npy').astype('d')
 F=np.load(md/'final.npz')
 bed=raw+(F['walkbed']-F['prebank'])
 src=np.load(path/'roots742.npz')
 oi=read(md/'newroots.json')
 oc=read(md/'newcloud.json')
 I=read('spatial.json')
 test=np.array([np.array(I[str(n)][1])[:3,3]+oi[str(n)]for n in src['names']])
 cloud=np.vstack([np.array(oc[n])for n in sorted(oc)])
 assert np.all(src['ids']==cloud[:,0])
 hard,wet,ex=protect()
 from plantbase import radiusList,place
 forms,indices=radiusList(src['names'],read('anchors.json'),I)
 hull=place(src['q'][indices,:2],forms);hit=sh.intersects(hard,hull)
 print('Lower girths vs transport and buildings',len(hull),int(sum(hit)))
 (path/'树干退让.json').write_text(json.dumps(dict(test=len(hull),intrusions=list(src['names'][indices[hit]])),ensure_ascii=False))
 rows=[]
 for k,p,ref in [('独立植株',src['q'],test),('实例点',src['cloud'],cloud[:,1:])]:
  b=V(p);bank=np.isfinite(b)
  from localpatch import local
  z=np.where(bank,b,local(path,bed,p))
  gap=p[:,2]-z
  over=sh.contains_xy(hard,p[:,0],p[:,1]);sub=sh.contains_xy(wet,p[:,0],p[:,1])
  d=np.abs(p-ref).max(1)
  for nm,sel in [('陆地',~bank),('岸坡',bank)]:
   rows.append([k,nm,int(sum(sel)),round(float(d[sel].max()),6),round(float(gap[sel].min()),5),round(float(gap[sel].max()),5),int(sum(gap[sel]>.002)),int(sum(over[sel])),int(sum(sub[sel]))])
   print(*rows[-1],flush=True)
  for j in np.where((d>.002)|(gap>.01))[0][:3]:print(k,'issue',j,src['names'][j]if k=='独立植株'else '',p[j],ref[j],gap[j])
 with (path/'地表与草木基点.csv').open('w',encoding='utf-8-sig')as f:
  w=csv.writer(f);w.writerow('对象 地面类型 复核基点数 重开前后最大变化m 基点相对地表最低m 基点相对地表最高m 高于地表2mm的基点数 平面落在步道车道或建筑轮廓内 落在七块湖面内'.split());w.writerows(rows)
if __name__=='__main__':measure(Path(sys.argv[1]))
