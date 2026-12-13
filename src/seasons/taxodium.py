# SPDX-License-Identifier: GPL-3.0-only
"""Pendant branch systems for Taxodium study, metres, positive Z up.
The fine projections each represent groups of short adjacent needles.
Blender --background --factory-startup -P taxodium.py -- /tmp/test-taxodium
renders two views without writing into the build directory.
"""
import sys, pathlib, random
from math import pi, tau, cos, sin, exp, sqrt
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from studio import Batch, V
Z = V((0,0,1))
def radial(a): return V((cos(a),sin(a),0))
def cypress(seed):
    rng=random.Random(seed*2741+97); u=rng.uniform
    wood=Batch(); summer=Batch(); winter=Batch()
    H=u(15.7,18.4); az=u(0,tau)
    slant=radial(az)*u(.28,.93);bend=radial(az+pi/2)*u(.1,.25)
    def trunk(z):return slant*(z/H)**1.0+bend*sin(z/H*5.6)+Z*z
    # Uneven taper and prominent paired flutes, rotated very gradually up the stem.
    ridges=[((i+u(-.23,.23))*tau/10,u(.059,.122),u(.15,.62),u(.6,1.7)) for i in range(10)]
    size=u(.72,1.03)
    rings=[]
    for z in [-1.75,-.8,-.23,-.06,.06,.18,.33,.52,.73,.94,1.19,1.46,1.82,2.19,2.65,3.2,4.5,5.8,7.3,8.7,10.6,12.2,13.4,H*.92,H]:
        ctr=trunk(z);base=(.265*(1-z/H)**.71+.012+.145*exp(-max(z,-.4)*1.44))*size
        ring=[]
        for i in range(144):
            a=tau*i/144;ph=a+.038*z+.009*sin(3*z+6*a)
            folds=0.
            for ang,width,strength,reach in ridges:
                delta=(ph-ang+pi)%tau-pi
                folds+=strength*exp(-.5*(delta/width)**2)*(1-.87*min(1,max(0,z/(reach*1.6)))**1.34)
            grain=.015*sin(51*ph+.46*sin(3*z+7*a))+.022*cos(29*ph+.6*z)+.017*sin(21*ph+z*.65)
            ring.append(tuple(ctr+radial(a)*(base*(1+folds+grain))))
        rings.append(ring)
    wood.grid(rings,0,True)
    # Short woody buttresses track the local main stem and enter the lake.
    rr=random.Random(seed*999)
    for n in range(17):
        phi=rr.uniform(0,tau); x=radial(phi); y=radial(phi+1.57)
        h=rr.uniform(.12,.87);L=rr.uniform(.42,.82)*size;r=rr.uniform(.035,.093)
        roots=[trunk(h)+x*.17*size,trunk(h*.61)+x*.282*size+y*.017,trunk(.12*h)+x*.409*size+y*rr.uniform(-.08,.04),trunk(-.083)+x*L+y*rr.uniform(-.145,.153),trunk(-.38)+x*L*1.34]
        wood.tube(roots,[r*.61,r,r*.76,r*.54,r*.23],9,0,.078)
    # Interpolate actual nodes on each polyline, rather than attaching twig bases
    # to the analytic curve between segments.
    def at(path,t):
        n=len(path)-1;q=t*n;k=min(n-1,max(0,int(q)))
        return path[k].lerp(path[k+1],q-k)
    def leaves(face,clr,keep):
        summer.face(face,clr)
        if keep:winter.face(face,clr)
    # Pennate short shoot, sparse tapered groups of needles run down both sides.
    def feather(src,out,normal,ln,clr,keep,coarse):
        side=out.cross(normal).normalized()
        if side.length<.1:side=out.cross(radial(1)).normalized()
        forward=out*ln;curl=normal*ln*u(.05,.22)
        bw=u(.10,.15)*ln
        def f(t):return src+forward*t+curl*(t*(1-t)*4)
        v=f(.57)
        leaves([src,v-side*bw*(.47 if coarse else .22),src+forward,v+side*bw*(.47 if coarse else .22)],clr,keep)
        n=4 if coarse else 13
        for k in [-1,1]:
            for l in range(n):
                t=(l+u(0,.46))/(n+.28)
                p=f(t);w=side*(k*bw*(1.08-.31*t)*u(.83,1.26))
                tip=p+w+forward*((.14 if coarse else .091)+.08*t)+normal*bw*u(-.34,.21)
                v=f(t+1/n*(.73 if coarse else .62))
                # convex pinnae, varying foreshortening and tiny serrations
                leaves((p,tip-forward*(.036 if coarse else .012),tip+forward*(u(.022,.049) if coarse else u(.005,.011)),v),clr,keep)
    count=72; fullness=u(.92,1.15);start=u(.137,.194)
    # Broken lower limbs, alternating sap flow, articulated drooping branchlets
    for i in range(count):
        t=start+(1-start)*(i+u(.02,.95))/count
        a=az+i*2.399963+u(-.37,.36);d=radial(a);n=radial(a+pi/2)
        span=u(3.1,5.35)*fullness*(1-t)**.5
        if i<3:span*=u(.39,.8)
        lift=u(.07,.34)+.45*t*t; sag=u(.035,.17)*(1.2-.65*t)
        ripple=u(-.21,.21);origin=trunk(t*H)
        path=[]
        for q in range(10):
            x=q/9
            path.append(origin+span*(d*x+n*(ripple*x**1.5+.023*sin(6*x))+Z*(lift*x-sag*sin(pi*x)+.011*sin(12*x)))+radial(a+q*1.1)*(.029*x))
        thick=(.079*(1-t)**.54+.009)*u(.76,1.22)
        wood.tube(path,[thick*(1-j/9.4)**1.47 for j in range(10)],8 if i<18 else 5,0,.023)
        if i<2 and rng.random()<.58:continue
        n2=15 if i<51 else 12
        for j in range(n2):
            q=.148+.84*(j+u(.05,.74))/n2
            src=at(path,q);fwd=(d*u(.43,.79)+n*(1 if j%2 else -1)*u(.55,.96)).normalized()
            size2=span*(1-.57*q)*u(.27,.58)
            hang=u(.07,.61);arching=u(.04,.26);rise=u(-.1,.37)
            twig=[src+size2*(fwd*x+Z*(arching*sin(x*pi)+rise*x-hang*x*x)+d*(.05*sin(x*6))) for x in (0,.25,.5,.75,1)]
            w=.0139*(.61+size2*.31)
            wood.tube(twig,[w,w*.77,w*.54,w*.31,.0014],4)
            tone=rng.choice([0,0,0,1,1,2,3]); late=rng.random()>.119
            for h in range(13):
                fr=(h+u(.05,.94))/13
                p=at(twig,fr);az2=a+h*2.39996+u(-.52,.52)
                bearing=(radial(az2)*.78+fwd*.39).normalized()
                ln=u(.29,.73)*(.84+.30*fr)*(.91+min(.35,size2*.17))
                dr=Z*u(.45,1.09);hr=bearing*u(.31,.69);lifting=u(.02,.22)
                points=[p+(hr*(1-.39*x)*x+Z*(lifting*sin(x*pi))-dr*x**1.64)*ln for x in (0,.33,.67,1)]
                wood.tube(points,[.0023,.00175,.0011,.00058],3)
                co=tone if rng.random()<.6 else rng.randrange(4)
                keep=late and rng.random()<.85
                # Distant foliage remains open; the silhouette comes from pinnae.
                nf=4 if (h+j)%3 else 3
                for k in range(nf):
                    t0=(k+u(.35,.95))/nf;root=at(points,t0)
                    side=radial(az2+k*2.56+u(-.95,.95))
                    forward=(side*u(.48,.91)+hr*.25+Z*(u(-.56,.19)-t0*.84)).normalized()
                    normal=(radial(az2+1.2+u(-.65,.65))+Z*u(-.45,.72)).normalized()
                    hue=co if rng.random()<.80 else rng.randrange(4)
                    feather(root,forward,normal,u(.133,.239),hue,keep,i>=11)
    return wood,summer,winter

