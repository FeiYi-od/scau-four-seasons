# SPDX-License-Identifier: GPL-3.0-only
"""Blue Whale running gear. Dimensions are in metres, vehicle points along +Y."""
import math as _m
import bpy
import bmesh
from math import cos, sin, pi, tau
from mathutils import Vector as V

X, Y, Z = V((1,0,0)), V((0,1,0)), V((0,0,1))
REAR, FRONT = V((0,-.52934,.190)), V((0,.51072,.190))
CRANK, STAND = V((0,-.058,.222)), V((-.112,-.088,.132))
STAND_AXIS = V((.45,-.13,-.884)).normalized()
STAND_FOLDED = -1.6


def _paint():
    table = {
        # sRGB colour, metallic, roughness
        'tyre': ('232528', .01, .76),
        'tread': ('292A2D', .01, .71),
        'black': ('171B21', .20, .39),
        'trim': ('2C3039', .05, .51),
        'graphite': ('333A44', .56, .34),
        'alloy': ('515B67', .69, .32),
        'steel': ('9AA6B1', .77, .28),
        'chrome': ('C6D1D8', .86, .21),
        'navy': ('20304D', .14, .36),
        'hem': ('19253B', .14, .41),
        'blue': ('2363D3', .24, .25),
        'amber': ('E58019', .14, .26),
        'prism': ('FFAD39', .24, .22),
        'darkRed': ('65131C', .31, .30),
        'red': ('CE2432', .23, .24),
        'ruby': ('F43B38', .28, .23),
        'id': ('BCC6BF', .17, .56),
    }
    def linear(v):
        x = v / 255.
        return x/12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4
    out = {}
    for key, (hexval, metal, rough) in table.items():
        color = tuple(linear(int(hexval[i:i+2],16)) for i in (0,2,4)) + (1.,)
        mat = bpy.data.materials.new("Run." + key)
        mat.use_nodes = True
        mat.diffuse_color = color
        mat.metallic = metal
        mat.roughness = rough
        bs = mat.node_tree.nodes.get("Principled BSDF")
        bs.inputs["Base Color"].default_value = color
        bs.inputs["Metallic"].default_value = metal
        bs.inputs["Roughness"].default_value = rough
        out[key] = mat
    return out


def _link(obj, parent, p):
    collection = parent.users_collection[0] if parent.users_collection else bpy.context.scene.collection
    collection.objects.link(obj)
    obj.parent = parent
    obj.location = parent.matrix_world.inverted() @ V(p)
    return obj


def _pivot(name, parent, p):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_type = 'PLAIN_AXES'
    ob.empty_display_size = .038
    _link(ob, parent, p)
    bpy.context.view_layer.update()
    return ob


