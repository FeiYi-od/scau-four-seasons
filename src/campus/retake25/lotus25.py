# SPDX-License-Identifier: GPL-3.0-only
"""Macro lotus, using the unused R14 experimental corolla as a starting point.
Independent of the former assembly modules. Coordinates are metres.
Reassign only the two flowering shoots. Stalk, pose, original datablock,
water contact and animated modifier stack are retained.
"""
import bpy
import numpy as np
from math import sin,cos,sqrt,exp,pi,tau
from random import Random
from mathutils import Vector as V
D=bpy.data
TAG='宁荫·花器25'
def tint(c,f):return tuple(v*f for v in c)
def blend(a,b,t):return tuple(x+t*(y-x) for x,y in zip(a,b))

class Bloom:
    def __init__(self,source,stalk=2422):
        assert min(len(source.vertices),len(source.polygons))>stalk
        self.xyz=data(source.vertices)[:stalk].tolist()
        self.colors=data(source.color_attributes['色素'].data,'color',4)[:stalk].tolist()
        self.fibres=[(0.,0.,0.)]*stalk
        self.faces=[]
        for p in source.polygons:
            if max(p.vertices)>=stalk:break
            self.faces.append(tuple(p.vertices))
        assert len(self.faces)==22*48+112*8
        self.slots=['荷叶'];self.indices=[0]*len(self.faces)
    def surface(self,nu,nv,evalfn,key,cyclic=False,flip=False):
        if key not in self.slots:self.slots.append(key)
        slot=self.slots.index(key); off=len(self.xyz); n=nu if cyclic else nu+1
        for i in range(nv+1):
            for j in range(n):
                p,c=evalfn(j/nu,i/nv)
                self.xyz.append(tuple(p));self.colors.append((*c,1.));self.fibres.append((0.,0.,0.))
        for i in range(nv):
            k=off+i*n
            for j in range(nu):
                a=k+j;b=k+(j+1)%n
                self.faces.append((a,a+n,b+n,b) if flip else (a,b,b+n,a+n))
                self.indices.append(slot)
    def ball(self,ctr,r,col,key,seg=10,lat=6):
        x,y,z=ctr;a,b,c=r
        def fn(u,v):
            t=pi*(v-.5)*.99998;w=tau*u
            return (x+a*cos(w)*cos(t),y+b*sin(w)*cos(t),z+c*sin(t)),col
        self.surface(seg,lat,fn,key,True)

    def filament(self,control,radii,inks):
        # One continuous ring mesh, including the anther and connective.
        # Cubic Hermite centerline, parallel transported local profile.
        v=list(map(V,control))
        coords=[]; sizes=[]; cols=[]
        for i in range(len(v)-1):
            a,b=v[i:i+2]; step=(b-a).length
            da=(b-v[max(0,i-1)]).normalized()*step
            db=(v[min(len(v)-1,i+2)]-a).normalized()*step
            for t in (0.,.5):
                s=t*t*(3.-2.*t)
                coords.append(a*(1-s)+b*s+da*(t*(1-t)**2)-db*(t*t*(1-t)))
                sizes.append(radii[i]+(radii[i+1]-radii[i])*s)
                cols.append(blend(inks[i],inks[i+1],s))
        coords.append(v[-1]);sizes.append(radii[-1]);cols.append(inks[-1])
        axis=V((1.,0.,0.));basis=[]
        for i,p in enumerate(coords):
            tangent=(coords[min(i+1,len(coords)-1)]-coords[max(0,i-1)]).normalized()
            if abs(tangent.dot(axis))>.95:axis=V((0.,1.,0.))
            b=tangent.cross(axis).normalized();axis=b.cross(tangent)
            basis.append((axis,b))
        def fn(u,t):
            n=round(t*(len(coords)-1));a,b=basis[n]
            # Flatter, paired pollen sacs, with a shallow furrow.
            ph=tau*u; intensity=sin(pi*min(1.,max(0.,(n-4)/5.)))
            r=sizes[n]*(1+.17*intensity*cos(2*ph))
            return coords[n]+a*(r*cos(ph))+b*(r*sin(ph)),tint(cols[n],1-.20*intensity*sin(ph)**6)
        self.surface(8,len(coords)-1,fn,'花托',True)
    def mesh(self,name,materials):
        m=D.meshes.new(name)
        m.from_pydata(self.xyz,[],self.faces)
        for part in self.slots:m.materials.append(materials[part])
        m.polygons.foreach_set('material_index',np.array(self.indices,'i'))
        m.polygons.foreach_set('use_smooth',np.ones(len(self.faces),'?'))
        for attr,dtype,key,items in [('色素','FLOAT_COLOR','color',self.colors),('纤维','FLOAT_VECTOR','vector',self.fibres)]:
            arr=np.asarray(items,dtype='f')
            assert np.isfinite(arr).all() and len(arr)==len(m.vertices)
            m.attributes.new(name=attr,type=dtype,domain='POINT').data.foreach_set(key,arr.ravel())
        m.update()
        return m

