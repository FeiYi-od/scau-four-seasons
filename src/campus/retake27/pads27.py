# SPDX-License-Identifier: GPL-3.0-only
"""Ningyin, R27. Edit only five leaf blades and their own vascular surfaces.
Preserve the source topology, stem, shape of each dew bead and the animation.
"""
import bpy
import numpy as np
from mathutils.kdtree import KDTree

TAG='宁荫 · 莲叶27'
STEM=312
MASK='盾叶脉序'
LEAVES={'宁荫 · 嫩浮叶25 · 03':3,'宁荫 · 嫩浮叶25 · 10':10,
        '宁荫 · 嫩浮叶25 · 17':17,'荷叶·True·06.011':6,'荷叶·True·04':4}

def _read(seq,key,d=3):
    v=np.empty((len(seq),d),'f')
    seq.foreach_get(key,v.ravel())
    return v

def _blend(x):
    x=np.clip(x,0.,1.)
    return x*x*(3.-2.*x)

def _mat(orig):
    # Separate front illumination from softer, yellower transmitted light.
    m=orig.copy()
    m.name='宁荫 · 叶面蜡粉与分脉27'
    m[TAG]=orig.name
    nt=m.node_tree
    labels={n.label:n for n in nt.nodes if n.label}
    p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    tr=next(n for n in nt.nodes if n.type=='BSDF_TRANSLUCENT')
    for key,hi,weight in [('主脉',.092,.91),('侧脉',.107,.42),('网脉',.065,.18)]:
        n=labels[key];n.inputs[2].default_value=hi;n.inputs[3].default_value=weight
    n=labels['脉序凹凸'];n.inputs['Strength'].default_value=.365;n.inputs['Distance'].default_value=.00025
    n=labels['不均匀蜡质'];n.inputs[3].default_value=.353;n.inputs[4].default_value=.685
    n=labels['脉序与透射'];n.inputs[3].default_value=.288;n.inputs[4].default_value=.119
    n=labels['浅黄维管束'];n.inputs[2].default_value=(.116,.211,.042,1.)
    tint=nt.nodes.new('ShaderNodeMixRGB');tint.blend_type='MULTIPLY';tint.label='逆光 · 叶绿素'
    tint.location=(tr.location.x-227,tr.location.y-210)
    tint.inputs[0].default_value=.77;tint.inputs[2].default_value=(1.12,1.034,.53,1)
    nt.links.new(p.inputs['Base Color'].links[0].from_socket,tint.inputs[1])
    nt.links.new(tint.outputs[0],tr.inputs['Color'])
    return m

def _attach(before,after,sheet,end,num):
    # Move each unsplit ring and whole bead by the interpolated change of the sheet.
    tree=KDTree(len(sheet))
    for idx in sheet:tree.insert(before[idx],int(idx))
    tree.balance()
    start=end
    ring=end+88*num
    assert np.all((sheet<end)|(sheet>=ring))
    dew=np.arange(ring,sheet[sheet>=ring].min())
    assert len(dew)%48==0
    for ids in (np.arange(start,ring).reshape(-1,4),dew.reshape(-1,48)):
        disp=[]
        for center in before[ids].mean(axis=1):
            hits=tree.find_n(center,6)
            ix=[i for _,i,_ in hits]
            w=np.array([1./(d*d+1e-7) for _,_,d in hits])
            disp.append(np.average(after[ix]-before[ix],axis=0,weights=w))
        after[ids]+=np.array(disp)[:,None,:]
    return len(dew)//48

