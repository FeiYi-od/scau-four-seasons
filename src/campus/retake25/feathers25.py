# SPDX-License-Identifier: GPL-3.0-only
"""A small additive groom. The neck's ring coordinates carry the vane roots
through all existing shape keys; the base mesh and its contact geometry stay put."""
import bpy
import numpy as np
D=bpy.data
TAG='游禽 · 绒羽与尾梢 25'
def points(block):
    a=np.empty((len(block),3),dtype='f')
    block.foreach_get('co',a.ravel());return a
def unit(p):return p/np.maximum(1e-10,np.linalg.norm(p,axis=-1,keepdims=True))
def quads(shape):
    a=np.arange(np.prod(shape)).reshape(shape)
    return np.stack((a[:,:-1,:-1],a[:,:-1,1:],a[:,1:,1:],a[:,1:,:-1]),-1).reshape(-1,4)
def mesh(bird,name,p,f,shade,fiber,rough):
    m=D.meshes.new(name)
    m.from_pydata(p.reshape(-1,3).tolist(),[],f.tolist())
    m.materials.append(bird.data.materials[0])
    m.polygons.foreach_set('use_smooth',np.ones(len(f),bool))
    def add(k,t,key,a):
        att=m.attributes.new(k,t,'POINT')
        att.data.foreach_set(key,np.ascontiguousarray(a,'f').ravel())
    col=shade[...,None]*np.array([.0148,.0154,.0193,1.])
    col[...,3]=1.
    add('色素','FLOAT_COLOR','color',col)
    add('纤维','FLOAT_VECTOR','vector',fiber)
    add('羽面粗糙度','FLOAT','value',np.broadcast_to(rough,p.shape[:-1]))
    add('沾水','FLOAT','value',np.clip((.055-p[...,2])*7.,0,.17))
    add('中性体姿','FLOAT_VECTOR','vector',p)
    m.update()
    ob=D.objects.new(name,m);ob.parent=bird
    bird.users_collection[0].objects.link(ob)
    return ob

def nape(bird,idx,rand):
    m=bird.data
    end=min(min(face.vertices) for face in m.polygons if face.material_index!=0)
    start=end-85*40
    base=points(m.vertices)[start:end].reshape(85,40,3)
    assert np.allclose(base[60].mean(axis=0),(.371,0,.491),atol=.003)
    # Swept unequal locks. Finer, shorter filaments on crown; deliberately leave
    # generous clearance to the orbital rim and the skin joining the bill.
    rows,cols=50,43
    i,j=np.indices((rows,cols))
    a=((j+.51*(i%2)+rand(-.30,.30,i.shape))*40/cols).ravel()[:,None,None]
    h=(11.5+(i+rand(-.37,.37,i.shape))*61/rows).ravel()[:,None,None]
    crown=np.clip((h-50)/11,0.,1.)
    k=len(a)
    def noise(lo,hi):return rand(lo,hi,(k,1,1))
    # Millimetre lift, feathering out to fine, unequal points.
    reach=noise(1.58,2.91)*(1-.35*crown)
    width=noise(.47,1.04)*(1-.31*crown)
    sway=noise(-.64,.64)+.25*np.sin(h*.74+2*a)
    basal=np.clip((h-11)/11,0,1)
    fade=basal*np.clip((70-h)/11,0,1)
    raised=noise(.00148,.00342)*(1.-.53*crown)*fade
    width*=.82+.1*fade
    u=np.array([-.96,.00,1.])[None,None,:]
    t=np.array([0.,.49,.804,1.])[None,:,None]
    centre=h-reach*t+noise(-.14,.14)*u*t
    theta=a+sway*t+u*width*(.035+np.sin(t*np.pi)**.55)
    r=np.floor(centre).astype(int);v=(centre-r)[...,None]
    b=np.floor(theta).astype(int);w=(theta-b)[...,None]
    lift=raised*(1.27*t-.28*t**2)-.00069*(1-t)**2-.00052*u*u*np.sin(np.pi*t)-.00056*(1.-fade)
    def deform(block):
        rings=points(block)[start:end].reshape(85,40,3)
        mid=rings.mean(axis=1)
        def arc(ri):return rings[ri,b%40]*(1-w)+rings[ri,(b+1)%40]*w
        p=arc(r)*(1-v)+arc(r+1)*v
        c=mid[r]*(1-v)+mid[r+1]*v
        return p+unit(p-c)*lift[...,None]
    p=deform(m.vertices)
    # The two eye centers and the front of the skull stay clear on every side.
    dist=np.linalg.norm(np.abs(p)-np.array([.408,.0392,.488]),axis=-1)
    keep=(dist.min(axis=(1,2))>.018)&(p[...,0].max(axis=(1,2))<.408)
    from mathutils.kdtree import KDTree
    ids={j for face in m.polygons if face.material_index>0 for j in face.vertices}
    tree=KDTree(len(ids))
    for j in ids:tree.insert(m.vertices[j].co,j)
    tree.balance()
    for j in np.flatnonzero(keep & (p[...,0].max(axis=(1,2))>.31)):
        if any(tree.find(v)[2]<.007 for v in p[j].reshape(-1,3)):keep[j]=False
    p=p[keep]
    shade=(noise(.64,1.31)*(1.-.31*crown)*(.54+.43*t+.37*t**5+.12*(u==0)))[keep]
    fiber=np.stack(np.broadcast_arrays(theta*3,centre*2,a),-1)[keep]
    rough=(noise(.47,.69)+.082*u*u-.045*t)[keep]
    ob=mesh(bird,'颈部及头顶 · 顺生短羽 %02d'%idx,p,quads(p.shape[:-1])[:,::-1],shade,fiber,rough)
    ob.shape_key_add(name='Basis',from_mix=False)
    # One direct driver per source key, robust to retiming or changes to the
    # original keyframe ranges. No Python expression or frame-change handler.
    keys=m.shape_keys
    for source in list(keys.key_blocks)[1:]:
        dest=ob.shape_key_add(name=source.name,from_mix=False)
        dest.slider_min=source.slider_min;dest.slider_max=source.slider_max
        dest.data.foreach_set('co',np.ascontiguousarray(deform(source.data)[keep],'f').ravel())
        dr=dest.driver_add('value').driver;dr.type='AVERAGE'
        var=dr.variables.new();var.type='SINGLE_PROP';var.name='pose'
        var.targets[0].id_type='KEY';var.targets[0].id=keys
        var.targets[0].data_path=source.path_from_id('value')
    return ob