def data(items,field='co',n=3,dtype='f'):
 buf=np.empty(len(items)*n,dtype=dtype);items.foreach_get(field,buf)
 return buf.reshape(-1,n)
def smooth(q):
 v=min(1,max(0,q));return v*v*(3-2*v)

def flower(m,materials):
 old=data(m.vertices);z=old[48*22:49*22,2].mean().item()
 stage='bud' if 'bud' in m.name else 'open'
 seed=44 if stage=='bud' else 57
 G=Bloom(m)
 R=Random(seed);R.uniform(-.26,.26);R.uniform(-.19,.19)
 angle=R.random()*tau;lean=R.uniform(-.31,.31) if stage!='bud' else -.31
 co,si=cos(lean),sin(lean)
 def P(x,y,h):return (x*co+h*si,y,z+h*co-x*si)
 def Q(r,a,h):return P(r*cos(a),r*sin(a),h)
 G.ball(P(0,0,.004),(.0112,.0112,.009),(.134,.202,.037),'荷叶',18,10)
 R=Random(1654+seed);u=R.uniform
 closed=stage=='bud';half=stage=='half';pod=stage=='pod'
 n=14 if closed else 22
 if not closed:R.choice((20,21,22,23))  # Preserve the phase of the reference random sequence.
 base=(.847,.605,.644);wine=(.603,.009,.111)
 if not pod:
  for j in range(n):
   p=(j-4)/(n-5);sepal=j<4
   a=angle+j*2.399963+u(-.09,.09)
   if sepal:a=angle+pi*.5*j+u(-.087,.087)
   phase=u(-pi,pi);q=u(-pi,pi)
   # A spiral from the exterior scooped blades to the upright inner series.
   incl=-.045+1.04*p**1.66+u(-.094,.091) if not sepal else u(-.31,.051)
   if half:incl=.66+.49*(incl+.11)
   L=u(.055,.068) if sepal else (.097-.025*p*p)*u(.90,1.075)
   W=u(.014,.019) if sepal else (.026-.005*p*p)*u(.9,1.07)
   twist=u(-.19,.20);curl=u(-.27,.23);turn=u(-.22,.19);asym=u(-.16,.16)
   endroll=u(-.014,.013);basebend=u(.09,.32)
   height=u(.027,.047) if sepal else (.068+.011*p)*u(.935,1.07)
   shade=u(.78,1.28);grade=u(.63,.88);old_sepal=j in (0,3)
   rim=u(.21,.51);width=u(.47,.68);veins=u(11.6,17.1)
   def petal(U,t):
    k=U*2-1;t=.48*t+.52*(.5-.5*cos(pi*t))
    # Broad shoulders, variable asymmetry and a very small terminal beak.
    s=.005+max(0,sin(pi*t**1.09))**width
    s*=1-.38*t**14 if j%4 else 1-.13*t**12
    s*=.87+.21*t
    rib=k*(veins+.55*cos(3*t+phase))+.63*sin(4*k+2*t+q)+.32*cos(k*5+phase+t)
    seam=exp(-9*sin(rib)**2)
    if closed:
     # Curved sepals partly peel away at maturity; the inner tepals meet at the beak.
     h=height*t+j*.00016
     f=min(.998,(h+.002)/.083)
     span=.026*sin(pi*f**.92)**.71*(1-.18*f)
     span+=s*(.0037-j*.00040+.0014*k-.00087*k*k)
     if sepal:span+=.009*t**4
     ang=a+.22*f+k*(1.13 if sepal else .98)*s**.62
     pos=Q(span,ang,h+.0019*k*s*sin(3*t+phase))
    else:
     # Variable taper and oblique apices. The transverse cup is orthogonal to the local tangent.
     th=a+turn*t*t+.024*sin(pi*t+q)*t
     r=.006+.005*(1-(1-t)**6)+L*t*cos(incl)
     h=.002+.00039*j+L*(t*sin(incl)-basebend*t*t*(1-t))
     h+=endroll*t**6+.0021*t*t*sin(5*t+phase)
     r+=curl*.022*t**3
     side=W*k*s*(1+asym*k+.037*sin(8*t+phase)+.015*sin(20*t+q)*k**4)
     cross=W*s*(rim*k*k+twist*k*(.26+t)+.067*sin(5*k+phase+t)*t)
     cross+=s*(.00019*seam+.00074*cos(13*t+q+5*k)*k**4+.00049*sin(16*k+phase+t))
     cross+=.00056*t*t*k**4*s*sin(25*t+q+4*k)
     # Long sidewalls, one edge rolling into the next petal, never a flat fan.
     r-=sin(incl)*cross+.11*W*k*k*s
     h+=cos(incl)*cross
     h+=.00108*t*t*s*sin(14*t+q+4*k)*k**4+.0015*sin(5*k+phase)*s*t
     pos=P(r*cos(th)-side*sin(th),r*sin(th)+side*cos(th),h)
    mod=.023*cos(3*k+phase)+.041*sin(7*k+q)+.049*sin(rib+phase)+.014*cos(rib*4)
    tip=smooth((t+mod*s-grade)/(.997-grade))
    pigment=.043+.115*t+.51*tip+.26*t**15+.146*seam*t+.074*k**6
    if closed:pigment=.12+pigment*.85+.26*t
    c=blend(base,wine,min(.985,max(.012,shade*(pigment+mod*.34))))
    if sepal:c=blend((.044,.102,.008),c,smooth((t-.05)/(.91 if closed else .58)))
    else:c=blend((.892,.525,.061),c,smooth(t/.36))
    if old_sepal:c=blend(c,(.252,.083,.017),.48*smooth((t-.934)/.069))
    return pos,c
   off=len(G.xyz);nu,nv=(48,56)
   G.surface(nu,nv,petal,'花被',False,not closed)
   for k in range(nv+1):
    for i in range(nu+1):
     t=k/nv;vv=.48*t+.52*(.5-.5*cos(pi*t))
     side=2*i/nu-1
     G.fibres[off+k*(nu+1)+i]=(side*(17+7*sin(pi*vv))+.93*cos(2*side+phase+vv),vv*4.9,1+2.14*j)
 if not closed:
  # The flat green centre is doubly curved, with stigmas recessed in a spongy face.
  rc=(.03 if pod else .0151)*u(.94,1.09);H=.044 if pod else .0342
  ring=[];count=R.randint(18,24)
  for j in range(count):
   ang=angle+2.399963*j+u(-.089,.084)
   r=rc*sqrt((j+.26)/count)*u(.806,.889)
   ring.append((r*cos(ang),r*sin(ang),rc*u(.057,.088),u(.75,1.04)))
  def top(x,y):
   t=(x*x+y*y)/rc**2
   return H+rc*(.091*(1-t)+.010*cos(6*x/rc+phase0)*sin(4*y/rc))
  phase0=R.random()*tau
  body=(.161,.284,.03) if pod else (.748,.323,.003)
  upper=(.197,.31,.029) if pod else (.319,.486,.027)
  F=[(.001,0),(.27,.10),(.37,.23),(.61,.52),(.89,.81),(.997,.946),(1,.988),(.984,1)]
  nface=47
  def disk(a,v):
   a*=tau;j=round(v*(len(F)-1+nface))
   if j<len(F):r,h=F[j]
   else:r=F[-1][0]*(1-.999*(j-len(F)+1)/nface);h=1
   rad=rc*r*(1+.015*sin(3*a+phase0)+.014*cos(5*a+2*h))
   x,y=rad*cos(a),rad*sin(a)
   hh=h*top(x,y);c=blend(body,upper,smooth((h-.87)/.14))
   if h==1:
    d2=min(((x-i)**2+(y-k)**2)/(w*w) for i,k,w,_ in ring)
    hh+=rc*(-.072*exp(-d2*.99)+.012*exp(-(sqrt(d2)-1.27)**2*2.9))
    c=blend(upper,(.218,.161,.007),.85*exp(-d2*.91))
   return P(x,y,hh),tint(c,.93+.056*sin(9*a+3*h)*r)
  G.surface(110,len(F)-1+nface,disk,'花托',True)
  for i,j,w,k in ring:
   size=w*(.68 if pod else .39)
   G.ball(P(i,j,top(i,j)-rc*(.023 if pod else .019)),(size,size,w*.57),tint((.066,.039,.002) if not pod else (.193,.207,.033),k),'花托',9,6)
  if not pod:
   # A bent filament, darker pollen-bearing anther and a narrow incurved connective.
   N=197
   for j in range(N):
    a=j*2.399963+u(-.12,.12);v=(j+.5)/N
    r0=u(.0076,.0104);r=rc+.002+.0106*v+u(-.001,.002)
    h=H+u(-.0051,.0063)-.004*v+.0011*sin(3*a)
    twist=u(-.29,.24);lean=u(-.19,.17);w=u(.00029,.00051)
    dark=tint((.91,u(.36,.572),.012),u(.72,.98));cream=(.79,u(.57,.701),.25)
    c=[Q(r0,a,.009),Q(.012+v*.003,a+twist*.31,.016),Q(r-.004,a+twist*.82,h-.011),
       Q(r-.002,a+twist,h-.0055),Q(r,a+twist+lean*.37,h-.0018),
       Q(r-.00084,a+twist+lean*.51,h+.00033),Q(r-.00197,a+twist+lean*.55,h+.00164)]

    base_stamen=(.818,.506,.027)
    G.filament(c,[w,w*.74,w*.76,w*1.66,w*.87,w*1.15,w*.10],
               [base_stamen,base_stamen,dark,dark,dark,cream,cream])
 mesh=G.mesh(m.name+' · 微距25',materials)
 assert np.array_equal(old[:2422],data(mesh.vertices)[:2422])
 mesh[TAG]=True;mesh['原型']=m.name;mesh['花被片数']=n
 return mesh


