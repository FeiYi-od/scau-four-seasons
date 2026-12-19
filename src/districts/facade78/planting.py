# SPDX-License-Identifier: GPL-3.0-only
"""Small garden plants and red bottle-bed. All measurements in metres.
Each specimen is a 3D mesh. Linked Geometry Nodes collections avoid decal plants
and let any clump be moved by editing the carrier vertices at soil level."""
from collections import defaultdict
from functools import lru_cache
from math import cos,sin,pi,tau,sqrt
from random import Random

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from surfaces import material

D=bpy.data
UP=Vector((0,0,1))
X=Vector((1,0,0))


def radial(angle):
    return Vector((cos(angle),sin(angle),0))


class Body:
    """Loft real sections, keeping leaf creases and stems separate."""
    def __init__(self):
        self.verts=[]
        self.faces=[]
        self.tint=[]
        self.slots={}

    def loft(self,rows,paint,wrap=True,caps=False):
        mark=self.slots.setdefault(paint,len(self.slots))
        n=len(rows[0])
        start=len(self.verts)
        for i,row in enumerate(rows):
            self.verts.extend(tuple(v) for v in row)
            if i==0:
                continue
            k=start+(i-1)*n
            for j in range(n if wrap else n-1):
                a=k+j
                b=k+(j+1)%n
                self.faces.append((a,b,b+n,a+n))
                self.tint.append(mark)
        if caps:
            self.faces += [tuple(reversed(range(start,start+n))),tuple(range(len(self.verts)-n,len(self.verts)))]
            self.tint += [mark,mark]

    def rod(self,a,b,r1,r2,tint,n=5):
        a,b=Vector(a),Vector(b)
        z=(b-a).normalized()
        x=z.cross(X if abs(z.z)>.8 else UP).normalized()
        y=z.cross(x)
        ring=[x*cos(tau*j/n)+y*sin(tau*j/n)for j in range(n)]
        self.loft([[v+r*q for q in ring]for v,r in ((a,r1),(b,r2))],tint,True,False)

    def blade(self,start,ang,dist,height,arch,halfwidth,tilt,twist,tint,n=6,thin=False):
        # Incidence and arch are independent; a crease along the rachis catches sidelight.
        j=radial(ang)
        k=radial(ang+pi/2)
        rows=[]
        for i in range(n+1):
            t=i/n
            c=start+j*(dist*t)+UP*(height*t+4*t*(1-t)*arch)+k*(dist*t*t*twist*.13)
            w=halfwidth*((1-t)**.64+.025 if thin else .019+sin(pi*t**.89)**.72)
            a=tilt+t*twist
            cross=k*(cos(a)*w)+UP*(sin(a)*w)
            ridge=UP*(.18*w)
            rows.append([c+cross,c+ridge,c-cross] if not thin else [c+cross,c-cross])
        self.loft(rows,tint,False)

    def mesh(self,name,smooth=True):
        m=D.meshes.new(name)
        m.from_pydata(self.verts,[],self.faces)
        m.update()
        if m.validate(verbose=False):
            raise RuntimeError('Malformed plant sections: '+name)
        for kind,key in self.slots:
            m.materials.append(material(kind,key))
        m.polygons.foreach_set('material_index',self.tint)
        if smooth:
            m.polygons.foreach_set('use_smooth',[True]*len(self.faces))
        return m


def greens(code):
    return ('叶',code)


def leafcolor(rng,variety=0):
    return greens(rng.choice((('#374E20','#567733','#506B2A','#668639','#3A601F'),
        ('#193F23','#2D5824','#394F1C','#53752A','#326737'),
        ('#57762C','#759146','#8F9D45','#415D22','#52712C'),
        ('#51684D','#6A8354','#7A8C5F','#61754D','#556B42'))[variety]))


def rosette(g,rng):
    n=rng.randrange(27,39)
    for i in range(n):
        p=i/n
        w=rng.uniform(.85,1.21)
        a=i*2.4+rng.uniform(-.22,.22)
        g.blade(radial(a)*.02-UP*.02,a,(.077+.26*p)*w,(.653-.57*p)*w,
            .036+.18*p,.038*w,rng.uniform(-.3,.28),rng.uniform(-.76,.72),leafcolor(rng,1),9)


