# SPDX-License-Identifier: GPL-3.0-only
"""Editable riparian assets for Blender 5.2. No external maps.
World Z=0 is the still-water line. All colours are in scene-linear space.
Public entry points: lotus, lotus_patch, reed_clump, swan.
"""
import bpy
import numpy as np
from mathutils import Vector as V
from math import pi,tau,sin,cos,exp,sqrt,atan2
from random import Random
D=bpy.data

def tint(c,f): return (c[0]*f,c[1]*f,c[2]*f)
def blend(a,b,t):return (a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t)
def _mat(key):
    if key=='湖光' and D.materials.get(key): return D.materials[key]
    name='宁荫 · '+key
    mat=D.materials.get(name)
    if mat:return mat
    # roughness, thin tissue transmittance, surface scale, relief height, swatch
    r,tr,f,h,col={
        '花被':(.52,.46,760,.00011,(.9,.29,.47)),
        '荷叶':(.65,.23,335,.00032,(.065,.23,.037)),
        '花托':(.56,.15,580,.00019,(.76,.48,.03)),
        '翼羽':(.67,0,520,.000165,(.021,.021,.026)),
        '角质':(.41,0,550,.00014,(.58,.018,.037)),
        '眼':(.14,0,0,0,(.007,.004,.009)),
        '露':(.041,0,0,0,(1,1,1)),
        '湖光':(.11,0,0,0,(.05,.12,.08))
    }[key]
    mat=D.materials.new(name);mat.use_nodes=True;mat.diffuse_color=(*col,1)
    t=mat.node_tree;p=t.nodes.get('Principled BSDF');out=t.nodes['Material Output']
    p.location=(0,80);out.location=(520,80)
    p.inputs['Roughness'].default_value=r
    def node(kind,x,y):
        n=t.nodes.new('ShaderNode'+kind);n.location=x,y;return n
    def link(a,i,b,j): t.links.new(a.outputs[i],b.inputs[j])
    if key in ('露','湖光'):
        p.inputs['IOR'].default_value=1.333
        p.inputs['Base Color'].default_value=(*col,1)
        p.inputs['Transmission Weight'].default_value=1 if key=='露' else .38
        return mat
    base=node('VertexColor',-870,480);base.layer_name='色素';source=base
    if f:
        uv=node('TexCoord',-1310,0)
        fine=node('TexNoise',-830,-220);link(uv,'Object',fine,0)
        fine.inputs['Scale'].default_value=f;fine.inputs['Detail'].default_value=3
        bump=node('Bump',-300,-180);link(fine,0,bump,'Height');link(bump,0,p,'Normal')
        bump.inputs['Distance'].default_value=h;bump.inputs['Strength'].default_value=.53
        patch=node('TexNoise',-1000,130);link(uv,'Object',patch,0)
        patch.inputs['Scale'].default_value=14 if key=='荷叶' else 87;patch.inputs['Detail'].default_value=5
        rng=node('MapRange',-745,160);link(patch,0,rng,0)
        rng.inputs[3].default_value=.48;rng.inputs[4].default_value=1.51
        source=node('MixRGB',-430,370);source.inputs[0].default_value=.76;source.blend_type='MULTIPLY'
        link(base,0,source,1);link(rng,0,source,2)
    if key in ('翼羽','花被'):
        bird=(key=='翼羽')
        basis=node('Attribute',-1200,-590);basis.attribute_name='纤维'
        micro=node('TexNoise',-855,-590);link(basis,'Vector',micro,'Vector')
        micro.inputs['Scale'].default_value=1;micro.inputs['Detail'].default_value=2.8
        micro.inputs['Distortion'].default_value=.17 if bird else .095
        relief=node('Bump',-288,-550);link(micro,0,relief,'Height');link(bump,0,relief,'Normal')
        relief.inputs['Distance'].default_value=.00046 if bird else .00012
        relief.inputs['Strength'].default_value=.42 if bird else .43;link(relief,0,p,'Normal')
        values=node('MapRange',-620,-720);link(micro,0,values,0)
        values.inputs[3].default_value=.31 if bird else .62;values.inputs[4].default_value=1.71 if bird else 1.31
        strands=node('MixRGB',-230,512);strands.inputs[0].default_value=1;strands.blend_type='MULTIPLY'
        link(source,0,strands,1);link(values,0,strands,2);source=strands
    link(source,0,p,0)
    if key=='翼羽':
        # High roughness in the down, satin on the long folded vanes.
        satin=node('Attribute',-820,785);satin.attribute_name='羽面粗糙度'
        gloss=node('MapRange',-533,812);link(satin,'Fac',gloss,0)
        gloss.inputs[3].default_value=.45;gloss.inputs[4].default_value=.87
        link(gloss,0,p,'Roughness')
        p.inputs['Sheen Weight'].default_value=.19
        p.inputs['Sheen Tint'].default_value=(.077,.086,.123,1)
        p.inputs['Specular IOR Level'].default_value=.162
        # Dry distal barbs intersperse glossy damp clumps along the waterline.
        wet=node('Attribute',-794,1021);wet.attribute_name='沾水'
        link(wet,'Fac',p,'Coat Weight')
        p.inputs['Coat IOR'].default_value=1.333
        p.inputs['Coat Roughness'].default_value=.265
        link(relief,0,p,'Coat Normal')
    if key=='荷叶':
        # Discontinuous chlorophyll and scattered pale scars, not a uniform radial coating.
        n=node('TexNoise',-945,-590);link(uv,'Object',n,0)
        n.inputs['Scale'].default_value=73;n.inputs['Detail'].default_value=5.4
        n.inputs['Distortion'].default_value=.55
        rr=node('ValToRGB',-630,-578);link(n,0,rr,0)
        ramp=rr.color_ramp;ramp.elements[0].position=.26;ramp.elements[0].color=(.63,.81,.64,1)
        ramp.elements[1].position=.73;ramp.elements[1].color=(2.68,1.16,.78,1)
        ramp.elements.new(.64).color=(1.02,1.11,1.17,1)
        speck=node('MixRGB',-218,566);speck.blend_type='MULTIPLY';speck.inputs[0].default_value=.79
        link(source,0,speck,1);link(rr,0,speck,2);link(speck,0,p,0)
    if key=='花被':
        p.inputs['Sheen Weight'].default_value=.12
        p.inputs['Sheen Tint'].default_value=(.80,.51,.48,1)
    if tr:
        p.inputs['Specular IOR Level'].default_value=.155 if key=='荷叶' else .21
        lt=node('BsdfTranslucent',0,-560);link(source,0,lt,0)
        mix=node('MixShader',300,0);mix.inputs[0].default_value=tr
        link(p,0,mix,1);link(lt,0,mix,2);link(mix,0,out,0)
    return mat