def _material(source,petal=False):
    """Keep the plant's inherited fibre and wax fields, but decouple backlight."""
    mat=source.copy();mat.name=source.name+' · 微距25'
    tree=mat.node_tree
    p=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    t=next(n for n in tree.nodes if n.type=='BSDF_TRANSLUCENT')
    for n in tree.nodes:
        if n.type in ('BSDF_PRINCIPLED','BSDF_TRANSLUCENT','OUTPUT_MATERIAL','MIX_SHADER'):
            n.location.x+=960
    X=p.location.x-940
    def node(kind,dx,dy,label):
        n=tree.nodes.new('ShaderNode'+kind);n.location=(X+dx,dy);n.label=label
        return n
    link=tree.links.new
    for n in tree.nodes:
        if n.label=='基生渐厚':
            n.inputs[3].default_value=.10;n.inputs[4].default_value=.505
        if n.label=='组织表面散射':
            n.inputs[3].default_value=.38 if petal else .45
            n.inputs[4].default_value=.62 if petal else .67
        if n.type=='BUMP':
            n.inputs['Strength'].default_value*=.66 if petal else .45
    p.inputs['Specular IOR Level'].default_value=.24 if petal else .19
    p.inputs['Sheen Weight'].default_value=.071 if petal else .027
    if petal:
        # Independently modulate thickness along the petal's fine vascular tracks.
        attr=node('Attribute',0,-580,'每瓣纤维');attr.attribute_name='纤维'
        vec=node('VectorMath',192,-580,'顺脉走向');vec.operation='MULTIPLY'
        vec.inputs[1].default_value=(1.24,.55,.42)
        link(attr.outputs['Vector'],vec.inputs[0])
        noise=node('TexNoise',376,-580,'微脉')
        noise.inputs['Scale'].default_value=.72
        noise.inputs['Detail'].default_value=2.1
        noise.inputs['Distortion'].default_value=.14
        link(vec.outputs[0],noise.inputs[0])
        tint=node('ValToRGB',555,-620,'薄缘透射')
        link(noise.outputs[0],tint.inputs[0]);cr=tint.color_ramp
        cr.elements[0].position=.25;cr.elements[0].color=(.73,.48,.58,1)
        cr.elements[1].position=.65;cr.elements[1].color=(1.,.992,.975,1)
        trans=node('MixRGB',745,-270,'光穿花被');trans.blend_type='MULTIPLY'
        trans.inputs[0].default_value=.78
        link(p.inputs['Base Color'].links[0].from_socket,trans.inputs[1])
        link(tint.outputs[0],trans.inputs[2]);link(trans.outputs[0],t.inputs[0])
        relief=node('Bump',740,-935,'高光细脉')
        relief.inputs['Strength'].default_value=.31
        relief.inputs['Distance'].default_value=.000081
        link(p.inputs['Normal'].links[0].from_socket,relief.inputs['Normal'])
        link(noise.outputs[0],relief.inputs['Height']);link(relief.outputs[0],p.inputs['Normal'])
        link(relief.outputs[0],t.inputs['Normal'])
    mat[TAG]=True
    return mat