def ixora(g,rng,flowering=False):
    # Branchlets, opposite pairs of leaves on each shoot. Never a closed green ball.
    bark=('树干','#685335')
    stem=('树干','#756441')
    g.rod((0,0,-.11),(.018,0,.225),.023,.014,bark,8)
    for j in range(7):
        ang=j*2.399+rng.uniform(-.2,.2)
        root=Vector((.012,0,.126+.012*j))
        joint=root+radial(ang)*rng.uniform(.083,.2)+UP*rng.uniform(.105,.229)
        g.rod(root,joint,.011,.006,bark)
        for i in range(4):
            a=ang+(i-1.5)*.93+rng.uniform(-.2,.2)
            u=joint+(root-joint)*(i*.106)
            v=u+radial(a)*rng.uniform(.071,.182)+UP*rng.uniform(.139,.309)
            g.rod(u,v,.0048,.0017,stem)
            for l in range(4):
                for s in (-1,1):
                    q=u.lerp(v,.32+l*.22)
                    phi=a+l*pi*.49+(pi if s<0 else 0)+rng.uniform(-.25,.23)
                    g.blade(q,phi,rng.uniform(.066,.119),rng.uniform(-.042,.052),.015,
                            rng.uniform(.015,.025),rng.uniform(-.55,.52),rng.uniform(-.37,.38),leafcolor(rng,1 if l<3 else 0),4)
            if flowering and rng.random()<.42:
                for k in range(8):
                    w=v+radial(k*2.399)*rng.uniform(.004,.036)+UP*rng.uniform(.015,.034)
                    g.rod(v,w,.00091,.0019,greens('#963421'),4)
                    col=greens(rng.choice(('#D53923','#BB2716','#E2562A')))
                    for m in range(4):
                        g.blade(w,a+m*pi/2,.012,rng.uniform(-.007,.01),.003,.005,-.1,.26,col,2)


def salvia(g,rng):
    stem=greens('#496328')
    for j in range(5):
        a=j*2.399
        v=radial(a)*rng.uniform(.045,.129)+UP*rng.uniform(.216,.337)
        u=radial(a)*.015-UP*.042
        g.rod(u,v,.0045,.0023,stem)
        for k in range(5):
            for s in (-1,1):
                h=a+k*pi*.5+(pi if s<0 else 0)
                g.blade(u.lerp(v,.202+.151*k),h,rng.uniform(.048,.113),rng.uniform(-.048,.038),
                        .023,.026,rng.uniform(-.69,.45),rng.uniform(-.31,.24),leafcolor(rng),5)
        w=v+UP*rng.uniform(.106,.178)+radial(a)*.013
        g.rod(v,w,.0023,.0013,greens('#A02D1D'))
        # Seven whorls of tubular flowers, open lips on older blooms.
        for l in range(7):
            for i in range(4):
                h=i*pi/2+l*2.43
                start=v.lerp(w,l/7+.01*i)
                size=(1.07-l*.078)*rng.uniform(.86,1.15)
                rad=radial(h)
                end=start+rad*.023*size+UP*.018*size
                color=greens(rng.choice(('#C11613','#D92D1D','#EC4836','#B41410')))
                g.rod(start,end,.0032,.0064*size,color,5)
                if l<5:
                    g.blade(end,h,.011*size,.004,.005,.006,-.34,.28,color,2)
                    g.blade(end,h,.007*size,.009,.002,.005,.22,-.4,greens('#EC3F31'),2)