class _Geometry:
    def __init__(self):
        self.xyz=[];self.faces=[];self.colors=[];self.slots=[];self.indices=[];self.fibres=[];self.gloss=[];self.down=.58
    def surface(self,nu,nv,evalfn,key,cyclic=False,flip=False):
        if key not in self.slots:self.slots.append(key)
        slot=self.slots.index(key);off=len(self.xyz)
        n=nu if cyclic else nu+1
        for i in range(nv+1):
            for j in range(n):
                p,c=evalfn(j/nu,i/nv)
                if key=='翼羽':self.gloss.append(self.down+.064*cos(off*1.199)+.086*(.5-i/nv))
                elif self.gloss:self.gloss.append(0.)
                if key=='翼羽' and not cyclic:
                    u=j/nu-.5;v=i/nv
                    self.fibres.append((u*4,(v-.36*abs(u))*(56 if nu>4 else 13),off*.074))
                elif key=='翼羽':self.fibres.append((sin(tau*j/nu)*79,i/nv*38+2*cos(tau*j/nu*9),off*.013))
                elif key=='花被':
                    u=j/nu-.5;v=i/nv
                    self.fibres.append((u*49*(.63+.37*sin(v*pi)),2*v,off*.01))
                else:self.fibres.append((0,0,0))
                self.xyz.append(p);self.colors.append((*c,1))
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
    def tube(self,coords,rads,col,key='荷叶',sides=6):
        path=list(map(V,coords));basis=[];l=len(path)-1
        axis=V((1,0,0)) if abs((path[1]-path[0]).normalized().x)<.88 else V((0,1,0))
        for i,r in enumerate(rads):
            f=(path[min(i+1,l)]-path[max(i-1,0)]).normalized()
            b=f.cross(axis).normalized();axis=b.cross(f)
            basis.append((axis*r,b*r))
        def fn(u,v):
            i=round(v*l);a,b=basis[i];t=tau*u
            return path[i]+a*cos(t)+b*sin(t),col
        self.surface(sides,l,fn,key,True)
    def mesh(self,name):
        m=D.meshes.new(name)
        m.from_pydata(self.xyz,[],self.faces)
        for s in self.slots:m.materials.append(_mat(s))
        m.polygons.foreach_set('material_index',np.asarray(self.indices,dtype=np.int32))
        m.polygons.foreach_set('use_smooth',np.ones(len(self.faces),dtype=np.bool_))
        cl=m.color_attributes.new(name='色素',type='FLOAT_COLOR',domain='POINT')
        cl.data.foreach_set('color',np.asarray(self.colors,dtype=np.float32).ravel())
        if '翼羽' in self.slots or '花被' in self.slots:
            attr=m.attributes.new(name='纤维',type='FLOAT_VECTOR',domain='POINT')
            attr.data.foreach_set('vector',np.asarray(self.fibres,dtype=np.float32).ravel())
        if self.gloss:
            # A vertex field follows the mesh through head gestures and swimming.
            wet=m.attributes.new(name='沾水',type='FLOAT',domain='POINT')
            xx,yy,zz=np.asarray(self.xyz,dtype=np.float32).T
            water=np.clip((.083-zz+.007*np.sin(636*xx+213*yy))/.046,0,1)
            wet.data.foreach_set('value',(.29*water*(.72+.23*np.cos(312*yy+457*xx+512*zz))).astype(np.float32))
            sheen=m.attributes.new(name='羽面粗糙度',type='FLOAT',domain='POINT')
            sheen.data.foreach_set('value',np.asarray(self.gloss,dtype=np.float32))
        m.update()
        return m

def _obj(mesh,name,x,y,angle=0,scale=1):
    o=D.objects.new(name,mesh)
    bpy.context.collection.objects.link(o)
    o.location=x,y,0;o.rotation_euler.z=angle;o.scale=(scale,scale,scale)
    return o

def _breeze(obj,seed,amt=.02):
    # Secondary movement about the waterline, phased with incident gusts.
    rng=Random(seed);p=rng.random()*tau;a=rng.uniform(.8,1.13)
    for f in range(1,255,11):
        t=f*.052
        obj.delta_rotation_euler.x=amt*(.26*sin(2*t+p)+.56*cos(t*.91+.5)+.2*sin(3*t*a+p))
        obj.delta_rotation_euler.y=amt*(.54*sin(t*a+p)+.29*sin(t*2.4+p))
        obj.keyframe_insert(data_path='delta_rotation_euler',frame=f)

def _stalk(g,z,rng,c=(.09,.19,.018),radius=.005):
    offset=rng.uniform(-.26,.26);offset2=rng.uniform(-.19,.19)
    # A nearly straight upper internode carrying the bloom, with a widening collar.
    rr=Random(int(offset*1e6));phase=rr.random()*tau;flower=radius>.0058
    def stalk_point(v):
        u=1-v
        x=offset*u+(.016 if flower else .033)*sin(pi*u)*(1+.24*cos(phase+u*5))
        y=offset2*u+.019*sin(pi*u)*(1+.56*cos(phase+u*4))
        return V((x,y,-.71+(z+.71)*v))
    def width(v):return radius*(1.20-.43*v+.021*cos(v*17+phase)+.62*v**60)
    def stem(u,v):
        t=u*tau+.48*v
        r=width(v)*(1+.02*cos(7*t+phase)+.008*cos(13*t+v*5))
        p=stalk_point(v)+V((cos(t)*r,sin(t)*r,0))
        col=blend((.032,.079,.012),c,.28+.68*v)
        col=blend(col,(.153,.181,.026),.29*v**5+.18*(1+sin(6*t+phase)))
        return p,tint(col,.91+.125*sin(7*t+phase)+.08*cos(5*t+v*12))
    g.surface(22 if flower else 12,48 if flower else 25,stem,'荷叶',True)
    if flower:
        for _ in range(112):
            v=rr.uniform(.53,.991);t=rr.random()*tau
            d=V((cos(t),sin(t),0));p=stalk_point(v)+d*width(v)
            h=rr.uniform(.00044,.00131)
            g.tube([p-d*.00033,p+d*.00028,p+d*h+V((0,0,-h*.45))],
                   [.00076,.00051,.00006],rr.choice([(.124,.142,.026),(.087,.106,.012),(.172,.208,.059)]),'荷叶',4)

