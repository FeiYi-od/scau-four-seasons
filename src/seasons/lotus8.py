# SPDX-License-Identifier: GPL-3.0-only
"""Summer Nelumbo upgrades. Apply once after wakes.apply(). Geometry in metres.
Morphology and pigment reference https://www.gz.gov.cn/zt/hckhqydt/hsbk/content/post_9654054.html
Patch extent, density, and ripple amplitudes are visual estimates, not a field survey.
"""
from math import pi, sin, cos, tau
from random import Random
import numpy as np
import bpy
import aquatic as aq
from mathutils import Vector
D=bpy.data

def _arr(items, attr, n=3, dtype='f'):
    a=np.empty(len(items)*n,dtype=dtype)
    items.foreach_get(attr,a)
    return a.reshape(-1,n)

def _tissue():
    mat=D.materials.get('宁荫 · 花被')
    if not mat:return
    nt=mat.node_tree
    p=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED')
    tr=next(x for x in nt.nodes if x.type=='BSDF_TRANSLUCENT')
    src=p.inputs['Base Color'].links[0].from_socket
    def new(typ,loc):
        n=nt.nodes.new('ShaderNode'+typ);n.location=loc;return n
    # Elongated streaks converge at the base and tip using the native blade coordinates.
    f=new('Attribute',(-1190,-1030));f.attribute_name='纤维'
    n=new('TexNoise',(-920,-1030));n.inputs['Scale'].default_value=1.8
    n.inputs['Detail'].default_value=3.4;n.inputs['Distortion'].default_value=.19
    nt.links.new(f.outputs['Vector'],n.inputs[0])
    a=new('ValToRGB',(-630,-1040));nt.links.new(n.outputs[0],a.inputs[0])
    cr=a.color_ramp
    cr.elements[0].position=.25;cr.elements[0].color=(.81,.25,.42,1.)
    cr.elements[1].position=.61;cr.elements[1].color=(1,1,1,1)
    cr.elements.new(.405).color=(1,.86,.92,1)
    m=new('MixRGB',(-169,894));m.blend_type='MULTIPLY';m.inputs[0].default_value=.88
    nt.links.new(src,m.inputs[1]);nt.links.new(a.outputs[0],m.inputs[2])
    nt.links.new(m.outputs[0],p.inputs[0]);nt.links.new(m.outputs[0],tr.inputs[0])
    p.inputs['Roughness'].default_value=.477
    p.inputs['Sheen Weight'].default_value=.052