class _Part:
    """Accumulate independent closed pieces in one mesh per mechanical assembly."""
    def __init__(self, mats):
        self.m = mats
        self.verts, self.faces, self.mi, self.keys = [], [], [], []

    def loft(self, rows, mat, cyclic=False):
        n = len(rows[0])
        off = len(self.verts)
        if mat not in self.keys:
            self.keys.append(mat)
        idx = self.keys.index(mat)
        for row in rows:
            self.verts.extend(row)
        nf = len(self.faces)
        for j in range(len(rows) if cyclic else len(rows)-1):
            a = off + j*n
            b = off + ((j+1)%len(rows))*n
            for i in range(n):
                k = (i+1)%n
                self.faces.append((a+i,a+k,b+k,b+i))
        if not cyclic:
            self.faces.append(tuple(range(off+n-1,off-1,-1)))
            self.faces.append(tuple(range(len(self.verts)-n,len(self.verts))))
        self.mi.extend([idx]*(len(self.faces)-nf))

    def finish(self, label, parent, base=None):
        p = parent.matrix_world.translation.copy() if base is None else V(base)
        mesh = bpy.data.meshes.new("Run." + label)
        mesh.from_pydata([v-p for v in self.verts], [], self.faces)
        for key in self.keys:
            mesh.materials.append(self.m[key])
        mesh.polygons.foreach_set('material_index',self.mi)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.normal_update()
        for face in bm.faces:
            face.smooth = True
        for edge in bm.edges:
            edge.smooth = edge.calc_face_angle(pi) < .748
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        ob = bpy.data.objects.new("Run." + label, mesh)
        _link(ob, parent, p)
        return ob

    def spin(self, p, d, profile, mat, n=32, loop=False, u=None):
        """Surface of revolution. Profile pairs are axial distance and radius."""
        p, d = V(p), V(d).normalized()
        if u is None:
            u = X if abs(d.x) < .85 else Y
        v = d.cross(u).normalized()
        u = v.cross(d)
        ring = [u*cos(tau*i/n) + v*sin(tau*i/n) for i in range(n)]
        self.loft([[p+d*t+r*q for q in ring] for t,r in profile],mat,loop)

    def rod(self, a,b,r,mat,n=16,bevel=0.,r2=None):
        a,b = V(a),V(b)
        length = (b-a).length
        t = r if r2 is None else r2
        w = min(bevel,.45*length,.8*r,.8*t)
        if w:
            section = [(0,r-w),(w,r),(length-w,t),(length,t-w)]
        else:
            section = [(0,r),(length,t)]
        self.spin(a,b-a,section,mat,n)

    def path(self, points, r, mat, n=8, u=None):
        points = [V(p) for p in points]
        rows = []
        for i,p in enumerate(points):
            d = (points[min(i+1,len(points)-1)] - points[max(i-1,0)]).normalized()
            if u is None:
                u = X if abs(d.x)<.85 else Y
            v = d.cross(u).normalized()
            u = v.cross(d)
            rows.append([p+r*(u*cos(tau*j/n)+v*sin(tau*j/n)) for j in range(n)])
        self.loft(rows,mat)

    def box(self, p, size, mat, radius=.003, bevel=.001, u=X, v=Y, n=3):
        """Moulded rounded rectangle in the u,v plane, extruded along u×v."""
        p,u,v = V(p),V(u).normalized(),V(v).normalized()
        d = u.cross(v).normalized()
        v = d.cross(u)
        a,b,h = [x*.5 for x in size]
        radius = min(radius, a*.994, b*.994)
        w = min(bevel,h*.91,radius*.95)
        profile = [(-h,w),(-h+w,0.),(h-w,0.),(h,w)] if w else [(-h,0.),(h,0.)]
        ring = []
        for k,(i,j) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            center = p + u*i*(a-radius) + v*j*(b-radius)
            for l in range(n+1):
                t = (k+l/n)*pi*.5
                ring.append((center,u*cos(t)+v*sin(t)))
        self.loft([[c+(radius-w0)*q+d*z for c,q in ring] for z,w0 in profile], mat)

    def hex(self, p, d, r=.008, mat='steel', washer=True):
        p,d = V(p), V(d).normalized()
        if washer:
            self.rod(p-.12*r*d,p+.16*r*d,1.36*r,'alloy',14)
        self.spin(p,d,[(.10*r,r),(.64*r,r),(.74*r,.87*r)],mat,6)
        if r>.0054:
            self.rod(p+.732*r*d,p+.758*r*d,.44*r,'black',6)


def _tire(g,c):
    # A continuous centre band reaches the nominal rolling radius. The curved
    # tread blocks fall away at the shoulder, tangent to the sidewall.
    profile = [(-.028,.132),(-.035,.137),(-.039,.144),(-.041,.155),
               (-.040,.164),(-.037,.172),(-.032,.178),(-.026,.1827),
               (-.018,.1865),(-.010,.1880),(-.003,.18855),(-.0026,.190)]
    g.spin(c,X,profile+[(-x,r) for x,r in reversed(profile)],'tyre',80,True)
    def point(x,r,t):
        return c + X*x + Y*(r*cos(t)) + Z*(r*sin(t))
    for s in (-1,1):
        d = X*s
        for rad,x in ((.144,.039),(.155,.041)):
            g.spin(c,d,[(x-.00045,rad-.00075),(x+.00040,rad-.00058),
                        (x+.00053,rad+.00032),(x-.00045,rad+.00067)],'tread',64,True)
        # Directional cuts and short shoulder sipes. Slight staggering across
        # the centre rib avoids a rigid ladder pattern in silhouette.
        for i in range(36):
            t = tau*(i + (.32 if s==1 else 0))/36
            def lug(shape, shift):
                rows = []
                for x,r,skew,width in shape:
                    a = t + shift + skew
                    rows.append([point(s*x, r-.0021, a-width),
                                 point(s*x, r-.0021, a+width),
                                 point(s*x, r, a+width-.005),
                                 point(s*x, r, a-width+.005)])
                g.loft(rows,'tread')
            lug([(.002,.18995,.0,.047),(.010,.18936,.006,.058),
                 (.018,.18782,.031,.058),(.025,.18467,.068,.046),
                 (.032,.17948,.084,.026)],0.)
            lug([(.023,.1857,-.009,.013),(.030,.18116,.003,.024),
                 (.036,.1742,.022,.035),(.0385,.16942,.045,.026)],.0)


