# SPDX-License-Identifier: GPL-3.0-only
"""Replace the three shared Ceiba nursery crowns after canopy.revise. Keep existing instance transforms.
Trees use the same tapered cambium and flowering tip origins year round. No camera or bitmap dependencies.
"""
from studio import D,foliage,basic,colorramp,nod,wire,mix,noise
from canopy import _quads,_parts
from forest import wind
import numpy as np
UP=np.array([0.,0.,1.])
TAU=2*np.pi

def unit(x):
 return x/np.maximum(np.linalg.norm(x,axis=-1,keepdims=True),1e-8)
def axes(ax):
 q=unit(np.cross(ax,np.where(abs(ax[...,-1:])>.95,np.array([1.,0.,0.]),UP)))
 return q,np.cross(ax,q)
def palette():
 def tint(name,base,trans,detail):
  m=foliage('异木棉 · '+name,base,trans);t=m.node_tree
  p=next(k for k in t.nodes if k.type=='BSDF_PRINCIPLED')
  col=nod(t,'VertexColor',-1470,-210);col.layer_name='花叶色'
  coord=nod(t,'TexCoord',-1730,-530)
  n=noise(t,coord,'Object',detail,-1430,-510,detail=2)
  a=colorramp(t,[(.2,(.61,.60,.58)),(.7,(1.20,1.14,1.17))],-1100,-630);wire(t,n,0,a,0)
  shade=mix(t,col,0,a,0,x=-760,y=-220)
  for b in t.nodes:
   if b.type in ('BSDF_PRINCIPLED','BSDF_TRANSLUCENT'):wire(t,shade,0,b,0)
  p.inputs['Roughness'].default_value=.588 if trans>.3 else .45
  p.inputs['Specular IOR Level'].default_value=.195
  return m
 return [tint('五瓣 · 色脉','e96596',.39,133),
         foliage('异木棉 · 合生雄蕊','ffe5a8',.31),
         foliage('异木棉 · 花药','ebb24d',.20),
         foliage('异木棉 · 蒴萼','8e8b3d',.13),
         tint('掌状小叶 · 向光侧','58712c',.26,51),
         tint('掌状小叶 · 阴面','47642d',.24,66),
         foliage('异木棉 · 芽苞','cc7992',.33),
         foliage('异木棉 · 残瓣','995131',.14),
         basic('异木棉 · 节梗','79763a',.67)]
