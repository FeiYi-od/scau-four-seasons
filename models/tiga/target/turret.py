# SPDX-License-Identifier: GPL-3.0-only
"""Early M1 short turret, original metric exterior for Blender.
X forward, Y left, Z up. The pivot hierarchy is deliberately independent of the renderer.
"""
import bpy
from math import tau, pi, sin, cos, radians, atan2
from mathutils import Vector as V, Matrix
from forge import mat, node

def rz(a):
    return Matrix.Rotation(a,3,'Z')
def ry(a):
    return Matrix.Rotation(a,3,'Y')

class Parts:
    def __init__(self):
        self.v=[]; self.f=[]; self.mi=[]; self.sm=[]; self.m={}
    def face(self,a,c,s=False):
        self.f.append(a)
        self.mi.append(self.m.setdefault(c,len(self.m)))
        self.sm.append(s)
    def loft(self,rows,c,cap=True,smooth=False):
        n=len(rows[0]); off=len(self.v)
        for row in rows: self.v.extend(row)
        colors=[c]*(len(rows)-1) if isinstance(c,str) else c
        if cap:self.face(tuple(reversed(range(off,off+n))),colors[0])
        for i,co in enumerate(colors):
            for j in range(n):
                a=off+j; b=off+(j+1)%n
                self.face((a,b,b+n,a+n),co,smooth if isinstance(smooth,bool) else smooth[i])
            off+=n
        if cap:self.face(tuple(range(off,off+n)),colors[-1])
    def slab(self,p,z,Z,c):
        self.loft([[(x,y,w) for x,y in p] for w in (z,Z)],c)
    def box(self,x,y,z,X,Y,Z,c='paint',r=0,rot=None):
        a,b,h=X/2,Y/2,Z/2
        r=min(r,a*.9,b*.9)
        p=[(-a,-b),(a,-b),(a,b),(-a,b)] if not r else [
          (-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)]
        if rot is None:self.slab([(x+u,y+v) for u,v in p],z-h,z+h,c)
        else:
            o=V((x,y,z))
            self.loft([[o+rot@V((u,v,w)) for u,v in p] for w in (-h,h)],c)
    def beam(self,p,q,b,h,c='paint'):
        d=V(q)-V(p)
        self.box(*((V(p)+V(q))/2),d.length,b,h,c,rot=d.to_track_quat('X','Z').to_matrix())
    def rod(self,p,q,r,c='paint',n=12,r2=None,flat=False):
        o=V(p); t=V(q); a=(t-o).normalized()
        u=a.cross(V((0,0,1) if abs(a.z)<.99 else (1,0,0))).normalized(); v=a.cross(u)
        unit=[u*cos(j*tau/n)+v*sin(j*tau/n) for j in range(n)]
        self.loft([[loc+R*i for i in unit] for loc,R in [(o,r),(t,r if r2 is None else r2)]],c,True,not flat and n>7)
    def path(self,p,r,c='paint',n=8):
        # Bisect each corner to form a continuous mitered pipe.
        p=list(map(V,p))
        ds=[(b-a).normalized() for a,b in zip(p,p[1:])]
        rows=[]
        for i,o in enumerate(p):
            a=(ds[max(0,i-1)]+ds[min(i,len(ds)-1)]).normalized()
            if not i:u=a.orthogonal().normalized()
            else:u=prev.rotation_difference(a)@u
            prev=a; v=a.cross(u)
            rows.append([o+r*(u*cos(j*tau/n)+v*sin(j*tau/n)) for j in range(n)])
        self.loft(rows,c,True,True)
    def tx(self,x,y,z,L,r,c='paint',n=16):
        self.rod((x-L/2,y,z),(x+L/2,y,z),r,c,n)
    def ty(self,x,y,z,L,r,c='paint',n=16):
        self.rod((x,y-L/2,z),(x,y+L/2,z),r,c,n)
    def tz(self,x,y,z,L,r,c='paint',n=16):
        self.rod((x,y,z-L/2),(x,y,z+L/2),r,c,n)
    def lathe(self,x,y,z,p,c,n=48,axis='Z',cap=True):
        rows=[]; sm=[]
        for i,pt in enumerate(p):
            u,r=pt[:2]; h=pt[2] if len(pt)>2 else 0
            rows.append([(x+u,y+r*cos(j*tau/n),z+h+r*sin(j*tau/n)) if axis=='X' else
                         (x+r*cos(j*tau/n),y+r*sin(j*tau/n),z+u) for j in range(n)])
            if i:sm.append(abs(u-p[i-1][0])>1e-6)
        self.loft(rows,c,cap,sm)
    def bolt(self,x,y,z,r=.011,c='bolt'):
        self.tz(x,y,z+r*.17,r*.38,r*1.32,'shade',10)
        self.tz(x,y,z+r*.6,r*.72,r,c,6)
    def bolts(self,x,y,z,r,n=12,b=.011):
        for i in range(n):self.bolt(x+r*cos(tau*i/n),y+r*sin(tau*i/n),z,b)
    def handle(self,x,y,z,w,h,axis='Y',r=.009,c='paint'):
        p=[(-w/2,0),(-w/2,h*.64),(-w*.41,h),(w*.41,h),(w/2,h*.64),(w/2,0)]
        self.path([(x+(u if axis=='X' else 0),y+(u if axis=='Y' else 0),z+v) for u,v in p],r,c)
    def finish(self,name,parent,loc=(0,0,0),offset=None,bevel=0):
        mesh=bpy.data.meshes.new(name)
        if offset:self.v=[V(x)-V(offset) for x in self.v]
        mesh.from_pydata(self.v,[],self.f)
        for m in self.m:mesh.materials.append(mat(m))
        mesh.polygons.foreach_set('material_index',self.mi)
        mesh.polygons.foreach_set('use_smooth',self.sm)
        mesh.update()
        o=node(name,parent,loc,mesh)
        if bevel:
            mod=o.modifiers.new('Plate edge radius','BEVEL')
            mod.width=bevel; mod.segments=2; mod.limit_method='ANGLE'
            mod.angle_limit=.36; mod.harden_normals=True
        return o