def _wheel(mats,c,parent,is_rear):
    g = _Part(mats)
    _tire(g,c)
    g.finish(('Rear' if is_rear else 'Front')+'.Pneumatic',parent)
    g = _Part(mats)
    # Rolled rim with contrasting machined edge.
    g.spin(c,X,[(-.032,.137),(-.033,.135),(-.032,.130),(-.026,.128),
                (-.022,.123),(.022,.123),(.026,.128),(.032,.130),(.033,.135),
                (.032,.137),(.028,.138),(-.028,.138)],'graphite',64,True)
    for s in (-1,1):
        g.spin(c,X*s,[(.032,.1349),(.0333,.1348),(.0333,.1333),
                      (.032,.1331)],'alloy',64,True)
    # Thick cast spokes, flared at the feet and tapering towards the rim.
    count = 10 if not is_rear else 12
    for i in range(count):
        a = tau*i/count
        r = Y*cos(a)+Z*sin(a)
        t = X.cross(r)
        rows = []
        sections = ((.038,0,.012,.016),(.056,.002,.008,.013),
                    (.111,.010,.0055,.009),(.126,.010,.010,.011))
        if is_rear:
            sections = ((.088,0,.013,.016),(.111,.007,.008,.012),(.126,.010,.010,.014))
        for l,k,w,deep in sections:
            p = c+l*r+k*t
            rows.append([p+w*t*x+deep*X*y for x,y in (
                (1,-.65),(1,.65),(.66,1),(-.66,1),(-1,.65),(-1,-.65),(-.66,-1),(.66,-1))])
        g.loft(rows,'graphite')
    # Valve stem and dust cap.
    q = (Y*cos(.5*tau/count)+Z*sin(.5*tau/count))
    g.rod(c+q*.124,c+q*.111,.0033,'black',10)
    g.rod(c+q*.113,c+q*.106,.004,'alloy',10,.0006)
    if is_rear:
        g.spin(c,X,[(-.042,.086),(-.038,.097),(-.032,.100),(.032,.100),
                    (.038,.097),(.042,.086)],'black',56)
        for s in (-1,1):
            d = X*s
            g.spin(c,d,[(.041,.091),(.044,.088),(.044,.080),
                        (.048,.078),(.051,.065),(.052,.037),
                        (.054,.033),(.054,.020),(.057,.018)],'graphite',48)
            g.spin(c,d,[(.044,.083),(.04465,.083),(.04465,.0815),
                        (.044,.0815)],'alloy',48,True)
            for k in range(8):
                a = k*tau/8 + pi/8
                p = c+d*.044+(Y*cos(a)+Z*sin(a))*.0857
                g.hex(p,d,.0034,'alloy',False)
    else:
        g.spin(c,X,[(-.043,.038),(-.037,.048),(-.023,.049),
                    (-.016,.044),(.016,.044),(.023,.049),
                    (.037,.048),(.043,.038)],'graphite',48)
        for s in (-1,1):
            d = X*s
            g.spin(c,d,[(.041,.041),(.045,.038),(.045,.028),
                        (.048,.025),(.049,.020),(.052,.018)],'black',40)
            g.spin(c,d,[(.045,.035),(.0457,.0345),(.0457,.0334),
                        (.045,.033)],'alloy',40,True)
            for k in range(6):
                a = k*tau/6
                p = c+d*.045+(Y*cos(a)+Z*sin(a))*.0309
                g.hex(p,d,.003,'alloy',False)
    g.finish('Rear.HubMotor' if is_rear else 'Front.CastRim',parent)


