# SPDX-License-Identifier: GPL-3.0-only
"""Yukikaze display mounts. Original theatrical geometry, proportions adjusted for screen legibility.
The scene uses metres, with the bow toward -X. All moving groups are ordinary local transforms.
"""
from math import cos, sin, pi, tau
import bpy
from mathutils import Vector, Matrix

def _palette():
    prefix='Rig_YK_'
    def color(code):
        c=[int(code[i:i+2],16)/255 for i in (0,2,4)]
        return tuple((a/12.92 if a<=.04045 else ((a+.055)/1.055)**2.4) for a in c)+(1.,)
    mats={}
    for label,tone,metal,rough in [
        ('Hull','555F66',.26,.52),
        ('Top','515A61',.24,.57),
        ('Lip','748088',.32,.44),
        ('Deep','394248',.32,.52),
        ('Canvas','D3CBB6',.0,.91),
        ('Stitch','AFA68E',.04,.76),
        ('Blued','202E39',.52,.34),('Void','090F14',.12,.68),('Glass','16394B',.47,.19),
        ('Graphite','27343B',.44,.38),('Iron','485961',.58,.36),
        ('Steel','88999F',.61,.33),('Chrome','CED5CF',.72,.28),
        ('Ivory','E5DDC7',.19,.51),('Shade','A5AEA4',.26,.52),
        ('Floor','355351',.16,.64),
        ('Mat','1F353A',.16,.72), ('Leather','744836',.04,.61),
        ('Enamel','4A6768',.27,.44),
        ('Brass','C89C58',.57,.34),('Copper','AF7250',.5,.39),
        ('Red','9E4036',.24,.48),('Lamp','FFEBC1',.03,.35),
        ('Signal','88B8A0',.12,.31),
        ('Burnished','73664D',.76,.277),
        ('Piping','A77D54',.08,.594),
        ('Scale','F1E3BC',.12,.327)
    ]:
        name=prefix+label
        m=bpy.data.materials.get(name)
        if m is None:
            m=bpy.data.materials.new(name)
            m.use_nodes=True
            m.diffuse_color=color(tone)
            m.metallic=metal
            m.roughness=rough
            shader=m.node_tree.nodes.get("Principled BSDF")
            for k,v in [('Base Color',color(tone)),('Metallic',metal),('Roughness',rough)]:
                shader.inputs[k].default_value=v
            if label in {'Scale','Enamel','Leather','Burnished','Piping'}:
                shader.inputs['Coat Weight'].default_value=.134 if label in ('Leather','Piping') else .228
                shader.inputs['Coat Roughness'].default_value=.344 if label in ('Leather','Piping') else .226
            if label in {'Lamp','Signal'}:
                shader.inputs['Emission Color'].default_value=color(tone)
                shader.inputs['Emission Strength'].default_value=2.4 if label=='Lamp' else .33
        mats[label]=m
    return mats

