# SPDX-License-Identifier: GPL-3.0-only
"""Recover the continuous ground above the covered bores, trim the exposed
ends to the inside of the actual wall rather than rounding to the DEM grid.
Carved and uncut ground share the exact outer vertex ring. No decal or plane."""
from decks import *
from vault74 import limits
from contacts import heightbed
def cap():
 final=dict(np.load('model/final.npz'))
 # Can be re-run after contact correction without cutting the same slope twice.
 if 'uncut'in final:
  final['bed']=final.pop('uncut');final['z']=final.pop('presurf')
 upper=final['bed'].copy()
 lower=upper.copy()
 openings=[]
 for i in sorted(bores):
  l=ls[i];w=local(i)[1];ds=np.linspace(0,l.length,math.ceil(l.length/1.05)+1)
  xy,n,h=path_deck(i,ds)
  m,roof,soff=limits(i,ds)
  a,b,c,d=l.bounds
  mask=(X>a-11)&(X<c+11)&(Y>b-11)&(Y<d+11)
  idx=np.flatnonzero(mask)
  P=np.c_[X.ravel()[idx],Y.ravel()[idx]]
  dist,j=cKDTree(xy).query(P)
  # Entire diagonal of a 2 m cell stays below the driving surface at the core.
  cut=dist<w*.5+3.042
  key=idx[cut]
  lower.flat[key]=np.minimum(lower.flat[key],h[j[cut]]-.294)
  # Cut the actual sloped embankment to the inside faces of the walls and
  # close against each portal. Project the two covered carriageways separately.
  coverheight=heightbed(upper,xy)-h
  c0=np.minimum(coverheight[:-1],coverheight[1:])
  covered=(roof&(c0>soff+.325))
  edged=~covered
  ids=np.flatnonzero(edged)
  for run in np.split(ids,np.flatnonzero(np.diff(ids)>1)+1):
   a,b=run[0],run[-1]+1;sl=slice(a,b+1)
   pos=xy[sl];out=(w*.5+.074)*n[sl]
   openings.append(Polygon(np.vstack([pos+out,(pos-out)[::-1]])).buffer(0))
  print('bore',i,'covered terrain samples',int(covered.sum()),'roof panels',int(roof.sum()))
 opened=unary_union(openings)
 final['uncut']=upper
 final['presurf']=final['z'].copy()
 final['bed']=lower
 active=np.flatnonzero((upper-lower).ravel()>.0001)
 cells=np.unique(np.ravel(active[:,None]+np.array([0,-1,-nc,-nc-1])))
 assert cells.min()>0 and cells.max()+nc+1<nr*nc
 tri=np.vstack([cells[:,None]+np.array([0,nc,1]),cells[:,None]+np.array([1,nc,nc+1])])
 idx=(cells//nc)*(nc-1)+cells%nc
 idx=np.tile(idx,2)
 p=np.stack([X.ravel()[tri],Y.ravel()[tri]],-1)
 polys=sh.polygons(p)
 opened=sh.set_precision(opened,.00001)
 fragments=sh.difference(polys,opened)
 elements,k=sh.get_parts(fragments,return_index=True)
 ok=sh.area(elements)>1e-6
 elements=elements[ok];k=k[ok]
 # Only subdivide cells touched by a wall. Delaunay is constrained to the
 # clipped outlines; the source diagonal and height interpolation are identical.
 simple=sh.get_num_coordinates(elements)==4
 cuts,id2=sh.get_parts(sh.constrained_delaunay_triangles(elements[~simple]),return_index=True)
 parts=np.r_[elements[simple],cuts]
 source=np.r_[idx[k[simple]],idx[k[~simple][id2]]]
 corners=sh.get_coordinates(sh.orient_polygons(parts)).reshape(-1,4,2)[:,:3,:].astype('f')
 points,t=np.unique(corners.reshape(-1,2),axis=0,return_inverse=True)
 t=t.reshape(-1,3)
 z=heightbed(upper,points);low=heightbed(lower,points)
 p=np.c_[points,z];area=sh.area(sh.polygons(points[t]))
 keep=(area>1.e-6)&((z-low)[t].max(1)>.0003)
 assert np.all((z-low)>-.0001)
 keep_p,j=np.unique(t[keep].ravel(),return_inverse=True)
 tr=j.reshape(-1,3)
 mats=['五山 / outerground','五山 / lawn','五山 / woods','五山 / mud']
 np.savez('model/backfill.npz',p=p[keep_p].astype('f'),t=tr.astype('i'),source=source[keep],mats=np.array(mats))
 print('roof and backing',len(keep_p),len(tr),'area',round(area[keep].sum(),2))
 # Distinguish top of earth, open trench, and pavement in renderer and root placement.
 openedmask=np.zeros(X.shape,bool)
 openedmask.ravel()[active]=sh.contains_xy(opened,X.ravel()[active],Y.ravel()[active])
 final['walkbed']=np.where(openedmask,lower,upper)
 final['z']=np.where(openedmask,np.minimum(lower+.085,final['z']),final['z'])
 final['diff']=final['z']-old
 np.savez('model/final.npz',**final)
if __name__=='__main__':cap()
