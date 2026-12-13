# SPDX-License-Identifier: GPL-3.0-only
"""Compress the lower folded wing; redistribute the upper curl by vane.
Apply after swan27. Neutral body coordinates only, no changes to the contact surface."""
import bpy,numpy as np,json
from swan27 import skin
D=bpy.data
TAG='27B · 肩羽疏理'
def points(me):
 p=np.empty((len(me.vertices),3),dtype='f')
 me.vertices.foreach_get('co',p.ravel())
 return p
def wing27(bird,i):
 ob=next(c for c in bird.children if c.name.startswith('两湖 · 覆羽与卷曲飞羽'))
 src=ob.data
 assert src.name.startswith('27 · 肩羽与卷曲飞羽')
 body=points(bird.data)[:2508].reshape(57,44,3)
 p=points(src).reshape(602,15,13,3)
 x,y,z=np.moveaxis(p,-1,0)
 ids=np.arange(602)[:,None,None]
 side=np.where(ids<301,-1.,1.)
 j=ids%301
 broad=(j>=143)&(j<161)
 down=j>=161
 # Local coordinates of the old wing in the elliptical torso frame.
 axis=body[:,0,0]
 cz=np.interp(x,axis,body[:,0,2]);w=np.interp(x,axis,body[:,0,1])
 d=np.interp(x,axis,body[:,11,2]-body[:,0,2])
 angle=np.arctan2((z-cz)/d,side*y/w)
 seat=skin(body,x,angle)
 oldgap=np.hypot(side*y,z-cz)-np.hypot(seat[...,1],seat[...,2]-cz)
 t=np.array([0,.135,.25,.395,.51,.61,.71,.797,.855,.90,.938,.966,.985,.996,1.])[None,:,None]
 u=np.array([-1,-.947,-.82,-.58,-.25,-.048,0,.048,.25,.58,.82,.947,1.])[None,None,:]
 rand=np.random.default_rng(70824+31*i)
 def r(a,b):return rand.uniform(a,b,size=(602,1,1))
 # Narrow the broad flat shelves and stagger their ends. The folded
 # distal barbs lie diagonally and converge together over the rump.
 centre=angle[:,:,6:7]
 phase=r(0,6.283)
 wave=.021*np.sin(7.2*t+phase)
 ang=centre+(angle-centre)*np.where(broad,r(.50,.77),r(.78,.99))
 ang=ang+t*(r(-.047,.045)+wave)+broad*(.109-.172*t+r(-.12,.132))*t
 scale=np.where(down,.0028,np.where(broad,.036,.012))
 x=x+t*(r(-1,1)*scale+.00135*np.sin(10*t+phase))
 x=x+.006*broad*t*(.46+np.sin(phase))+.00038*t*t*np.sin(np.pi*t)*np.sin(12*u+phase)
 x=np.where(x<axis[0]+.025,axis[0]+.025*np.exp((x-axis[0]-.025)/.025),x)
 x=np.where(x>axis[-1]-.025,axis[-1]-.025*np.exp((axis[-1]-.025-x)/.025),x)
 q=skin(body,x,ang)
 # Only upper rear flight feathers turn up. The previous second and
 # third rows stood off the flank almost as far as their tips were wide.
 upper=np.clip((centre[:,-1:,:]-.41)/.73,0,1)
 group=(j-143)%3
 first=group==0
 keep=(.17+.57*upper)*np.where(first,1.,np.where(group==1,.69,.37))
 keep*=r(.76,1.02)
 gain=np.where(broad,keep,np.where(down,.51,r(.176,.358)))
 gap=np.where(oldgap>0,oldgap*gain,oldgap)
 gap=gap-.00035*(1-t)**2+.00037*np.sin(np.pi*t)*np.sin(13*u+phase+t*8.7)
 # A few soft, swept flutes with one rolling edge instead of a row of knobs.
 turn=np.exp(-((t-r(.75,.92))/.19)**2)
 flare=upper*broad*first*turn*.011*np.cos(phase)*u*(1.-t**8)
 gap+=flare
 Y=side*(q[...,1]+gap*np.cos(ang))
 Z=q[...,2]+gap*np.sin(ang)
 P=np.stack((x,Y,Z),-1)
 assert np.isfinite(P).all()
 m=src.copy();m.name='27B · 顺肩细羽与后翼 %02d'%i
 m.vertices.foreach_set('co',np.ascontiguousarray(P,'f').ravel())
 def attr(k,field,val):
  m.attributes[k].data.foreach_set(field,np.ascontiguousarray(val,'f').ravel())
 attr('中性体姿','vector',P)
 attr('沾水','value',np.clip((.068-Z)*7.,0,.28))
 # Intermittent pale keratin rims. Break the continuous light edge of
 # every previous rounded plate, without an emissive material.
 col=np.empty((*x.shape,4),'f');src.attributes['色素'].data.foreach_get('color',col.ravel())
 tone=(.74+.35*t+.076*np.sin(17*u+phase+14*t))*(1.+.16*np.sin(61*x+phase))
 mix=.30+.23*broad
 col[...,:3]=mix[...,None]*col[...,:3]+(1.-mix[...,None])*tone[...,None]*[.0162,.0166,.0202]
 attr('色素','color',col)
 attr('羽面粗糙度','value',r(.47,.64)+.053*down-.036*broad+.063*t+.022*u*u)
 fib=np.stack(np.broadcast_arrays(6*u,(t-.13*abs(u))*(32+32*broad),phase),-1)
 attr('纤维','vector',fib)
 mat=src.materials[0].copy();mat.name='翼羽27B · 低反差 %02d'%i
 bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 bs.inputs['Specular IOR Level'].default_value=.176+.013*(i%2)
 bs.inputs['Sheen Weight'].default_value=.124
 m.materials[0]=mat
 m.update()
 src.use_fake_user=True;ob['首轮羽层网格']=src.name
 ob.data=m
 return dict(最高点_m=float(Z.max()),原最高点_m=float(z.max()),前层径向间隙95_mm=round(1000*float(np.quantile(oldgap,.95)),3),修订径向间隙95_mm=round(1000*float(np.quantile(gap,.95)),3))
def apply():
 birds=sorted((o for o in D.objects if o.type=='MESH' and o.name.startswith('黑天鹅 · Cygnus atratus')),key=lambda o:o.name)
 assert len(birds)==4
 for i,b in enumerate(birds):
  if TAG not in b:b[TAG]=json.dumps(wing27(b,i),ensure_ascii=False)
 return {o.name:json.loads(o[TAG]) for o in birds}