def tussock(g,rng,seed=False):
    for j in range(86 if seed else 58):
        a=j*2.399+rng.uniform(-.2,.2)
        p=rng.random()
        l=rng.uniform(.7,1.16)
        g.blade(radial(a)*(.022+.061*p)-UP*.025,a,(.041+.31*p)*l,(.561-.416*p)*l,
            rng.uniform(.054,.157),rng.uniform(.003,.0082),rng.uniform(-1.,1.),rng.uniform(-.87,1.),leafcolor(rng,2),7,True)
    if seed:
        for j in range(7):
            a=j*2.399
            v=radial(a)*rng.uniform(.033,.327)+UP*rng.uniform(.473,.677)
            u=radial(a)*.038
            g.rod(u,v,.002,.0016,greens('#7D8243'))
            w=v+UP*rng.uniform(.098,.184)+radial(a)*.089
            g.rod(v,w,.006,.0012,greens('#CBB980'))
            for k in range(58):
                t=k/58
                p=v.lerp(w,t)
                g.blade(p,k*2.4,.007+.012*sin(pi*t),.023,.003,.0021,0.,.33,
                        greens(rng.choice(('#E0C991','#D6C997','#C5AF79','#F0E2BA'))),2,True)


def turf(g,rng):
    for i in range(57):
        a=rng.uniform(0,tau)
        u=radial(a)*rng.uniform(.006,.159)-UP*.015
        for j in range(4):
            g.blade(u,a+j*2.4,rng.uniform(.008,.066),rng.uniform(.029,.089),
                    .009,.003,rng.uniform(-.9,.85),.55,leafcolor(rng,2),3,True)


def litter(g,rng):
    a=rng.uniform(0,tau)
    g.blade(UP*.002,a,.089,.005,.009,.017,.11,-.61,greens(rng.choice(('#8F6B38','#BC9154','#946535','#72563A'))),6)
    g.rod(-radial(a)*.024+UP*.002,UP*.002,.00061,.00043,('木','#806239'),4)


def spikes(g,rng):
    # Light green, interlaced crotons/foliage. Size variation follows individual shoots.
    for i in range(10):
        a=i*2.4
        v=radial(a)*rng.uniform(.055,.187)+UP*rng.uniform(.167,.482)
        u=radial(a)*.034-UP*.025
        g.rod(u,v,.0038,.0016,('树干','#546134'))
        for j in range(13):
            g.blade(u.lerp(v,.266+.061*j),a+j*2.399,rng.uniform(.04,.111),rng.uniform(.012,.084),
                .015,rng.uniform(.007,.018),rng.uniform(-.5,.6),.2,leafcolor(rng,3 if i%3==0 else 2),4)


def milk(g,rng):
    # Mouth, rolled lip, shoulder, heel, bore and a heavier glass bottom.
    profile=[(.0003,.002),(.0221,.002),(.027,.0009),(.0301,.0015),(.0319,.004),
             (.0326,.008),(.0329,.013),(.0328,.092),(.0323,.104),(.03,.113),
             (.025,.126),(.021,.135),(.0196,.141),(.0197,.152),(.0221,.153),
             (.0229,.155),(.0226,.159),(.0211,.161),(.0177,.161),(.0169,.16),
             (.0168,.144),(.0173,.138),(.0216,.126),(.0276,.112),(.0293,.102),
             (.0296,.093),(.0295,.016),(.028,.011),(.024,.008),(.0003,.008)]
    ring=[radial(tau*k/22)for k in range(22)]
    g.loft([[r*v+UP*z for v in ring]for r,z in profile],('瓶玻璃',rng.choice(('#BAD4C2','#AACBB6','#B7D1BF'))),True,True)


def pebble(g,rng):
    ring=[radial(tau*k/7)*rng.uniform(.81,1.11) for k in range(7)]
    g.loft([[v*r*.017+UP*h*.011 for v in ring]for h,r in ((-.71,.62),(.065,1),(.71,.67),(.9,.3))],
           ('石',rng.choice(('#716E67','#9C9990','#565659','#B1ADA5','#848387'))),True,True)


def creeping(g,rng):
    # Low runners, rosettes, and small trifoliate leaves. Not flower beds at the dorms.
    for i in range(rng.randint(5,9)):
        a=rng.uniform(0,tau)
        tip=radial(a)*rng.uniform(.012,.079)+UP*rng.uniform(.018,.062)
        g.rod(-UP*.008,tip,.00131,.00065,greens('#6C823E'),4)
        for j in range(3):
            b=a+j*tau/3.
            d=rng.uniform(.0095,.0182)
            g.blade(tip,b,d,rng.uniform(-.007,.012),.0021,d*.565,
                    rng.uniform(-.33,.23),rng.uniform(-.64,.74),leafcolor(rng,2),4)


