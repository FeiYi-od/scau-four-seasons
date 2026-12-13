# SPDX-License-Identifier: GPL-3.0-only
"""After forest.planting and before closeup.specimen. No cache writes."""
import numpy as np
from studio import D,V,add,section,foliage
from forest import wind

# Mean fraction of flowering shoots, from peak flush to late, patchy flowering.
_FLUSH=((.49,.29),(.92,.69,.83),(.74,.52,.83),(.38,.22,.53),(.36,.61))

def _read(seq,k,n,dtype='f'):
    a=np.empty((len(seq),n),dtype=dtype)
    seq.foreach_get(k,a.ravel())
    return a

def _bend(p,i,j):
    """Displace both sides of each branch joint identically. Keep root plate fixed."""
    if not j:return p
    x,y,z=p.T
    a=i*1.5+j*2.1
    c,s=np.cos(a),np.sin(a)
    u,v=c*x+s*y,c*y-s*x
    w=np.clip((z-.38)/1.95,0,1)
    t=w*w*(3-2*w)
    if j==1:
        # One long low scaffold and an off-centre upright leader.
        du=.14*np.maximum(z-1.6,0)+.053*u*abs(u)
        dv=-.095*v+.066*u*np.sin(z*.7)
        dz=-.059*u*u+.034*v*v+.07*u
    else:
        # Open lateral crown, dropping on the long side and lifting opposite.
        du=.14*u-.051*v*v
        dv=.051*v*abs(v)-.11*np.maximum(z-2,0)
        dz=.20*v-.052*v*v-.13*np.maximum(z-2,0)
    return np.column_stack((x+t*(c*du-s*dv),y+t*(s*du+c*dv),z+t*dz)).astype('f')

def _quads(name,p,faces,mid,mats):
    m=D.meshes.new(name)
    m.vertices.add(len(p))
    m.vertices.foreach_set('co',np.ascontiguousarray(p,'f').ravel())
    m.loops.add(faces.size)
    m.loops.foreach_set('vertex_index',np.ascontiguousarray(faces,'i').ravel())
    m.polygons.add(len(faces))
    m.polygons.foreach_set('loop_start',np.arange(0,faces.size,4,dtype='i'))
    for mat in mats:m.materials.append(mat)
    m.polygons.foreach_set('material_index',np.ascontiguousarray(mid,'i').ravel())
    m.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
    m.update(calc_edges=True)
    return m

def _parts(m):
    return (_read(m.vertices,'co',3),_read(m.loops,'vertex_index',1,'i').reshape(-1,4),
            _read(m.polygons,'material_index',1,'i').ravel(),list(m.materials))