def _fender(mats,c,parent,is_rear):
    g = _Part(mats)
    # Cross sections progress round the wheel, with a deeper, variable skirt on
    # the rear. Both the hem and the inside of the mudguard are real surfaces.
    rows = []
    hems = {-1:[], 1:[]}
    count = 46 if is_rear else 35
    w = .076 if is_rear else .058
    for j in range(count+1):
        u = j/count
        t = (-.05+3.395*u) if is_rear else (.546+1.997*u)
        e = u**8-(1.-u)**8
        arch = _m.exp(-((t-1.47)/.54)**2)
        if is_rear:
            inner = .165-.145*arch
        else:
            inner = .157-.021*_m.exp(-((t-1.97)/.35)**2)
        def point(x, r):
            a = t - e*abs(x/w)**3*.080
            return c+X*x+(Y*cos(a)+Z*sin(a))*r
        crown = .214 if is_rear else .209
        # x fraction, radial level, thickness component on x and normal
        half = [(.0,crown,0,1),(.33,crown-.001,.12,.992),
                (.58,crown-.004,.27,.963),(.75,crown-.009,.48,.875),
                (.89,crown-.017,.77,.625),(.968,crown-.027,.94,.34),
                (.994,crown-.036,.99,.125),(1.,inner+.005,1,0),
                (1.002,inner,1,0)]
        top,inside = [],[]
        for s in (-1,1):
            section = reversed(half) if s==-1 else half[1:]
            for f,r,nx,nr in section:
                top.append(point(w*f*s,r))
                inside.append(point((w*f-.0042*nx)*s,r-.0042*nr))
            hems[s].append(point(s*(w-.0017),inner))
        rows.append(top+inside[::-1])
    g.loft(rows,'navy')
    for s in (-1,1):
        g.path(hems[s],.00245,'hem',7)
    if is_rear:
        # The separate decal sits on the plate at a radius of .220 m.
        a = 1.935
        normal = Y*cos(a)+Z*sin(a)
        tangent = -Y*sin(a)+Z*cos(a)
        p = c+normal*.214
        g.box(p,(.055,.043,.009),'hem',.006,.002,X,tangent)
        g.box(p+normal*.0049,(.046,.035,.0018),'id',.0026,.0005,X,tangent)
        # Deep return under the rear reflector, following the curve of the tyre.
        a = 3.255
        normal = Y*cos(a)+Z*sin(a)
        tangent = Y*sin(a)-Z*cos(a)
        p = c+normal*.213
        g.box(p,(.130,.076,.031),'navy',.023,.009,X,tangent,5)
        g.box(p+normal*.014,(.098,.035,.009),'hem',.011,.002,X,tangent,4)
        g.box(p+normal*.018,(.089,.029,.008),'darkRed',.008,.002,X,tangent)
        g.box(p+normal*.0217,(.083,.023,.003),'red',.006,.001,X,tangent)
        for k in range(-8,9):
            q = p+normal*.02325 + X*(k*.0044)
            g.rod(q-tangent*.007,q+tangent*.007,.00044,'ruby',5)
        for s in (-1,1):
            # Centre skirt screws fasten into the swingarm lugs.
            d = X*s
            p = c+d*.076+Z*.027
            g.box(p-d*.004-Z*.011,(.021,.042,.009),'hem',.008,.0018,Y,Z)
            g.hex(p+d*.0006,d,.0052)
    g.finish('Rear.DeepValance' if is_rear else 'Front.SplashGuard',parent)