def stalk(g,rng):
    root=Vector((0,0,-.003))
    tip=Vector((rng.uniform(.02,.145),rng.uniform(.04,.082),.019))
    g.rod(root,tip,.0021,.00112,('木','#756346'),5)
    for j in range(rng.randrange(2,6)):
        a=rng.uniform(0.,tau)
        start=tip.lerp(root,j*.167)
        g.blade(start,a,rng.uniform(.045,.092),rng.uniform(-.009,.003),.01,
                rng.uniform(.009,.017),.11,rng.uniform(-1.,.89),
                greens(rng.choice(('#845427','#BF9143','#8A6F45','#967C47','#63472B'))),5)


FORMS={'枝叶 · 龙血树状':(rosette,4),
       '木本 · 低篱':(ixora,4),
       '木本 · 红花簇':(lambda g,r:ixora(g,r,True),4),
       '草花 · 一串红':(salvia,5),
       '沿阶 · 披叶':(tussock,5),
       '沿阶 · 细穗':(lambda g,r:tussock(g,r,True),4),
       '院前 · 草簇':(turf,7),
       '院前 · 落叶':(litter,6),
       '前庭 · 银叶':(spikes,4),
       '花墙 · 回收奶瓶':(milk,3),
       '地坪 · 碎石':(pebble,7),
       '地被 · 矮生叶':(creeping,5),
       '地被 · 枯枝叶':(stalk,5)}


@lru_cache(None)
def scatter(form):
    label=list(FORMS)[form]
    fn,n=FORMS[label]
    col=D.collections.new('R78 造景母本 / '+label)
    for i in range(n):
        g=Body()
        fn(g,Random(6219+form*300+i*173))
        name=label+f' / {i+1}'
        obj=D.objects.new(name,g.mesh(name,form!=10))
        col.objects.link(obj)
    nodes=D.node_groups.new('R78 实例 / '+label,'GeometryNodeTree')
    nodes.is_modifier=True
    nodes.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
    nodes.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
    def make(t,x,y):
        u=nodes.nodes.new(t)
        u.location=x,y
        return u
    ing=make('NodeGroupInput',-552,201)
    out=make('NodeGroupOutput',315,201)
    info=make('GeometryNodeCollectionInfo',-548,39)
    info.inputs['Collection'].default_value=col
    info.inputs['Separate Children'].default_value=True
    info.inputs['Reset Children'].default_value=True
    ins=make('GeometryNodeInstanceOnPoints',17,201)
    ins.inputs['Pick Instance'].default_value=True
    link=nodes.links.new
    link(ing.outputs[0],ins.inputs['Points'])
    link(info.outputs[0],ins.inputs['Instance'])
    for j,(key,slot,kind)in enumerate([('variant','Instance Index','INT'),('tilt','Rotation','FLOAT_VECTOR'),('size','Scale','FLOAT_VECTOR')]):
        n=make('GeometryNodeInputNamedAttribute',-245,-53-j*164)
        n.data_type=kind
        n.inputs['Name'].default_value=key
        link(n.outputs['Attribute'],ins.inputs[slot])
    link(ins.outputs[0],out.inputs[0])
    return nodes


