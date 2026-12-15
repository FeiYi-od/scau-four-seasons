# SPDX-License-Identifier: GPL-3.0-only
from base74 import *
from trend import *
from design import Road
from scipy.interpolate import PchipInterpolator
from time import time
import scipy.ndimage as nd
import csv
root=ROOT/'model';root.mkdir(exist_ok=True)
def near(mask):return edt(~mask)*2
def taper(dis,a,b):return smooth((b-dis)/(b-a))
def blend(a,b,t):return a+(b-a)*t
def shapegrid(z):
 # Gauss-Seidel-like refinement, preserve the actual hills away from engineering works.
 return (np.roll(z,1,0)+np.roll(z,-1,0)+np.roll(z,1,1)+np.roll(z,-1,1))*.25
def tunnel():
 return LineString([*ids[871061297]['xy'],*ids[871775482]['xy'][1:],*ids[256585675]['xy'][::-1][1:]])
def tunnel_base(x,y):
 r=Road()
 return blend(float(r(436.1,186.5)),float(r(760.7,246.7)),smooth((np.asarray(x)-436.)/324))
def trench(x):
 return -4.4*smooth((x-444.)/74)*smooth((684.-x)/81)
from riverfit import profile as streamprofile
def roads_grid():
 info=[]
 for mode in ['drive','foot']:
  shapes=[]
  for q,L in surface_lines(mode,include_pass=True,background=True):
   a=L.buffer(.5*width(q),quad_segs=4)
   shapes.append(a)
  g=unary_union(shapes).intersection(zone).difference(water).difference(box(-150,-600,-116,-508).union(Point(-135,-578).buffer(29)))
  info.append(g)
  Path('drives.wkb' if mode=='drive' else 'paths.wkb').write_bytes(g.wkb)
 return info
