# SPDX-License-Identifier: GPL-3.0-only
"""R24 close-up courtyard Bauhinia. All geometry and material changes are local to the three courtyard prototypes."""
import bpy
import numpy as np
from mathutils import Vector as V
import random
from math import sin, cos, pi, tau
D=bpy.data

def read(seq,key,n=3,dt='f'):
    a=np.empty((len(seq),n),dt)
    seq.foreach_get(key,a.ravel())
    return a

def write_mesh(name,v,f,mats,indices=None):
    m=D.meshes.new(name)
    m.from_pydata(v,[],f)
    for ma in mats:m.materials.append(ma)
    if indices is not None:m.polygons.foreach_set('material_index',np.asarray(indices,'i'))
    m.polygons.foreach_set('use_smooth',np.ones(len(f),bool))
    m.update()
    return m

def wind(ob,src,seed,action):
    # The same spatial wind field must drive the leaf petiole, flower and woody tip.
    v=read(ob.data.vertices,'co')
    z=np.clip(v[:,2]/7.,0,1)
    ob.shape_key_add(name='Basis',from_mix=False)
    for k,name in enumerate(('梢端 · 阵风','支脉 · 回弹')):
        key=ob.shape_key_add(name=name,from_mix=False)
        q=v.copy()
        d=z*(np.sin(.9*v[:,0]+.7*v[:,1]+.41*v[:,2]+seed)+.62*np.sin(4*v[:,0]+5*v[:,1]+seed))*.021*(.56 if k else 1.)
        q[:,k]+=d
        q[:,2]+=.26*d
        key.data.foreach_set('co',q.ravel())
        key.slider_min=-1.
        key.value=src.key_blocks[name].value
    if src.animation_data and src.animation_data.action:
        a=ob.data.shape_keys.animation_data_create()
        a.action=action
        if hasattr(a,'action_slot') and src.animation_data.action_slot:
            ident=src.animation_data.action_slot.identifier
            a.action_slot=next(slot for slot in action.slots if slot.identifier==ident)

def material(old,role):
    m=old.copy()
    m.name='庭树 · '+old.name
    t=m.node_tree
    link=t.links.new
    def node(kind,x,y):
        n=t.nodes.new('ShaderNode'+kind)
        n.location=(x,y)
        return n
    bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    tex=node('TexCoord',-1690,1600)
    noise=node('TexNoise',-1330,1600)
    wood=role=='bark'
    flower=role=='flower'
    vec=tex.outputs['Object']
    if wood:
        anis=node('VectorMath',-1510,1600)
        anis.operation='MULTIPLY'
        anis.inputs[1].default_value=(1.,1.,.37)
        link(vec,anis.inputs[0])
        vec=anis.outputs[0]
    link(vec,noise.inputs[0])
    noise.inputs['Scale'].default_value=12 if wood else 51
    noise.inputs['Detail'].default_value=4.
    ramp=node('ValToRGB',-1100,1600)
    link(noise.outputs[0],ramp.inputs[0])
    lo,hi=ramp.color_ramp.elements
    lo.position=.31
    hi.position=.68
    lo.color=(.35,.34,.31,1) if wood else (.72,.61,.56,1) if flower else (.48,.61,.44,1)
    hi.color=(1.5,1.38,1.31,1) if wood else (1.08,1.04,.99,1) if flower else (1.26,1.23,.81,1)
    mix=node('MixRGB',-120,1020)
    mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=1.
    link(bs.inputs['Base Color'].links[0].from_socket,mix.inputs[1])
    link(ramp.outputs[0],mix.inputs[2])
    link(mix.outputs[0],bs.inputs['Base Color'])
    if wood:
        for n in t.nodes:
            if n.type=='TEX_IMAGE':n.projection_blend=.37
        return m
    tr=next(n for n in t.nodes if n.type=='BSDF_TRANSLUCENT')
    link(mix.outputs[0],tr.inputs[0])
    sh=next(n for n in t.nodes if n.type=='MIX_SHADER')
    sh.inputs[0].default_value=.48 if flower else .39
    bs.inputs['Roughness'].default_value=.56 if flower else .43
    bump=node('Bump',-300,-445)
    bump.inputs['Strength'].default_value=.24
    bump.inputs['Distance'].default_value=.0012
    link(noise.outputs[0],bump.inputs['Height'])
    for n in (bs,tr):link(bump.outputs[0],n.inputs['Normal'])
    return m