stations=([-.238,-.628,.273,1.183,'C'],[-.201,.614,.275,1.025,'L'])
def armor(root):
    B=Parts()
    B.lathe(0,0,0,[(.004,1.051),(.058,1.051),(.059,1.08),(.104,1.08),(.11,1.135),(.158,1.15),(.18,1.13)],
            ['dark','bolt','track','shade','shade','paint'],96)
    B.finish('T01_Ring & splash guard',root)
    B=Parts()
    # Cheeks have different front rakes. The lower return rises under the ammunition compartment.
    footprints=[
       (.135,[(-1.36,-1.15),(.12,-1.326),(.784,-1.209),(.924,-.93),(.924,.93),(.81,1.23),(.12,1.326),(-1.36,1.15)]),
       (.244,[(-2.19,-1.017),(-.18,-1.478),(.759,-1.348),(.985,-.95),(.985,.95),(.825,1.378),(-.18,1.478),(-2.19,1.017)]),
       (.288,[(-2.235,-1.026),(-.18,-1.48),(.759,-1.348),(.985,-.95),(.985,.95),(.825,1.378),(-.18,1.48),(-2.235,1.026)]),
       (.916,[(-2.20,-.993),(-.19,-1.341),(.668,-1.216),(.94,-.896),(.94,.896),(.721,1.245),(-.19,1.341),(-2.20,.993)])]
    B.loft([[(x,y,z) for x,y in p] for z,p in footprints],['shade','paint','paint'])
    shell=B.finish('T02_Welded turret shell',root,bevel=.008)
    # Real roof apertures, solid annular castings, and a recessed dark interior.
    for x,y,r,z,k in stations:
        C=Parts(); C.tz(x,y,.907,.69,r-.014,'black',64)
        cut=C.finish('ApertureTool',root)
        m=shell.modifiers.new('Hatch throat '+k,'BOOLEAN');m.operation='DIFFERENCE';m.object=cut;m.solver='EXACT'
        bpy.context.view_layer.objects.active=shell
        bpy.ops.object.modifier_move_to_index(modifier=m.name,index=0)
        bpy.ops.object.modifier_apply(modifier=m.name)
        md=cut.data; bpy.data.objects.remove(cut,do_unlink=True); bpy.data.meshes.remove(md)
    B=Parts()
    for s in (-1,1):
        # Clipped inner corners leave a slot for the moving gun shield.
        dx=.00 if s==-1 else .096
        def row(z,points):
            return [(x,s*y,z) for x,y in (points if s==1 else reversed(points))]
        low=[(.75,.348),(1.623+dx,.348),(.742+dx,1.286),(-.08,1.42),(-.2,1.28)]
        mid=[(.75,.348),(1.825+dx,.348),(.867+dx,1.39),(-.18,1.48),(-.25,1.242)]
        high=[(.75,.348),(1.50+dx,.348),(.659+dx,1.243),(-.19,1.341),(-.23,1.183)]
        B.loft([row(.146,low),row(.256,mid),row(.914,high)],['shade','paint'])
        B.path([(1.50+dx,.349*s,.915),(.659+dx,1.243*s,.915),(-.19,1.341*s,.915),
                (-2.20,.993*s,.918)],.0053,'light')
        B.path([(-2.214,1.021*s,.29),(-.18,1.481*s,.29),(.855+dx,1.387*s,.275)],.007,'shade')
        B.box(1.105,.337*s,.51,.24,.022,.648,'track')
        B.box(1.13,.345*s,.85,.34,.03,.091,'shade')
        for i in range(3):
            B.bolt(1.065+i*.141,.373*s,.916,.013)
        # Cast lifting eyes, stepped mount and weld around perimeter.
        x=.627+dx; y=s*1.093
        B.box(x,y,.933,.151,.102,.036,'paint',.021)
        B.handle(x,y,.949,.094,.081,'X',.019)
        B.box(-2.08,s*.898,.937,.14,.11,.04,'paint',.02)
        B.handle(-2.08,s*.898,.953,.085,.083,'X',.017)
    B.box(.982,0,.893,.273,.7,.052,'paint',.013)
    B.box(1.12,0,.856,.04,.68,.033,'track')
    B.finish('T03_Short cheek arrays and roof lifting eyes',root,bevel=.003)
    B=Parts()
    # Early three-panel bustle roof.
    for i in (-1,0,1):
        x=-1.526; y=i*.675
        B.box(x,y,.921,1.144,.663,.014,'track',.043)
        B.box(x,y,.939,1.124,.647,.031,'paint',.042)
        B.box(x,y,.957,1.056,.586,.012,'paint',.037)
        for s in (-1,1):
            for j in (-1,1):
                B.box(x+s*.475,y+j*.251,.965,.115,.076,.012,'shade',.009)
                for a in (-1,1):B.bolt(x+s*.475+a*.03,y+j*.251,.972,.011,'light')
            B.handle(x+.372*s,y,.963,.116,.023,'Y',.006)
            for j in range(5):
                B.bolt(x-.386+j*.193,y+.307*s,.955,.007)
    B.box(-.85,0,.926,.047,2.351,.021,'paint')
    for i in range(17):B.bolt(-.85,-1.12+i*.14,.937,.009)
    B.finish('T04_Bustle blow-off plates',root,bevel=.0025)


