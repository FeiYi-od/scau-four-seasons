# SPDX-License-Identifier: GPL-3.0-only
"""Prior, surveyed-site ties and engineering layers, locally defined in metres."""
from base74 import *
from scipy.ndimage import distance_transform_edt as edt
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import minimum_filter,maximum_filter
ORIGIN=30.
# Red position triangles digitised from fig.4-5. Registration from building 8503651,
# road 857432471 and the edge of 613986259. Coordinates in the 814 x 1150 review.
survey=[
 (384,202,37.42),(472,215,36.48),(570,181,34.14),(629,180,34.33),
 (418,268,37.66),(499,320,35.72),(623,354,34.92),(360,373,41.82),
 (499,431,36.53),(359,457,42.05),(570,477,36.36),(624,484,34.77),
 (283,523,45.27),(366,511,41.79),(446,536,38.36),(317,581,44.52),(541,582,35.10),(624,595,35.63)]
gps=np.array([[-596.45+(u-623)*.313,438.3-(v-139)*.313,h]for u,v,h in survey])
# Local artistic grading constraints. They do not assert the vertical datum is a survey datum.
manual=[
(-779,315,46.55,42),(-721,390,42.62,37),(-712,343,43.33,29),
(-596,335,34.84,23),(-596,228,34.06,25),
(-679,90,40.35,49),(-496,26,40.18,56),(-490,-26,39.4,40),
(-600,-371,36.,46),(-621,-410,36.,28),(-570,-448,34.,22),
(-697,-351,30.,28),(-690,-440,30.,29),(-574,-489,30.,13),(-515,-406,30.,23),
(-599,-274,30.,18),(-650,-284,30.,21),(-491,-195,34.6,66),(-490,-282,33.1,54),(-705,-185,27.10,53),
(-1170,177,39.05,49),(-1256,166,39.95,32),(-1080,177,36.8,41),
(-1400,270,29.55,81),(-1400,165,29.7,45),
(-338,-80,36.5,33),(-360,-125,34.20,32),
(-599,535,30.65,45),(-327,294,34.30,32),(-448,233,32.7,32),
(-145,-551,31.05,38),(-90,-573,30.45,45),(308,-516,40.62,37),
(311,-484,40.6,33),(555,-481,39.42,34),(428,-484,38.50,25),
(731,-534,40.15,46),(728,-610,40.15,46),(783,-427,33.45,33),
(920,-462,27.7,40),(627,-362,36.35,48),
(721,341,26.48,55),(752,257,25.25,55),(449,189,24.60,42),
(1101,155,18.82,52),(1144,430,17.34,45),
(18,-226,53.40,51),(80,-276,53.68,32)]
# Model bank level, not the submerged bed nor still water surface. Baseline still water = bank - .55
bank={205382429:25.8,205382430:24.85,4273052:24.85,205382432:32.85,205382435:32.85,205382433:25.28,205382434:28.05,205382436:26.65,613986283:30.35,854849159:33.55,0:17.1}
# Figure 4-9 gives broad levels, not centimetre-accurate benchmarks. The five
# preserved volumes on the north terrace match the five heritage buildings
# in the municipal general plan (2026, permit 2588). Keep existing buildings.
halls={360207032:36.,516062691:36.,516062693:36.,516063459:36.,516063460:36.,939233109:34.,205381523:38.10,205495146:38.10,205381524:30.55,205502434:30.82,205502461:31.04,205486720:43.24,205489317:33.58,205495147:33.45,
 205503549:40.35,205503559:36.5,205503560:37.48,205502451:27.7,317102400:34.2,360701428:46.55,
 614119155:38.5,614119172:34.6,614119184:40.18,614119185:40.18,693481413:26.65,957193796:26.48,
 8503651:42.62,362332924:38.8,693341416:40.25,614119183:41.26,205495150:36.35}
# Already-built separate interior and exterior volumes. Retain the inter-storey heights.
def specials():
 return [
 ('季节广场',Point(-1149.52,56.23).buffer(14),35.45),
 ('石坊钟亭',Point(-1015,-81).buffer(13),34.1),
 ('钟亭东',Point(-996.6,-24.9).buffer(14),36.15),
 ('老园门',box(-1196,26,-1110,78),35.45),
 ('老宿舍北台',box(-652,-428,-545,-313),36.0),
 ('旧宿舍南台',box(-643,-460,-546,-436),34.0),
 ('西南门东侧下台',box(-605,-505,-547,-477),30.0),
 ('西南门',box(-707,-492,-654,-466),30.13),
 ('茶山广场',box(-153,-603,-104,-515),31.05),
 ('行政楼',box(-557,-223,-425,-166),34.60),
 ('总馆',box(-563,-49,-430,65),40.18),
 ('春草坪',box(-699,-22,-642,-6),37.48),
 ('东实教四',box(630,-609,806,-502),38.10),
 ('三角市',box(-342,-86,-298,-37),36.50),
 ('绿榕园',box(-374,-154,-333,-104),34.20),
 ('泰山九栋',box(896,-469,946,-443),27.70),
 ('洪泽湖·亭',Point(-821,-209).buffer(12),26.65),
 ('宁荫湖·亭',Point(-556.8,325).buffer(9),32.85),('教五门外',box(703,258,760,300),26.48)]
def weightdist(mask,width):
 d=edt(~mask)*2
 q=np.clip(1.-d/width,0.,1.)
 return q*q*(3-2*q)
def ras(items):
 return rasterize(items,out_shape=old.shape,transform=from_origin(-1780,1270,2,2),all_touched=False,dtype='int32')