def fit():
 q=np.load('surface.npz')
 rd=Road(); run=rd(X,Y)
 drive,foot=roads_grid()
 md=paint(drive,1);mf=paint(foot,1)
 d=near(md);f=near(mf)
 # A continuous subgrade, extending just beyond the carriageway. Make only the earth
 # shoulder bend. The remaining height difference is placed behind the shoulder.
 dm=taper(d,2.3,12.);fm=taper(f,.9,6.)
 car=(d<=2.05);ped=(f<=.5)
 g=q['trend']
 w=q['dw'];wet=q['lakes'];sz=q['sport'];ds=q['sw'];gy=q['gy'];gym=q['gym']
 # Lay local pads, not the former school-wide zero plane. Bounds come from
 # the footprints used to build the actual R60 scene including Overture/EAB fill.
 obs=[];raise_map={'205502460': 0.064,
 '614119185': 0.12,
 '819404552': 0.402,
 '1065818655': 0.346,
 '967559694': 0.214,
 '317102401': 0.154,
 '8503654': 0.076,
 '613986255': 0.312,
 '1005782930': 0.406,
 '1575982218': 0.521,
 '1575982221': 0.247,
 '1091015028': 0.247,
 '8fabe9ee-2fb2-4560-8521-d5895aa7722e': 0.447,
 '614119184': 0.12,
 '865561496': 1.72,
 '865561497': 0.87}
 special={str(i)for i in halls}|set(str(i)for i in (1492101743,1492101744,1492101745,1492101746))
 for code,name,poly,u,v,oldz in read('blocks.json'):
  geom=sh.from_geojson(poly).buffer(.7)
  if geom.is_empty:continue
  if str(code) in special:newz=float(halls[code]-ORIGIN)if code in halls else float(gymlevel(u,v)-ORIGIN)
  else:
   # A footprint may touch an earlier zero patch. Recompute its new stable seat.
   hull=np.array(geom.convex_hull.exterior.coords)
   coords=np.r_[hull[:-1],[[u,v],[u,v],[u,v]]]
   xu,yu=coords.T;hh=sample(g,xu,yu)
   nearroad=sample(d,xu,yu)
   points=rd(xu,yu)
   h0=np.median(hh);fnd=np.median(blend(hh,points,.64*taper(nearroad,1,11)))
   newz=float(h0+np.clip(fnd-h0,-1.45,1.45))
  # A footing based on the centroid alone can put ground-floor windows under
  # a street that climbs obliquely past the facade. Seat the occupied storey
  # against the upper occupied frontage. Leave the exposed downhill plinth.
  if str(code) not in special and geom.area>35:
   a0=sh.get_coordinates(sh.segmentize(geom.boundary,1.24))
   ux,vy=a0.T
   edge=sample(d,ux,vy);pathdist=sample(f,ux,vy)
   clearance=np.minimum(edge,pathdist+1.26)
   forward=(clearance<3.22)
   if forward.sum()>3:
    curb=rd(ux[forward],vy[forward])
    h92=np.quantile(curb,.92)
    # If there is a marked uphill edge, spare enough room for a low basement.
    rise=np.clip(h92-.28-newz,0.,3.15)
    newz+=rise
  if str(code)=='914297532':newz=7.01
  # Two lowest steps were behind the raised slow lane. Raise each entire
  # building as one structure, then re-evaluate both approaches.
  newz+={'8503654':.425,'205502460':.468}.get(str(code),0.)
  # Keep the east and west pavilions rigidly connected to their exterior shells.
  newz+=raise_map.get(str(code),0.)
  obs.append((geom,newz,code,name,u,v,oldz))
 pads=[(g,z,str(i),name,u,v,oldz)for g,z,i,name,u,v,oldz in obs if i not in (1492101743,1492101744,1492101745,1492101746)]
 padmap=ras([(ob[0],i+1)for i,ob in enumerate(pads)])
 dp,ip=edt(padmap==0,return_indices=True);dp*=2
 ht=np.array([0]+[a[1]for a in pads]);bh=ht[padmap[tuple(ip)]]
 htmap=bh
 target=g.copy()
 # Preserve the useful distinct terraces but remove floor-height seams at edges.
 target=blend(target,bh,taper(dp,0,12))
 target=blend(target,sz,taper(ds,.2,10.))
 target=blend(target,gym,taper(gy,0,12.))
 target=blend(target,q['hard'],taper(q['df'],.1,9.6))
 # A single approach platform is held under the full footprint of the entrance court.
 cm=paint(box(-557,-290,-425,-164))
 cs=near(cm)
 from fore import fore
 courtyard=np.full_like(g,4.6)
 ca=cs<18
 courtyard[ca]=fore(X[ca],Y[ca])
 target=blend(target,courtyard,taper(cs,.5,12.))
 wc=taper(w,.2,12.)
 target=blend(target,wet,wc)
 wroad=np.maximum(dm,fm)
 # The through street does not acquire the neighbouring terrace or lake elevation.
 target=blend(target,run,wroad)
 core=np.zeros_like(g)
 def fix(b,mask):
  nonlocal core,target
  target[mask]=b[mask]if np.ndim(b)else b
  core[mask]=1.
 fix(bh,(dp==0)&(gy>0))
 fix(gym,gy==0)
 fix(q['hard'],(q['df']==0))
 fix(courtyard,cm)
 fix(sz,ds==0)
 fix(wet,w==0)
 fix(run,car|ped)
 # Lift the base up to the inside edge of the authored Chashan ring.
 # Fit all faces to the very same roadway and let the island return to its own grade.
 ring=Point(-135.16,-577.89).buffer(30.45).difference(Point(-135.16,-577.89).buffer(18.1)).union(box(-149.23,-555,-119.8,-492.2))
 dr=near(paint(ring,1))
 target=blend(target,run,taper(dr,1.,6.))
 fix(run,dr<=2.05)
 # Underpass abutments, buried channel and contours at the ramps.
 tline=tunnel()
 td=near(paint(tline.buffer(5.22),1))
 trenchbase=run
 tzone=taper(td,0,7.8)
 target=blend(target,trenchbase,tzone)
 fix(trenchbase,td==0)
 streams=read(A/'geo/streams.json')
 channel=[LineString(s['xy']).buffer(s['width_m']*.52,quad_segs=3)for s in streams]
 for s,c in zip(streams,channel):
  sep=near(paint(c,1));cp=streamprofile(s,X,Y)+.44
  target=blend(target,cp,taper(sep,.1,14.)*(1-dm))
  fix(cp,(sep==0)&(d>0)&(f>0))
 # Use two scales of normalised convolution followed by fixed-boundary relaxation.
 # Keep subgrade flat for every transverse station, including tiny campus branches.
 confidence=.1+.9*core
 z=target.copy()
 for sig in [3.8,2.2,1.1]:
  soft=gaussian_filter(confidence*z,sig)/np.maximum(.01,gaussian_filter(confidence,sig))
  z=blend(soft,target,np.clip(core+0.08,0,1))
 for it in range(22):
  zz=shapegrid(z)
  zz[:2]=target[:2];zz[-2:]=target[-2:];zz[:,:2]=target[:,:2];zz[:,-2:]=target[:,-2:]
  z=blend(zz,target,0.024+.976*core)
 # The road top is independent of this mesh. Prevent protrusions along triangulated edges.
 z=np.minimum(z,run+.009+np.maximum(0,d-2.05)*.51)
 z=np.minimum(z,run+.003+np.maximum(0,f-1.97)*.49)
 z=blend(z,wet,taper(w,.0,2.)*np.where((d<1.9)|(f<.5),0.,1.))
 z=blend(z,trenchbase,taper(td,0.,2.))
 z[td==0]=run[td==0]
 from fitcourt import grade
 z=grade(X,Y,z,d,f,w,dp)
 from landing import cut
 z=cut(z,obs,d,f,w)
 # Preserve water shelves, river bottoms and custom ground relief relative to new bank.
 bed_old=initial('五山地貌 · DSM 滤波与场坪修正')['p'][:,2].reshape(old.shape)+.064
 depth=np.minimum(edt(paint(water.buffer(1.5).buffer(-1.5).simplify(.19)))*2*.33,2.05)
 bed=z-.064-depth-1.96*paint(unary_union(channel))
 # Protect an uninterrupted water plane. Submerge all interior vertices even under a bank ramp.
 wetcells=paint(water,0)
 bed[wetcells]=np.minimum(bed[wetcells],wet[wetcells]-.66)
 # Additional narrow river cuts under crossing paths.
 for s,c in zip(streams,channel):
  mask=paint(c.buffer(.47),1);bed[mask]=np.minimum(bed[mask],streamprofile(s,X[mask],Y[mask])-.54)
 # Maintain a lower cut for the tunnel. No terrain across the cycleway.
 bed[td==0]=np.minimum(bed[td==0],run[td==0]-.066)
 # Save per-domain targets, heights relative to local datum, in editable tables.
 from terrace743 import bed_under
 bed_under(X,Y,bed)
 np.savez(root/'grade.npz',z=z.astype('f'),bed=bed.astype('f'),diff=(z-old).astype('f'),previous=old.astype('f'),oldBed=(bed_old-.064).astype('f'),drive=d.astype('f'),foot=f.astype('f'),lake=w.astype('f'),wet=wet.astype('f'),sport=ds.astype('f'),pitch=sz.astype('f'),bp=dp.astype('f'),blocks=bh.astype('f'),road=run.astype('f'),tag=padmap)
 pathentries={str(i):[name,u,v,oldz,newz] for g,newz,i,name,u,v,oldz in obs}
 (root/'pad.json').write_text(json.dumps(pathentries,ensure_ascii=False,indent=1))
 with open(root/'pads.csv','w',encoding='utf-8-sig')as fp:
  W=csv.writer(fp);W.writerow(['底图编号','名称','X米','Y米','旧地坪','拟合地坪'])
  for k,v in pathentries.items(): W.writerow([k,*v])
 print('ground',percent(z[paint(domain)]),'max grade',percent(np.hypot(*np.gradient(z,2))[paint(domain)]))
 print('bridge', [(int(i),np.round(rd(*np.array(ids[i]['xy'])[[0,-1]].T),1).tolist())for i in sorted(bridges|{188244779,853584765})])
 print('school',len(obs),np.round(np.mean(z[paint(domain)]==0),4))
if __name__=='__main__':fit()