PIVOT=(1.185,0,.467)
def gun(root):
    elevation=node('Elevation',root,PIVOT)
    recoil=node('Recoil',elevation)
    B=Parts()
    B.ty(.003,0,.012,.667,.327,'dark',64)
    B.ty(.036,0,.032,.655,.343,'shade',64)
    # Formed cover under the fixed upper return.
    for i in range(11):
        a=.51+.118*i
        B.ty(.034+.343*cos(a),0,.031+.343*sin(a),.635,.009,'bolt',10)
    def section(y):
        return [(x,y,z) for x,z in [(-.09,-.232),(.336,-.251),(.536,-.167),(.568,-.106),
                (.568,.124),(.492,.222),(.214,.335),(-.075,.335)]]
    B.loft([section(.322),section(-.322)],'paint')
    for s in (-1,1):
        B.path([(.34,.319*s,-.239),(.531,.319*s,-.163),(.562,.319*s,-.104),
                (.562,.319*s,.12),(.491,.319*s,.214),(.218,.319*s,.331)],.007,'light')
        B.box(.308,s*.246,.298,.164,.079,.026,'shade',.008,ry(.386))
        B.rod((.26,s*.247,.327),(.343,s*.247,.296),.02,'paint')
        B.ty(.288,s*.243,.342,.09,.018,'bolt',10)
        B.handle(.115,.18*s,.333,.101,.038,'X',.012)
        for x,z in ((.337,-.17),(.4,.156),(.216,.245)):
            B.ty(x,.324*s,z,.014,.025,'shade',10)
    B.lathe(0,0,0,[(.482,.202),(.57,.204),(.586,.196),(.591,.176),(.624,.17),(.645,.15),(.658,.145)],
            ['paint','paint','light','shade','paint','dark'],56,'X')
    for i in range(12):
        a=tau*i/12
        B.tx(.589,.186*cos(a),.186*sin(a),.019,.014,'bolt',6)
    # Coax port on the gunner's side and auxiliary sight aperture.
    for s,r,z in [(-1,.043,.006),(1,.032,.043)]:
        y=s*.249
        B.tx(.568,y,z,.034,r*1.4,'shade',24)
        B.tx(.591,y,z,.02,r*1.1,'dark',24)
        B.tx(.602,y,z,.006,r*.94,'black' if s==-1 else 'glass',20)
        if s==-1:
            B.tx(.642,y,z,.089,.019,'dark')
            B.tx(.686,y,z,.019,.021,'steel')
            B.tx(.698,y,z,.006,.012,'black')
        B.box(.576,y,z+r*1.48,.082,r*2.75,.018,'paint',.004,ry(.15))
    B.finish('G01_Trunnion • cast shield and coax',elevation,bevel=.0028)
    B=Parts()
    def p(profile,col,n=56):
        B.lathe(0,0,0,profile,col,n,'X')
    # Silver travel surface retracts into the stationary gland.
    p([(.042,.116),(.816,.116),(.829,.127),(.866,.127),(.883,.119)],
      ['steel','dark','shade','light'])
    p([(.869,.117),(.883,.126),(1.014,.126),(1.033,.123),(1.523,.117),
       (1.545,.113),(2.004,.107),(2.026,.101)],['light','paint','shade','paint','shade','paint','bolt'])
    # Eccentric evacuator slopes only along the top edge.
    p([(1.992,.105),(2.025,.108),(2.081,.134,.026),(2.117,.141,.032),
       (2.592,.141,.032),(2.65,.133,.028),(2.729,.098),(2.761,.097)],
       ['shade','paint','light','paint','paint','shade','paint'])
    p([(2.73,.094),(2.779,.103),(3.364,.098),(3.387,.096),(4.115,.089),
       (4.127,.084),(4.217,.084),(4.230,.079),(4.308,.079)],
       ['light','paint','shade','paint','bolt','paint','dark','shade'])
    for i,(x,r) in enumerate([(.89,.126),(1.039,.123),(1.517,.118),(1.562,.114),
        (1.987,.109),(2.026,.11),(2.742,.098),(2.795,.103),(3.351,.099),
        (3.399,.097),(4.097,.09),(4.195,.086)]):
        p([(x-.017,r-.002),(x-.016,r+.004),(x-.013,r+.007),
           (x+.013,r+.007),(x+.016,r+.004),(x+.017,r-.002)],
           ['bolt','light','shade' if i%3==1 else 'paint','light','bolt'],40)
        s=-1 if i%2 else 1
        B.box(x,s*(r+.007),-.007,.036,.024,.047,'shade',.004)
        B.ty(x,s*(r+.021),-.005,.009,.009,'bolt',6)
    for x in (2.121,2.566):
        B.tx(x,0,.032,.027,.144,'shade',48)
        B.tx(x+.016,0,.032,.006,.145,'light',48)
        for i in range(8):
            a=tau*(i+.5)/8
            B.rod((x,.141*cos(a),.032+.141*sin(a)),(x,.151*cos(a),.032+.151*sin(a)),.008,'bolt',6)
    for x1,x2,r1,r2 in [(.899,1.508,.126,.117),(1.557,1.987,.113,.107),(2.784,3.344,.103,.098),(3.39,4.108,.096,.089)]:
        for s in (-1,1):
            B.beam((x1,r1*.926*s,-.375*r1),(x2,r2*.926*s,-.375*r2),.008,.014,'shade')
    # Open bore with a dark recessed face, crown and compact muzzle reference housing.
    p([(4.271,.08),(4.288,.085),(4.334,.085),(4.35,.079),(4.401,.079),(4.418,.074),
       (4.422,.071),(4.422,.056),(4.415,.0525),(4.357,.0525),(3.933,.0525)],
       ['bolt','shade','steel','dark','steel','bolt','steel','dark','dark','black'],64)
    B.box(4.294,0,.106,.155,.1,.052,'shade',.009)
    B.box(4.285,0,.133,.18,.112,.014,'paint',.005)
    B.box(4.211,0,.106,.016,.089,.039,'dark',.004)
    B.box(4.2,0,.106,.009,.065,.029,'glass')
    for s in (-1,1):
        B.box(4.294,s*.051,.092,.097,.009,.066,'paint')
        B.ty(4.303,s*.062,.103,.019,.012,'bolt',6)
    B.finish('G02_M68A1 • 105 mm thermal shroud',recoil)
    return elevation,recoil