def _adjust(o,seed,m):
    mesh=o.data
    assert mesh.attributes.get(MASK) and mesh.get('叶宽') and not mesh.shape_keys
    p=_read(mesh.vertices,'co')
    old=p.copy()
    col=_read(mesh.attributes['色素'].data,'color',4)
    uv=_read(mesh.attributes[MASK].data,'vector')
    target=np.flatnonzero(uv[:,2]>.0)
    end=mesh['叶面末端'];num=mesh['叶宽']//12
    assert len(target)==57*mesh['叶宽']*2 and target.min()==STEM
    center=p[300:312].mean(axis=0).astype('d')
    flat=seed in (3,10,17)
    # Each periodic row is a ring. Earlier refinements changed vertex ordering.
    rows=target[np.argsort(uv[target,2],kind='stable')].reshape(57,-1)
    xyz=old[rows]-center
    phi=np.arctan2(xyz[:,:,1],xyz[:,:,0])
    order=np.argsort(phi,axis=1)
    rows=np.take_along_axis(rows,order,axis=1)
    xyz=old[rows]-center
    t=np.take_along_axis(phi,order,axis=1)
    r=np.hypot(xyz[:,:,0],xyz[:,:,1]);z=xyz[:,:,2]
    f=uv[rows,2].astype('d')
    assert np.max(np.ptp(f,axis=1))<1e-4
    rng=np.random.default_rng(71313+seed)
    a,b,c,d,e=rng.uniform(0,2*np.pi,5)
    def smooth_ring(x,width,keep):
        k=np.arange(x.shape[1]//2+1)
        w=keep+(1-keep)/(1+(k/width)**6)
        return np.fft.irfft(np.fft.rfft(x,axis=1)*w[None,:],n=x.shape[1],axis=1)
    def width(x):
        return float(round(2000*abs(np.fft.rfft(x[-1])[num])/x.shape[1],4))
    # Break the repeated 8- and 16-lobe outline and repeated ribs. Retain ellipticity.
    radius=np.mean(r[-1])
    edge=_blend((f-.47)/.53)
    rr=smooth_ring(r,2.78 if flat else 4.25,.113 if flat else .285)
    # Slower waves follow sectors of free margin, faster ripples gather at a crease.
    def bell(angle,gamma):
        return np.exp(-2.*(np.sin(.5*(t-angle))/gamma)**2)
    broad=.035*np.cos(t+a)+.029*np.cos(3*t+b)+.022*np.sin(5*t-c)
    waves=.012*np.sin(7*t+1.58*np.sin(2*t+a)+d)+.006*np.cos(13*t-e+1.42*np.sin(3*t))
    rr*=1.+f**1.8*broad+edge*waves
    damage=bell(b,.079)+.57*bell(c,.049)
    rr*=1.-edge**3*damage*.043
    # Soft, turned-up margin with two partially rolled sectors, rooted at the old scar.
    folds=.43*np.sin(4*t+d+.77*np.cos(3*t+a))+.21*np.sin(7*t-c+2*f)
    folds+=.11*np.cos(12*t+1.27*np.sin(3*t+e))+.042*np.cos(21*t+d-1.92*f)
    lip=bell(e,.463)+.51*bell(a,.36)
    h=smooth_ring(z,5.0 if flat else 6.5,.19 if flat else .33)
    h+=radius*((.061 if flat else .103)*folds*f**2+(.077 if flat else .128)*lip*f**5)
    h+=radius*(.013 if flat else .031)*edge*np.sin(2*t+b+f)
    if flat:
        # Compress the low margin toward the water rather than clipping its contact.
        raw=h+center[2]-.0028*f**2
        h=.003+.0016*np.logaddexp(0,(raw-.003)/.0016)-center[2]
    p[rows,:]=center+np.stack((rr*np.cos(t),rr*np.sin(t),h),axis=2)
    beads=_attach(old,p,target,end,num)
    # Attenuate the inherited spoke pattern while retaining the central scar and old tip.
    colors=col[rows,:3].astype('d')
    avg=np.stack([smooth_ring(ch,6.4,.23) for ch in np.moveaxis(colors,2,0)],axis=2)
    gain={3:(.69,.743,.84),10:(.65,.722,.82),17:(.78,.803,.98),
          6:(.89,.91,1.08),4:(.84,.86,.97)}[seed]
    fleck=np.sin(61*xyz[:,:,0]+21*xyz[:,:,1]+b)*np.sin(37*xyz[:,:,1]+a)
    shade=1.+.089*fleck+.085*np.cos(2*t+4*f+d)*f+.048*np.sin(6*t+f*7+a)*f
    rgb=avg*gain*shade[:,:,None]
    for _ in range(rng.integers(3,9)):
        angle=rng.uniform(-np.pi,np.pi)
        loc=rng.uniform(.68,.985)
        tint=bell(angle,rng.uniform(.025,.112))*np.exp(-((f-loc)/rng.uniform(.019,.065))**2)
        tint*=(.27+.4*rng.random())*(.76+.24*fleck)
        rgb+=(np.array([.178,.126,.022])-rgb)*tint[:,:,None]
    dry=np.clip(damage,0,1)*_blend((f-.902+.027*fleck)/.105)
    rgb+=(np.array([.192,.106,.025])-rgb)*dry[:,:,None]
    col[rows,:3]=np.clip(rgb,.001,1.)
    # Uneven lateral branching interval along the primary veins, preserving the join.
    uv[rows,2]=f+f*(1-f)*(.19*np.sin(4*t+b+2*f)+.09*np.cos(11*t+a-1.21*f))
    assert np.array_equal(old[:STEM],p[:STEM]) and np.isfinite(p).all()
    out=mesh.copy();out.name=mesh.name+' · 卷缘27'
    slot=next(i for i,n in enumerate(out.materials) if n.name.startswith('宁荫 · 荷叶'))
    out.materials[slot]=m
    out.vertices.foreach_set('co',p.ravel())
    out.attributes['色素'].data.foreach_set('color',col.ravel())
    out.attributes[MASK].data.foreach_set('vector',uv.ravel())
    out.update()
    assert np.array_equal(_read(out.vertices,'co')[:STEM],old[:STEM])
    return out,dict(veins=num,dew=beads,rib_height_mm=[width(z),width(h)],
                    sheet_z_local=[float(v) for v in (p[target,2].min(),p[target,2].max())])

def apply():
    obj=[(bpy.data.objects[n],seed) for n,seed in LEAVES.items()]
    if all(o.get(TAG) for o,_ in obj):return dict(applied=False,reason='already applied')
    assert all(not o.get(TAG) for o,_ in obj)
    mat=_mat(bpy.data.materials['宁荫 · 荷叶 · 薄片26'])
    pairs=[(o,*_adjust(o,seed,mat)) for o,seed in obj]
    stats={}
    for o,mesh,data in pairs:
        stats[o.name]=data
        o[TAG]=o.data.name
        o.data.use_fake_user=True
        o.data=mesh
    return dict(applied=True,leaves=stats,locked_stem_vertices=STEM*len(obj))