class Border:
    def __init__(self,frame,pack,root,site):
        self.frame=frame
        self.x,self.y=site['xy']
        self.pack=pack
        self.root=root
        self.data=defaultdict(list)
        self.rng=Random(71925+len(site['id'])*117)

    def at(self,p):
        x,y,z=self.frame.point(*p)
        return x-self.x,y-self.y,z

    def put(self,kind,p,size=1.,turn=None,tilt=(0,0)):
        rng=self.rng
        key=list(FORMS)[kind]
        if turn is None:
            turn=rng.uniform(-pi,pi)
        if isinstance(size,(float,int)):
            size=(size*rng.uniform(.94,1.06),size*rng.uniform(.94,1.06),size)
        self.data[kind].append((self.at(p),rng.randrange(FORMS[key][1]),(*tilt,turn),size))

    def scatter(self):
        sub=D.collections.new('R78 / 植栽与小品 / '+self.root['site'])
        self.pack.children.link(sub)
        for kind,points in self.data.items():
            name=self.root['site']+' / '+list(FORMS)[kind]
            m=D.meshes.new(name)
            m.from_pydata([p[0]for p in points],[],[])
            m.update()
            for i,(key,t)in enumerate((('variant','INT'),('tilt','FLOAT_VECTOR'),('size','FLOAT_VECTOR')),1):
                attr=m.attributes.new(name=key,domain='POINT',type=t)
                if i==1:
                    attr.data.foreach_set('value',[p[i]for p in points])
                else:
                    attr.data.foreach_set('vector',[v for p in points for v in p[i]])
            obj=D.objects.new(name,m)
            sub.objects.link(obj)
            obj.parent=self.root
            obj['R78_count']=len(points)
            obj['site']=self.root['site']
            obj.modifiers.new('从栽植点生成 · 变体/姿态/大小','NODES').node_group=scatter(kind)

    def row(self,p,q,width,pitch,choices,scale=1.,lanes=1):
        a,b=Vector(p),Vector(q)
        v=b-a
        cross=UP.cross(v).normalized()
        n=max(1,int(v.length/pitch))
        rng=self.rng
        for i in range(n):
            for j in range(lanes):
                t=(i+rng.uniform(.13,.87))/n
                u=width*((j+rng.uniform(.17,.83))/lanes-.5)
                pos=a+v*t+cross*u
                self.put(rng.choice(choices),pos,scale*rng.uniform(.76,1.17),
                         tilt=(rng.uniform(-.126,.126),rng.uniform(-.123,.123)))


def sixth(b):
    for x in (23.084,27.812,36.06,40.788):
        for y,z in ((-6.86,-.923),(.772,1.9255)):
            b.row((x,y+.10,z+.337),(x,y+5.751,z+3.139),.343,.208,(4,4,4,8),.68,2)
            b.row((x,y+.14,z+.36),(x,y+5.754,z+3.14),.21,.452,(1,1,8),.676)
        if x in (23.084,40.788):
            b.row((x,-.92,2.218),(x,.712,2.218),.351,.235,(4,8),.71,2)
    b.row((41.284,-4.214,.209),(55.71,-4.214,.209),.837,.378,(4,4,1,8,8,1),.91,3)


def hall(b):
    for s in (-1,1):
        for x,y,z,w in ((s*7.913,-6.829,.7175,3.656),(s*20.848,-5.587,.5515,4.427)):
            b.row((x-w*.49,y,z),(x+w*.49,y,z),.401,.239,(4,5,5,8),.68,2)
        b.row((s*5.,-19.746,.005),(s*(12.61 if s>0 else 18.55),-19.746,.005),
              .739,.31,(4,4,8,8,5,1),.85,3)
        b.row((s*19.22,-19.964,.008),(s*19.22,-14.988,.008),.715,.272,(4,4,8,5),.86,2)
        for i in range(2275):
            p=b.rng.uniform(4.88,18.691)
            y=b.rng.uniform(-19.18,-14.767)
            a=b.rng.uniform(.33,.93)
            b.put(10,(s*p,y,.025),size=(a,.9*a,.564*a))
    b.row((-.778,2.089,.871),(1.213,2.089,.871),.48,.319,(0,0,4,8),.796,2)
    b.row((13.06,-19.553,.037),(18.455,-19.553,.037),.339,.171,(5,5,4),1.33,2)
    b.row((12.81,-20.587,-.012),(18.737,-20.587,-.012),.947,.178,(3,3,3,3,3,3,3,4),.926,5)
    # Three glazed bands of lip-to-lip milk bottles. Contact lips and slight tint variation.
    for i in range(75):
        for k in range(3):
            h=.14+.36*k
            for sign in (1,-1):
                b.put(9,(13.123+.071*i,-19.988,h+(0 if sign==1 else .322)),
                      (1,1,1),0.,(pi if sign<0 else 0.,0.))