def _blade(seed,high):
    rng=Random(seed);g=_Geometry()
    R=rng.uniform(.155,.302);floating=(seed%7 in (0,3))
    z=.012 if floating else rng.uniform(.18,.64)
    _stalk(g,z,rng,radius=.0052)
    w=rng.uniform(.81,1.02);p=rng.random()*tau;q=rng.random()*tau
    vein=rng.randint(16,21);tilt=rng.uniform(.10,.68) if not floating else .017
    cup=rng.uniform(.11,.4) if not floating else .025
    wr=.172 if not floating else .022
    color=rng.choice([(.054,.19,.035),(.042,.143,.046),(.093,.228,.047),(.127,.246,.026),(.036,.115,.028)])
    if seed%11==0:color=(.24,.225,.023)
    def pos(t,f):
        tt=t+.034*sin(5*t+q)*f+.04*sin(3*t+p)
        edge=1+(.034*cos(8*t+p)+.068*cos(3*t+q)+.016*sin(16*t+q))*f**2
        edge+=f**5*(.01*cos(33*t+p)+.005*sin(29*t+q))
        if seed%3!=1:edge-=.103*exp(-142*(1-cos(t-q)))*f**5
        r=R*f*edge
        dz=wr*f**2*(.74*sin(3*t+p)+.42*cos(5*t+q)+.11*sin(9*t+p)+.023*sin(23*t-q))
        dz+=.0062*(1-cos(vein*t))*f**1.24
        dz+=wr*(.042*sin(t*14+p-2*f)*f**2+.036*cos(18*t+q+f*5)*f**3)
        dz-=wr*.97*f**3*exp(-4*(1-cos(t-p)))
        return (r*cos(tt),r*w*sin(tt),z+R*(tilt*f*cos(tt)+cup*(.46*f+.54*f**1.58)+dz))
    def blade(u,v):
        f=.002+.998*v;t=u*tau;c=tint(color,.94+.153*sin(t*3+q+f)+.087*sin(5*t+8*f)+.067*cos(t*vein))
        spot=.079*(sin(17*t+13*f)+.68*cos(23*t-22*f)+sin(5*t+q))
        if v>.74 and spot>.07:c=blend(c,(.32,.197,.043),min(.75,4*(spot-.07))*min(1,(v-.74)*5.5))
        c=blend(c,(.195,.30,.108),.13*exp(-6.1*(1-cos(vein*t))))
        if f<.09:c=blend(c,(.36,.42,.088),1-f/.09)
        if v>.93 and seed%3==0:c=blend(c,(.23,.136,.018),(v-.93)*(.4+.39*sin(6*t))*7.9)
        return pos(t,f),c
    g.surface(vein*(12 if high else 6),28 if high else 13,blade,'荷叶',True,True)
    if high or seed%3:
        for j in range(vein):
            t=tau*j/vein
            for s in [0,-1,1]:
                ff=[.018,.11,.21,.35,.48,.6,.71,.82,.91,.975] if s==0 else [.48,.6,.71,.82,.91,.975]
                coords=[]
                for f in ff:
                    v=pos(t+s*.21*(f-.48),f)
                    coords.append((v[0],v[1],v[2]-.00028))
                g.tube(coords,[(.00125 if not s else .00063)*(1-.7*f) for f in ff],
                       blend(color,(.255,.31,.064),.6),'荷叶',4)
        for j in range(rng.randint(3,11)):
            r=rng.uniform(.0009,.0035);x,y,h=pos(rng.random()*tau,rng.uniform(.04,.79))
            g.ball((x,y,h+.54*r),(r,r,r*.85),(.96,.99,.99),'露',8,5)
    return g.mesh('莲 · 盾状浮叶' if floating else '莲 · 放射立叶')

def _flower(z,seed,stage='open',high=True):
    if stage not in ('open','bud','half','pod'):raise ValueError('Use open, bud, half or pod')
    rng=Random(seed);g=_Geometry()
    _stalk(g,z,rng,radius=.0061)
    angle=rng.random()*tau;lean=rng.uniform(-.31,.31) if stage!='bud' else -.31
    def P(x,y,h):
        return (x*cos(lean)+h*sin(lean),y,z+h*cos(lean)-x*sin(lean))
    # Staggered whorls. Pointed petals, rolled rims, apical pigment and fine veins.
    g.ball(P(0,0,.004),(.0116,.0116,.010),(.187,.245,.042),'荷叶',18,10)
    deep=rng.choice([(.82,.052,.184),(.84,.096,.344),(.89,.016,.119),(.81,.26,.42)])
    ivory=(.97,.791,.695);bud=stage=='bud'
    if stage!='pod':
        params=[(4,.054,.019,.13),(8,.091,.029,.218),(8,.085,.028,.515),(6,.064,.024,.816)]
        if bud:params=[(4,.048,.014,1.28),(6,.067,.017,1.42),(5,.069,.011,1.39)]
        for i,(cnt,L,W,a) in enumerate(params):
            phase=angle+i*2.39996
            for j in range(cnt):
                t=phase+tau*(j+rng.uniform(-.064,.064))/cnt
                alpha=a+rng.uniform(-.224,.232)
                if stage=='half':alpha=alpha*.42+.803
                length=L*rng.uniform(.94,1.11)
                width=W*rng.uniform(.97,1.25)
                twist=rng.uniform(-.42,.54)
                curl=rng.uniform(.255,.51)
                skew=rng.uniform(-.31,.38)
                frill=rng.uniform(-.15,.17)
                point=rng.uniform(.77,1.26)
                asym=rng.uniform(-.16,.16)
                pigment=tint(deep,rng.uniform(.83,1.05))
                def petal(u,v):
                    k=2*u-1
                    s=(.007+sin(pi*(v**point))**(.573+.08*sin(t)))
                    side=width*(k*s*(1+asym*k+.061*sin(v*9+t)) + (0 if bud else skew*v*v))
                    # Convex, closed petals in the bud and recurved outer ones at anthesis.
                    if bud:
                        # Wrap each petal around a common ovoid. The offset lips overlap
                        # like a rolled corolla instead of crossing through chord planes.
                        htop=(.046,.066,.070)[i]*(1+(.081 if i==0 else .015)*cos(3*t))
                        height=htop*v+.0013*i
                        f=min(.9996,(height+.003)/.076)
                        span=.0201*sin(pi*f**.81)**.77*(1-.15*f)
                        twist_angle=t+.29*f+.07*sin(3*f+t)
                        band=(1.11,.84,.93)[i]*sin(pi*(.050+.95*v))**.42
                        phi=twist_angle+k*band*(1+.059*sin(t+v*7))
                        shell=span+(.0026,.0009,-.0006)[i]*s
                        shell+=s*(.00062*k-.00038*k*k+.00019*cos(6*k+t))
                        rad=shell*cos(phi-t)
                        side=shell*sin(phi-t)
                        height+=s*(.0012*k*sin(t+3*v)-.00068*k*k)
                    else:
                        rv=v*(.958+.042*sin(pi*v))
                        rad=.005+length*(cos(alpha)*rv-.055*sin(v*pi*1.28)+frill*v**4*.32)
                        height=.001+i*.0037+length*(sin(alpha)*v+curl*(v-v*v))
                        if i>0:rad+=.015*(1-(1-v)**9)
                        height+=width*(.46*k*k*s+.063*sin(7*k+t)*v**3*s+twist*k*s)
                        height+=width*(frill*(v**3)*1.83+.068*sin(11*v+2*t)*abs(k)**2*s)
                        height+=width*.055*sin(3*t+16*v)*s*k
                        height-=length*.067*v**5*(i<2)
                        rad+=width*.049*s*sin(14*v+5*t)*k*k
                        rad-=.21*width*k*k*s
                    x=rad*cos(t)-side*sin(t);y=rad*sin(t)+side*cos(t)
                    c=blend(ivory,pigment,min(1,.058+.877*v**(2.3+.55*sin(t))+.065*k**2+.047*cos(11*k+t)*v+.053*sin(13*v+3*t)*k))
                    if i==0:c=blend((.103,.168,.013),c,v**.91)
                    elif v<.23:c=blend((.94,.572,.136),c,min(1,v*4.7))
                    if bud:
                        c=blend(c,pigment,.12+.23*v)
                        if i==0:
                            c=blend((.078,.159,.016),blend(c,ivory,.31*v),.08+.92*v**1.57)
                            c=tint(c,.92+.062*cos(k*8+t))
                    return P(x,y,height),c
                g.surface((29 if bud else 27) if high else 9,32 if high else 13,petal,'花被',False,not bud)
                if high and stage in ('open','half') and i in (1,2) and rng.random()<.38:
                    for _ in range(rng.randint(1,4)):
                        dp,_=petal(rng.uniform(.23,.77),rng.uniform(.48,.85))
                        rr=rng.uniform(.00036,.0013)
                        g.ball((dp[0],dp[1],dp[2]+rr*.38),(rr,rr,.84*rr),(.98,.99,1),'露',9,6)
    if not bud:
        pod=stage=='pod';rc=.025 if pod else .0141
        h=.043 if pod else .033
        c=(.19,.24,.041) if pod else (.86,.536,.018)
        profile=[(.001,0),(.32,.17),(.96,.91),(1,1),(.953,1.039),(.023,1.037)]
        def disk(u,v):
            r,b=profile[round(v*5)]
            return P(rc*r*cos(u*tau),rc*r*sin(u*tau),b*h),tint(c,.79+.22*v)
        g.surface(38,5,disk,'花托',True)
        for a in range(19):
            d=rc*rng.uniform(.735,.884)*sqrt(a/19);t=a*2.39996+rng.uniform(-.117,.115)
            r=rc*rng.uniform(.052,.104)
            g.ball(P(d*cos(t),d*sin(t),h*rng.uniform(1.033,1.044)),(r,r,r*.53),(.135,.09,.009) if pod else (.51,.328,.029),'花托',7,4)
        if not pod:
            for j in range(121 if high else 43):
                t=j*2.39996;v=rng.uniform(.024,.037);r2=rng.uniform(.016,.029)
                def Q(r,h):return P(r*cos(t),r*sin(t),h)
                g.tube([Q(.011,.008),Q(.015,.017),Q(r2,v)], [.00071,.00054,.00043],(.87,.428,.011),'花托',4)
                g.ball(Q(r2,v),(.00091,.00089,rng.uniform(.0013,.002)),(.98,rng.uniform(.56,.76),.079),'花托',7,5)
    return g.mesh('莲 · '+stage)