def _damper(g, s):
    d = X*s
    p = V((s*.112,-.496,.215))
    q = V((s*.112,-.416,.480))
    L = (q-p).length
    axis = (q-p).normalized()
    e = axis.cross(X)
    for endpoint in (p,q):
        g.rod(endpoint-d*.012,endpoint+d*.012,.016,'graphite',20,.0015)
        g.rod(endpoint-d*.0125,endpoint+d*.0125,.011,'black',16,.0005)
        g.hex(endpoint+d*.0125,d,.0095)
    g.spin(p,axis,[(.010,.009),(.021,.014),(.026,.0175),
                   (.036,.0175),(.038,.016),(.145,.016),(.150,.014)],
           'black',20)
    g.rod(p+axis*.13,q-axis*.014,.008,'chrome',16)
    g.spin(q,-axis,[(.009,.010),(.020,.017),(.058,.017),
                    (.070,.016),(.073,.014)],'graphite',20)
    for start,direction in ((p,axis),(q,-axis)):
        g.spin(start,direction,[(.020,.016),(.024,.024),
                               (.026,.0264),(.032,.0264),(.034,.0235),
                               (.034,.017)],'black',24)
        g.rod(start+direction*.026,start+direction*.028,.0267,'alloy',24)
    # Progressive winding, tighter at the bottom. The centreline never turns
    # tighter than the wire diameter, including at the end coils.
    turns, subdivisions = 14, 21
    points = []
    for j in range(turns*subdivisions+1):
        f = j / (turns*subdivisions)
        angle = tau*turns*f+.48
        z = .0372+(L-.0744)*(.656*f+.344*f*f)
        points.append(p+axis*z+.0215*(X*cos(angle)+e*sin(angle)))
    g.path(points,.00392,'blue',8,axis)
    # Top clevis and connection to the body apron.
    g.rod(q-d*.039,q-d*.010,.0135,'alloy',18,.001)
    g.box(q-d*.022+V((0,.009,.019)),(.042,.069,.017),'graphite',.010,.002,Y,Z)
    # Lower clevis, carried on the swingarm.
    g.rod(p-d*.039,p-d*.010,.014,'alloy',18,.001)
    g.box(p-d*.021-Z*.009,(.041,.055,.020),'graphite',.011,.0025,Y,Z)


def _swing(mats,frame):
    g = _Part(mats)
    for s in (-1,1):
        d = X*s
        a = REAR+d*.089
        b = V((s*.089,-.236,.215))
        q = (b-a).normalized()
        g.box((a+b)*.5,((b-a).length+.047,.044,.031),'graphite',
              .021,.004,q,X.cross(q),5)
        g.box((a+b)*.5+d*.0158+q*.038,((b-a).length-.101,.022,.002),
              'black',.009,.0006,q,X.cross(q))
        g.rod(REAR+d*.0572,REAR+d*.107,.0173,'black',20,.0016)
        g.rod(REAR+d*.102,REAR+d*.108,.0195,'graphite',20,.0015)
        g.hex(REAR+d*.108,d,.0111)
        g.rod(b-d*.027,b+d*.018,.0228,'black',20,.002)
        g.hex(b+d*.018,d,.0103)
    g.rod((-.091,-.236,.215),(.091,-.236,.215),.018,'alloy',20)
    # Low-profile enclosed drive case on the right. Side cover screw heads
    # remain accessible from outboard of the suspension.
    # The drive cover rises to the crank, with its top below the footwell.
    a,b = REAR+X*.068,CRANK+X*.068-Z*.016
    v = (b-a).normalized()
    g.box((a+b)*.5-.002*Z,((b-a).length+.088,.091,.021),
          'trim',.044,.0045,v,X.cross(v),6)
    g.box((a+b)*.5+X*.010,((b-a).length+.068,.076,.005),
          'hem',.037,.0016,v,X.cross(v),5)
    for f in (.14,.37,.78):
        g.hex(a.lerp(b,f)+X*.013+Z*.032,X,.0039,'alloy')
    # Motor power lead and stirrup clips on the opposite side.
    g.path([REAR-X*.103,REAR-X*.112-Y*.024,REAR-X*.109-Y*.035-Z*.010,
            REAR-X*.104-Y*.028-Z*.025,REAR-X*.088+Y*.015-Z*.030,
            V((-.086,-.409,.170)),V((-.086,-.280,.18)),
            V((-.080,-.229,.203))],.0038,'black',8)
    for y in (-.428,-.336):
        g.box((-.086,y,.182+(y+.428)*.077),(.026,.013,.029),
              'black',.003,.0011)
    g.finish('Rear.Swingarm',frame)
    for s in (-1,1):
        g = _Part(mats)
        _damper(g,s)
        g.finish('Rear.Shock.'+('R' if s>0 else 'L'),frame)