def hotel(b,site,mod):
    rng=b.rng
    # Use exactly the triangles that carry the lawn, not an independently fitted incline.
    parts=[m for m in site['parts'] if m['name']=='院前 · 起坡草地']
    if len(parts)!=1:
        raise RuntimeError('Lawn geometry changed')
    part=parts[0]
    t=BVHTree.FromPolygons(part['verts'],part['faces'],all_triangles=True)
    def ground(x,y):
        u,v,f=b.frame.point(x,y,0.)
        hit=t.ray_cast((u,v,6.),(0,0,-1.),20.)[0]
        if not hit:
            raise RuntimeError('Slope edge: '+str((x,y)))
        return hit.z-f
    for s in (-1,1):
        for j in range(2340):
            x=rng.uniform(4.285,18.2)
            y=rng.uniform(9.257,mod.STAIR_FOOT-.14)
            if x<5.22 and y<mod.STAIR_HEAD+.08:continue
            if x>11 and y>mod.LOWER_FLIGHT+.4:continue
            if x>13 and rng.random()<.67:continue
            if x>8 and rng.random()<.27:continue
            z=ground(s*x,y)
            b.put(6,(s*x,y,z-.002),rng.uniform(.45,.94),tilt=(-.18 if y>mod.STAIR_HEAD else 0.,s*.103))
        for x,y in ((5.42,13.28),(6.64,16.64),(10.39,16.23),(7.23,11.34),
                   (12.87,13.62),(16.92,12.47),(9.51,10.71),(10.4,12.75)):
            x=s*x+rng.uniform(-.26,.26)
            y=y+rng.uniform(-.55,.55)
            a=rng.uniform(1.28,1.93)
            for i in range(rng.randint(3,6)):
                ang=i*2.397
                q=x+.391*cos(ang)
                w=y+.36*sin(ang)
                b.put(rng.choice((1,1,1,2)),(q,w,ground(q,w)-.009),a*rng.uniform(.69,1.))
        for i in range(134):
            x=s*rng.uniform(4.46,11.15)
            y=rng.uniform(mod.STAIR_HEAD+.16,mod.STAIR_FOOT-.31)
            b.put(7,(x,y,ground(x,y)+.006),rng.uniform(.68,1.42))
        for i in range(54):
            x=s*(9.15+i*.262+rng.uniform(-.074,.074))
            y=rng.uniform(9.57,10.22)
            b.put(rng.choice((4,4,4,1)),(x,y,ground(x,y)),rng.uniform(.54,1.18))
        for j in range(20):
            k=rng.randrange(17)
            start=mod.STAIR_HEAD if k<8 else mod.LOWER_FLIGHT
            b.put(7,(s*rng.uniform(2.05,3.39),start+(k if k<8 else k-8)*mod.TREAD+rng.uniform(.075,mod.TREAD-.075),
                     -(k+1)*mod.RISE+.0435),rng.uniform(.82,1.41))
        b.row((s*4.18,7.438,.341),(s*4.18,9.51,.341),.829,.219,(0,0,4),.73,2)
    # Generate the foliage from the actual positions of the pot rims.
    rims=next(m for m in site['parts'] if m['name']=='门下 · 盆边')
    for i in range(0,len(rims['verts']),32):
        vs=rims['verts'][i:i+32]
        c=sum((Vector(v)for v in vs),Vector())/len(vs)
        loc=(c.x-b.x,c.y-b.y,c.z+.025)
        u=Vector(loc)
        key=list(FORMS)[0]
        z=rng.uniform(.73,1.08)
        b.data[0].append((u,rng.randrange(FORMS[key][1]),(0,0,rng.uniform(-pi,pi)),(z,z,z)))