def lotus(x,y,z=.78,seed=0,stage='open',animate=True):
    """One detailed bloom at given receptacle base. Waterline stays z=0."""
    o=_obj(_flower(z,seed,stage,True),'莲 · 单株 · '+stage,x,y,Random(seed).random()*tau)
    if animate:_breeze(o,seed,.016)
    return o

def lotus_patch(x,y,radius,seed,animate=True):
    """A sparse stand. Linked variants allow several patches to share resources."""
    rng=Random(seed);out=[];count=max(1,int(4.7*pi*radius*radius));pts=[]
    for j in range(count*6):
        a=rng.uniform(0,tau);d=radius*sqrt(rng.random())
        dx=d*cos(a);dy=d*sin(a)
        if d>radius*(.904+.13*sin(4*a+seed)+.11*cos(7*a)):continue
        if any((dx-X)**2+(dy-Y)**2<.111 for X,Y in pts):continue
        pts.append((dx,dy))
        if len(pts)>=count:break
    for j,(dx,dy) in enumerate(pts):
        n=rng.randrange(24);flower=rng.random()<.144;high=radius<=2
        if flower:
            stage=['bud','half','pod','open','open','open','half','open'][n%8]
            tag='莲丛·%s·%s·%02d'%(stage,high,n)
            mesh=D.meshes.get(tag)
            if not mesh:
                mesh=_flower(Random(n).uniform(.46,.9),n,stage,high);mesh.name=tag
        else:
            tag='荷叶·%s·%02d'%(high,n)
            mesh=D.meshes.get(tag)
            if not mesh:mesh=_blade(n,high);mesh.name=tag
        o=_obj(mesh,tag,x+dx,y+dy,rng.random()*tau,rng.uniform(.79,1.21))
        if animate and (flower or high):_breeze(o,j+seed,.012 if flower else .031)
        out.append(o)
    return out

def reed_clump(x,y,seed,radius=.38,animate=True):
    """Narrow nearshore leaves. Species and placement not field-surveyed."""
    rng=Random(seed);g=_Geometry()
    for j in range(110):
        t=rng.random()*tau;r=radius*sqrt(rng.random());x0=r*cos(t);y0=r*sin(t)
        t+=rng.uniform(-.79,.79);w=rng.uniform(.006,.017)
        h=rng.uniform(.29,1.03)*(1-.38*r/radius)
        bend=rng.uniform(.15,.85);c=rng.choice([(.072,.13,.019),(.041,.12,.012),(.14,.22,.053),(.27,.23,.074)])
        def blade(u,v):
            b=w*(u*2-1)*(.025+1-v*v);d=bend*h*v**2.1
            return (x0+d*cos(t)-b*sin(t),y0+d*sin(t)+b*cos(t),-.11+h*(v-bend*.32*v**3)-abs(b)*.36),tint(c,.58+.68*v)
        g.surface(2,9,blade,'荷叶')
    o=_obj(g.mesh('浅水 · 挺水草'),'浅水 · 挺水草',x,y)
    if animate:_breeze(o,seed,.038)
    return o

def _curve(points,t):
    """Catmull-Rom profile interpolator."""
    n=len(points)-1;s=min(n,max(0,t*n));i=min(n-1,int(s));f=s-i
    a,b,c,d=points[max(0,i-1)],points[i],points[i+1],points[min(n,i+2)]
    return tuple(y+.5*f*((z-x)+f*(2*x-5*y+4*z-w+f*(3*(y-z)+w-x))) for x,y,z,w in zip(a,b,c,d))

def _satin():
    """Melanised vane bundles. The colour and roughness live on each actual
    spline. The tips lose a little pigment before their physical taper."""
    name='宁荫 · 初级羽枝'
    if D.materials.get(name):return D.materials[name]
    m=D.materials.new(name);m.use_nodes=True;m.diffuse_color=(.023,.024,.032,1)
    nt=m.node_tree
    def n(typ,x,y):
        z=nt.nodes.new('ShaderNode'+typ);z.location=(x,y);return z
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    bs=n('BsdfHairPrincipled',20,432);bs.parametrization='COLOR'

    color=n('Attribute',-781,410);color.attribute_name='羽枝色'
    hr=n('HairInfo',-780,120)
    ramp=n('MapRange',-531,95)
    nt.links.new(hr.outputs['Intercept'],ramp.inputs[0])
    ramp.inputs[3].default_value=.57;ramp.inputs[4].default_value=1.54
    mix=n('MixRGB',-267,485);mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1.
    nt.links.new(color.outputs['Color'],mix.inputs[1]);nt.links.new(ramp.outputs[0],mix.inputs[2])
    nt.links.new(mix.outputs[0],bs.inputs['Color'])
    rough=n('Attribute',-350,-160);rough.attribute_name='羽枝粗糙度'
    nt.links.new(rough.outputs['Fac'],bs.inputs['Roughness'])
    bs.inputs['Radial Roughness'].default_value=.523
    bs.inputs['Random Roughness'].default_value=.11
    bs.inputs['IOR'].default_value=1.465
    bs.inputs['Offset'].default_value=.017
    # Crossed barbules add a matte response to the axial glint of barbs.
    veil=n('BsdfDiffuse',16,-36);veil.inputs['Roughness'].default_value=.56
    nt.links.new(mix.outputs[0],veil.inputs['Color'])
    blend=n('MixShader',298,245);blend.inputs[0].default_value=.39
    nt.links.new(bs.outputs[0],blend.inputs[1]);nt.links.new(veil.outputs[0],blend.inputs[2])
    nt.nodes['Material Output'].location=(540,245)
    nt.links.new(blend.outputs[0],nt.nodes['Material Output'].inputs['Surface'])
    return m