def flanks(root):
    B=Parts()
    for s in (-1,1):
        # Suspended bins have a sloping inner face fitted to the turret taper.
        outline=[(-2.2,1.014),(-.596,1.235),(-.516,1.359),(-.516,1.466),(-2.12,1.466),(-2.20,1.386)]
        def side(a):
            return [(x,y*s) for x,y in (a if s>0 else reversed(a))]
        B.slab(side(outline),.334,.844,'paint')
        B.slab(side(outline),.842,.863,'track')
        B.slab(side(outline),.862,.902,'paint')
        B.box(-1.321,1.473*s,.889,1.613,.028,.032,'light')
        B.box(-1.319,1.469*s,.347,1.605,.021,.033,'shade')
        B.box(-1.406,1.471*s,.593,.021,.012,.483,'shade')
        for x in (-2.053,-1.5,-1.333,-.637):
            B.box(x,1.481*s,.809,.069,.029,.097,'shade',.006)
            B.box(x,1.501*s,.813,.039,.024,.114,'paint',.006,ry(.09))
            B.tx(x,1.514*s,.857,.054,.011,'bolt',10)
            B.ty(x,1.519*s,.789,.021,.009,'dark',6)
            B.box(x,1.482*s,.414,.084,.027,.119,'shade')
            for dx in (-.024,.024): B.ty(x+dx,1.505*s,.378,.021,.012,'bolt',6)
            B.tx(x,1.503*s,.452,.086,.018,'paint')
        for x in (-1.766,-.993):
            B.handle(x,1.359*s,.902,.14,.033,'X',.007)
        # Folded tubular side rails, braces and tiedown brackets.
        B.path([(-2.162,1.427*s,.705),(-2.162,1.57*s,.705),(-2.129,1.603*s,.705),
                (-.198,1.603*s,.705),(-.151,1.572*s,.705),(-.095,1.353*s,.705)],.016,'paint',10)
        B.path([(-2.162,1.427*s,.364),(-2.162,1.57*s,.364),(-2.129,1.603*s,.364),
                (-.198,1.603*s,.364),(-.151,1.572*s,.364),(-.095,1.393*s,.364)],.016,'shade',10)
        for x in (-2.127,-1.41,-.528,-.203):
            B.rod((x,1.603*s,.349),(x,1.603*s,.722),.017,'paint',10)
            B.path([(x-.046,s*1.431,.28),(x,s*1.57,.323),(x,s*1.603,.4)],.013,'shade')
            for z in (.366,.705):
                B.tx(x,1.603*s,z,.087,.021,'shade',10)
                B.ty(x,1.621*s,z,.017,.009,'bolt',6)
        # Spare smoke ammunition lockers, offset ahead of the main stowage.
        B.box(-.323,s*1.453,.516,.328,.184,.311,'paint',.013)
        B.box(-.323,s*1.453,.677,.344,.194,.023,'shade',.016)
        B.box(-.323,s*1.453,.693,.344,.194,.015,'paint',.015)
        B.box(-.323,s*1.549,.64,.058,.017,.101,'bolt')
        B.tx(-.323,s*1.562,.631,.057,.012,'dark')
        # External tow cable and raised end eyes.
        B.path([(-2.173,s*1.106,.289),(-2.022,s*1.271,.263),(-1.748,s*1.39,.217),
                (-1.161,s*1.442,.188),(-.587,s*1.461,.194),(-.205,s*1.48,.219),(.201,s*1.427,.276)],
                .02,'track',12)
        for x,y,z in [(-1.79,1.388,.221),(-1.054,1.447,.19),(-.473,1.461,.201),(-.014,1.454,.248)]:
            B.box(x,y*s,z+.052,.043,.051,.147,'shade',.007)
            B.ty(x,(y+.027)*s,z+.093,.027,.013,'bolt',6)
        B.path([(.165,1.431*s,.273),(.26,1.413*s,.266),(.327,1.406*s,.293),
                (.329,1.403*s,.333),(.296,1.407*s,.361),(.246,1.421*s,.347),(.166,1.438*s,.281)],.014,'track')
        B.tx(.154,s*1.441,.276,.119,.027,'steel')
        B.ty(.289,s*1.401,.315,.099,.029,'paint')
    B.finish('T05_Side stowage, railings & tow cables',root)
    B=Parts()
    for s in (-1,1):
        # Twin banks of six, with flared tube collars at their open ends.
        B.box(.319,1.35*s,.652,.439,.153,.268,'shade',.039)
        B.box(.321,1.435*s,.693,.414,.115,.228,'paint',.038)
        B.path([(-.088,1.367*s,.75),(.072,1.372*s,.732),(.14,1.449*s,.698),(.165,1.47*s,.693)],.014,'dark')
        for j in range(2):
            for i in range(3):
                start=V((.208+.113*i+.044*j,(1.45+.018*j)*s,.664+.102*j))
                a=radians(62-17*i); d=radians(23+10*j)
                n=V((cos(d)*cos(a),s*cos(d)*sin(a),sin(d)))
                end=start+n*.27
                B.rod(start,end,.046,'shade',20,.044)
                for u,v,r,c in [(0,.069,.052,'paint'),(.081,.19,.047,'paint'),(.205,.235,.045,'light'),(.236,.269,.049,'paint'),(.269,.272,.037,'black'),(.272,.273,.031,'pad')]:
                    B.rod(start+n*u,start+n*v,r,c,18)
                B.rod(start+n*.055+V((0,0,.04)),start+n*.055+V((0,0,.058)),.011,'bolt',6)
        for x in (.179,.458):
            for z in (.592,.802):B.ty(x,1.5*s,z,.039,.016,'bolt',6)
    B.finish('T06_M250 • 2 x 6 launchers',root)