def _blossoms(parts,i,j,name,extra):
    # botanical.broadleaf emits three small leaves interleaved with the first
    # three corollas of each panicle. Their first vertices are true twig tips.
    pts,faces,mi,mats=parts
    nf=20 if i==2 else 15
    lf=np.flatnonzero((mi==4)|(mi==5)).reshape(-1,3)
    tip=pts[faces[lf[:,0],0]]
    n=len(tip)
    head=lf[:,0]-nf
    amount=(np.diff(np.r_[head,len(mi)])-3)//nf
    assert amount.sum()*nf+3*n==len(mi) and (amount>=3).all()
    cluster=np.repeat(np.arange(n),amount)
    ordinal=np.arange(len(cluster))-np.repeat(np.cumsum(amount)-amount,amount)
    first=head[cluster]+ordinal*nf+np.minimum(3,ordinal)
    rng=np.random.default_rng(7811+i*89+j*117)
    x,y,z=tip.T
    a,b,c=rng.uniform(-3,3,3)
    # Coherent patches at the limb and secondary spray scales, with finer
    # variation inside surviving sprays. Avoid independent per-petal noise.
    shade=(.27*np.sin(.95*x+.77*y+a)+.18*np.cos(1.4*y-.9*z+b)
           +.17*np.sin(2.63*x+2.21*z+c)+.065*(z-4))
    vigour=_FLUSH[i][j]+shade-shade.mean()
    live=rng.random(n)<np.clip(vigour,.016,.994)
    take=live[cluster] & (rng.random(len(cluster))<np.clip(.65+.31*vigour[cluster],.38,.995))
    old=(~live & (rng.random(n)<.17)) | (live & (rng.random(n)<.047))
    dry=old[cluster] & (rng.random(len(cluster))<.27)
    take|=dry
    which=cluster[take]
    dry=dry[take]
    ii=first[take,None]+np.arange(nf)
    center=pts[faces[first[take],0]]
    # Keep the indexed shape of every corolla including silk-flower throats.
    ff=faces[ii].copy()
    colors=mi[ii].copy()
    ids,indices=np.unique(ff.ravel(),return_inverse=True)
    ff=indices.reshape(-1,4)
    flowers=pts[ids].reshape(len(ii),-1,3)
    size=np.clip(.82+.19*vigour[which]+rng.normal(0,.075,len(ii)),.71,1.16)
    size[dry]*=.62
    offsets=flowers-center[:,None,:]
    roll=np.random.default_rng(7377+i*251+j)
    ang=roll.normal(0,.36 if i==2 else .242,(len(ii),2))
    ang[dry,0]+=.54
    for ax in (0,1):
        a=ang[:,ax,None]
        xx,zz=offsets[:,:,ax].copy(),offsets[:,:,2].copy()
        offsets[:,:,ax]=xx*np.cos(a)-zz*np.sin(a)
        offsets[:,:,2]=xx*np.sin(a)+zz*np.cos(a)
    if i==2:size*=roll.uniform(.74,1.03,len(ii))
    flowers=offsets*size[:,None,None]+center[:,None,:]
    flowers[dry,:,2]-=.021*(np.linalg.norm(flowers[dry]-center[dry,None,:],axis=2)/.035)
    colors[dry]=7
    if i==2:
        from silk12 import petals
        flowers,ff,colors=petals(flowers,center,colors,dry,j)
    else:
        flowers=flowers.reshape(-1,3)
    # A narrow, tapering pedicel joins each corolla to its terminal shoot.
    base=tip[which]
    axis=center-base
    side=np.column_stack((axis[:,1],-axis[:,0],np.zeros(len(axis))))
    side/=(np.linalg.norm(side,axis=1,keepdims=True)+1e-10)
    side*=.0029 if i==2 else .00185
    stems=np.stack((base-side,base+side,center+side*.47,center-side*.47),axis=1).reshape(-1,3)
    # New leaf pairs are commonest on off-flush limbs. The trumpet trees
    # remain much barer, as in the reference along the plaza.
    greens=np.where(live,(.64,.19,.94,.55,.68)[i],(.83,.31,.99,.84,.88)[i])
    leaves=np.flatnonzero(rng.random(n*3)<np.repeat(greens,3))
    li=lf.ravel()[leaves]
    lp=pts[faces[li]]
    extent=rng.uniform(.87,1.37,len(li))*(1.32 if i==2 else 1.)
    lp=lp[:,:1]+(lp-lp[:,:1])*extent[:,None,None]
    lp[:,2,2]-=rng.uniform(.0,.052,len(li))
    p=np.vstack((flowers,stems,lp.reshape(-1,3)))
    f=np.vstack((ff,np.arange(len(flowers),len(p)).reshape(-1,4)))
    mid=np.r_[colors.ravel(),np.full(len(stems)//4,8),mi[li]]
    if i==2:
        # Palmately compound silk-tree leaves, preferentially on resting tips.
        # A short petiole and five pointed, folded leaflets share their junction.
        node=tip[rng.random(n)<np.where(live,.39,.91)]
        a=rng.uniform(0,2*np.pi,len(node))
        d=np.column_stack((np.cos(a),np.sin(a),rng.uniform(-.38,.72,len(a))))
        side=np.column_stack((-d[:,1],d[:,0],np.zeros(len(node))))
        join=node+d*.113
        v=np.stack((node-side*.002,node+side*.002,join+side*.001,join-side*.001),axis=1)
        palette=[np.full(len(node),8)]
        sprigs=[v]
        for angle in (-1.27,-.65,0,.65,1.27):
            theta=angle+rng.uniform(-.13,.13,len(node))
            axis=d*np.cos(theta[:,None])+side*np.sin(theta[:,None])
            axis[:,2]+=rng.uniform(-.31,.16,len(node))
            span=(side*np.cos(theta[:,None])-d*np.sin(theta[:,None]))*rng.uniform(.021,.043,(len(node),1))
            end=join+axis*rng.uniform(.128,.211,(len(node),1))*(1-.16*abs(angle))
            end[:,2]-=.028
            midrib=join*.42+end*.58
            midrib[:,2]+=.039
            fold=midrib.copy()
            fold[:,2]-=.012
            shade=rng.integers(4,6,len(node))
            sprigs.extend((np.stack((join,fold-span,end,midrib),axis=1),
                           np.stack((join,midrib,end,fold+span),axis=1)))
            palette.extend((shade,shade))
        greens=np.vstack(sprigs).reshape(-1,3)
        f=np.vstack((f,np.arange(len(p),len(p)+len(greens)).reshape(-1,4)))
        mid=np.r_[mid,np.concatenate(palette)]
        p=np.vstack((p,greens))
    m=_quads(name,_bend(p,i,j),f,mid,mats+extra)
    m['原始花朵数']=len(cluster)
    m['保留花朵数']=len(which)
    m['残花数']=int(dry.sum())
    return m

def revise(common,seasons,meshlib):
    """Use one linked collection per organ and profile across all scenes."""
    plant={}
    for ob in D.objects:
        c=ob.instance_collection
        if c is None or not c.name.startswith('苗圃 · bloom.'):continue
        organ,idx=c.name[-2:]
        plant.setdefault((int(idx),tuple(ob.location)),{})[organ]=ob
    assert plant and all(set(t)==set('blf') for t in plant.values())
    hero=min((t['f'] for (i,p),t in plant.items() if i in (0,4) and p[0]<-510),
             key=lambda ob:(ob.location-V((-516,-263,0))).length)
    extra=[foliage('残花 · 枯褐','975635',.18),foliage('花梗 · 赭绿','6a6234',.16)]
    rng=np.random.default_rng(7825)
    report={}
    for i,profiles in enumerate(_FLUSH):
        trees=[t for (n,p),t in sorted(plant.items()) if n==i]
        keys={k:'bloom.'+k+str(i) for k in 'blf'}
        source={k:_parts(meshlib[key]) for k,key in keys.items()}
        types=np.arange(len(trees))%len(profiles)
        rng.shuffle(types)
        for j in range(len(profiles)):
            sets={}
            for k,key in keys.items():
                orig=D.collections['苗圃 · '+key]
                if not j and k!='f':
                    sets[k]=orig
                    continue
                name=key+(' · 侧展' if j==1 else ' · 垂枝' if j==2 else ' · 花期')
                if k=='f':
                    m=_blossoms(source[k],i,j,name,extra)
                    report[name]=[m['原始花朵数'],m['保留花朵数'],m['残花数']]
                else:
                    p,f,mi,mats=source[k]
                    m=_quads(name,_bend(p,i,j),f,mi,mats)
                if not j:
                    sets[k]=orig
                    obj=orig.objects[0]
                    obj.data=m
                    meshlib[key]=m
                else:
                    sets[k]=section('苗圃 · '+name)
                    obj=add(orig.objects[0].name.split('.')[0]+' · '+str(j),m,sets[k])
                    obj.display_type='BOUNDS'
                wind(obj,i+2+j*7,.021)
            for typ,t in zip(types,trees):
                if (0 if t['f']==hero else typ)!=j:continue
                for k in keys:t[k].instance_collection=sets[k]
                if t['f']!=hero:
                    # Apply the same world-aligned lean to all organs, including off-season leaves.
                    p=t['b'].location
                    lean=np.random.default_rng(abs(int(p.x*3281+p.y*187391)))
                    dx,dy=np.clip(lean.normal(0,.057,2),-.122,.122)
                    sx,sy,sz=lean.uniform(.891,1.092,3)
                    if i==1 and lean.random()<.18:sz*=.84
                    for obj in t.values():
                        obj.rotation_euler.x+=float(dx)
                        obj.rotation_euler.y+=float(dy)
                        obj.scale.x*=float(sx)
                        obj.scale.y*=float(sy)
                        obj.scale.z*=float(sz)
    print('CANOPY',len(plant),hero.name,report,flush=True)
    return report