class Batch:
    """A single indexed mesh per animated piece. No modifiers or drivers needed."""
    def __init__(self):
        self.v=[]; self.f=[]; self.mi=[]; self.sm=[]; self.slots={}
    def face(self,f,m,s=False):
        self.f.append(f)
        self.mi.append(self.slots.setdefault(m,len(self.slots)))
        self.sm.append(s)
    def solid(self,lower,upper,m,inside=None,outside=None,smooth=False):
        i=len(self.v); n=len(lower)
        self.v.extend(lower); self.v.extend(upper)
        self.face(tuple(reversed(range(i,i+n))),inside or m)
        self.face(tuple(range(i+n,i+n+n)),outside or m)
        for j in range(n):
            k=(j+1)%n
            self.face((i+j,i+k,i+k+n,i+j+n),m,smooth)
    def box(self,x,y,z,w,d,h,m,r=0,rot=None):
        a,b,c=w/2,d/2,h/2
        r=min(a*.94,c*.94,r)
        # Round the major castings in section and break the facing edges.
        if rot is None and r>=.022 and d>=.058 and w>=.192 and h>=.144:
            edge=min(.007,r*.25,b*.22)
            def band(t,inset):
                row=[]
                for i,(u,v) in enumerate(((a-r,c-r),(-a+r,c-r),(-a+r,-c+r),(a-r,-c+r))):
                    for j in range(4):
                        q=tau*(i+j/3)/4
                        row.append((x+u+(r-inset)*cos(q),y+t,z+v+(r-inset)*sin(q)))
                return row
            self.rings([band(b,edge),band(b-edge,0),band(-b+edge,0),band(-b,edge)],m)
            return
        # Cross-section in the XZ plane, extruded toward -Y.
        p=[(-a,-c),(a,-c),(a,c),(-a,c)] if not r else [
            (-a+r,-c),(a-r,-c),(a,-c+r),(a,c-r),
            (a-r,c),(-a+r,c),(-a,c-r),(-a,-c+r)]
        def side(v):
            if rot is None: return [(x+u,y+v,z+t) for u,t in p]
            ctr=Vector((x,y,z))
            return [tuple(ctr+rot@Vector((u,v,t))) for u,t in p]
        self.solid(side(b),side(-b),m)
    def slab(self,points,z1,z2,m,top=None,bottom=None):
        self.solid([(x,y,z1) for x,y in points],[(x,y,z2) for x,y in points],m,bottom,top)
    def tube(self,a,b,r,m,n=8,r2=None,caps=True,flat=False):
        a=Vector(a); b=Vector(b)
        d=(b-a).normalized()
        u=d.cross(Vector((0,0,1) if abs(d.z)<.95 else (1,0,0))).normalized()
        self.loft([a,b],[u,d.cross(u)],[r,r if r2 is None else r2],m,n,caps=caps,flat=flat)
    def loft(self,centres,basis,radii,m,n,caps=True,flat=False):
        u,v=basis
        unit=[u*cos(tau*j/n)+v*sin(tau*j/n) for j in range(n)]
        self.rings([[tuple(c+q*r) for q in unit] for c,r in zip(centres,radii)],m,caps,flat)
    def rings(self,rings,m,caps=True,flat=False):
        n=len(rings[0]); i=len(self.v)
        if caps: self.face(tuple(reversed(range(i,i+n))),m[0] if isinstance(m,list) else m)
        for j,ring in enumerate(rings):
            self.v.extend(ring)
            if not j: continue
            mat=m[j-1] if isinstance(m,list) else m
            for k in range(i,i+n):
                l=i+(k-i+1)%n
                self.face((k,l,l+n,k+n),mat,not flat)
            i+=n
        if caps: self.face(tuple(range(i,i+n)),m[-1] if isinstance(m,list) else m)
    def tx(self,x,y,z,L,r,m,n=12):
        self.tube((x-L/2,y,z),(x+L/2,y,z),r,m,n)
    def ty(self,x,y,z,L,r,m,n=12):
        self.tube((x,y-L/2,z),(x,y+L/2,z),r,m,n)
    def tz(self,x,y,z,L,r,m,n=12):
        self.tube((x,y,z-L/2),(x,y,z+L/2),r,m,n)
    def pipe(self,points,r,m,n=6):
        for a,b in zip(points,points[1:]):
            self.tube(a,b,r,m,n,caps=False)
    def beam(self,a,b,width,depth,m):
        v=Vector(b)-Vector(a)
        self.box(*((Vector(a)+Vector(b))*.5),v.length,width,depth,m,rot=v.to_track_quat('X','Z').to_matrix())
    def finish(self,name,mats):
        me=bpy.data.meshes.new(name)
        me.from_pydata(self.v,[],self.f)
        for key in self.slots: me.materials.append(mats[key])
        me.polygons.foreach_set('material_index',self.mi)
        me.polygons.foreach_set('use_smooth',self.sm)
        me.update()
        return me

def _profile(B,profile,materials,n):
    B.loft([Vector((x,0,0)) for x,r in profile],(Vector((0,1,0)),Vector((0,0,1))),
           [r for x,r in profile],materials,n,False)

