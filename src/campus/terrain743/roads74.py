# SPDX-License-Identifier: GPL-3.0-only
"""Re-tessellate the actual R60 pavement footprint. The subgrade, wearing
course, gutters and topographic slopes are four different physical layers."""
from base74 import *
from design import Road
from roadcheck import height
from time import time
from slab74 import displaced
from terraces import pave
root=ROOT/'model'
from bound74 import fit as grade_bound
rd=Road()
def triangulate(p,t,count=1):
 u,idx=np.unique(p[:,:2],axis=0,return_inverse=True)
 idx=idx.ravel().astype('i')
 t=idx[t]
 for it in range(count):
  a,b,c=t.T
  # Integer split also joins all coincident vertices in the imported triangulation
  aa=np.r_[a,b,c].astype('int64');bb=np.r_[b,c,a]
  edges,k=np.unique(np.minimum(aa,bb)*len(u)+np.maximum(aa,bb),return_inverse=True)
  uv=(u[edges//len(u)]+u[edges%len(u)])*.5
  ab,bc,ca=np.split(k.astype('i').ravel()+len(u),3)
  t=np.concatenate([np.c_[a,ab,ca],np.c_[ab,b,bc],np.c_[bc,c,ca],np.c_[ab,bc,ca]])
  u=np.concatenate([u,uv])
 # Tris touching at a single float32 point do not define a surface.
 xy=u[t]
 U,V=(xy[:,1:]-xy[:,:1]).transpose(1,0,2)
 s=U[:,0]*V[:,1]-U[:,1]*V[:,0]
 t[s<0]=t[s<0,::-1]
 return u,t[np.abs(s)>1e-8]
def crown(uv):
 from scipy.spatial import cKDTree
 E=np.load('geo_drive.npz')['e']
 q=E[:,0:1]+np.arange(0,1,.125).reshape(1,8,1)*(E[:,1:]-E[:,:1])
 D=cKDTree(q.reshape(-1,2)).query(uv,k=1,workers=6)[0].clip(0,5)
 # Cap in larger intersection areas, ogee blend through the last metre.
 return .0085*(np.minimum(D,3.25)+.5*(1-(1-np.clip(D-3.25,0.,1.))**2))
def forecourt(x,y):
 z=rd(x,y)
 return z
def write(name,key,p,t=None,**kwargs):
 a={'p':p.astype('f')}
 if t is not None:a['t']=t.astype('i')
 np.savez(root/(key+'.npz'),**a,**kwargs)
 print(key,name,len(p),len(t) if t is not None else '-',flush=True)
 return (name,key)
def road():
 fields=np.load(root/'grade.npz')
 z=fields['z']
 out={}
 for key,name,h,n in [('drive','校园车行道',.116,1),('verge','路缘石及慢行带',.067,1),('foot','人行道与连通路径',.014,2),('paving','入口铺地与校道侧缘',.003,2)]:
  q=initial(name)
  if key in ('drive','verge'):
   src=np.load('geo_'+key+'.npz')
   uv,t=src['u'],src['t']
  elif key=='paving':uv,t,terrace=pave(z)
  else:uv,t=triangulate(q['p'],q['t'],n)
  if key=='foot':
   # The old footway mesh also covered the entire elevated cycle lane.
   # Keep the junction itself, remove only the duplicated planar part.
   arch=ringways[-110].buffer(1.46)
   d=uv[t].mean(1)
   sel=~sh.contains_xy(arch,*d.T)
   keep,idx=np.unique(t[sel].ravel(),return_inverse=True)
   uv=uv[keep];t=idx.reshape(-1,3).astype('i')
  zz=rd(*uv.T)
  if key=='drive':zz+=crown(uv)
  if key=='paving':zz=terrace
  if key in ('drive','verge'):
   from toe import settle
   zz=settle(uv,zz)
  if key in ('drive','verge'):
   # Check float32 XY, the same positions that will reach the saved mesh.
   pos=uv.astype('f').astype('d')
   slope=.0815 if key=='drive'else .0945
   zz=grade_bound(pos,t,zz,slope)
   from seattie import seat
   zz=seat(pos,t,zz,slope)
  p=np.column_stack([uv,zz+h]).astype('f')
  if key=='drive':P,F=p,t
  out.update([write(name,key,p,t)])
 # Split seam walls uniformly to follow the small changing gradients.
 for key,name,h in [('edrive','车道缘面',.116),('everge','路侧立缘',.067),('efoot','铺装收口',.014)]:
  q=initial(name)['p'].reshape(-1,4,3)[:,:2,:2] if key=='efoot' else np.load('geo_'+key[1:]+'.npz')['e']
  if key=='efoot':q=q[~sh.contains_xy(ringways[-110].buffer(1.59),*q.mean(1).T)]
  mid=(q[:,0]+q[:,1])*.5
  u=np.r_[q[:,0],mid];v=np.r_[mid,q[:,1]]
  a=np.c_[u,rd(*u.T)+h];b=np.c_[v,rd(*v.T)+h]
  if key in ('edrive','everge'):
   surf=np.load(root/(key[1:]+'.npz'));surfP,surfT=surf['p'],surf['t']
   for vtx in (a,b):
    # Match seam walls to their own finished surface; interpolation of the
    # crown and local abutment smoothing must not leave a raised boundary.
    xy=vtx[:,:2];H=height(surfP,surfT,xy,n=25);mask=np.isfinite(H)
    vtx[mask,2]=H[mask]
  t=np.arange(len(a)*4,dtype='i').reshape(-1,4)
  p=np.stack([a-[0,0,.47],b-[0,0,.47],b,a],1).reshape(-1,3)
  out.update([write(name,key,p,np.vstack([t[:,[0,1,2]],t[:,[0,2,3]]]))])
 # Retain original dimensions and plan of dashed lines, shorten lines at entrances.
 name='中心虚线'
 q=initial(name)['p'].reshape(-1,4,3)[:,:,:2].astype('d')
 q+=displaced(q.mean(1))[:,None,:]
 uv=q[:,None,(0,3),:]+np.linspace(0,1,7).reshape(1,7,1,1)*(q[:,None,(1,2),:]-q[:,None,(0,3),:])
 p=uv.reshape(-1,2);zz=height(P,F,p,n=18)
 t=np.arange(len(p),dtype='i').reshape(-1,7,2)
 a=np.stack([t[:,:-1,0],t[:,1:,0],t[:,1:,1],t[:,:-1,1]],axis=-1).reshape(-1,4)
 a=a[np.isfinite(zz[a]).all(1)]
 t=np.vstack([a[:,[0,1,2]],a[:,[0,2,3]]])
 keep,idx=np.unique(t,return_inverse=True)
 p=np.c_[p[keep],zz[keep]+.005]
 out.update([write(name,'marks',p,idx.reshape(t.shape))])
 name='行道路灯'
 p=initial(name)['p'].reshape(-1,24,3)
 p[:,:,:2]+=displaced(p[:,:4,:2].mean(axis=1))[:,None,:]
 x,y=p[:,:4,:2].mean(axis=1).T
 # A side pole on a bend can land in a cross street, a doorway or a bridge.
 # Inspect both sides, then slide along the verge if necessary.
 drive,side=mainGeom()
 buildings=unary_union([sh.from_geojson(g).buffer(.58) for _,_,g,*_ in read('blocks.json')])
 banned=unary_union([drive.buffer(.37),buildings,water.buffer(.10)])
 from shapely.ops import linemerge
 buried=unary_union([LineString(q['xy']).buffer(.5*width(q)+.35) for q in roads if q['id']in levels])
 ring=unary_union([l.buffer(northnames[i][1]/2+.46)for i,l in ringways.items()])
 special=unary_union([LineString(q['xy']).buffer((6.31 if q['name']=='华南快速' else 4.88))for q in roads if q['id'] in bridges|skyways|below or q['name']=='华南快速'])
 banned=unary_union([banned,buried,ring,special])
 sh.prepare(banned);sh.prepare(side)
 fail=sh.contains_xy(banned,x,y)
 print('initial pole conflict',fail.sum(),flush=True)
 u=np.column_stack([x,y]);oldpos=u.copy()
 norm=u-p[:,8:12,:2].mean(1);norm/=np.maximum(.0001,np.linalg.norm(norm,axis=1,keepdims=True))
 for t in [0.,1.3,-1.3,2.7,-2.7,4.2,-4.2,5.7,-5.7,7.5,-7.5,9.7,-9.7]:
  for s0 in [.12,-.16,.25,.68,1.15]:
   shift=norm*s0+t*norm[:,::-1]*np.array([-1,1])
   pt=oldpos+shift
   ok=fail&(~sh.contains_xy(banned,*pt.T))
   if s0<=.25:ok&=sh.contains_xy(side,*pt.T)
   u[ok]=pt[ok];fail[ok]=False
 p[:,:,:2]+=(u-oldpos)[:,None,:]
 p[:,:,2]+=(sample(z,*u.T)-p[:,:4,2].mean(axis=1)-.14)[:,None]
 if fail.any():
  # Search the closest legal shoulder on the same block, with clearance to all buildings.
  v=np.load('geo_verge.npz')['e'][:,0]
  v=v[~sh.contains_xy(banned,*v.T)]
  ids0=np.flatnonzero(fail)
  kd=cKDTree(v)
  dist,k=kd.query(u[ids0],k=28)
  for row,i in enumerate(ids0):
   q=v[k[row]]
   space=cKDTree(u[~fail]).query(q)[0]
   j=np.argmax(space*.17-dist[row]+5.*(space>3.25))
   p[i,:,:2]+=q[j]-u[i];u[i]=q[j];fail[i]=False
   p[i,:,2]+=sample(z,*u[i])-p[i,:4,2].mean()-.14
 print('pole conflict after',sh.contains_xy(banned,*u.T).sum(),'shifted',np.sum(np.linalg.norm(u-oldpos,axis=1)>.01),flush=True)
 out.update([write(name,'lamp',p.reshape(-1,3))])
 name='校门前路 · 环岛与导流线'
 p=initial(name)['p']
 zz=p[:,2].copy()
 p[:,2]=forecourt(*p[:,:2].T)+.116+np.where(zz<.05,(zz-.046)*3.6,zz-.046)
 out.update([write(name,'gate',p)])
 (root/'roads.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
if __name__=='__main__':road()
