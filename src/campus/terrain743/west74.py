# SPDX-License-Identifier: GPL-3.0-only
"""Conform the art school's authored ground patch to the physical bed."""
from details import *
import csv
def fit():
 a=read('anchors.json');moves=read(root/'moves.json')
 oldg=np.load(A/'day60/opposite/grid.npz')
 line=np.asarray(alignment['858352688'])
 xx=-line[:,0];sel=xx<642.5
 np.savez(root/'western.npz',old=oldg['g'],origin=oldg['origin'],line=line[sel])
 out={}
 for n,(op,h,k)in moves.items():
  if k!='西坡缓冲':continue
  t=a[n];u,v,z=t[10];i,j,l,x1,y1,h=t[11]
  if not i<=u<=x1 or not j<=v<=y1:u,v=(i+x1)*.5,(j+y1)*.5
  # In the old production scene the western slope used the old triangular surface,
  # not an interpolated DEM. Sample the new surface with identical indexing.
  oldH=float(map_coordinates(oldg['g'],np.array([[(v-278)/.055],[(u+622)/.055]]),order=1,mode='nearest')[0])
  Y0=float(np.interp(-u,xx[sel],line[sel,1]));X0=u;v1=v
  if abs(v-Y0)<4.29:
   v1=Y0-4.39-((v+3.4)%1)*.82 if v<Y0 else Y0+4.31+((v+4.2)%1)*.62
  ground=float(heightbed(bed,np.array([[u,v1]]))[0])
  out[n]=[0.,v1-v,ground-oldH-.017]
 print('western',len(out),'outside',sum(v[1]!=0. for v in out.values()))
 (root/'western.json').write_text(json.dumps(out,ensure_ascii=False))
if __name__=='__main__':fit()