def _bind_down(bird,obj):
    """Each control point is bound to a triangle on the live, posed bird.
    Rest-space offsets remain editable on the Curves data independently.
    This also works with newly sculpted poses, without scripted drivers."""
    tree=D.node_groups.new('随体 · 羽枝重心坐标','GeometryNodeTree')
    tree.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
    tree.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
    def node(k,x,y):
        z=tree.nodes.new(k);z.location=(x,y);return z
    def link(a,i,b,j):
        tree.links.new(a.outputs[i],b.inputs[j])
    def attr(name,x,y):
        q=node('GeometryNodeInputNamedAttribute',x,y)
        q.data_type='FLOAT_VECTOR';q.inputs['Name'].default_value=name
        return q
    src=node('GeometryNodeObjectInfo',-1040,660)
    src.transform_space='ORIGINAL';src.inputs['Object'].default_value=bird
    pos=node('GeometryNodeInputPosition',-1270,400)
    base=attr('中性体姿',-1270,297)
    delta=node('ShaderNodeVectorMath',-1030,368);delta.operation='SUBTRACT'
    link(pos,0,delta,0);link(base,0,delta,1)
    ix=node('ShaderNodeSeparateXYZ',-860,68);link(attr('附着顶点',-1120,68),0,ix,0)
    wt=node('ShaderNodeSeparateXYZ',-860,-240);link(attr('附着权重',-1120,-240),0,wt,0)
    acc=None
    for j in range(3):
        q=node('GeometryNodeSampleIndex',-610,626-327*j)
        q.domain='POINT';q.data_type='FLOAT_VECTOR'
        link(src,'Geometry',q,'Geometry');link(delta,0,q,'Value');link(ix,j,q,'Index')
        f=node('ShaderNodeVectorMath',-352,557-327*j);f.operation='SCALE'
        link(q,0,f,0);link(wt,j,f,'Scale')
        if acc is None:acc=f
        else:
            add=node('ShaderNodeVectorMath',-280+203*j,568-210*j);add.operation='ADD'
            link(acc,0,add,0);link(f,0,add,1);acc=add
    setp=node('GeometryNodeSetPosition',357,604)
    link(node('NodeGroupInput',57,710),0,setp,'Geometry');link(acc,0,setp,'Offset')
    link(setp,0,node('NodeGroupOutput',611,608),0)
    obj.modifiers.new(name='体表插值 · 随转颈和低首',type='NODES').node_group=tree