def _reshape(mesh,idx):
    pts=_arr(mesh.vertices,'co')
    cols=mesh.color_attributes['色素'].data
    c=_arr(cols,'color',4)
    leaf=mesh.name.startswith('荷叶')
    sides,rows=(12,26) if leaf else (22,49)
    stem=pts[:sides*rows].reshape(rows,sides,3)
    height=stem[-1,:,2].mean()
    floatleaf=height<.03
    r=Random(5328+idx)
    # The centreline bows between rhizome and petiole. Leave flower/leaf insertion fixed.
    z=pts[:,2]
    v=np.clip(1-z/max(height,.175),0,1.9)
    fac=np.clip((height-z)/.08,0,1)
    if leaf:fac[sides*rows:]=0
    else:fac[sides*rows+112*12:]=0
    a=r.uniform(-.131,.107);b=r.uniform(-.097,.090)
    if not floatleaf:
        pts[:,0]+=(a*v+r.uniform(-.042,.039)*np.sin(v*pi))*fac
        pts[:,1]+=(b*v+r.uniform(-.033,.038)*np.sin(v*pi))*fac
    c[:sides*rows,:3]*=np.array([.74,.74,.88])*(.8+.2*np.clip(z[:sides*rows,None]/.21,0,1))
    center=stem.mean(axis=1)
    atwater=[float(np.interp(0,center[:,2],center[:,k])) for k in (0,1)]
    if leaf:
        # Blade vertex order is radial rings. Include the vein tubes and dew in the same deformation.
        seed=int(mesh.name.split('·')[-1])
        high='True' in mesh.name
        master=Random(seed);R=master.uniform(.155,.302)
        if not floatleaf:master.uniform(.18,.64)
        master.uniform(-.26,.26);master.uniform(-.19,.19)
        aspect=master.uniform(.81,1.02)
        master.random();master.random()
        vein=master.randint(16,21)
        n=vein*(12 if high else 6);M=28 if high else 13
        q=pts[sides*rows:];pig=c[sides*rows:,:3]
        dist=np.hypot(q[:,0],q[:,1]/aspect)/R
        phi=np.arctan2(q[:,1]/aspect,q[:,0])
        for j in range(r.randint(1,5)):
            u=r.uniform(-pi,pi);w=r.uniform(.018,.102)
            offset=np.sin(.5*(phi-u))*2
            notch=np.exp(-(offset/w)**2)*np.clip((dist-.62)/.39,0,1)**2
            q[:,:2]*=(1-notch[:,None]*r.uniform(.028,.168))
            q[:,2]-=notch*r.uniform(.004,.026)*(.22 if floatleaf else 1)
            pig[:]=pig*(1-.83*notch[:,None])+np.array([.136,.073,.009])*notch[:,None]
        if not floatleaf:
            q[:,2]+=(dist**2)*(.012*np.sin(4*phi+idx)+.0028*np.cos(15*phi+idx))
        # Stronger spoke veins, browning margin and green/grey wax.
        sheet=pig[:n*(M+1)].reshape(M+1,n,3)
        k=np.arange(n)*tau*vein/n
        vein_mask=np.exp(-4.25*(1-np.cos(k)))
        sheet*=1-.48*vein_mask[None,:,None]
        sheet*=np.array([.80,.823,1.12])
        sheet[-1]*=np.array([1.07,.75,.61])
        if seed%11==0:sheet*=np.array([.68,.742,1.1])
    elif '纤维' in mesh.attributes:
        basis=_arr(mesh.attributes['纤维'].data,'vector')
        p=np.flatnonzero(basis[:,2]!=0)
        if len(p):
            v=basis[p,1]*.5;k=basis[p,0]/(24.5*(.63+.37*np.sin(pi*v)))
            phase=basis[p,2]*.1713
            bud='bud' in mesh.name
            # Pink concentrated in the fine terminal point, paler at insertion.
            edge=np.clip(.04+.25*v+.24*v**3+.58*v**11+.048*k**4+.079*np.cos(phase+8*k+v)*v**2,0,1)
            edge=np.minimum(.984,edge*(.99+.22*np.sin(phase*4)))
            petal=c[p,:3]
            petal*=[.94,.979,1.005]
            petal=petal*(1-edge[:,None])+edge[:,None]*np.array([.705,.016,.159])
            # Isolated folded margins and minute brown tips on older petals.
            old=(np.cos(phase)>.84)*np.clip((v-.934)*16,0,1)*(.5+.5*np.cos(k*5+phase))
            petal=petal*(1-.74*old[:,None])+old[:,None]*np.array([.152,.049,.008])
            c[p,:3]=petal
            if not bud:
                shape=.00082*np.sin(9*k+4*v+phase)+.0012*np.sin(17*v+2*phase)*k**4
                shape+=.0019*np.cos(6*k+phase)*k*k+.0065*np.sin(3*phase+v)*v
                pts[p,2]+=shape*v*np.sin(.05+v*pi*.91)**.43
                pts[p,2]+=.014*(.16+np.sin(phase*3.51))*v*v
                pts[p,0]+=.0027*np.sin(v*5+phase)*k*k*np.sin(pi*v)
                # Dew attached to original high-resolution petals follows local surface shift.
                if mesh.name.startswith('莲 · '):
                    mid=_arr(mesh.polygons,'material_index',1,'i').ravel()
                    if any(t.name.endswith(' · 露') for t in mesh.materials):
                        slot=next(i for i,t in enumerate(mesh.materials) if t.name.endswith(' · 露'))
                        dps=np.flatnonzero(mid==slot)
                        if len(dps):
                            oldpts=_arr(mesh.vertices,'co')
                            dp=np.unique([i for fi in dps for i in mesh.polygons[int(fi)].vertices])
                            for cloud in dp.reshape(-1,63):
                                cen=oldpts[cloud].mean(axis=0)
                                close=p[np.argmin(((oldpts[p]-cen)**2).sum(1))]
                                pts[cloud]+=pts[close]-oldpts[close]
    mesh.vertices.foreach_set('co',pts.ravel());cols.foreach_set('color',c.ravel())
    mesh.update()
    return atwater,floatleaf,height