def _check():
    import bpy as b
    from studio import add, surface, foliage, D, root
    from climate import setup
    target=pathlib.Path(sys.argv[sys.argv.index('--')+1]);target.mkdir(parents=True,exist_ok=True)
    b.ops.wm.read_factory_settings(use_empty=True);s=b.context.scene
    setup(s,3,False)
    for o in list(s.objects):
        if o.type=='MESH': o.hide_render=True
    s.cycles.samples=12;s.cycles.max_bounces=3;s.cycles.use_denoising=True
    s.render.resolution_x=680;s.render.resolution_y=684;s.render.image_settings.color_depth='8';s.render.use_motion_blur=False
    bark=surface('杉皮','metasequoia_bark',2,.81,.038,(.94,.94,.44))
    wm=[foliage('冬羽 · '+str(j),t,.38) for j,t in enumerate(['a34519','d4781b','813414','c55a14'])]
    b0,leaves,fall=cypress(12)
    print('TRUNK',len(b0.f),'SUMMER',len(leaves.f),'WINTER',len(fall.f),flush=True)
    for name,ge,materials in [('木',b0,[bark]),('叶',fall,wm)]:
        data=ge.finish(name,materials,True)
        print('validate',name,data.validate(verbose=False),flush=True);add(name,data,s.collection)
    cam=D.cameras.new('摄影机');s.camera=add(cam.name,cam,s.collection)
    for tag,loc,aim,lens in [('full',(24,-22,10),(0,0,8.8),55),('base',(5.8,-6.2,1.2),(0,0,1.8),52),('detail',(8,-7,3.0),(1.4,-1.9,2.7),113)]:
        s.camera.location=loc;s.camera.rotation_euler=(V(aim)-V(loc)).to_track_quat('-Z','Y').to_euler()
        cam.lens=lens;s.render.filepath=str(target/(tag+'.png'));b.ops.render.render(write_still=True)
if __name__=='__main__':_check()