def _tube(B,kind):
    main=kind=='M'
    if main:
        end=-4.93
        dims=[(0,.123),(.018,.132),(.10,.132),(.12,.122),(1.87,.138),(2.25,.141),
              (2.28,.154),(2.72,.163),(2.77,.188),(3.24,.201),(4.9,.217)]
        mats=['Steel','Hull','Deep','Hull','Hull','Lip','Hull','Lip','Hull','Iron']
        n=40
    else:
        end={'T':-1.81,'S':-1.62,'L':-1.26}[kind]
        R=.84 if kind=='L' else 1.
        dims=[(dx,r*R) for dx,r in [(0,.051),(.032,.051),(.122,.031),(.132,.028),
                 (.441,.028),(.478,.036),(.642,.04),(-end-.29,.05),(-end+.16,.057)]]
        mats=['Steel','Blued','Iron','Blued','Iron','Blued','Blued','Graphite']
        n=12
    throat=.072 if main else .019
    _profile(B,[(end+.35,throat),(end+.02,throat),(end,throat+.005)]+[(end+d,r) for d,r in dims],
             ['Void','Iron','Graphite']+mats,n)
    B.tx(end+.35,0,0,.014,throat+.002,'Void',n)
    if not main:
        for i in range(8 if kind!='L' else 4):
            B.tx(-.54+i*.047,0,0,.022,.06,'Iron',10)
        B.box(.108,0,0,.687,.145,.152,'Blued',.03)
        B.box(.381,0,0,.17,.156,.167,'Iron',.022)
        B.box(.11,0,.151,.182,.096,.206,'Graphite',.022)
        for j in range(3):
            B.box(.045+.066*j,0,.159,.019,.108,.135,'Iron')
        B.tx(.472,0,0,.044,.043,'Steel',8)
        return
    breech_start=len(B.v)
    B.tx(.393,0,0,.896,.257,'Iron',18)
    for x in (.167,.49,.778):B.tx(x,0,0,.068,.268,'Steel',18)
    B.box(.981,0,0,.682,.572,.572,'Graphite',.073)
    B.box(1.022,0,0,.479,.628,.598,'Ivory',.094)
    for x,r,m in [(1.346,.312,'Steel'),(1.39,.27,'Iron'),(1.437,.21,'Graphite'),(1.477,.156,'Steel')]:
        B.tx(x,0,0,.066,r,m,20)
    for j in range(10):
        a=j*tau/10
        B.tx(1.391,.282*cos(a),.282*sin(a),.04,.022,'Chrome',6)
    B.box(1.531,0,0,.066,.357,.042,'Brass')
    B.tx(1.569,0,0,.045,.046,'Graphite',10)
    for s in (-1,1):
        B.box(1.026,s*.323,0,.317,.034,.246,'Enamel',.042)
        for dx in (-.094,.094):B.ty(1.026+dx,s*.348,0,.024,.03,'Chrome',6)
        B.pipe([(.894,s*.226,.282),(.894,s*.226,.351),(1.207,s*.226,.351),(1.207,s*.226,.282)],.018,'Brass')
    for j in range(5):B.box(.896+j*.065,0,.314,.034,.245,.032,'Steel')

    # Keep the sliding breech above the turret floor at 45 degrees, even at
    # peak recoil. The barrel and muzzle keep their original length.
    B.v[breech_start:]=[(x*.48,y,z*.84) for x,y,z in B.v[breech_start:]]

def _boot(B):
    n=40
    rings=[]
    for j in range(15):
        t=j/14
        ring=[]
        for i in range(n):
            a=tau*i/n
            q=sin(t*pi)
            r=.216+.223*t+q*(.074+.027*(-1)**j+.027*sin(a*4+3*t)+.017*cos(a*9-2*t))
            z=r*(1+.74*t)*sin(a)-q*.062
            # Tuck the upper pleats under the lip at full elevation.
            if z>.34:z=.34+(z-.34)*.28
            x=-1.536+1.542*t+.368*t*z+.064*q*cos(3*a-3*t)
            ring.append((x,r*cos(a),z))
        rings.append(ring)
    rings.append([(.214,.284*cos(i*tau/n),.284*sin(i*tau/n)) for i in range(n)])
    B.rings(rings,['Canvas']*14+['Stitch'],False)
    for i in (0,10,20,30): B.pipe([ring[i] for ring in rings],.009,'Stitch',5)
    B.tx(-1.528,0,0,.094,.226,'Stitch',20)
    B.tx(-1.583,0,0,.034,.207,'Deep',20)
    for s in (-1,1):
        B.box(.165,s*.302,0,.476,.134,.546,'Ivory',.075)
        B.box(.183,s*.372,0,.374,.053,.369,'Shade',.04)
        B.tx(.213,s*.282,.235,.477,.073,'Steel',10)
        B.tx(.179,s*.282,.235,.344,.087,'Iron',12)
        B.ty(0,s*.383,0,.088,.174,'Iron',14)
        B.ty(0,s*.448,0,.056,.125,'Steel',14)
        for j in range(5): B.box(.098+j*.048,s*.398,0,.026,.031,.193,'Iron')