def _pads(collection):
    # Peltate blades below the flower. Use four different mature rhizome offshoots
    # rooted on the actual lake, with their original animation. No camera constraints.
    sites=[(3,-461.78,219.69,.94,1.03),(10,-461.91,220.17,1.06,4.73),
           (17,-461.54,220.42,.98,3.06),(7,-460.87,219.88,.86,1.79)]
    made=0
    for n,x,y,sz,a in sites:
        key='荷叶·True·%02d'%n
        src=next((o for o in collection.objects if o.data and o.data.name==key),None)
        if not src or any((o.location.x-x)**2+(o.location.y-y)**2<.067 for o in collection.objects):
            continue
        o=src.copy();o.name='宁荫 · 嫩浮叶25 · %02d'%n
        o.location=(x,y,-.55);o.rotation_euler.z=a;o.scale=(sz,sz*.978,.78)
        o[TAG]='浮叶';collection.objects.link(o);made+=1
    return made

def apply(pads=True):
    """Retain original meshes as fake users. Call restore() to return to the old heads."""
    group=D.collections.get('夏 · 莲塘')
    assert group,'夏 · 莲塘 collection is required'
    plants=sorted([o for o in group.objects if o.name.startswith('莲 · 单株 · ') and o.type=='MESH' and not o.data.get(TAG)],key=lambda o:o.name)
    result={}
    if plants:
        source={part:next(m for o in plants for m in o.data.materials if m and m.name=='宁荫 · '+part) for part in ('花被','花托','荷叶')}
        mats={'荷叶':source['荷叶'],'花被':_material(source['花被'],True),'花托':_material(source['花托'])}
        pairs=[(o,flower(o.data,mats)) for o in plants]
        for o,m in pairs:
            o[TAG]=o.data.name;o[TAG+'保留']=o.data.use_fake_user
            o.data.use_fake_user=True;o.data=m
            result[o.name]=(len(m.vertices),len(m.polygons))
    if pads:result['浮叶']=_pads(group)
    print('LOTUS25',result,flush=True)
    return result

def restore():
    group=D.collections.get('夏 · 莲塘')
    for o in tuple(group.objects):
        old=o.get(TAG)
        if old=='浮叶':
            group.objects.unlink(o)
        elif old and old in D.meshes:
            o.data=D.meshes[old];o.data.use_fake_user=bool(o[TAG+'保留'])
            del o[TAG];del o[TAG+'保留']
