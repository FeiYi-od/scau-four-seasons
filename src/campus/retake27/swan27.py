# SPDX-License-Identifier: GPL-3.0-only
"""Black swans at Ningyin and Hongze. Replacement meshes inside the existing
animated bird hierarchy. Dimensions local to the original waterfowl, metres."""
from math import pi
import json
import numpy as np
import bpy
D=bpy.data
TAG='27 · 翼羽重排'
# Individual relaxed / tucked and flared / curled folded wings. Positions
# measured along the neutral body, independent of view or swimming direction.
PROFILES=[
    (.90,.85,.001, .016, (.75,1.04,.61,.90)),
    (1.20,1.14,.013,-.013,(1.12,.68,1.23,.77)),
    (.84,.97,-.004,.011,(.58,.88,.76,.71)),
    (1.08,1.04,.005,-.011,(.94,.66,1.02,.79))]
def lerp(a,b,f):return a+(b-a)*f

def skin(rings,x,angle):
    axis=rings[:,0,0]
    i=np.clip(np.searchsorted(axis,x),1,len(axis)-1)
    f=np.clip((x-axis[i-1])/(axis[i]-axis[i-1]),0,1)
    q=angle*(44/(2*pi))
    j=np.floor(q).astype(int)
    w=(q-j)[...,None]
    def ring(k):return lerp(rings[k,j%44],rings[k,(j+1)%44],w)
    return lerp(ring(i-1),ring(i),f[...,None])

def patch(name,coords,reverse,shade,fiber,rough,mat):
    m=D.meshes.new(name)
    shape=coords.shape[:-1]
    idx=np.arange(np.prod(shape)).reshape(shape)
    f=np.stack([idx[:,:-1,:-1],idx[:,1:,:-1],idx[:,1:,1:],idx[:,:-1,1:]],-1)
    f[reverse,:,:,:]=f[reverse,:,:,::-1]
    m.from_pydata(coords.reshape(-1,3).tolist(),[],f.reshape(-1,4).tolist())
    m.materials.append(mat)
    m.polygons.foreach_set('use_smooth',np.ones(len(m.polygons),bool))
    def attr(key,typ,field,a):
        x=m.attributes.new(key,typ,'POINT')
        x.data.foreach_set(field,np.ascontiguousarray(a,dtype='f').ravel())
    col=shade[...,None]*np.array([.0153,.0159,.0198,1])
    col[...,3]=1.
    attr('色素','FLOAT_COLOR','color',col)
    attr('纤维','FLOAT_VECTOR','vector',fiber)
    attr('沾水','FLOAT','value',np.clip((.068-coords[...,2])*7.,0,.28))
    attr('羽面粗糙度','FLOAT','value',rough)
    attr('中性体姿','FLOAT_VECTOR','vector',coords)
    m.update()
    return m