def union(v,f):
    """Union closed coarse limbs only. Small sprays keep their exact terminal coordinates."""
    m=write_mesh('branch24_tmp',v,f,[])
    ob=D.objects.new('branch24_tmp',m)
    bpy.context.scene.collection.objects.link(ob)
    try:
        rem=ob.modifiers.new('接口融合','REMESH')
        rem.mode='VOXEL'
        rem.voxel_size=.0135
        rem.adaptivity=.065
        sm=ob.modifiers.new('愈合组织','SMOOTH')
        sm.factor=.68
        sm.iterations=4
        dec=ob.modifiers.new('保留轮廓','DECIMATE')
        dec.ratio=.155
        ev=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        out=ev.data
        assert len(out.polygons)>1500,len(out.polygons)
        print('B24 wood union',len(out.polygons),flush=True)
        return [tuple(p.co) for p in out.vertices],[tuple(p.vertices) for p in out.polygons]
    finally:
        D.objects.remove(ob,do_unlink=True)
        D.meshes.remove(m)

def skeleton(ob,ma,seed):
    r=random.Random(seed+387)
    u=r.uniform
    v=[];f=[]
    def limb(path,radii,n,rough=.05):
        side=path[1]-path[0]
        side=side.orthogonal().normalized()
        phase=u(0,tau)
        for i,(pt,rad) in enumerate(zip(path,radii)):
            d=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
            side=(side-side.dot(d)*d).normalized()
            other=d.cross(side)
            start=len(v)
            for j in range(n):
                a=j*tau/n
                s=1+rough*(sin(3*a+phase+.19*i)+.54*sin(7*a+.4*phase-.13*i)+.36*sin(14*a+.05*i)+u(-.32,.32))
                v.append(tuple(pt+(side*cos(a)+other*sin(a))*rad*s))
                if i:
                    b=start+j;c=start+(j+1)%n
                    f.append((b-n,c-n,c,b))
            if i==0:f.append(tuple(reversed(range(start,start+n))))
        f.append(tuple(range(start,start+n)))
    pts=read(ob.data.vertices,'co')
    def decode(raw):
        mid=raw.mean(axis=1)
        return [V(p) for p in mid],np.linalg.norm(raw-mid[:,None,:],axis=2).mean(1)
    parts=[(18,*decode(pts[:108].reshape(6,18,3)))]
    for q in pts[108:693].reshape(13,5,9,3):parts.append((9,*decode(q)))
    i=693;j=558
    while i<len(pts):
        n=ob.data.polygons[j].vertices[-1]-i
        assert n in (10,8,6,4,3)
        parts.append((n,*decode(pts[i:i+4*n].reshape(4,n,3))))
        i+=4*n;j+=3*n
    for n,p,rads in parts:
        if n<8:continue
        if n==9:
            limb(p,rads,9)
            continue
        # Hermite interpolation preserves every fork. Lateral wander and fluting
        # vary along each segment. A thickened branch collar tapers into the limb.
        path=[];rs=[]
        for k in range(len(p)-1):
            a=p[k];b=p[k+1];d=b-a
            w=d.orthogonal().normalized()
            t=d.normalized().cross(w)
            a0=(b-p[max(0,k-1)]).normalized()*d.length
            b1=(p[min(k+2,len(p)-1)]-a).normalized()*d.length
            bend=(w*u(-1,1)+t*u(-1,1))*rads[k]*.23
            count=max(4,round(d.length/.09))
            for h in range(count):
                x=h/count
                pt=a+d*(x*x*(3-2*x))+a0*(x*(1-x)**2)-b1*(x*x*(1-x))+bend*sin(x*pi)
                radius=(rads[k]*(1-x)+rads[k+1]*x)
                if n==18:radius*=1+.13*np.exp(-((pt.z-p[-1].z*.78)/.34)**2)
                elif k==0:radius*=1+.4*np.exp(-((x-.15)/.29)**2)
                path.append(pt)
                rs.append(radius*u(.977,1.025))
        limb(path+[p[-1]],rs+[rads[-1]],32 if n==18 else 19 if n==10 else 10,.084)
        if n in (18,10):
            for _ in range(4 if n==18 else 2):
                k=r.randrange(2,len(path)-2)
                tangent=(path[k+1]-path[k-1]).normalized()
                axis=tangent.orthogonal().normalized()
                a=u(0,tau);axis=axis*cos(a)+tangent.cross(axis)*sin(a)
                o=path[k];radius=rs[k]
                limb([o+axis*radius*x+tangent*radius*y for x,y in ((.50,-.32),(.94,0),(1.18,.14),(1.27,.21))],
                     [radius*x for x in (.53,.44,.28,.17)],10,.13)
    v,f=union(v,f)
    for n,p,rr in parts:
        if n>=8:continue
        rr*=1.13 if n==6 else 1.28
        if n==6:
            limb([p[0],p[0].lerp(p[1],.23),*p[1:]],[rr[0]*1.26,rr[0]*1.09,*rr[1:]],7,.055)
        else:limb(p,rr,n,.04)
    ob.data=write_mesh('庭树 · 连枝 '+str(seed),v,f,[ma])
    # Voxel decimation can collapse multiple triangles to an identical face.
    ob.data.validate()
    ob.data.update()
    ob.material_slots[0].material=ma