class Parts:
 def __init__(self):
  self.v=[];self.f=[];self.m=[];self.c=[];self.n=0
 def grid(self,P,mi,loop=False,color=None):
  P=np.ascontiguousarray(P,dtype='f')
  n,h,w,_=P.shape
  ids=self.n+np.arange(n*h*w,dtype='i').reshape(n,h,w)
  a=ids[:,:-1]
  b=np.roll(a,-1,axis=-1)
  if not loop:a,b=a[:,:,:-1],b[:,:,:-1]
  self.f.append(np.stack((a,b,b+w,a+w),axis=-1).reshape(-1,4))
  self.m.append(np.broadcast_to(mi,a.shape).ravel().astype('i'))
  self.n+=P.size//3;self.v.append(P.reshape(-1,3))
  if color is None:self.c.append(np.full((P.size//3,3),.5,dtype='f'))
  else:self.c.append((np.broadcast_to(color,P.shape).reshape(-1,3)/255.).astype('f'))
 def tubes(self,path,radii,mi,sides=4):
  direction=unit(path[:,-1]-path[:,0]);u,v=axes(direction)
  a=np.arange(sides)*TAU/sides
  radial=u[:,None]*np.cos(a[:,None])+v[:,None]*np.sin(a[:,None])
  return self.grid(path[:,:,None,:]+np.asarray(radii)[...,None,None]*radial[:,None,:,:],mi,True)
 def finish(self,name,mats,colors=False):
  p=np.vstack(self.v);f=np.vstack(self.f);mi=np.concatenate(self.m)
  assert np.isfinite(p).all() and f.max()<len(p) and len(mi)==len(f)
  m=_quads(name,p,f,mi,mats)
  if colors:
   c=m.color_attributes.new(name='花叶色',type='BYTE_COLOR',domain='POINT')
   q=np.ones((len(p),4),dtype='f');q[:,:3]=np.clip(np.vstack(self.c),0,1)
   c.data.foreach_set('color_srgb',q.ravel())
  return m

def woody(obj,j):
 p,f,im,materials=_parts(obj.data)
 # Read tube topology emitted by botanical.broadleaf. Each tube has its own contiguous rings.
 by_width={}
 k=0
 while k<len(f):
  sides=int(f[k,3]-f[k,0])
  rings=6 if k==0 else (5 if sides==9 else 4)
  assert sides in (3,4,6,8,9,10,18),sides
  start=int(f[k,0]);by_width.setdefault(sides,[]).append(p[start:start+sides*rings].reshape(rings,sides,3))
  k+=sides*(rings-1)
 assert k==len(f)
 b=Parts();rng=np.random.default_rng(907+j*37);alltips=[]
 for width,patches in by_width.items():
  patch=np.stack(patches);ctr=patch.mean(axis=2);n=len(patch)
  if width in (18,9):
   b.grid(patch,0,True);continue
  # Interpolate the same four knots where secondary limbs emerge, increasing curvature only between joints.
  c=np.concatenate([ctr[:,0:1]*2-ctr[:,1:2],ctr,ctr[:,-1:]*2-ctr[:,-2:-1]],axis=1)
  u,v=axes(unit(ctr[:,-1]-ctr[:,0]));q=[];S=3 if width>3 else 2
  for k in range(3):
   a,x,y,d=c[:,k:k+4].transpose(1,0,2)
   t=np.arange(S)[None,:,None]/S
   middle=.5*(2*x[:,None]+(y-a)[:,None]*t+(2*a-5*x+4*y-d)[:,None]*t*t+(d-a+3*x-3*y)[:,None]*t**3)
   off=(u*rng.normal(0,.041,(n,1))+v*rng.normal(-.022,.033,(n,1)))*np.linalg.norm(y-x,axis=-1,keepdims=True)
   middle+=off[:,None]*np.sin(t*np.pi)
   start=patch[:,k]-x[:,None,:];end=patch[:,k+1]-y[:,None,:]
   radius=start[:,None]*(1-t[...,None])+end[:,None]*t[...,None]
   q.append(middle[:,:,None,:]+radius)
  q=np.concatenate(q+[patch[:,-1:]],axis=1)
  b.grid(q,0,True)
  if width==3:
   tip=ctr[:,-1];ax=unit(ctr[:,-1]-ctr[:,-2])
   L=rng.uniform(.051,.196,(n,1))
   w=unit(ax+UP*rng.uniform(.08,.69,(n,1))+u*rng.normal(0,.43,(n,1)))
   shoot=tip+w*L
   knee=tip+(w*.34+ax*.20+.088*u)*L
   b.tubes(np.stack((tip,knee,shoot),axis=1),[.0049,.0033,.0021],0,4)
   alltips=[shoot,w,tip,knee]
 return b.finish('bloom.b2 · 斜生梢 '+str(j),materials),alltips

def leaflets(B,orig,ax,rng):
 n=len(orig)
 a=rng.uniform(0,TAU,n)
 direction=unit(np.stack((np.cos(a),np.sin(a),rng.uniform(-.44,.39,n)),axis=1)+.32*ax)
 end=orig+direction*rng.uniform(.063,.142,(n,1))
 B.tubes(np.stack((orig,orig*.46+end*.54+UP*.008,end),axis=1),[.00196,.00148,.00113],8,3)
 side=unit(np.cross(UP,direction))
 for angle in (-1.36,-.71,0,.71,1.36):
  a=angle+rng.uniform(-.16,.16,(n,1))
  d=unit(direction*np.cos(a)+side*np.sin(a)+UP*rng.uniform(-.28,.18,(n,1)))
  s=unit(np.cross(UP,d));norm=unit(np.cross(d,s))
  q=np.array([.0,.16,.37,.53,.71,.87,1.])[None,:,None]
  w=np.array([-1.,0.,1.])[None,None,:]
  length=rng.uniform(.065,.126,(n,1,1))*(1-.157*abs(angle))
  width=rng.uniform(.117,.215,(n,1,1))*np.maximum(np.sin(np.pi*q),0)**.84*(1-.12*q)
  Y=width*w+(.055*np.sin(q*np.pi))*rng.normal(0,.58,(n,1,1))
  X=q-.012*w*w
  Z=q*(1-q)*rng.uniform(.105,.401,(n,1,1))-q*q*rng.uniform(.017,.355,(n,1,1))
  Z=Z-.041*w*w*np.sin(np.pi*q)+.068*q*w*np.sin(q*4+rng.uniform(0,TAU,(n,1,1)))*np.sin(np.pi*q)
  xyz=end[:,None,None]+length[...,None]*(d[:,None,None]*X[...,None]+s[:,None,None]*Y[...,None]+norm[:,None,None]*Z[...,None])
  color=(np.array([78.,111.,43.])+rng.normal(0,1,(n,1,1,1))*np.array([19.,16.,8.]))*(1+.13*(1-abs(w))+.07*q)[...,None]
  B.grid(xyz,rng.integers(4,6,(n,1,1)),color=color)
def flowering(B,tips,j,rng):
 p,w,root,knee=tips
 x,y,z=p.T;n=len(p)
 shade=(.22*np.sin(.8*x-.66*y+j)+.13*np.sin(1.68*z+.79*y-.74*j)+.136*np.cos(2.1*x+y+.61*z+j)+.054*(z-4))
 vigor=np.clip((.80,.72,.91)[j]+shade-shade.mean(),.06,1)
 off=rng.random(n)>vigor
 count=np.maximum(1,np.minimum(9,np.rint(2.17+5.15*vigor+rng.normal(0,1.58,n)).astype('i')))
 count[off]=0
 idx=np.repeat(np.arange(n),count)
 order=np.arange(len(idx))-np.repeat(np.cumsum(count)-count,count)
 # Sparse clusters at the tips and along the last short shoot. Each pedicel is rooted on one of its two segments.
 ax=w[idx]
 phase=rng.uniform(0,TAU,n)[idx]+2.39996*order+rng.normal(0,.29,len(idx))
 u,v=axes(ax)
 flank=u*np.cos(phase[:,None])+v*np.sin(phase[:,None])
 ratio=order/count[idx]
 nodal=np.maximum(0,1-1.02*ratio)
 anchor=np.where(nodal[:,None]>.5,knee[idx]+(p[idx]-knee[idx])*(nodal[:,None]*2-1),
                  root[idx]+(knee[idx]-root[idx])*(2*nodal[:,None]))
 relative=unit(ax*(1.36-ratio[:,None]*1.53)+flank*(.68+.66*ratio[:,None])+UP*rng.normal(.11,.33,(len(idx),1)))
 dist=rng.uniform(.046,.119,(len(idx),1))
 base=anchor+dist*relative
 growth=unit(relative+.42*UP+ax*rng.normal(.03,.4,(len(idx),1)))
 bends=anchor+(base-anchor)*.48+dist*(.134*ax-.146*UP)
 B.tubes(np.stack((anchor,bends,base,base+growth*.009),axis=1),[.0027,.00189,.0021,.0059],8,4)
 short=rng.random(len(idx))<(.075+.13*(1-vigor[idx]))
 radius=rng.uniform(.053,.076,(len(idx),1))*rng.uniform(.93,1.07,(n,1))[idx]
 flower=base+.136*radius*growth
 # Ridged calyces, varying proportions, red-backed, tapered buds.
 t=np.array([-.011,-.006,.001,.005])
 B.tubes(flower[:,None]+t[None,:,None]*growth[:,None],np.array([.0024,.0097,.0101,.0116]),3,5)
 f=flower[short];g=growth[short]
 length=radius[short]*rng.uniform(.4,.89,(len(f),1))
 T=np.array([0,.24,.53,.71,.90,1.])
 B.tubes(f[:,None]+T[None,:,None]*length[:,None]*g[:,None],length*np.array([.139,.27,.231,.171,.114,.011]),6,6)
 mask=~short
 flower,growth,radius=flower[mask],growth[mask],radius[mask]
 n2=len(flower)
 dry=(rng.random(n2)<.027)
 grain=rng.normal(0,1,n)[idx[mask]]*.68+rng.normal(0,.55,n2)
 q=np.array([.0,.115,.241,.38,.53,.68,.811,.925,.979,1.])[None,:,None]
 wv=np.array([-1.,-.33,.33,1.])[None,None,:]
 ea,eb=axes(growth)
 astart=rng.uniform(0,TAU,n2)
 xi=rng.normal(0,.16,n2)
 age=rng.uniform(.30,1.,n2)
 for i in range(5):
  theta=(astart+(TAU*i)/5+rng.normal(0,.074,n2))[:,None]
  d=ea*np.cos(theta)+eb*np.sin(theta)
  s=eb*np.cos(theta)-ea*np.sin(theta)
  r=radius[:,:,None]*rng.uniform(.91,1.09,(n2,1,1))
  t=rng.uniform(0,TAU,(n2,1,1))
  blade=.191*rng.uniform(.81,1.22,(n2,1,1))*(.21+.47*q+np.maximum(np.sin(q*np.pi),0)**.66*.76)
  edge=(np.minimum(1.,np.maximum(0.,1-((q-.85)/.15)**2))**.46)
  edge=np.where(q<.85,1.,edge)
  width=blade*(.075+.925*edge)*wv*(1+.117*np.sin(t+13*q+1.46*wv))
  opened=(age+xi*.39)[:,None,None]
  wave=.035*np.sin(q*12.57+wv*1.76+t)+.022*np.sin(30*q+wv*1.03+t*.63)
  X=q*(.58+.33*opened)-.03*q*q*wv**2
  Y=width+.08*q*q*np.cos(t)+.035*np.sin(q*7+t)*q
  Z=q*(.87+.13*np.cos(t))-.48*q*q-(.15+.47*opened)*q**3+.067*wv*wv*q+wave*q+.056*q*wv*np.cos(t)
  Z+=q*(1-opened)*.405
  xyz=flower[:,None,None]+r[...,None]*(X[...,None]*d[:,None,None]+Y[...,None]*s[:,None,None]+Z[...,None]*growth[:,None,None])
  xyz[dry,:,:,2]-=.044*q*q
  pink=np.clip(np.array([248.,97.,157.])+grain[:,None]*np.array([9.,35.,23.])+rng.normal(0,4,(n2,3)),[188.,41.,100.],[255.,179.,216.])
  mixq=np.clip((q-.175+.045*np.cos(4*wv+t)+.044*np.sin(t))/.421,0,1)
  mixq=mixq**2*(3-2*mixq)
  rgb=(pink[:,None,None]*mixq[...,None]+np.array([255.,238.,175.])*(1-mixq)[...,None])
  # Pigmented rays running from the throat into the petal. No alpha cutout.
  stripe=(.16*np.maximum(0,np.cos(6.3*wv+t))**3*np.exp(-((q-.29)/.11)**2))
  rgb*=1-stripe[...,None]*np.array([.42,1.9,1.3])
  rgb*=(.964+.053*np.sin(t+1.25*q+wv)+.057*np.abs(wv)**2)[...,None]
  B.grid(xyz,np.where(dry,7,0)[:,None,None],color=rgb)
 # Fused column, narrow neck, golden distal ring.
 t=np.array([.017,.182,.566,.637,.678,.692])
 arc=flower[:,None]+growth[:,None]*t[None,:,None]*radius[:,None]+ea[:,None]*(t*t)[None,:,None]*radius[:,None]*.148
 B.tubes(arc,radius*np.array([.088,.033,.026,.071,.056,.006]),np.array([1,1,1,2,2])[None,:,None],5)
 keep=rng.random(n)<np.where(off,.96,.31)
 leaflets(B,knee[keep],w[keep],rng)
 more=off & (rng.random(n)<.71)
 leaflets(B,p[more],w[more],rng)
 return n2,int(dry.sum()),int(short.sum()),int(keep.sum()+more.sum())

def apply():
 if D.meshes.get('bloom.f2 · 蜜腺 0'):return
 materials=palette()
 for j,suffix in enumerate(('',' · 侧展',' · 垂枝')):
  ob={k:D.collections['苗圃 · bloom.'+k+'2'+suffix].objects[0] for k in 'blf'}
  m,tips=woody(ob['b'],j)
  B=Parts();rng=np.random.default_rng(29177+877*j)
  counts=flowering(B,tips,j,rng)
  f=B.finish('bloom.f2 · 蜜腺 '+str(j),materials,True)
  del B
  f['原始花朵数']=int(ob['f'].data['原始花朵数'])
  for k,n in zip(('保留花朵数','残花数','花蕾数','掌状复叶数'),counts):f[k]=n
  # Off-season spur growth. Real petioles attach to the same woody knots across the four linked scenes.
  B=Parts()
  p,w,root,knee=tips
  for twig in (p,knee,root):leaflets(B,twig,w,rng)
  l=B.finish('bloom.l2 · 掌状复叶 '+str(j),materials,True);del B
  for k,mesh in [('b',m),('f',f),('l',l)]:
   old=ob[k].data
   ob[k].data=mesh
   wind(ob[k],4+j*7,.021)
   if not old.users:D.meshes.remove(old)
  print('CEIBA13',j,counts,'faces',len(f.polygons),len(m.polygons),len(l.polygons),flush=True)