def _drum(g,c,is_rear):
    # Fixed brake backing plate, cam lever and cable adjuster, left hand side.
    x = .0615 if is_rear else .0565
    r = .055 if is_rear else .041
    g.spin(c,-X,[(x-.004,r*.96),(x-.002,r),(x+.002,r),
                 (x+.005,r*.93),(x+.005,r*.60),(x+.007,r*.54)],'black',36)
    p = c-X*(x+.006)-Y*r*.68+Z*.003
    g.rod(p+X*.003,p-X*.004,.008,'alloy',14,.0008)
    q = p-Y*.022+Z*.039
    v = (q-p).normalized()
    g.box((p+q)*.5,((q-p).length+.012,.014,.005),'graphite',.0055,.001,
          v,X.cross(v))
    g.hex(p-X*.004,-X,.0044)
    g.hex(q-X*.004,-X,.0044)
    if is_rear:
        a = q+Y*.054+Z*.013
        b = a+Y*.024+Z*.006
        path = [b,b+Y*.039,(-.068,-.355,.261),(-.079,-.255,.254),
                (-.085,-.224,.268)]
    else:
        a = q+Z*.038
        b = a+Z*.026
        path = [b,b+Z*.030,(-.077,.424,.372),(-.080,.424,.405),
                (-.072,.415,.432),(-.039,.393,.455),(-.019,.389,.476)]
    g.rod(q,a,.0014,'steel',7)
    g.rod(a,b,.0046,'alloy',10,.0006)
    g.rod(a,a.lerp(b,.19),.006,'steel',6)
    g.path(path,.0037,'black',8)


def _fork(mats,steering):
    g = _Part(mats)
    crown = V((0,.40865-.34*.017,.431))
    rake = V((0,-.34,1)).normalized()
    g.box(crown+Y*.014,(.205,.059,.033),'black',.025,.006,X,rake.cross(X),5)
    g.spin(crown,rake,[(-.015,.036),(.016,.046),(.021,.043),
                       (.022,.034),(.058,.032)],'graphite',28)
    g.rod(crown+.027*rake,crown+.036*rake,.038,'black',28,.001)
    for s in (-1,1):
        d = X*s
        p = FRONT+d*.078
        q = crown+d*.078+Y*.014
        axis = (q-p).normalized()
        perp = X.cross(axis)
        g.rod(FRONT+d*.0522,FRONT+d*.098,.017,'black',20,.0015)
        g.spin(p,axis,[(-.010,.014),(-.005,.018),(.018,.018),
                       (.025,.016),(.107,.019),(.110,.021),
                       (.121,.021),(.124,.019)],'black',20)
        g.rod(p+axis*.120,q,.0134,'steel',18,.001)
        g.rod(q-axis*.048,q+axis*.014,.019,'graphite',20,.0015)
        g.rod(q-axis*.053,q-axis*.045,.0194,'black',20,.0015)
        g.rod(p+axis*.118,p+axis*.126,.0212,'graphite',20,.001)
        g.rod(p+axis*.125,p+axis*.130,.0177,'black',20,.001)
        g.rod(p-d*.006,p+d*.022,.0206,'graphite',22,.0012)
        g.hex(p+d*.022,d,.0112)
        # Slim amber fork reflectors, with a black rubber seat.
        a = p+axis*.085+d*.0174
        g.box(a,(.074,.025,.009),'trim',.010,.002,axis,perp,4)
        g.box(a+d*.0046,(.066,.0185,.0045),'amber',.008,.0015,axis,perp,4)
        for j in range(-5,6):
            m = a+d*.00685+axis*j*.0053
            g.rod(m-perp*.006,m+perp*.006,.00041,'prism',5)
        # Fitted fender clip under each slider.
        a = p+axis*.158
        g.rod(a-d*.024,a+d*.014,.0095,'black',15,.0011)
        g.hex(a+d*.014,d,.0051)
    _drum(g,FRONT,False)
    g.finish('Front.Fork',steering)


