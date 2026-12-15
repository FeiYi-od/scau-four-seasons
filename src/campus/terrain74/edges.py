# SPDX-License-Identifier: GPL-3.0-only
from contacts import *
from riverfit import channels
wetcorr=channels(.9);sh.prepare(wetcorr)
folder=root
a=np.load(root/'final.npz')
bed=a['bed']
for key in ('edrive','everge','efoot'):
 f=np.load(root/(key+'.npz'))
 p,t=f['p'].copy().reshape(-1,4,3),f['t']
 low=p[:,:2]
 z=heightbed(bed,low.reshape(-1,3)).reshape(-1,2)
 # Thin coping remains at grade. Only the foundation extends to competent ground.
 low[:,:,2]=np.minimum(p[:,[3,2],2]-.345,z-.19)
 over=sh.contains_xy(wetcorr,*low[:,:,:2].mean(1).T)
 low[over,:,2]=p[over][:,[3,2],2]-.329
 print(key,np.sum(p[:,3,2]-p[:,0,2]>.47))
 np.savez(root/(key+'.npz'),p=p.reshape(-1,3),t=t)