def _main_shell(base,hood):
    # Faceted weather deck, guard lips, stepped observation hoods and a clipped rear.
    lo=[(-1.973,-1.357),(-1.431,-1.8),(2.068,-1.8),(2.534,-1.31),
        (2.534,1.31),(2.068,1.8),(-1.431,1.8),(-1.973,1.357)]
    hi=[(-1.305,-1.268),(-.815,-1.711),(1.97,-1.711),(2.436,-1.221),
        (2.436,1.221),(1.97,1.711),(-.815,1.711),(-1.305,1.268)]
    for z,d,r,m in [(.061,.122,1.539,'Deep'),(.132,.066,1.617,'Lip'),(.176,.033,1.583,'Iron')]:
        base.tz(0,0,z,d,r,m,48)
    base.slab(lo,.177,.304,'Hull','Floor')
    # Wrap the sight opening up onto the roof. At high elevation the sight
    # looks through this return, clear of roof trim and the visor above it.
    roof=[(-1.305,-1.059),(-.701,-1.059),(-.701,-1.622),(-.913,-1.622),*hi[1:]]
    hood.slab(roof,2.27,2.35,'Lip','Top','Ivory')
    hood.slab([(.994*x,.994*y) for x,y in roof],2.348,2.39,'Deep','Top')
    for a,b in zip(roof[:3],roof[1:4]):
        hood.beam((*a,2.389),(*b,2.389),.03,.032,'Lip')
    def plate(B,p,q,r,s,normal):
        B.solid([tuple(v-normal*.071) for v in (p,q,r,s)],[p,q,r,s],'Hull','Ivory','Hull')
    for i in range(7):
        B=hood if i!=3 else base
        p,q=[Vector((*xy,.279)) for xy in lo[i:i+2]]
        s,r=[Vector((*xy,2.313)) for xy in hi[i:i+2]]
        normal=(q-p).cross(s-p).normalized()
        # The port corner and the side door are actual openings, including
        # internal reveals. Sharing the boundary parameters keeps the plates
        # watertight along the slanted edges.
        if i==0:
            def panel(t,k):
                return p.lerp(s,t).lerp(q.lerp(r,t),k)
            def patch(l,h,t,b):
                plate(B,panel(t,l),panel(t,h),panel(b,h),panel(b,l),normal)
            patch(0,1,0,.578)
            patch(.799,1,.578,1)
            a=panel(.578,.799)
            b=panel(1,.799)
            B.beam(a,b,.046,.047,'Deep')
            B.beam(panel(.578,0),panel(.578,.799),.048,.044,'Deep')
        elif i==1:
            def wall(x,t):
                a,b=p.lerp(s,t),q.lerp(r,t)
                return a.lerp(b,(x-a.x)/(b.x-a.x))
            def leaf(a,b,c,d):
                plate(B,wall(a,c),wall(b,c),wall(b,d),wall(a,d),normal)
            xl,xr=1.085,1.895
            plate(B,p,wall(xl,0),wall(xl,1),s,normal)
            plate(B,wall(xr,0),q,r,wall(xr,1),normal)
            leaf(xl,xr,0,.044)
            leaf(xl,xr,.837,1)
            for x in (xl,xr):
                B.beam(wall(x,.037),wall(x,.85),.061,.055,'Deep')
            for t in (.044,.837):
                B.beam(wall(xl-.032,t),wall(xr+.032,t),.078,.047,'Lip')
            for z in (.0,-.253):
                B.box(1.49,-1.902,z+.076,.648,.216,.043,'Iron',.012)
                for k in range(5):
                    B.box(1.276+k*.107,-1.902,z+.099,.026,.19,.011,'Lip')
            for x in (1.212,1.768):
                B.beam((x,-1.643,.217),(x,-1.92,-.29),.042,.053,'Hull')
            B.pipe([(1.01,-1.746,1.842),(1.01,-1.925,1.842),
                    (1.01,-1.925,.774),(1.01,-1.784,.774)],.026,'Lip',8)
        else:
            plate(B,p,q,r,s,normal)
        B.beam(p,q,.054,.072,'Deep')
        B.beam(s if i else s.lerp(r,.799),r,.055,.047,'Lip')
        if i==0:
            B.tube(p,p.lerp(s,.578),.018,'Lip',6)
        else:
            B.tube(p,s,.018,'Lip',6)
        if i in (1,5,3):
            count=12 if i!=3 else 10
            for j in range(count):
                f=(j+.5)/count
                a=p.lerp(q,f); b=s.lerp(r,f)
                for zz in (.064,.938):
                    t=a.lerp(b,zz)
                    B.tube(t-normal*.003,t+normal*.019,.022,'Lip',6,flat=True)
                if j%4==1 and not (i==1 and j==9):
                    B.tube(a,b,.016,'Deep',6)
                    for h in (.23,.46,.70):
                        t=a.lerp(b,h)
                        B.tube(t,t+normal*.027,.021,'Lip',6)
        if i in (1,5):
            sign=-1 if i==1 else 1
            y=sign*1.796
            for k in range(5):
                x=-.655+k*.621
                B.ty(x,y,1.985,.217,.014,'Lip',6)
            B.tx(.584,y+sign*.088,1.985,2.513,.014,'Lip',6)
            for k in range(6):
                y=sign*(1.84-.011*k)
                z=.51+k*.251
                B.pipe([(-.625,y-sign*.093,z),(-.625,y,z),(-.26,y,z),(-.26,y-sign*.093,z)],.019,'Lip')
            B.box(.543,sign*1.753,1.544,.857,.109,.419,'Deep',.055)
            for j in range(5):B.box(.543,sign*1.818,1.39+j*.078,.735,.097,.033,'Lip')
            if i==1:continue
            B.box(1.562,sign*1.777,1.129,.647,.109,1.249,'Deep',.09)
            B.box(1.562,sign*1.828,1.129,.568,.063,1.157,'Hull',.068)
            B.ty(1.562,sign*1.866,1.37,.069,.136,'Deep',16)
            B.ty(1.562,sign*1.915,1.37,.04,.098,'Glass',14)
            B.tx(1.703,sign*1.898,.981,.172,.022,'Lip',7)
            for zz in (.73,1.53):B.box(1.267,sign*1.87,zz,.104,.05,.086,'Lip')
    def front(t,y):
        return Vector((-1.973+.668*t,y,.279+2.034*t))
    def strip(a,b,z1,z2,c=None,d=None):
        plate(base,front(z1,b),front(z1,a),front(z2,a if c is None else c),front(z2,b if d is None else d),Vector((-1,0,0)))
    strip(-1.357,-1.041,0,.578,-1.357+.089*.578,-1.041)
    base.beam(front(.578,-1.357+.089*.578),front(.578,-1.041),.056,.052,'Deep')
    strip(1.041,1.357,0,1,1.041,1.268)
    strip(-.179,.179,0,1)
    for y in (-.61,.61):
        strip(y-.431,y+.431,0,.156)
        strip(y-.431,y+.431,.873,1)
        for t in (.158,.874):
            x,cy,z=front(t,y)
            base.ty(x-.009,cy,z,.895,.024,'Deep',8)
        # Recessed shadow behind the boot prevents sightlines straight through the turret.
        for t1,t2 in ((.145,.317),(.851,.888)):
            cells=[front(t1,y+.431),front(t1,y-.431),front(t2,y-.431),front(t2,y+.431)]
            base.solid([v+Vector((.108,0,0)) for v in cells],[v+Vector((.063,0,0)) for v in cells],'Graphite')
        for sign in (-1,1):
            yy=y+.432*sign
            base.beam(front(.107,yy),front(.921,yy),.047,.068,'Deep')
            for j in range(7):
                x,yy,z=front(.144+.124*j,yy)
                base.tx(x-.035,yy,z,.033,.022,'Lip',6)
    for y in (-.932,.932):
        visor=.716 if y>0 else -.716
        hood.box(-.664,visor,2.512,.527,.601,.275,'Hull',.064)
        hood.box(-.68,visor,2.663,.51,.64,.054,'Lip',.021)
        hood.box(-.928,visor,2.512,.061,.496,.155,'Deep',.019)
        hood.box(-.968,visor,2.512,.034,.369,.081,'Glass')
        hood.tz(1.633,y,2.436,.108,.408,'Deep',22)
        hood.tz(1.633,y,2.507,.061,.378,'Hull',22)
        for dy in (-.191,.191):
            hood.box(1.921,y+dy,2.529,.127,.108,.066,'Lip',.018)
            hood.ty(1.934,y+dy,2.558,.171,.022,'Deep',8)
        hood.pipe([(1.471,y,2.531),(1.471,y,2.611),(1.79,y,2.611),(1.79,y,2.531)],.021,'Lip')
        for j in range(3): hood.box(.94-j*.118,y*.341,2.449,.079,.453,.13,'Hull',.021)
    for x in (-.153,1.1):
        hood.ty(x,0,2.394,3.294,.013,'Deep',6)
        for i in range(11): hood.tz(x,(i-5)*.306,2.416,.032,.023,'Lip',6)
    for s in (-1,1):
        y=s*1.576
        for j in range(5):hood.tz(-.447+j*.527,y,2.464,.168,.018,'Lip',6)
        hood.tx(.604,y,2.548,2.158,.016,'Lip',6)
        # Folded lifting handles on the rear quarter.
        for xx in (.162,.624):
            hood.box(xx,s*1.077,2.417,.321,.126,.054,'Hull',.021)
            hood.pipe([(xx-.097,s*1.077,2.426),(xx-.097,s*1.077,2.506),(xx+.097,s*1.077,2.506),(xx+.097,s*1.077,2.426)],.017,'Lip')
        base.box(2.509,s*.826,1.319,.173,.598,.88,'Deep',.064)
        for i in range(8):base.box(2.609,s*.826,.975+i*.096,.096,.54,.049,'Lip')
    for i in range(6):
        z=.473+i*.29
        x=2.584-i*.011
        base.pipe([(x-.088,-.204,z),(x,-.204,z),(x,.204,z),(x-.088,.204,z)],.017,'Lip')