def _kickstand(mats,frame):
    # Left side stand. The pin is canted so that a single hinge motion
    # simultaneously lifts the toe, swings it aft and tucks it under the sill.
    g = _Part(mats)
    _drum(g,REAR,True)
    a = STAND_AXIS
    g.box(STAND+V((.012,0,.018)),(.048,.037,.020),'black',.009,.003)
    g.rod(STAND-a*.013,STAND+a*.011,.0118,'black',20,.0012)
    g.hex(STAND+a*.011,a,.006,'graphite',False)
    g.finish('Rear.BrakeAndStandPivot',frame)
    pivot = _pivot('RunStand',frame,STAND)
    pivot['axis'] = list(a)
    pivot['folded'] = STAND_FOLDED
    g = _Part(mats)
    toe = V((-.292,-.059,.0055))
    g.rod(STAND-a*.0085,STAND+a*.0085,.014,'black',20,.0013)
    g.rod(STAND,STAND.lerp(toe,.972),.0107,'black',20,.0012,.0088)
    g.box(toe,(.028,.023,.011),'black',.011,.0028,n=5)
    g.finish('Stand.Folding',pivot)
    return pivot


def _pedal(mats, pivot, b, side):
    # Continuous moulded perimeter. Both apertures pass all the way through.
    h = _Part(mats)
    def outline(inset,z):
        points = []
        for j,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            c = b+X*(sx*.0215)+Y*(sy*.017)+Z*z
            for k in range(6):
                t = (j+k/5.)*pi*.5
                points.append(c+(.014-inset)*(X*cos(t)+Y*sin(t)))
        return points
    section = [(0.,-.0062),(0.,.0062),(.0008,.0081),(.0026,.009),
               (.009,.009),(.0105,.0075),(.0105,-.0075),(.009,-.009),
               (.0026,-.009),(.0008,-.0081)]
    h.loft([outline(i,z) for i,z in section],'black',True)
    h.rod(b-X*.030,b+X*.030,.0088,'black',20,.0012)
    for s in (-1,1):
        h.box(b+Y*(s*.0309),(.044,.0084,.0019),'amber',.0035,.0006,X,Z,4)
    h.finish('Pedal.'+side,pivot)


def _crank(mats,frame):
    g = _Part(mats)
    g.rod(CRANK-X*.155,CRANK+X*.155,.020,'black',24,.0013)
    for s in (-1,1):
        d = X*s
        g.rod(CRANK+d*.137,CRANK+d*.153,.021,'black',24,.002)
        g.rod(CRANK+d*.152,CRANK+d*.1654,.014,'black',24,.001)
    g.finish('BottomBracket',frame,CRANK)
    crank = _pivot('Crank',frame,CRANK)
    g = _Part(mats)
    for s in (-1,1):
        d = X*s
        p = CRANK+d*.173
        q = p+s*V((0,.024,-.079))
        v = (q-p).normalized()
        g.box((p+q)*.5,((q-p).length+.019,.017,.012),'black',
              .0084,.0026,v,X.cross(v),5)
        for a,r in ((p,.0125),(q,.0105)):
            g.rod(a-d*.0075,a+d*.0075,r,'black',20,.0016)
        g.hex(p+d*.0075,d,.0056)
        g.rod(q+d*.005,q+d*.020,.0063,'alloy',16,.0008)
        side = 'R' if s>0 else 'L'
        pivot = _pivot('RunPedal.'+side,crank,q)
        _pedal(mats,pivot,q+d*.049,side)
    g.finish('Crankset',crank)
    return crank


def build(frame, steering, rear, front):
    """Attach all running gear to the supplied, unrotated vehicle pivots.

    Wheels and Crank rotate around X. RunStand folds by STAND_FOLDED radians
    about STAND_AXIS in the Blender frame (X right, Y forward, Z up).
    RunPedal.R and RunPedal.L can counter-rotate the crank to remain level.
    """
    bpy.context.view_layer.update()
    mats = _paint()
    _wheel(mats, REAR, rear, True)
    _wheel(mats, FRONT, front, False)
    _fender(mats, REAR, frame, True)
    _fender(mats, FRONT, steering, False)
    _swing(mats, frame)
    _fork(mats, steering)
    _kickstand(mats, frame)
    result = _crank(mats,frame)
    bpy.context.view_layer.update()
    return result