def rump(bird,idx,rand):
    # Coverts end in small curls above the rectrices. Vary length, rotation,
    # edge breaks and separation of individual vanes rather than scaling a fan.
    body=points(bird.data.vertices)[:2508].reshape(57,44,3)
    i,j=np.indices((3,17));i=i.ravel()[:,None,None];j=j.ravel()[:,None,None]
    def jitter(lo,hi):return rand(lo,hi,i.shape)
    a=1.571+(j-8)*.139+.071*(i%2)+jitter(-.051,.051)
    root=12.8+3.5*i+jitter(-.89,.74)
    reach=13.6+jitter(-1.5,1.33)
    t=np.array([0,.22,.41,.59,.735,.84,.918,.971,1.])[None,:,None]
    u=np.array([-1.,-.81,-.41,0.,.41,.81,1.])[None,None,:]
    end=jitter(.074,.129)*(.62+.38*np.sin(a))
    wave=jitter(0,6.283)
    span=.026+np.sin(np.pi*t**1.13)**.56
    arc=a+u*jitter(.121,.219)*span+jitter(-.24,.24)*t*t
    ang=arc*(44/(2*np.pi))
    q=root-reach*t
    r=np.clip(np.floor(q),0,53).astype(int);v=np.clip(q-r,0,1)[...,None]
    b=np.floor(ang).astype(int);w=(ang-b)[...,None]
    def loop(l):return body[l,b%44]*(1-w)+body[l,(b+1)%44]*w
    p=loop(r)*(1-v)+loop(r+1)*v
    x,y,z=np.moveaxis(p,-1,0)
    lift=jitter(.012,.028)*t+jitter(.012,.051)*(1-.19*i)*t**3
    # Lower rows extend slightly over the otherwise exposed tail cone.
    lift=lift-(.003*(1-t)**2+.004*u*u*span)
    x+=-.048*t**2+.032*i*t**4+.0026*np.sin(u*15+t*13+wave)*t**2*span
    y+=(lift+.017*t*t)*np.cos(arc)+u*span*t**2*.012
    z+=lift*np.sin(arc)+end*.145*t**3+.00157*np.sin(9*u+wave)*t**2
    shade=jitter(.61,1.23)*(.63+.32*t+.36*t**6+.14*np.cos(9*u+wave+t*12)+.18*(u==0))
    fiber=np.stack(np.broadcast_arrays(ang*7,(t-u**2*.21)*52,a*2),-1)
    rough=jitter(.43,.64)+.034*u*u+.031*t
    return mesh(bird,'尾上覆羽 · 弯翘分缕 %02d'%idx,p,quads(p.shape[:-1])[:,::-1],shade,fiber,rough)

def apply():
    birds=sorted([o for o in D.objects if o.type=='MESH' and o.name.startswith('黑天鹅 · Cygnus atratus')],key=lambda o:o.name)
    if not birds:raise RuntimeError('Load Wushan Journey birds first')
    added=[]
    for i,bird in enumerate(birds):
        if bird.get(TAG):continue
        rng=np.random.default_rng(25408+i)
        added.extend([nape(bird,i,rng.uniform),rump(bird,i,rng.uniform)])
        bird[TAG]=True
    out=dict(birds=len(birds),objects=len(added),verts=sum(len(o.data.vertices) for o in added),quads=sum(len(o.data.polygons) for o in added))
    print('FEATHERS25',out,flush=True)
    return out