def _main_interior(B):
    for s in (-1,1):
        y=.61*s
        B.box(-.37,y,.345,2.444,.788,.068,'Mat')
        for i in range(12):B.box(-.43+i*.104,y,.396,.062,.72,.035,'Iron')
        for yy in (y-.458,y+.458):
            B.box(-.84,yy,.434,1.362,.142,.219,'Iron',.048)
            B.box(-.929,yy,.897,.775,.124,.881,'Shade',.122)
            B.box(-.976,yy,.914,.609,.145,.853,'Ivory',.128)
            B.ty(-1.07,yy,1.35,.165,.26,'Ivory',18)
            B.ty(-1.07,yy+s*.088,1.35,.044,.18,'Enamel',16)
            B.ty(-1.07,yy+s*.119,1.35,.026,.114,'Brass',14)
            B.box(.334,yy,.37,1.119,.063,.092,'Steel')
            B.box(.334,yy,.42,1.116,.027,.035,'Brass')
        yy=s*1.318
        if s>0:
            B.box(.717,yy,.744,.794,.508,.862,'Shade',.066)
            B.box(.717,yy,1.161,.873,.544,.102,'Iron',.034)
            B.box(.616,yy,1.387,.703,.467,.409,'Ivory',.052)
            B.box(.616,yy+s*.247,1.391,.61,.06,.326,'Enamel',.03)
            for n in (-1,1):
                x=.616+.149*n;z=1.403
                B.ty(x,yy+s*.291,z,.074,.118,'Brass',16)
                B.ty(x,yy+s*.338,z,.036,.095,'Ivory',16)
                for j in range(7):
                    a=(j-3)*.637
                    B.box(x+.076*sin(a),yy+s*.361,z+.076*cos(a),.011,.015,.018,'Graphite')
                B.tube((x,yy+s*.369,z),(x+.046*n,yy+s*.369,z+.049),.008,'Red',5)
            for j in range(5): B.box(.7,yy+s*.27,.61+.076*j,.55,.064,.032,'Iron')
            B.box(1.026,yy,1.36,.063,.406,.176,'Graphite',.018)
            B.box(1.087,yy,1.212,.107,.481,.064,'Steel',.019)
            for k in range(4):
                offset=yy+(k-1.5)*.102
                B.tx(1.061,offset,1.367,.046,.032,['Lamp','Brass','Signal','Red'][k],8)
                B.tz(1.101,offset,1.256,.057,.019,'Graphite',8)
                B.tz(1.101,offset,1.296,.021,.026,'Chrome',8)
            for k in range(5):B.box(.415+.098*k,yy,1.609,.035,.317,.035,'Shade')
            for k,m in enumerate(('Copper','Iron')):
                dy=yy+s*(.054+k*.092)
                B.pipe([(.557,dy,.867),(.047,dy,.867),(-.034,dy,.767),(-.034,dy,.36),(-1.034,dy,.36)],.036,m,8)
            B.box(-1.04,yy+s*.102,.474,.258,.329,.334,'Enamel',.038)
            B.box(-1.04,yy+s*.272,.492,.196,.044,.189,'Shade',.025)
            for dx in (-.798,-.326):
                B.box(dx,yy+s*.097,.358,.057,.249,.098,'Steel',.018)
        x=1.398
        B.tz(x,y,.362,.101,.253,'Graphite',16)
        B.tz(x,y,.588,.414,.072,'Chrome',12)
        from gun_details import upholstery
        upholstery(B,x,y,.882,.502,.44,.12)
        B.box(x+.254,y,1.006,.029,.328,.104,'Graphite')
        B.tz(x,y,.517,.104,.112,'Iron',10)
        B.box(x-.326,y,.412,.267,.418,.079,'Iron',.026)
        for k in range(4):B.box(x-.411+k*.055,y,.467,.03,.372,.032,'Steel')
        for dy in (-.21,.21):
            B.pipe([(x-.097,y+dy,.849),(x-.097,y+dy,.974),(x+.181,y+dy,.974)],.02,'Steel')
        B.box(2.293,y,1.215,.165,.875,1.633,'Shade',.064)
        B.box(2.187,y,1.215,.066,.761,1.543,'Ivory')
        B.tx(2.129,y,1.57,.088,.177,'Iron',16)
        B.tx(2.078,y,1.57,.04,.128,'Glass',16)
        B.box(2.112,y+.209,1.093,.067,.166,.036,'Brass')
        B.box(2.296,y,2.097,.228,.831,.128,'Graphite')
        B.box(2.163,y,2.097,.081,.682,.083,'Lamp')

