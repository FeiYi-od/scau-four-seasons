# SPDX-License-Identifier: GPL-3.0-only
"""Audit the poses read back from the packed .blend, including the evaluated
world transforms of linked vehicles and the GN emitter attributes."""
from cycleseat import *
def audit(folder):
 f=Path(folder)
 v=read(f/'cycles.json')
 assert len(v)==N==1748
 assert all(u[:3]==r[:3]and np.allclose(u[5],r[5],atol=1.e-6) for u,r in zip(v,rows))
 p=np.array([r[3]for r in v]);a=np.array([r[4]for r in v])
 pose=np.load(M/'cycle743.npz');key=pose['tags']
 pos_err=np.max(np.abs(p-pose['pos']),1)
 rot_err=np.max(np.abs(dirwrap(a-pose['rot'])),1)
 print('reopen',pos_err.max(),rot_err.max(),flush=True)
 if max(pos_err.max(),rot_err.max())>.0002:
  for j in np.flatnonzero((pos_err>.0002)|(rot_err>.0002))[:8]:print(j,names[j],pos_err[j],rot_err[j])
 F=Floor(f);obs=Barriers(f)
 v0=footprint(ids,xy0,ang0);b0=footprint(ids,xy0,ang0,True)
 hits0=obs.flag(v0,b0)
 h0,_=exact(F,ids,xy0,ang0)
 v1=footprint(ids,p,a);b1=footprint(ids,p,a,True)
 hits1=obs.flag(v1,b1,True)
 pair=pairhits(v1);pr0=pairhits(v0)
 dh,pt=exact(F,ids,p,a)
 dist=np.linalg.norm(p[:,:2]-xy0[:,:2],axis=1)
 fields=list(obs.ordered)+['路牙']
 marks=lambda q:'/'.join(n for k,n in enumerate(fields)if q&(1<<k))
 props=dict(total=N,by_kind=dict(Counter(labels.tolist())),max_origin_delta_m=float(pos_err.max()),max_angle_delta_rad=float(rot_err.max()),
  initial_flagged=int(np.count_nonzero(hits0)),initial_conflicts={k:int(np.count_nonzero(hits0&(1<<j)))for j,k in enumerate(fields)},final_flagged=int(np.count_nonzero(hits1)),
  old_pairs=len(pr0[0]),new_pairs=len(pair[0]),moved=int(sum(dist>.001)),max_shift_m=float(dist.max()),p95_shift_m=float(np.percentile(dist,95)),
  old_contacts_over4cm=int(np.sum(np.max(abs(h0[:,:2]),axis=1)>.04)),max_contact_error_mm=np.round(np.max(np.abs(dh),axis=0)*1000,4).tolist(),p95_abs_mm=np.round(np.percentile(abs(dh),95,0)*1000,4).tolist())
 with (f/'车辆接地复核.csv').open('w',encoding='utf-8-sig') as file:
  w=csv.writer(file)
  w.writerow('序号 组别 对象 实例索引 校正方式 原X 原Y 原Z 新X 新Y 新Z 位移m 绕横轴角度 绕纵轴角度 朝向角度 原有平面冲突 仍有平面冲突 原后轮差mm 原前轮差mm 原脚撑差mm 后轮差mm 前轮差mm 脚撑差mm'.split())
  for j in ids:
   w.writerow([j+1,labels[j],names[j],v[j][1],key[j],*xy0[j].round(4),*p[j].round(4),round(dist[j],4),*np.degrees(a[j,[1,0,2]]).round(4),marks(hits0[j]),marks(hits1[j]),*(h0[j]*1000).round(4),*(dh[j]*1000).round(4)])
 print('summary',props,flush=True)
 (f/'车辆接地.json').write_text(json.dumps(props,ensure_ascii=False,indent=1))
 assert props['max_origin_delta_m']<.0002 and props['max_angle_delta_rad']<.0002
 assert props['final_flagged']==0 and not len(pair[0])
 assert np.abs(dh).max()<.0016
if __name__=='__main__':audit(sys.argv[1])