def south_courtyard(pack,root,site,mod,full):
    from math import atan2
    is34=site['id'].endswith('34')
    frame=mod.Local(None,mod.B34 if is34 else mod.B33)
    frame.point=frame.pt
    b=Border(frame,pack,root,site)
    r=b.rng
    r.seed(76075+is34)
    def z(x,y):return mod.grade(frame,x,y)
    # Gradients follow the triangles in the R74.4 bed. Quantization is 0.1 mm.
    # Planting is omitted wherever the path/rain channel meets the soil.
    if is34:
        patches=[(7.16,22.41,-7.928,-5.932,1.),(25.294,26.3,-7.928,-5.933,.79),
                 (6.348,15.738,-16.56,-11.133,.66),(15.738,18.755,-12.331,-11.133,.61)]
    else:
        patches=[(.392,14.086,-10.793,-1.112,.84)]
    def place(k,x,y,size,offset=0):
        sx=(z(x+.019,y)-z(x-.019,y))/.038
        sy=(z(x,y+.019)-z(x,y-.019))/.038
        az=r.uniform(-pi,pi)
        dx=sx*cos(az)+sy*sin(az)
        dy=-sx*sin(az)+sy*cos(az)
        b.put(k,(x,y,z(x,y)+offset),size,az+frame.yaw,(atan2(dy,1.),-atan2(dx,sqrt(1+dy*dy))))
    for xmin,xmax,ymin,ymax,wet in patches:
        # Small groups of thin grass rather than a square grid of identical seed heads.
        for _ in range(int((xmax-xmin)*(ymax-ymin)*31)):
            x=r.uniform(xmin,xmax)
            y=r.uniform(ymin,ymax)
            limit=min(x-xmin,xmax-x,y-ymin,ymax-y)
            damp=.79+.121*sin(1.46*x+1.32*y)+.11*cos(3.3*x-y)+.142*sin(6.8*y+.9*x)
            w=wet*damp
            if r.uniform(0.,1.)<w:
                a=min(r.uniform(.61,1.29)*(.36+.75*w),.31+7*limit)
                place(6,x,y,a,.002)
            elif r.random()<.135 and limit>.07:
                place(11,x,y,r.uniform(.66,1.13))
            if r.random()<.029 and limit>.062:
                place(7 if r.random()<.81 else 12,x,y,r.uniform(.57,1.131),.005)
        # Windblown material and earth at the inside of the existing kerb.
        for x0,x1,y0,y1 in [(xmin,xmax,ymax,ymax),(xmax,xmax,ymin,ymax)]:
            for _ in range(int(7.3*((x1-x0)+(y1-y0)))):
                x=r.uniform(x0,x1)-r.uniform(.0,.104)*(x1==x0)
                y=r.uniform(y0,y1)-r.uniform(.0,.129)*(y1==y0)
                place(r.choice([11,11,10,10,7,6,6,6]),x,y,r.uniform(.47,.9),.004)
    # The separate kit contains two small samples of the old terrain under the
    # visible courtyard. Never overlay the complete campus with a second surface.
    if not full:
        info=mod.GRADES['34' if is34 else '33']
        x0,y0=info['origin']
        pts=[];faces=[]
        for j,row in enumerate(info['relative01mm']):
            for i,h in enumerate(row):
                pts.append((x0+2*i-b.x,y0+2*j-b.y,h*.0001))
                if j and i:
                    p=len(pts)-1
                    q=p-len(row)
                    faces.extend([(q-1,q,p),(q-1,p,p-1)])
        m=D.meshes.new(site['id']+' · 坡地样方')
        m.from_pydata(pts,[],faces)
        m.materials.append(material('草甸','#586339'))
        m.update()
        patch=D.objects.new(m.name,m)
        pack.objects.link(patch)
        patch.parent=root
        patch['R78_kit_only']=True
    b.scatter()


def landscape(pack,root,site,mod):
    sid=site['id']
    if sid=='center-zhuyuan':
        b=Border(mod.Local(None),pack,root,site)
        hotel(b,site,mod)
    elif sid=='south-sixth':
        b=Border(mod.sixth_frame(None),pack,root,site)
        sixth(b)
    elif sid=='south-xiangyuan':
        b=Border(mod.hall_frame(None),pack,root,site)
        hall(b)
    else:return
    b.scatter()