def _wave(seasons,sources):
    # Separate seasonal object, shared mesh, existing gravity waves and swan modifier.
    lake=D.objects.get('湖上风 · ningyin')
    if not lake or not sources:return
    summer=lake.copy();summer.name='湖上风 · ningyin · 夏荷'
    for collection in list(lake.users_collection):collection.objects.unlink(lake)
    for i,season in enumerate(seasons):season.objects.link(summer if i==1 else lake)
    mesh=lake.data
    a=_arr(mesh.vertices,'co')
    # Store two quadrature fields on mesh, local phase interferes at adjacent stalks.
    from mathutils.kdtree import KDTree
    tree=KDTree(len(a))
    for i,(x,y,z) in enumerate(a):
        if -479<x<-445 and 210<y<235:tree.insert((x,y,0),i)
    tree.balance()
    data=np.zeros((len(a),3),'f')
    rr=Random(8689)
    for x,y in sources:
        pts=tree.find_range((x,y,0),.34)
        if not pts:continue
        ids=np.fromiter((i for _,i,_ in pts),'i')
        d=np.fromiter((d for _,_,d in pts),'f')
        angle=np.arctan2(a[ids,1]-y,a[ids,0]-x)
        # 0.19 m wave length on the 6 cm margin mesh. Gentle run-up tapers to zero.
        amp=rr.uniform(.00063,.00184)*np.exp(-13*d*d)*np.clip(1-d/.34,0,1)
        phase=d*32.6+rr.random()*tau
        amp*=.74+.26*np.sin(angle+.62)
        data[ids,0]+=amp*np.cos(phase)
        data[ids,1]+=amp*np.sin(phase)
        data[ids,2]+=.0027*np.exp(-980*d*d)
    name='荷梗水位'
    mesh.attributes.new(name=name,type='FLOAT_VECTOR',domain='POINT').data.foreach_set('vector',data.ravel())
    g=D.node_groups.new('夏 · 荷梗入水 | 局部波','GeometryNodeTree')
    for key in ('INPUT','OUTPUT'):g.interface.new_socket(name='Geometry',in_out=key,socket_type='NodeSocketGeometry')
    def node(kind,x,y):
        n=g.nodes.new(kind);n.location=x,y;return n
    def op(kind,a,b,x,y):
        n=node('ShaderNodeMath',x,y);n.operation=kind;g.links.new(a,n.inputs[0])
        if isinstance(b,float):n.inputs[1].default_value=b
        elif b is not None:g.links.new(b,n.inputs[1])
        return n.outputs[0]
    src=node('NodeGroupInput',-1120,490);dst=node('NodeGroupOutput',990,436)
    attr=node('GeometryNodeInputNamedAttribute',-1100,115);attr.data_type='FLOAT_VECTOR';attr.inputs['Name'].default_value=name
    sep=node('ShaderNodeSeparateXYZ',-781,73);g.links.new(attr.outputs['Attribute'],sep.inputs[0])
    time=node('GeometryNodeInputSceneTime',-1110,-415).outputs['Seconds']
    phase=op('MULTIPLY',time,17.91,-886,-377)
    f=op('MULTIPLY',sep.outputs[0],op('COSINE',phase,None,-627,-190),-400,154)
    h=op('MULTIPLY',sep.outputs[1],op('SINE',phase,None,-627,-443),-400,-178)
    z=op('ADD',sep.outputs[2],op('ADD',f,h,-160,-69),60,88)
    vec=node('ShaderNodeCombineXYZ',315,63);g.links.new(z,vec.inputs[2])
    mod=node('GeometryNodeSetPosition',610,421);g.links.new(src.outputs[0],mod.inputs[0])
    g.links.new(vec.outputs[0],mod.inputs['Offset']);g.links.new(mod.outputs['Geometry'],dst.inputs[0])
    md=summer.modifiers.new('夏 · 荷梗扰动','NODES');md.node_group=g
    print('LOTUS8 stem contacts',len(sources),'field max',np.max(np.abs(data),axis=0),flush=True)