def _groom(bird,seed,parts):
    """Groom the crown, neck, mantle, flanks and tertials onto the underlying
    mesh. Sampling uses the mesh's real triangle diagonal. Units are metres."""
    rng=np.random.default_rng(seed+18402)
    data=bird.data
    p=np.empty((len(data.vertices),3),dtype='f')
    data.vertices.foreach_get('co',p.ravel())
    data.attributes.new(name='中性体姿',type='FLOAT_VECTOR',domain='POINT').data.foreach_set('vector',p.ravel())
    # Blender selects the shorter or less folded diagonal in each quad.
    # Record its exact choice so that sampling and deformation agree.
    data.calc_loop_triangles()
    tri=np.empty((len(data.loop_triangles),3),dtype=np.int32)
    data.loop_triangles.foreach_get('vertices',tri.ravel())
    # O(node count) lookup by the first vertex of a generated grid cell.
    quad=np.empty((len(data.polygons),4),dtype=np.int32)
    data.polygons.foreach_get('vertices',quad.ravel())
    split=np.zeros(len(p),dtype=np.bool_)
    split[quad[:,0]]=(tri[0::2]==quad[:,2:3]).any(axis=1)&(tri[0::2]==quad[:,0:1]).any(axis=1)
    blocks=[]
    def norm(a):return a/np.maximum(1.e-11,np.linalg.norm(a,axis=-1,keepdims=True))
    def make(section,centers,size):
        # Separate parent feathers, each with a coherent fan of finer barbs.
        fs=section[0];m=size*centers
        ran=lambda k,n:rng.random((k,n,1),dtype=np.float32)
        rep=lambda r:np.repeat(r,size,axis=0)
        a,b,c,d,e,h,i,j,k,l=[rep(r) for r in ran(10,centers)]
        r=ran(13,m)
        t=np.array([[0,.32,.706,1]],dtype='f')
        f=(np.tile(np.arange(size,dtype='f'),centers)[:,None]+r[0])/size*2-1
        # Tiny angular displacement and occasional separated end bundles.
        wander=(r[1]-.5)*.31*t+(r[2]-.5)*np.sin(t*5.8+r[3]*4.)*.15
        envelope=.44+.64*np.sin(t*2.83)-.50*t*t
        lean=(f*envelope+wander)
        if fs=='plume':
            # Curled outer vanes have a narrow central shaft. Barbs grow
            # obliquely from it, turning towards the feather's trailing edge.
            side=np.where(a>.5,1.,-1.).astype('f')
            u=.5+side*(.037+.435*t+.105*(r[1]-.5)*t+.07*r[3])
            v=.18+.674*b+.072*f+.186*t+.03*t*r[2]
            sv=np.maximum(v-.983,0)
            v=np.minimum(.983,v)
            u=np.clip(u,.01,.99)
            travel=.13*sv
            radius=(.000122+.000125*r[4])
            lift=.0004+.00057*c+.00091*r[5]**3
            shade=(.006+.011*d+.008*h+.007*r[6])*.87
            shade+=.012*np.abs(f)**8+.007*b
            gloss=.24+.119*k+.082*r[7]
            broad=0.
        else:
            # Periodic circumferential angle, longitudinal arc along the neck
            # or torso. The crown is short and velvet-like near the eyes.
            if fs=='tail':
                # Closely packed tapered rectrices. Their bases grow out of
                # the rounded rump and project clear of the caudal contour.
                u=(a*5.90-1.39)/tau
                v=.109+.078*b
                dist=(v-.041)*(.76+.21*r[3])
                width=.028+.032*(h-.5)
                tilt=.015*(e-.5)
                lift=.004+.004*c
                radius=.000216+.00014*r[4]
                shade=.010+.013*i+.006*l+.006*r[6]
                gloss=.29+.145*k+.068*r[7]
            elif fs=='body':
                u=(a*3.61-.21)/tau
                v=.051+.898*b
                dist=(.021+.037*d)*(.82+.36*r[3])
                width=.012+.010*(h-.5)
                tilt=(-.028*np.cos(u*tau)+.013*np.sin(v*19.+seed)+.026*(e-.5))
                lift=(.0041+.0063*c+.0034*r[5]**4)*(.53+.47*np.clip((v-.12)/.22,0,1))
                radius=.000224+.000188*r[4]
                shade=(.011+.012*i+.008*l+.006*r[6])*(.91+.2*np.sin(28*v+8*u))
                gloss=.29+.162*k+.07*r[7]
            elif fs=='neck':
                u=a;v=.029+.721*b
                dist=(.012+.014*d)*(.84+.27*r[3])
                width=.020+.013*(h-.5)
                tilt=.013*np.sin(15*v+tau*u)+.017*(e-.5)
                lift=(.0017+.002*c+.0018*r[5]**4)*(.65+.46*(1-v))
                radius=.000164+.000146*r[4]
                shade=(.0085+.010*i+.006*l+.005*r[6])*(1.14-.52*v)
                gloss=.34+.115*k+.085*r[7]
            else:
                u=a;v=.70+.224*b
                dist=(.014+.021*d)*(.82+.27*r[3])
                width=.018+.016*(h-.5)
                tilt=.015*np.sin(20*v+6*u)+.023*(e-.5)
                lift=.0013+.001*c+.00066*r[5]**4
                radius=.000111+.000102*r[4]
                shade=.004+.006*i+.004*l+.003*r[6]
                gloss=.35+.14*k+.067*r[7]
            u=u+width*lean+tilt*t
            v=np.maximum(.017,v-dist*t*(1-.28*np.abs(f)**2))
            travel=0.
            broad=.68
        off,nu,nv,cyclic,flip=section[1:]
        if fs=='plume':
            off=rep(rng.choice(off,size=(centers,1)))
        cols=nu+(0 if cyclic else 1)
        u=((u%1)*nu if cyclic else u*nu)
        v=v*nv
        ii=u.astype('i');jj=v.astype('i')
        ll=off+jj*cols+ii;lr=off+jj*cols+(ii+1)%cols
        ul=ll+cols;ur=lr+cols
        x=(u-ii).astype('f');y=(v-jj).astype('f')
        main=split[ll]
        bc=np.stack([np.where(main,np.where(y>x,ul,lr),np.where(x+y>1,ur,ll)),
                     np.where(main,ll,lr),np.where(main,ur,ul)],-1)
        w=np.stack([np.where(main,np.abs(x-y),np.abs(1-x-y)),
                    np.where(main,1-np.maximum(x,y),np.minimum(x,1-y)),
                    np.where(main,np.minimum(x,y),np.minimum(y,1-x))],-1)
        q=(p[bc]*w[...,None]).sum(axis=2)
        dx=p[lr]-p[ll];dy=p[ul]-p[ll]
        nor=norm(np.cross(dx,dy))
        if flip:nor*=-1
        # Smooth interpolated vertex normals hide individual tessellation seams.
        vx=(vn[bc]*w[...,None]).sum(axis=2)
        nor=norm(.07*nor+.93*vx)
        h=(lift*(.51*t+.51*np.sin(t*2.68))*(1.-broad*f*f)-.00027*(1.-t)**4)
        # Traces of broken, dried tips on the outside, sunk roots inside.
        h+=.00167*(r[9]>.971)*t*t
        q+=h[...,None]*nor
        if fs=='plume':q+=norm(dy)*travel[...,None]
        if fs=='tail':
            long=(.033+.018*k+.007*r[4])*(.36+.74*np.sin(pi*a)**3.1)
            q[:,:,0]-=t**1.4*long
            q[:,:,1]+=t**2*(.013*(a-.5)+.011*(e-.5))
            q[:,:,2]+=t**1.6*(.004+.011*d+.003*r[6])
            side=np.cos(tau*u)
            low=np.clip(.4-.96*np.sin(tau*u),0.,1.)
            q[:,:,0]+=t**1.8*low*.009
            q[:,:,1]+=t*.015*side
            q[:,:,2]-=t**1.5*low*.017
        if fs=='body':
            # A soft mantle rises over the folded flight feathers. The
            # fibres flatten against the flanks towards the waterline.
            band=np.exp(-((v[:,0:1]-.335)/.105)**2)
            edge=np.clip((q[:,0:1,2]-.061)/.073,0.,1.)
            bunch=band*edge*(.006+.012*i+.004*r[6])*t**1.68
            q[:,:,2]+=bunch
            q[:,:,0]+=.25*bunch
            q[:,:,1]+=.61*bunch*np.cos(tau*u)
        if fs=='neck':
            # Sweep the lower neck contour towards the flanks and down
            # into the breast to soften the part where the two areas meet.
            neck_w=np.clip((.24-v[:,0:1])/.125,0,1)
            q[:,:,0]-=.023*t*t*neck_w
            q[:,:,1]+=t*neck_w*.016*np.cos(tau*u)
            q[:,:,2]-=.008*t*t*neck_w
        radii=radius*np.array([[.79,1,.78,.052]],dtype='f')
        shade*=.76+.44*r[11]+.72*(r[12]>.949)+.37*np.abs(f)**3
        rgb=shade*np.array([[1.,1.118,1.548]],dtype='f')
        if fs=='crown':
            # Clear the living skin around the orbital rim and lores.
            eye=((q[:,:,0]-.408)/.0104)**2+((q[:,:,2]-.488)/.0068)**2
            keep=(np.min(eye,axis=1)>.90)&~np.any((q[:,:,0]>.411)&(q[:,:,2]<.486-.49*(q[:,:,0]-.411)),axis=1)
        else:keep=q[:,0,2]>(-.021 if fs=='tail' else .005)
        blocks.append(tuple(a[keep].astype('f',copy=False) for a in (q,radii,bc,w,rgb,gloss)))
    vn=np.empty_like(p);data.vertices.foreach_get('normal',vn.ravel())
    for sec in parts:
        name=sec[0]
        count,size={'tail':(188,34),'body':(2100,25),'neck':(1985,16),'crown':(650,16),'plume':(640,13)}[name]
        make(sec,count,size)
    num=sum(len(b[0]) for b in blocks)
    strands=D.hair_curves.new('黑天鹅 · 沿体羽枝')
    strands.add_curves([4]*num)
    strands.set_types(type='CATMULL_ROM')
    for j,name,domain,typ,field in [(0,'position','POINT','FLOAT_VECTOR','vector'),(1,'radius','POINT','FLOAT','value'),(2,'附着顶点','POINT','FLOAT_VECTOR','vector'),(3,'附着权重','POINT','FLOAT_VECTOR','vector'),(4,'羽枝色','CURVE','FLOAT_VECTOR','vector'),(5,'羽枝粗糙度','CURVE','FLOAT','value')]:
        arr=np.concatenate([block[j] for block in blocks],0)
        attr=strands.attributes.get(name) or strands.attributes.new(name=name,type=typ,domain=domain)
        attr.data.foreach_set(field,arr.ravel())
    strands.materials.append(_satin())
    obj=D.objects.new('宁荫 · 随体羽枝 · '+str(seed),strands)
    bpy.context.collection.objects.link(obj)
    obj.parent=bird
    obj['个体']=seed
    obj['附着方式']='体表三角形逐点重心插值'
    _bind_down(bird,obj)
    return obj


