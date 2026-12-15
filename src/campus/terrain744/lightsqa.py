# SPDX-License-Identifier: GPL-3.0-only
"""Read back actual footings. Check pole centres against all static keep-outs,
including the new approaches and the 4 vertices supporting each lamp."""
from light744 import *
def test(folder):
 d=Path(folder);p,c=original(d);site=Site(d,c)
 f=site.flag(c[:,:2]);h,r,l=site.ground(p[:,:4,:2])
 closest=cKDTree(c[:,:2]).query(c[:,:2],k=2)[0][:,1]
 with open(M/'路灯分布.csv',encoding='utf-8-sig')as stream:rows=list(csv.reader(stream))[1:]
 data=np.array(rows);record=data[:,4:7].astype('d')
 err=np.linalg.norm(c-record,axis=1)
 shift=data[:,7].astype('d');move=shift>.001
 angle=orientation(site,p,c[:,:2])*(shift>.1)
 assert np.max(r)<.0671 and not np.any(angle)
 info=dict(redirected=int(np.count_nonzero(data[:,12].astype('d'))),lamps=len(c),changed=int(move.sum()),mean_move_m=float(np.mean(shift[move])),max_move_m=max(shift),original_hits=int((data[:,8]!='').sum()),original_entrance_hits=int(sum('门阶及侧扶手'in s for s in data[:,8])),foot_xy_error_m=max(err),hits=site.describe(f),flagged=int(np.count_nonzero(f)),min_dist_m=min(closest),embed_m=[min(h-c[:,2]),max(h-c[:,2])],max_spread_m=max(r))
 print(info)
 (d/'灯座复核.json').write_text(json.dumps(info,ensure_ascii=False,indent=1))
 with open(d/'灯座复核.csv','w',encoding='utf-8-sig')as fp:
  w=csv.writer(fp);w.writerow('编号 模型X 模型Y 灯底Z 坐标复原误差mm 近杆距离m 基座四点地面差m 最小入地m 最靠近地面 碰撞类别'.split())
  for j,v in enumerate(c):w.writerow([j,*np.round(v,6),round(err[j]*1000,4),round(closest[j],4),round(r[j],4),round(h[j]-v[2],5),l[j],site.names(f[j])])
 assert len(c)==1475 and not np.any(f) and min(closest)>1.61
 assert max(err)<.00016 and np.max(abs(h-c[:,2]-.135))<.0002
if __name__=='__main__':test(sys.argv[1])