def apply(common,seasons):
    g=D.collections.get('夏 · 莲塘')
    if not g:return
    rr=Random(18872);r=rr.uniform;meta={};sources=[]
    obs=sorted(g.objects,key=lambda o:o.name)
    for o in obs:
        if o.data not in meta:meta[o.data]=_reshape(o.data,len(meta))
    _tissue()
    floaters=[o for o in obs if meta[o.data][1]]
    stands=[o for o in obs if meta[o.data][2]>.21 and o.name.startswith('荷叶')]
    # Irregular runners connect shallow-water stands, low leaves shelter emerged stems.
    taken=[(o.location.x,o.location.y) for o in obs]
    for x,y,u,v in [(-476,217,-466,218),(-468,221,-461,226),(-463,226,-452,227),
                      (-458,217,-452,220),(-456,220,-451,226),(-471,217,-465,224),
                      (-463,225,-455,224),(-459,215.9,-455,219)]:
        t=.0;theta=r(0,tau)
        while t<1 and floaters and stands:
            tx=x+(u-x)*t+r(-.34,.34);ty=y+(v-y)*t+.71*sin(6*t+theta)+r(-.42,.42)
            t+=r(.015,.072)
            if -465.8<tx<-456.7 and 218<ty<223.75:continue
            if any((X-tx)**2+(Y-ty)**2<.043 for X,Y in taken):continue
            o=rr.choice(floaters if rr.random()<.68 else stands).copy()
            g.objects.link(o);o.location=(tx,ty,-.55);o.rotation_euler.z=r(0,tau)
            s=r(.48,.93);o.scale=(s,s,s)
            taken.append((tx,ty));obs.append(o)
    for o in obs:
        xy,floating,h=meta[o.data]
        if o.name.startswith('莲 · 单株'):
            sm=o.modifiers.new('花尖 · 微距细分','SUBSURF');sm.levels=1;sm.render_levels=1
            continue_contact=True
        else:
            x,y=o.location.x,o.location.y
            density=.85+.17*sin(.91*x-.87*y)+.19*cos(1.48*y+.63*x)
            scale=r(.88,1.09)*(.58+.56*density)
            if abs(x+461)<1.1 and abs(y-218.82)<1.:scale=min(scale,.98)
            if o.name.startswith('荷叶'):
                o.scale.x*=scale;o.scale.y*=scale*r(.92,1.09)
                o.scale.z*=r(.79,1.28) if not floating else .74
            else:
                o.scale.x*=r(.85,1.09);o.scale.y*=r(.85,1.09);o.scale.z*=r(.89,1.10)
        if not floating:
            a=o.rotation_euler.z;x=xy[0]*o.scale.x;y=xy[1]*o.scale.y
            sources.append((o.location.x+x*cos(a)-y*sin(a),o.location.y+x*sin(a)+y*cos(a)))
    _wave(seasons,sources)