def _swan_geometry(seed):
    rng=Random(seed);g=_Geometry()
    charcoal=(.019,.019,.023);black=(.0053,.006,.009);coal=(.022,.023,.029)
    feeding=seed in (28,13)
    # Slightly browner and more matte on the bird with settled wings.
    if feeding:charcoal,coal=(.019,.019,.022),(.024,.022,.026)
    g.down=.71 if feeding else .56
    # Body contour in local X, height, half-width and depth. Stern to breast.
    # Two distinct back arches and trim angles, estimated from photographs.
    ribs=[(-.396,.088,.001,.001),(-.372,.065,.067,.063),(-.332,.051,.096,.082),
          (-.237,.043,.14,.126),(-.101,.043,.167,.164),(.014,.042,.171,.154),
          (.142,.027,.147,.116),(.255,.019,.114,.081),(.326,.013,.079,.053),
          (.368,.013,.049,.039),(.388,.011,.001,.001)]
    if feeding:
        ribs=[(-.418,.097,.001,.001),(-.393,.073,.067,.069),(-.352,.060,.099,.084),
              (-.242,.059,.14,.141),(-.108,.048,.164,.171),(.016,.038,.159,.142),
              (.142,.023,.143,.112),(.255,.022,.129,.087),(.336,.014,.084,.062),
              (.373,.011,.046,.042),(.392,.013,.001,.001)]
    def body(q,t,s=0):
        a,z,w,h=_curve(ribs,q)
        return (a,(w+s)*cos(t),z+(h+s)*sin(t))
    g.surface(44,56,lambda u,v:(body(v,u*tau),blend(black,coal,.51+.46*sin(tau*u))),'翼羽',True)
    parts=[('body',0,44,56,True,False),('tail',0,44,56,True,False)]
    # Folded tertials. The exposed vanes turn up and back into a loose scroll.
    for side in (-1,1):
        starts=[]
        for i in range(13 if feeding else 16):
            a=.29+(i%6)*.23+rng.uniform(-.097,.085)
            q=(.303 if feeding else .342)+.041*(i//6)+rng.uniform(-.035,.023)
            size=rng.uniform(.77,1.08)
            roll=rng.uniform(-.41,.41)
            width=rng.uniform(.021,.032)*size
            curl=rng.uniform(.028,.054)*(.61 if feeding else 1.0)
            splay=rng.uniform(-.008,.017)
            phase=rng.uniform(0,tau)
            co=tint(black,rng.uniform(1.58,3.48))
            g.down=rng.uniform(.15,.35)
            def plume(u,v):
                k=u*2-1
                env=.04+.96*sin(pi*v**1.32)**.63
                w=width*k*env
                p=body(q-.139*v*size,a,-.011+.011*v)
                arch=sin(3.89*v-1.64)*.5+.5
                x=p[0]-.019*v+.041*v**3.64+.001*sin(21*k+phase)*v*v
                y=p[1]-w*sin(a)+(roll*.021+splay)*v**2
                z=p[2]+w*(cos(a)+roll*v)-.003*k*k*env+curl*arch**1.34-.004*v**5+.0019*sin(k*4+phase+v*3)*v*v
                return (x,y*side,z),tint(co,.66+.61*abs(k)**4+.86*v**6+.064*cos(16*k-5*v))
            starts.append(len(g.xyz))
            g.surface(12,17,plume,'翼羽',False,side>0)
        parts.append(('plume',starts,12,17,False,side>0))
        # Two submerged, dark webbed feet, aft of the centre of buoyancy.
        foot=(.01,.009,.012)
        g.tube([(-.055,side*.082,-.052),(-.14,side*.11,-.116),(-.185,side*.107,-.163)],[.022,.016,.011],foot,'翼羽',10)
        for j in [-1,0,1]:
            g.tube([(-.185,side*.107,-.163),(-.24,side*(.1+j*.021),-.185),(-.302,side*(.1+j*.05),-.178)],[.007,.005,.002],foot,'翼羽')
        g.surface(8,6,lambda u,v:((-.185-.115*v+.012*abs(sin(u*tau))*v**2,side*(.107+((u-.5)*.102-.007)*v),-.163-.015*v-.009*sin(pi*v)),foot),'翼羽')
    # A slightly bent neck and head follow separate changing cross sections.
    g.down=.75 if feeding else .59
    neck=[(.290,-.025,.083,.075),(.297,.028,.080,.076),(.260,.075,.063,.054),
          (.205,.121,.048,.043),(.177,.18,.039,.036),(.199,.249,.034,.031),
          (.239,.31,.031,.03),(.27,.375,.029,.028),(.303,.437,.028,.027),
          (.346,.474,.030,.029),(.371,.491,.036,.037),(.399,.486,.039,.042),
          (.417,.475,.035,.037),(.435,.46,.018,.019),(.449,.438,.003,.007)]
    if feeding:
        neck[2:9]=[(.263,.075,.075,.068),(.229,.12,.058,.052),(.204,.177,.045,.041),
                   (.195,.241,.037,.035),(.211,.31,.032,.031),(.244,.379,.03,.029),(.291,.439,.029,.028)]
    def neck_profile(v,t,off=0):
        x,z,r,w=_curve(neck,v)
        x0,z0,_,_=_curve(neck,v-.0005);x1,z1,_,_=_curve(neck,v+.0005)
        a=atan2(z1-z0,x1-x0)
        # Open the cross-sections progressively at the nape to avoid a pinched crown.
        if v>.53:
            tilt=_curve([(1.052,),(.908,),(.675,),(.357,),(.018,),(-.32,),(-.64,),(-.84,)],(v-.5)*2)[0]
            a+=(tilt-a)*min(1,(v-.53)*10)
        k=(w+off)*sin(t)
        return x-sin(a)*k,(r+off)*cos(t),z+cos(a)*k
    def neck_eval(u,v):
        p=neck_profile(v,u*tau,.00024*cos(77*u+44*v)*sin(164*v-6*u))
        return p,tint(blend(charcoal,black,v),1+.085*sin(23*tau*u+4*v))
    parts.extend([(tag,len(g.xyz),40,84,True,False) for tag in ('neck','crown')])
    g.surface(40,84,neck_eval,'翼羽',True)
    for s in [1,-1]:
        g.ball((.407,.038*s,.488),(.0091,.0027,.0065),(.032,.021,.019),'角质')
        g.ball((.408,.0392*s,.488),(.00625,.0025,.0052),(.083,.011,.006),'眼',18,10)
        g.ball((.409,.0412*s,.488),(.0049,.00196,.00447),(.002,.0014,.0013),'眼',18,10)
        for sign in (-1,1):
            path=[]
            for j in range(15):
                a=j/14*pi;path.append((.4078-.0082*cos(a),s*(.0396+.00198*sin(a)),.488+sign*.0052*sin(a)-.0011*j/14))
            g.tube(path,[.00048+.00064*sin(pi*j/14) for j in range(15)],(.018,.009,.010) if sign>0 else (.029,.016,.018),'翼羽',5)
    # Tapered mandibles, white subterminal marking and dark nostrils.
    coral=(.577,.014,.035);cream=(.82,.765,.717)
    mandible=[(.410,.463,.028,.023),(.433,.452,.023,.022),(.444,.442,.019,.019),
              (.46,.424,.016,.0126),(.472,.411,.0151,.0116),(.477,.406,.0148,.0109),
              (.483,.400,.0143,.0102),(.488,.396,.0141,.0096),(.494,.392,.0127,.0082),
              (.500,.387,.0097,.0068),(.504,.382,.0054,.0041),(.505,.380,.00016,.00021)]
    def bill(u,v):
        x,z,w,h=_curve(mandible,v);t=u*tau
        # A pale transverse band ends well before the dark decurved nail.
        line=x+.00083*sin(t)+.00044*cos(3*t)
        if line<.476:
            f=max(0,min(1,(x-.423-.0027*cos(t*5))/.024))
            color=blend((.109,.014,.019),coral,f**.67)
            color=tint(color,.98+.16*sin(1093*x+2.1*cos(t*7))+.11*cos(342*x-2*t))
            if .448<x<.467:color=blend(color,(.92,.081,.096),.43*max(0,sin(t))**6)
        elif line<.487:color=cream
        else:color=blend((.65,.099,.142),(.37,.096,.113),min(1,(line-.487)/.012))
        if -.47<sin(t)<-.23:color=tint(color,.28)
        return (x+.53*h*sin(t),w*cos(t),z+.84*h*sin(t)),tint(color,.86+.13*sin(t))
    g.surface(40,77,bill,'角质',True)
    for s in [1,-1]:
        g.tube([(.409,s*.0368,.485),(.416,s*.0355,.481),(.425,s*.031,.473),(.431,s*.026,.466),(.437,s*.018,.457)], [.00051,.00087,.0015,.0026,.0042],coral,'角质')
        g.ball((.455,.0158*s,.437),(.0034,.0015,.0019),(.03,.001,.001),'角质')
        # Loral skin gradually thickens toward the culmen and tucks beneath the eye.
        for j in range(5):
            q=j/4; skin=[(.409,s*.0376,.4846-.002*q),(.416,s*.0359,.481-.002*q),(.425,s*.0314,.475-.007*q),(.430,s*.028,.471-.016*q),(.437,s*.0203,.464-.021*q)]
            g.tube(skin,[.00036,.00077,.00141,.00237,.00275],blend((.219,.016,.022),(.125,.013,.017),q),'角质',6)
    return g.mesh('黑天鹅 · 覆羽与颈部'), parts

def swan(x,y,angle,seed,animate=True):
    """The local forward axis is +X. A lake modifier follows this object in world coordinates."""
    rng=Random(seed);scale=rng.uniform(.945,1.04)
    body,parts=_swan_geometry(seed)
    bird=_obj(body,'黑天鹅 · Cygnus atratus',x,y,angle,scale)
    # Single geometric wave field on the lakes is added in wakes.py.
    bird.location.z=-.037 if seed in (28,13) else -.024
    bird['配对水痕']='湖光 · 尾流 · '+str(seed)
    # Feather positions stay locked to the moving neck. The head turns about
    # the lower neck with a smooth, anatomically localised falloff.
    bird.shape_key_add(name='Basis')
    turn=bird.shape_key_add(name='转颈');turn.slider_min=-1
    xyz=np.empty(3*len(turn.data),dtype=np.float32);turn.data.foreach_get('co',xyz)
    xyz=xyz.reshape(-1,3);xx=xyz[:,0]-.242;yy=xyz[:,1].copy();zz=xyz[:,2]
    a=np.clip((zz-.13)/.285,0,1)
    a=.54*a*a*(3-2*a)*np.clip((xx+.112)/.053,0,1)
    xyz[:,1]=yy*np.cos(a)+xx*np.sin(a)
    xyz[:,0]=.242+xx*np.cos(a)-yy*np.sin(a)
    turn.data.foreach_set('co',xyz.ravel())
    nod=bird.shape_key_add(name='低首',from_mix=False);nod.slider_min=-.35
    nod.data.foreach_get('co',xyz.ravel());xx=xyz[:,0]-.295
    a=np.clip((xyz[:,2]-.18)/.20,0,1)*np.clip((xx+.135)/.053,0,1)
    xyz[:,2]-=a*a*(3-2*a)*(.026+.30*xx)
    xyz[:,0]+=a*.035
    nod.data.foreach_set('co',xyz.ravel())
    # Distinct foraging and alert postures. The distal head and bill rotate as a rigid unit.
    pose=bird.shape_key_add(name='觅食与警觉',from_mix=False);pose.slider_min=-.28
    pose.data.foreach_get('co',xyz.ravel())
    xx=xyz[:,0]-.245;zz=xyz[:,2]-.145
    w=np.clip((zz+.026)/.214,0,1)*np.clip((xx+.104)/.072,0,1)
    a=.73*w*w*(3-2*w)
    nx=.245+xx*np.cos(a)+zz*np.sin(a)
    nz=.145-xx*np.sin(a)+zz*np.cos(a)
    xyz[:,0]=nx;xyz[:,2]=nz
    pose.data.foreach_set('co',xyz.ravel())
    foraging=seed in (28,13)
    pose.value=.67 if foraging else -.102
    phase=rng.random()*tau
    if animate:
        rate=rng.uniform(.0041,.0057)
        for f in range(1,253,9):
            d=(f-1)*rate+.013*(sin(f*.076+phase)-sin(.076+phase))
            side=.064*(cos(f*.022+phase)-cos(.022+phase))
            for o in [bird]:
                o.delta_location=(d*cos(angle)-side*sin(angle),d*sin(angle)+side*cos(angle),0)
                o.delta_rotation_euler.z=-.119*sin(f*.022+phase)
                if o==bird:
                    o.delta_rotation_euler.x=.011*sin(f*.123+phase)
                    o.delta_rotation_euler.y=.007*sin(f*.138+phase)
                    o.delta_location.z=.0027*sin(f*.14+phase)
                o.keyframe_insert(data_path='delta_location',frame=f)
                o.keyframe_insert(data_path='delta_rotation_euler',frame=f)
            pose.value=(.43+.188*cos(f*.058)+.046*sin(f*.13)) if foraging else (-.108+.086*sin(f*.025+phase))
            pose.keyframe_insert(data_path='value',frame=f)
            turn.value=(.44 if foraging else .71)*sin(f*.032+phase)+.238*cos(f*.051)
            nod.value=(.23 if foraging else .61)*(.5+.5*cos(.054*f+phase))**3
            turn.keyframe_insert(data_path='value',frame=f)
            nod.keyframe_insert(data_path='value',frame=f)
    _groom(bird,seed,parts)
    return bird