def fold(bird,i):
    b=bird.data
    p=np.empty((len(b.vertices),3),dtype='f')
    b.vertices.foreach_get('co',p.ravel())
    rings=p[:2508].reshape(57,44,3)
    xe=rings[0,0,0]
    assert -.42<xe<-.39 and (np.diff(rings[:,0,0])>0).all()
    mat=b.materials[0].copy()
    mat.name='翼羽27 · 干羽与沾水 %d'%i
    bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    bs.inputs['Specular IOR Level'].default_value=(.215,.231,.202,.209)[i]
    bs.inputs['Sheen Weight'].default_value=(.17,.19,.152,.158)[i]
    bs.inputs['Sheen Tint'].default_value=(.082,.084,.105,1)
    for n in mat.node_tree.nodes:
        if n.type=='BUMP':
            n.inputs['Distance'].default_value*=.65
    rng=np.random.default_rng(270321+41*i)
    u=rng.uniform
    curl,flare,tailrise,lean,peaks=PROFILES[i]
    draws=[]
    for side in (-1,1):
        # Smaller shoulder feathers converge behind the neck. The greater
        # coverts spread toward the flank and overlie the tertial roots.
        for row in range(11):
            a=.016+row*.145
            for j in range(13):
                frac=(j+u(-.17,.17)+.47*(row%2))/12.6
                end=.283-frac*(.62 if row<2 else .463)
                span=u(.89,1.11)*(.064+.079*frac)
                w=u(.132,.209)*(.75+.42*frac)
                delta=u(.046,.229)*(.25+.75*np.sin(a*2.1))
                lift=(.0048+.0093*frac)*u(.81,1.29)
                draws.append((side,end,span,a+u(-.037,.037),delta,w,lift,0,0))
        # One bird lifts the inner curl; its partner carries the tips lower.
        # A wide outboard vane rolls over a narrower trailing vane.
        for row in range(6):
            for band in range(3):
                a=.22+.231*row+u(-.064,.064)
                end=xe+.035+.075*band+.024*np.sin(a)+u(-.028,.013)
                span=u(.146,.203)
                lift=u(.008,.020)+.009*(band/2)
                h=(.012+.031*np.sin(a))*peaks[(band+(side>0))%4]*curl*u(.77,1.1)*(1.06,.78,.43)[band]
                draws.append((side,end,span,a,u(-.09,.17),u(.213,.32),lift,h,1))
        # Short down, a continuous tapered band into the sides of the body.
        for row in range(4):
            for j in range(35):
                a=.015+.090*row+u(-.024,.024)
                end=.314-.672*(j+u(-.42,.42))/35
                draws.append((side,end,u(.03,.054),a,u(-.103,.103),u(.069,.119),u(.004,.009),0,2))
    s,end,length,a,delta,width,depth,h,kind=np.asarray(draws).T[:,:,None,None]
    count=len(draws)
    def jitter(lo,hi):return u(lo,hi,(count,1,1))
    t=np.array([0,.135,.25,.395,.51,.61,.71,.797,.855,.90,.938,.966,.985,.996,1.])[None,:,None]
    w=np.array([-1,-.947,-.82,-.58,-.25,-.048,0,.048,.25,.58,.82,.947,1.])[None,None,:]
    long=kind==1
    short=kind==2
    # The half-width follows a rounded outer arc; splits recede from the rim.
    phase=jitter(0,2*pi)
    profile=.016+np.sin(np.pi*t**1.26)**(.438-.08*long)*(.74+.398*t)
    gap=np.exp(-((w-jitter(-.98,.98))/.072)**2)*jitter(.001,.009)
    x=end+length*(1.-t)+profile**3*w*w*(.0014+.001*long-.001*short)
    x+=t**3*profile**3*((.21-.14*short)*gap+(.00044-.00028*short)*np.sin(w*15.+phase+t*7.3)*w*w)
    ang=a+delta*(1.-t)+width*w*profile*(1.+.153*w)+.044*np.sin(t*4.31+phase)*t
    surf=skin(rings,x,ang)
    # Fold is a curved distal crest. Convex transverse curvature, one
    # rolled edge and a recessed terminal edge keep it out of the cone form.
    hinge=jitter(.786,.954)
    crest=np.exp(-((t-hinge)/(.201+.034*np.cos(phase)))**2)*t**.42
    ridge=(1.-.58*w*w*profile)*crest
    twist=profile*h*crest*(.49*w*np.sin(phase)+.17*w*w)
    cannelure=.00077*profile*(w==0)+.00027*np.sin(19*w+phase+14*t)*w*w
    lift=depth*(.38*t+.62*t*t)-.0055*(1.-t)**2
    lift=lift+profile*(cannelure-(.0036+.004*long)*w*w)
    lift+=h*ridge+twist
    lift+=.004*long*t*np.cos(ang)
    y=s*(surf[...,1]+np.cos(ang)*lift+long*flare*t**2*(.006+.014*np.cos(a)))
    z=surf[...,2]+lift*np.sin(ang)+long*h*(.23*ridge+.13*t*t)
    P=np.stack((x,y,z),-1)
    # Dark inner pigment, bleached keratin edges. Fiber coordinates
    # run toward the barb tips from either side of the rachis.
    edge=np.maximum((abs(w))**7,t**11)
    shade=jitter(.69,1.18)*(.62+.33*t+.17*short-.195*long)
    shade=shade*(1.+(1.24-.43*long)*edge+.29*(w==0)+.115*np.sin(w*12+phase+t*5))
    shade*=1.+.064*np.sin((t-.16*abs(w))*93+phase)
    fiber=np.stack(np.broadcast_arrays(w*3,(t-.208*abs(w)*profile)*length*486.,phase*5),-1)
    rough=jitter(.43,.66)+.115*short-.108*long+.052*edge
    wing=patch('27 · 肩羽与卷曲飞羽 %02d'%i,P,s.ravel()<0,shade,fiber,rough,mat)
    # A separate low wedge narrowing to the two central rectrices. It
    # extends past the rear body cone, below the broader, elevated curls.
    count=19
    k=np.linspace(-1,1,count)[:,None,None]
    length=.167-.046*k*k+jitter(-.006,.008)
    end=xe-.071+.067*k*k+jitter(-.005,.005)
    profile=.02+np.sin(pi*t**1.15)**.52
    x=end+length*(1.-t)+.0012*profile**3*w*w
    y=k*(.083-.011*t)+.0154*profile*w+lean*t*t+jitter(-.004,.004)*t
    z=.080-.021*k*k+(.024+.030*t)*t+tailrise*t*t-.015*k*k*t
    z=z+.004*profile*(1-w*w)+jitter(-.004,.004)*t
    P=np.stack((x,y,z),-1)
    shade=jitter(.62,.96)*(.62+.42*t+.48*edge+.132*(w==0))
    fiber=np.stack(np.broadcast_arrays(w*3.6,(t-.17*abs(w)*profile)*68.,k*37.),-1)
    tail=patch('27 · 叠收尾扇 %02d'%i,P,np.ones(count,bool),shade,fiber,jitter(.39,.61)+.073*edge,mat)
    return wing,tail,dict(翼羽=len(draws),卷曲飞羽=int(np.count_nonzero(long)),尾羽=count,
                         末端高度范围=[float(z[:,-1,6].min()),float(z[:,-1,6].max())],
                         上卷系数=curl)

def apply():
    birds=sorted((o for o in D.objects if o.type=='MESH' and o.name.startswith('黑天鹅 · Cygnus atratus')),key=lambda x:x.name)
    assert len(birds)==4,len(birds)
    report={}
    for i,bird in enumerate(birds):
        if TAG not in bird:
            wing,tail,q=fold(bird,i)
            for k,data in [('两湖 · 覆羽与卷曲飞羽',wing),('尾上覆羽 · 弯翘分缕',tail)]:
                obj=next(o for o in bird.children if o.name.startswith(k))
                assert not obj.data.shape_keys
                obj['原羽层网格']=obj.data.name
                obj.data.use_fake_user=True
                obj.data=data
            bird[TAG]=json.dumps(q,ensure_ascii=False)
        report[bird.name]=json.loads(bird[TAG])
    return report