def _aa_head(B,kind):
    B.box(.06,0,-.112,.651,.213,.117,'Hull',.034)
    B.box(.091,0,-.084,.524,.235,.047,'Lip')
    for s in (-1,1):
        B.box(.184,s*.105,-.012,.369,.049,.113,'Graphite',.034)
        B.pipe([(.291,s*.085,-.096),(.391,s*.146,-.142),(.479,s*.146,-.142)],.019,'Iron')
        B.tx(.494,s*.146,-.143,.132,.03,'Leather',8)
    # Low backup bead, with the active sight on a separate articulated arm.
    B.box(-.17,0,.121,.039,.032,.118,'Iron',.004)
    B.tz(-.17,0,.202,.051,.008,'Brass',6)
    B.ty(0,0,0,.244,.099,'Hull',12)

def _aa_base(B,kind):
    triple=kind=='T'
    light=kind=='L'
    r=.767 if triple else (.31 if light else .379)
    z=1.13 if triple else 1.24
    f=.463 if triple else .144
    n=24 if triple else 16
    for h,d,k,m in [(.046,.092,1,'Deep'),(.121,.064,.86,'Hull'),(.161,.034,.799,'Lip')]:
        B.tz(0,0,h,d,k*r,m,n)
    for i in range(10 if triple else 6):
        a=tau*i/(10 if triple else 6)
        B.tz(.918*r*cos(a),.918*r*sin(a),.101,.031,.024,'Steel',6)
    B.tube((0,0,.162),(0,0,z-.364),.533*r,'Hull',n,.358*r)
    B.tz(0,0,z-.409,.073,.472*r,'Deep',n)
    B.tz(0,0,z-.347,.088,.615*r,'Hull',n)
    B.box(0,0,z-.291,.424,2*f+.14,.148,'Iron',.038)
    for s in (-1,1):
        y=s*f
        B.box(0,y,z-.135,.294,.092,.353,'Hull',.072)
        B.ty(0,s*(f+.034),z,.109,.145,'Hull',12)
        B.ty(0,s*(f+.106),z,.051,.102,'Lip',12)
        B.ty(0,s*(f+.146),z,.039,.051,'Graphite',8)
        # Cut-corner wing guards keep the centre open for the animated model.
        width=.548 if triple else (.184 if light else .226)
        x=-.468 if triple else -.317
        y=s*(f+width*.5+.057)
        height=1.009 if triple else .653
        centre=z-(.203 if triple else .16)
        B.box(x,y,centre,.079,width,height,'Hull',.025)
        B.box(x+.039,y,centre,.045,width*.909,height*.924,'Deep',.016)
        for edge in (-1,1):
            B.box(x-.043,y,centre+edge*(height*.5-.021),.024,width,.046,'Lip')
            B.tube((0,s*f,z-.248),(x,s*(f+.119),centre+.211*edge),.032,'Iron',7)
        if triple:
            B.box(x+.106,s*(f+width+.041),centre-.09,.264,.061,.81,'Hull',.088)
            for k in range(5):
                B.tx(x-.04,y+s*.198,centre-.35+.177*k,.04,.02,'Lip',6)
            B.tube((.018,s*.264,.31),(.672,s*.721,.374),.065,'Iron',8)
            B.tz(.672,s*.721,.475,.219,.067,'Steel',8)
            from gun_details import upholstery
            upholstery(B,.672,s*.721,.653,.372,.347,.08)
            B.box(.672,s*.721,.565,.31,.33,.057,'Iron',.014)
            B.pipe([(.621,s*.719,.557),(.861,s*.719,.557),(.861,s*.719,.813)],.027,'Iron')
            B.box(.24,s*.816,.223,.487,.318,.073,'Graphite')
            B.tube((.177,s*.342,.279),(.202,s*.805,.18),.047,'Iron',7)
            for i in range(5): B.box(.052+i*.093,s*.816,.269,.045,.29,.027,'Lip')
            B.tube((0,s*.344,.813),(.236,s*.664,.907),.051,'Iron',8)
            B.ty(.236,s*.681,.907,.126,.051,'Steel',16)
            for j in range(12):
                a=tau*j/12
                def wheel(b): return (.236+.177*cos(b),s*.729,.907+.177*sin(b))
                B.tube(wheel(a),wheel(a+pi/6),.019,'Lip',5,caps=False)
                if j%4==0:B.tube(wheel(a),(.236,s*.729,.907),.016,'Steel',5)
    if triple:
        B.ty(0,0,z,.943,.085,'Iron',10)
    else:
        B.tz(0,0,.388,.061,.541*r,'Deep',16)
        B.tz(0,0,.577,.033,.479*r,'Lip',16)