def normal(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-8)

def corollas(ob,seed):
    """Replace the one-sided pedicel strips. Retain all original panicles and their dry flowers."""
    me=ob.data
    a=read(me.vertices,'co')
    ids=read(me.polygons,'material_index',1,'i').ravel()
    f=read(me.loops,'vertex_index',1,'i').reshape(-1,4)
    ped=a[f[ids==8]]
    num=len(ped)
    q=a[:40*num].reshape(num,5,8,3)
    centre=q[:,0,0,:]
    base=ped[:,:2].mean(axis=1)
    assert np.max(np.abs(centre-ped[:,2:].mean(axis=1)))<1e-5
    d=normal(centre-base)
    x=normal(ped[:,0]-ped[:,1])
    y=np.cross(d,x)
    blade=ids[:15*num].reshape(num,5,3)[:,:,0]
    rng=np.random.default_rng(317+seed)
    petals=q.reshape(-1,8,3)
    axis=np.repeat(d,5,axis=0)
    radius=np.linalg.norm(petals[:,7]-petals[:,0],axis=1,keepdims=True)
    forward=normal(petals[:,7]+petals[:,6]-2*petals[:,0])
    cross=normal(petals[:,3]-petals[:,2])
    row=[petals[:,0]]
    # Cup across the petal, turn one margin and vary the amount of reflex near its tip.
    for j in range(3):
        a0,a1=petals[:,2+j*2],petals[:,3+j*2]
        m=(a0+a1)*.5
        crimp=radius*axis*rng.uniform(-.085,.11,(len(axis),1))
        if j==2:
            m=m+axis*radius*rng.uniform(-.13,.18,(len(axis),1))
            a0=m-cross*radius*.192-forward*radius*.05
            a1=m+cross*radius*.192-forward*radius*.05
        row.extend([a0+crimp,m-axis*radius*(.11 if j==0 else .07),a1-crimp*.54])
    vert=np.stack(row,axis=1).reshape(num,50,3)
    faces=[];tones=[]
    for j in range(5):
        for tri in ((0,1,2),(0,2,3),(1,4,5,2),(2,5,6,3),(4,7,8,5),(5,8,9,6)):
            faces.append(tuple(10*j+k for k in tri))
            tones.append(blade[:,j])
    rings=[]
    for k,(where,width) in enumerate(((base-d*.002,.0029),(centre-d*.008,.0021),(centre,.0056),(centre+d*.015,.0019))):
        for j in range(3):
            angle=tau*j/3.
            rings.append(where+width*(x*cos(angle)+y*sin(angle)))
            if k:
                p=50+3*(k-1)+j
                t=50+3*(k-1)+(j+1)%3
                faces.append((p,t,t+3,p+3))
                tones.append(np.full(num,8 if k<3 else 6))
    faces.append((59,60,61));tones.append(np.full(num,6))
    xyz=np.concatenate((vert,np.stack(rings,axis=1)),axis=1).reshape(-1,3)
    # Array construction avoids hundreds of thousands of temporary Python objects.
    me2=D.meshes.new('庭树 · 卷瓣花序 '+str(seed))
    me2.vertices.add(len(xyz))
    me2.vertices.foreach_set('co',np.ascontiguousarray(xyz,'f').ravel())
    original=np.array([j for face in faces for j in face],'i')
    loops=(np.arange(num,dtype='i')[:,None]*62+original[None,:]).ravel()
    me2.loops.add(len(loops));me2.loops.foreach_set('vertex_index',loops)
    sz=np.array([len(face) for face in faces],'i')
    start=(np.arange(num,dtype='i')[:,None]*len(original)+np.cumsum(sz,dtype='i')-sz).ravel()
    me2.polygons.add(len(start));me2.polygons.foreach_set('loop_start',start)
    mats=[material(m,'flower') if i<4 else m for i,m in enumerate(me.materials)]
    for mat in mats:me2.materials.append(mat)
    me2.polygons.foreach_set('material_index',np.stack(tones,axis=1).astype('i').ravel())
    me2.polygons.foreach_set('use_smooth',np.ones(len(start),bool))
    for k in ('保留花朵数','残花数','原始花朵数'):
        if k in me:me2[k]=me[k]
    me2.update(calc_edges=True)
    ob.data=me2
    for idx in range(len(mats)):ob.material_slots[idx].link='DATA'
    return mats[1]

