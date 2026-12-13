# SPDX-License-Identifier: GPL-3.0-only
"""Folded scapulars, curling tertials and rectrices for the four animated swans."""
import bpy
import numpy as np

TAG = '覆羽 · 15'

def _wing(bird, collection, seed):
    rng=np.random.default_rng(seed)
    rand=rng.uniform
    body=bird.data
    co=np.empty((len(body.vertices),3),'f')
    body.vertices.foreach_get('co',co.ravel())
    rings=co[:2508].reshape(57,44,3)
    long=rings[0,0,0]<-.41
    # Retain the guide indices and shape key topology used by the hair groom and
    # the water surface. Tuck the original angular blade tips inside the flank.
    old=np.where((np.arange(len(co))>=2508)&(co[:,0]<-.025)&(co[:,2]>.02))[0]
    for block in [body.vertices]+[k.data for k in body.shape_keys.key_blocks]:
        a=np.empty_like(co)
        block.foreach_get('co',a.ravel())
        a[old,1]*=.78
        a[old,2]=.048+(a[old,2]-.048)*.72
        block.foreach_set('co',a.ravel())
    body.update()
    pieces=[]
    for side in (-1,1):
        # Overlap progressively longer feathers from breast towards the rump.
        for row in range(10):
            angle=.0158+row*.171
            for i in range(13):
                f=i/12.
                x=.275-.554*f+rand(-.015,.015)-.02*(row%2)
                length=(.074+.073*f)*rand(.88,1.12)
                if i>=10 and row>1:continue
                pieces.append((side,x,angle+rand(-.05,.05),length,
                               rand(.112,.153),rand(.003,.008),rand(-.19,.045),0))
        for i in range(3):
            for row in range(8):
                a=.22+row*.184+rand(-.048,.048)
                x=-.345+.058*i+rand(-.019,.017)-.018*long
                lift=(.013+.027*np.sin(a))*rand(.82,1.2)*(1-.26*i)
                pieces.append((side,x,a,rand(.124,.171),rand(.139,.192),
                               lift,rand(-.16,.105),1))
    for row in range(-5,6):
        pieces.append((1,-.448-.021*long+.054*(row/5.)**2+rand(-.009,.009),
                       row*.0145,rand(.148,.185),rand(.010,.015),
                       rand(.009,.021),0.,2))
    count=len(pieces)
    side,tip,angle,length,width,lift,sweep,kind=np.array(pieces).T[:,:,None,None]
    t=np.array([.0,.14,.26,.38,.5,.61,.71,.79,.86,.92,.96,.987,1.])[None,:,None]
    u=np.array([-1.,-.76,-.38,-.07,0.,.07,.38,.76,1.])[None,None,:]
    profile=(.022+np.sin(np.pi*t)**.51)*(1+.25*t)
    curl=(kind==1)
    tail=(kind==2)
    x=tip+length*(1-t)+u*u*profile*.005
    a=angle+sweep*(1-t)+width*profile*u
    # Bilinear interpolation of body rings to seat the roots below the skin.
    ax=rings[:,0,0]
    ii=np.clip(np.searchsorted(ax,x),1,len(ax)-1)
    fx=np.clip((x-ax[ii-1])/(ax[ii]-ax[ii-1]),0,1)[...,None]
    arc=a*44/(2*np.pi)
    j=np.floor(arc).astype(int)
    fa=(arc-j)[...,None]
    def ring(k):
        return rings[k,j%44]*(1-fa)+rings[k,(j+1)%44]*fa
    p=ring(ii-1)*(1-fx)+ring(ii)*fx
    zbase=.042
    r=np.hypot(p[...,1],p[...,2]-zbase)
    v=lift*(.76*t+.24*t*t+curl*(1.10*t**4-.55*t**2))
    h=v-.006*(1-t)**2-(.0025+.002*curl)*profile*u*u
    h+=.00039*profile*(u==0)+rand(-.00043,.00043,x.shape)*u*u
    y=side*p[...,1]*(1+h/r)
    z=p[...,2]+(p[...,2]-zbase)*h/r
    y=np.where(tail,angle*(.72+.28*t)+width*u*profile,y)
    z=np.where(tail,.102+.018*t+lift*t*t-.021*(angle/.075)**2-.003*u*u*profile,z)
    verts=np.stack((x,y,z),axis=-1).reshape(-1,3)
    ids=np.arange(len(verts)).reshape(x.shape)
    quads=np.stack([ids[:,:-1,:-1],ids[:,1:,:-1],ids[:,1:,1:],ids[:,:-1,1:]],axis=-1)
    reverse=(side[:,0,0]<0)|(kind[:,0,0]==2)
    quads[reverse]=quads[reverse,:,:,::-1]
    name='两湖 · 覆羽与卷曲飞羽 · %02d'%seed
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts.tolist(),[],quads.reshape(-1,4).tolist())
    mesh.polygons.foreach_set('use_smooth',np.ones(len(mesh.polygons),bool))
    mesh.materials.append(body.materials[0])
    def attr(name,fmt,field,values):
        at=mesh.attributes.new(name,fmt,'POINT')
        at.data.foreach_set(field,np.ascontiguousarray(values,'f').ravel())
    shade=rand(.73,1.25,tip.shape)*(.71+.31*t+.24*t**8+.19*u**6+.16*(u==0))
    color=shade[...,None]*np.array([.0128,.0138,.0182,1.])
    color[...,3]=1.
    attr('色素','FLOAT_COLOR','color',color)
    attr('纤维','FLOAT_VECTOR','vector',np.stack((x*32.,(t-.19*np.abs(u))*length*490.,a*2.),-1))
    attr('沾水','FLOAT','value',np.clip((.066-z)*8.,0,.34))
    attr('羽面粗糙度','FLOAT','value',rand(.45,.68,tip.shape)+.09*u*u+.03*t)
    mesh.update()
    ob=bpy.data.objects.new(name,mesh)
    ob.parent=bird
    collection.objects.link(ob)
    bird[TAG]=count
    return count

def apply(native):
    birds=sorted((o for o in native.all_objects if o.name.startswith('黑天鹅 · Cygnus atratus')
                  and o.type=='MESH' and not o.get(TAG)),key=lambda o:o.name)
    num=0
    for i,bird in enumerate(birds):
        num+=_wing(bird,bird.users_collection[0],19+i)
    # Existing per-bird wetting front and dynamic diverging wave pair.
    for lake in bpy.data.objects:
        if not lake.name.startswith('湖上风 · '):continue
        for mod in lake.modifiers:
            if not mod.name.startswith('黑天鹅 | 浸水'):continue
            group=mod.node_group
            if group.get(TAG):continue
            for node in group.nodes:
                if node.type!='MATH' or node.operation not in ('MULTIPLY','ADD'):continue
                for socket in node.inputs[:2]:
                    if socket.is_linked:continue
                    value=round(socket.default_value,6)
                    if node.operation=='MULTIPLY' and value in (.0069,.0012):
                        socket.default_value*=1.22
                    if node.operation=='ADD' and value in (.0036,.0013):
                        socket.default_value*=1.28
                    if node.operation=='MULTIPLY' and value==.0065 and node.inputs[0].is_linked:
                        if node.inputs[0].links[0].from_node.operation=='MULTIPLY':
                            socket.default_value*=1.3
            group[TAG]=True
    print('PLUMAGE',len(birds),num,flush=True)
    return num