def build(key,idx,loc,heading):
    """Make one local rig. All repeating geometry shares Blender Mesh datablocks."""
    if key not in ('M','T','S'): raise ValueError(key)
    prefix='Rig_'+idx
    kind='L' if key=='S' and idx in ('A20','A21') else key
    main=key=='M'
    col=bpy.data.collections.get('Rig · 雪风展示炮组')
    if col is None:
        col=bpy.data.collections.new('Rig · 雪风展示炮组')
        bpy.context.scene.collection.children.link(col)
    def node(suffix,parent=None,xyz=(0,0,0),data=None):
        ob=bpy.data.objects.new(prefix+suffix,data)
        col.objects.link(ob)
        ob.parent=parent
        ob.location=xyz
        if data is None:ob.empty_display_size=.088
        return ob
    def geom(suffix,parent,producer,number=''):
        name='Rig_YK_'+kind+suffix
        data=bpy.data.meshes.get(name)
        if data is None:
            B=Batch()
            producer(B)
            data=B.finish(name,_palette())
        return node(suffix+number,parent,data=data)
    import gun_details as details
    root=node('',None,loc)
    root.rotation_euler.z=heading
    yaw=node('_Yaw',root)
    if main:
        if bpy.data.meshes.get('Rig_YK_M_Pan') is None or bpy.data.meshes.get('Rig_YK_M_Hood') is None:
            base,hood=Batch(),Batch()
            _main_shell(base,hood)
            for b,suffix in ((base,'_Pan'),(hood,'_Hood')):
                if not bpy.data.meshes.get('Rig_YK_M'+suffix):b.finish('Rig_YK_M'+suffix,_palette())
        for suffix in ('_Pan','_Hood'): node(suffix,yaw,data=bpy.data.meshes['Rig_YK_M'+suffix])
        def gallery(B):
            _main_interior(B)
            details.operator(B,kind)
        geom('_Gallery',yaw,gallery)
        hatch=geom('_Hatch',yaw,details.hatch)
        hatch.location=(1.908,-1.828,.375)
        hatch['openAngle']=90
        node('_Ingress',yaw,(1.49,-1.30,1.55))
    else:
        def pedestal(B):
            _aa_base(B,kind)
            details.operator(B,kind)
        geom('_Pedestal',yaw,pedestal)
    seat,eye,access=details.anchors(kind)
    node('_Seat',yaw,seat)
    node('_Eye',yaw,eye)
    node('_Access',yaw,access)
    sight=geom('_Sight',yaw,lambda b:details.sight(b,kind))
    sight.location=eye
    sight.rotation_euler.y=(3 if main else 18)*pi/180
    offset={'M':-4.93,'T':-1.81,'S':-1.62,'L':-1.26}[kind]
    ylist={'M':(-.61,.61),'T':(-.29,0,.29),'S':(0,)}[key]
    for j,y in enumerate(ylist,1):
        n=str(j)
        pitch=node('_Pitch'+n,yaw,(-1.07 if main else 0,y,1.35 if main else (1.13 if key=='T' else 1.24)))
        pitch.rotation_euler.y=(3 if main else 18)*pi/180
        pitch['minPitch']=0
        pitch['maxPitch']=45 if main else 54
        slide=node('_Slide'+n,pitch)
        node('_Tip'+n,slide,(offset,0,0))
        geom('_Barrel',slide,lambda b:_tube(b,kind),n)
        geom('_Cradle',pitch,_boot if main else lambda b:_aa_head(b,kind),n)
    return root