def bustle(root):
    B=Parts()
    # Shallow accessory carrier, selectable separately from the bustle itself.
    for z in (.378,.641,.747):
        x=-2.52-(z-.378)*.29
        B.path([(-2.155,-.962,z),(x+.103,-1.109,z),(x+.035,-1.106,z),(x,-1.065,z),
                (x,1.065,z),(x+.035,1.106,z),(x+.103,1.109,z),(-2.155,.962,z)],
                .016 if z!=.641 else .011,'paint')
    for i in range(-4,5):
        y=i*.262
        B.path([(-2.181,y,.423),(-2.281,y,.364),(-2.495,y,.364),(-2.526,y,.394),(-2.626,y,.756)],.015,'paint')
        if i%2==0:
            B.box(-2.237,y,.521,.054,.065,.443,'shade',.006)
            B.beam((-2.236,y,.292),(-2.504,y,.361),.05,.035,'shade')
            for z in (.349,.694):B.tx(-2.27,y,z,.025,.014,'bolt',6)
    for i in range(35):
        y=-1.02+i*.06
        B.rod((-2.209,y,.375),(-2.516,y,.375),.0035,'shade',6)
    for i in range(5):
        x=-2.255-i*.058
        B.rod((x,-1.073,.372),(x,1.073,.372),.0035,'shade',6)
    for i in range(29):
        y=-1.036+.074*i
        B.rod((-2.523,y,.375),(-2.598,y,.642),.003,'shade',6)
    for i in range(3):
        z=.441+i*.065
        B.rod((-2.523-(z-.378)*.29,-1.069,z),(-2.523-(z-.378)*.29,1.069,z),.0034,'shade',6)
    B.finish('T07_Optional rear carrier',root)
    B=Parts()
    for s in (-1,1):
        # Recoverable whip aerials, sprung bases and insulating boots.
        x=-1.917+.154*s; y=1.208*s
        B.box(x,y,.917,.202,.197,.048,'shade',.024)
        B.tz(x,y,.954,.042,.089,'paint',24)
        B.bolts(x,y,.975,.068,6,.009)
        B.lathe(x,y,0,[(.965,.052),(1.014,.052),(1.038,.039),(1.123,.038),(1.161,.023),(1.227,.018)],
                ['rubber','dark','rubber','dark','steel'],24)
        for i in range(6):B.tz(x,y,1.026+i*.016,.009,.042,'pad',16)
        t=1.61 if s>0 else 1.802
        def p(u):return (x-.145*u*u,y+s*.038*u,1.216+t*u)
        for i in range(9):
            B.rod(p(i/9),p((i+1)/9),.0088-.00058*i,'dark',8,.0088-.00058*(i+1))
        B.rod(p(.498),p(.514),.0085,'steel',10)
        B.tz(*p(1),.028,.0065,'pad',10)
        B.path([(x,y,.975),(x+.034,1.123*s,.936),(x+.15,1.081*s,.932),(x+.342,1.073*s,.933)],.007,'track')
        # Rear stowage attachment fixtures and tail panel handles.
        for d in (.279,.791):
            B.box(-2.217,d*s,.782,.04,.205,.084,'paint',.009)
            B.path([(-2.232,(d-.062)*s,.779),(-2.301,(d-.062)*s,.782),
                    (-2.301,(d+.062)*s,.782),(-2.232,(d+.062)*s,.779)],.01,'shade')
    B.box(-2.172,0,.936,.169,.178,.044,'paint',.027)
    B.bolts(-2.174,0,.958,.064,6,.008)
    B.tz(-2.175,0,1.119,.338,.025,'shade',16)
    B.tz(-2.175,0,1.26,.058,.042,'paint',16)
    B.tz(-2.175,0,1.325,.064,.014,'bolt')
    B.tz(-2.175,0,1.36,.02,.039,'paint',16)
    for j in range(3):
        a=j*tau/3; u=V((cos(a),sin(a),0)); q=V((-sin(a),cos(a),0))
        o=V((-2.175,0,1.325))
        B.rod(o,o+u*.103,.004,'steel',8)
        B.rod(o+u*.104-q*.011,o+u*.104+q*.012,.011,'dark',10,.027)
    B.finish('T08_Whips and crosswind transmitter',root)
