# SPDX-License-Identifier: GPL-3.0-only
from base74 import *
from scipy.ndimage import label,find_objects,binary_dilation
from collections import Counter
if __name__=='__main__':
 for key in ('drive','verge','foot','paving'):
  a=np.load(sys.argv[1]+'/'+key+'.npz');tri=a['p'][a['t']].astype('d')
  u=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);s=abs(u[:,2])*.5;gs=np.linalg.norm(u[:,:2],axis=1)/np.maximum(2*s,1e-9)
  bad=np.flatnonzero((gs>({'drive':.095,'verge':.12,'paving':.17,'foot':.15}[key]))&(s>.0005))
  x=tri[bad].mean(1);m=(x[:,:2]+[1800,1050]).astype('i')//2
  mesh=np.zeros((1800,1200),bool);mesh[tuple(m.T)]=1
  l,n=label(binary_dilation(mesh,iterations=5))
  c=l[tuple(m.T)]
  regions=[]
  for i in set(c.tolist()):
   ids=bad[c==i];p=tri[ids].mean(1)
   regions.append([round(s[ids].sum(),1),*np.round(p[:,:2].mean(0),1),round(100*gs[ids].max(),1),round(np.min(p[:,2]),1),round(np.max(p[:,2]),1)])
  print(key,len(regions),np.array(sorted(regions,reverse=True)[:10]).tolist())
