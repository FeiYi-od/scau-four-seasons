# SPDX-License-Identifier: GPL-3.0-only
"""Measure finished thresholds, seams and transverse fall on the saved geometry."""
from sealqa import *
from apron744 import surface
from barriers744 import beams
def test(folder):
 d=Path(folder);lookup={(a.key,a.j):a for a in collect(d)}
 bed=np.load(d/'bed.npy') if (d/'bed.npy').is_file()else np.load(d/'final.npz')['bed']
 design=read(M/'接台设计.json')['items']
 f=np.load(d/'apron.npz');p=f['p'].reshape(-1,8,3).astype('d')
 V=p[:,4:];H=V[:,:,:2]
 soil,area=natural(d,bed,H)
 fixed=Ground(d,H.mean(1),True,rad=4.8)
 limits=fixed.maximum(H,0.,True)
 other=limits[~np.isin(fixed.names,['verge','foot'])].max(0)
 hard=V[:,:,2].min(1)-other;bare=V[:,:,2].min(1)-soil
 support=bottom(p,bed,d)-p[:,:4,2].max(1)
 print('items slabs soil other support',len(design),len(p),min(bare),min(hard),min(support))
 rect=sh.polygons(H)
 passage=np.concatenate([beams(d,key) for key in ['stairs','steps','returnT','returnS','kerb','walled','caps','fence']])
 i,j=sh.STRtree(passage).query(rect)
 conf=sh.area(sh.intersection(rect[i],passage[j]))
 print('permanent obstacles area',max(conf,default=0.))
 assert max(conf,default=0.)<.0005
 res=[];mx=[];lo=[];hi=[];gap=[]
 for gate in design:
  a=lookup[gate['group'],gate['index']];start=gate['first']
  ix=start+gate['count']-1
  top=V[ix];init=np.array(gate['landing']);t=cKDTree(top[:,:2]).query(init[:,:2])[1];top=top[t]
  assert np.max(abs(top-init))<.0001
  y=np.linspace(0.,1.,95)[:,None]
  lip=top[2]*y+top[3]*(1.-y)
  g=surface(fixed,lip[:,:2])[[1,2]].max(0)
  delta=lip[:,2]-g
  u=(a.D if gate['turn'] else a.T)
  G=V[ix,[[0,1,2],[0,2,3]]];n=np.cross(G[:,1]-G[:,0],G[:,2]-G[:,0]);grad=-n[:,:2]/n[:,2,None]
  trans=100.*np.max(abs(grad@u));tang=100.*np.max(abs(grad@(a.T if gate['turn'] else a.D)))
  approach=V[start].mean(0)[:2]
  test=a.tip+a.D*.005
  proj=sh.distance(sh.Point(test),sh.Polygon(V[start,:,:2]))
  mx.append(trans);gap.append(proj);lo.append(delta.min());hi.append(delta.max())
  row=[a.i,a.label,a.key,a.j,gate['turn'],gate['dist_m'],gate['edge_drop_m'],gate['count']-1,area[start:ix+1].sum(),trans,tang,delta.min()*1.e3,delta.max()*1.e3,min(bare[start:ix+1]),min(support[start:ix+1])]
  res.append(row);print(a.key,a.j,np.round([trans,tang,min(delta)*1000,max(delta)*1000,proj],3))
 report=dict(entrances=len(design),slabs=len(p),extra_steps=len(p)-len(design),min_soil_m=min(bare),min_other_m=min(hard) if min(hard)<200. else None,min_support_m=min(support),max_side_pct=max(mx),seam_mm=[min(lo)*1000,max(hi)*1000],max_gap_m=max(gap),plan_m2=sum(area))
 (d/'门前短接.json').write_text(json.dumps(report,indent=1))
 with open(d/'门前短接.csv','w',encoding='utf-8-sig')as fp:
  w=csv.writer(fp);w.writerow('编号 对象 分类 序号 接向 末级至人行道m 末级与人行道高差m 另补级数 面积m2 横坡上限百分比 纵坡上限百分比 交界最小差mm 交界最大差mm 底土最小净距m 柱底最小埋深m'.split());w.writerows(res)
 assert min(bare)>.03 and min(hard)>.009 and min(support)>.11
 assert max(mx)<2.2 and min(lo)>.004 and max(hi)<.035 and max(gap)<.003
if __name__=='__main__':test(sys.argv[1])