def foliage(ob,seed,wood,bud):
    # Only the courtyard leaf mesh has a single user. Move the two half-blades to
    # one common midrib, curl their edges, and vary the silhouette of each lobe.
    me=ob.data
    assert me.users==1
    ids=read(me.polygons,'material_index',1,'i').ravel()
    xyz=read(me.vertices,'co')
    num=np.sum(ids<4)//40
    leaves=xyz[:num*62].reshape(num,62,3)
    centre=leaves[:,30]
    axis=normal(leaves[:,29]-centre)
    normal0=normal(np.cross(leaves[:,19]-leaves[:,42],axis))
    rng=np.random.default_rng(3478+seed)
    for j in (8,31):
        row=leaves[:,j:j+22].reshape(num,11,2,3)
        angle=rng.uniform(-.012,.009,(num,1))
        for i in range(1,10):
            w=sin(i*pi/10)
            row[:,i,1]+=normal0*(angle*w+rng.uniform(-.0018,.0018,(num,1)))
            row[:,i,0]+=normal0*angle*w*.33
        # The old first fan triangle was degenerate. Pull its paired vertices
        # back from the petiole to form the small basal sinus.
        row[:,0,0]=centre+(row[:,10,0]-centre)*.075
        row[:,0,1]=centre+(row[:,10,1]-centre)*.078
    leaves[:,51]=leaves[:,28]=(leaves[:,51]+leaves[:,28])*.5
    me.vertices.foreach_set('co',xyz.ravel())
    me.update()
    for j in range(4):me.materials[j]=material(me.materials[j],'leaf')
    me.materials[4]=wood
    me.materials[5]=me.materials[0]
    me.materials[6]=bud

def apply():
    total=0
    for i in (0,3,4):
        collection=D.collections['双裂叶 · 花径 '+str(i)]
        if collection.get('庭树细化')==24:continue
        b=next(o for o in collection.objects if ' · b' in o.name)
        f=next(o for o in collection.objects if ' · f' in o.name)
        l=next(o for o in collection.objects if o.name.startswith('羊蹄甲 · 双裂叶'))
        assert all(o.users==1 for o in (b,f,l))
        src=b.data.shape_keys
        wood=material(b.material_slots[0].material,'bark')
        skeleton(b,wood,i+2)
        bud=corollas(f,i+2)
        foliage(l,i+2,wood,bud)
        action=src.animation_data.action.copy() if src.animation_data and src.animation_data.action else None
        if action:action.name='庭树 · 花叶同风 '+str(i)
        for ob in (b,f,l):wind(ob,src,i+2,action)
        collection['庭树细化']=24
        total+=1
        print('B24',collection.name,[(o.name,len(o.data.polygons)) for o in collection.objects],flush=True)
    return total