def influence(prior,mask,val,dist):
 w=weightdist(mask,dist);return (1-w)*prior+w*val
def smooth(t):u=np.clip(t,0,1);return u*u*(3-2*u)
def gymlevel(x,y):
 # Linked pavilions keep individual pads. Ramps in gaps and forecourt, street stays below.
 return 36.23-2.68*smooth((-x-41.)/45.)+2.09*smooth((x-214)/12.)+1.83*smooth((x-290)/61.)
def make():
 c,d=terrain()
 raw=np.minimum(d+1.35,c+.38)
 low=gaussian_filter(raw,11)
 mid=gaussian_filter(raw,21)
 # Suppress isolated canopy and roof returns. Do not reduce the regional vertical scale.
 rough=mid+3.3*np.tanh((low-mid)/3.3)-.3
 for group in [manual,[(u,v,h,12.2)for u,v,h in gps]]:
  den=np.zeros_like(X);diff=den.copy()
  for u,v,h,r in group:
   cut=np.s_[max(0,int((1269-v-4*r)/2)):min(nr,int((1269-v+4*r)/2)),max(0,int((1779+u-4*r)/2)):min(nc,int((1779+u+4*r)/2))]
   z=w=np.exp(-.5*(((X[cut]-u)/r)**2+((Y[cut]-v)/r)**2))
   den[cut]+=w;diff[cut]+=(h-sample(rough,u,v))*w
  rough+=diff/(np.maximum(den,.98) if len(group)==len(gps) else (.97**3.4+den**3.4)**(1/3.4))
 # Preserve the ridgeline of the arboretum without circular lobes around tree-covered returns.
 arb=smooth((255-np.hypot((X-76)*.98,(Y+247)*1.20))/120)
 sm=gaussian_filter(raw,14)
 rough+=arb*(.77*sm+.23*rough+.47-rough)
 # Area masks and nearest labels
 W=[(polygon(q),bank[q.get('id',0)],q.get('id',0)) for q in waters]
 wmap=ras([(a.buffer(2.65),i+1) for i,(a,h,l) in enumerate(W)])
 Wz=np.array([0]+[h for a,h,l in W])
 dw,iw=edt(wmap==0,return_indices=True)
 near_w=wmap[tuple(iw)]
 lake_z=Wz[near_w];dw*=2.
 lakesmooth=smooth((28.-dw)/28.)
 rough=rough*(1-lakesmooth)+lake_z*lakesmooth
 # sport elevations; stadium and court neighbourhoods grouped per connected pitch
 sports=[]
 for q in data['sport']:
  if q['id']==1492101786 or 'building'in q.get('tags',{}):continue
  u,v=q['center'];g=polygon(q)
  if u<-1300 and 90<v<420:h=29.55
  elif 445<u<745 and -480<v<-240:h=36.35 if u<677 else 32.65
  elif 980<u<1180 and v<271:h=18.82
  elif -395<u<-170 and 460<v<757:h=33.10
  elif v>318 and u>979:h=17.34
  else:h=float(sample(rough,u,v))
  sports.append((g,h,q['id']))
 pitches=unary_union([g.buffer(1.6) for g,h,i in sports])
 Sport=[]
 for g in sh.get_parts(pitches):
  eligible=[(a.area,h) for a,h,i in sports if g.covers(a.representative_point())]
  if eligible:Sport.append((g,max(eligible)[1],'sport'))
 flat=specials()
 M=ras([(g,i+1) for i,(g,h,k) in enumerate(Sport)])
 SZ=np.array([0]+[h for g,h,k in Sport])
 ds,is_=edt(M==0,return_indices=True); ds*=2;sp_z=SZ[M[tuple(is_)]]
 sw=smooth((26-ds)/26);rough=rough*(1-sw)+sp_z*sw
 gym_mask=paint(box(-84,-594,319,-497))
 gym=gymlevel(X,Y);dwg=edt(~gym_mask)*2.
 m=smooth((32.-dwg)/32)
 rough=rough*(1-m)+gym*m
 # Deliberately avoid flattening a rectangular area from the school gate to the expressway.
 special_z=[(g,h,k)for k,g,h in flat]
 for q in data['buildings']:
  if q['id'] in halls:special_z.append((polygon(q).buffer(1.05),halls[q['id']],str(q['id'])))
 fmask=ras([(g,i+1)for i,(g,h,k)in enumerate(special_z)])
 fz=np.array([0]+[h for g,h,k in special_z])
 df,idx=edt(fmask==0,return_indices=True);df*=2;hz=fz[fmask[tuple(idx)]]
 fw=smooth((23-df)/23)
 trend=rough*(1-fw)+hz*fw
 # Smooth edges of competing targets only for centreline fitting
 roadprior=gaussian_filter(trend,6.1)
 np.savez('surface.npz',rough=rough-ORIGIN,trend=trend-ORIGIN,road=roadprior-ORIGIN,lakes=lake_z-ORIGIN,dw=dw,near=near_w,sw=ds,sport=sp_z-ORIGIN,hard=hz-ORIGIN,df=df,gy=dwg,gym=gym-ORIGIN)
 Path('lake-levels.json').write_text(json.dumps({str(l):h-ORIGIN for g,h,l in W},indent=2))
 print('cells',len(W),len(Sport),len(special_z),'height',percent(trend[paint(domain)]))
 print('tie target',np.round(np.c_[gps,sample(trend,*gps[:,:2].T)],2))
if __name__=='__main__':make()
