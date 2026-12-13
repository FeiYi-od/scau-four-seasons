# SPDX-License-Identifier: GPL-3.0-only
"""Surveyed parasol centres from Wushan 27e. Call apply() in Blender, no I/O."""
import bpy
from math import sin, cos, pi, sqrt, tau

D = bpy.data
TAG = '树伞28'
R = 5.84
H = R*sqrt(3)/2
LAMP = '树伞 · 环灯与连接螺栓'
# Approximate pair of adjacent open bays, numbered counterclockwise from east.
OPEN = (4, 3, 0, 5, 4, 0, 3, 3, 1, 2, 4, 4, 5, 2, 3, 3, 4, 5, 0, 2)


def _material(name, color, rough, metal, weather=False, lit=False):
    m = D.materials.new(TAG+' / '+name)
    m.use_nodes = True
    rgba = (*color, 1.)
    m.diffuse_color = rgba
    m.roughness, m.metallic = rough, metal
    t = m.node_tree
    bs = t.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = rgba
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = rough
    if lit:
        bs.inputs['Emission Color'].default_value = (1., .666, .328, 1.)
        bs.inputs['Emission Strength'].default_value = 14.
    if not weather:
        return m
    bs.inputs['Coat Weight'].default_value = .16
    bs.inputs['Coat Roughness'].default_value = .27

    def node(kind, x, y, label):
        n = t.nodes.new('ShaderNode'+kind)
        n.location = x,y
        n.label = label
        return n

    def connect(n, *values):
        for socket, value in zip(n.inputs, values):
            if isinstance(value, bpy.types.NodeSocket):
                t.links.new(value, socket)
            else:
                socket.default_value = value
        return n.outputs[0]

    def op(operation, a, b, x, y, label=''):
        n = node('Math',x,y,label)
        n.operation = operation
        return connect(n,a,b)

    pos = node('NewGeometry',-2020,0,'世界坐标').outputs['Position']
    z = connect(node('SeparateXYZ',-1790,400,'离地高度'),pos)
    z = z.node.outputs['Z']
    foot = connect(node('MapRange',-1530,475,'柱脚雨溅'),z,.12,.68,.38,0.)
    scale = node('VectorMath',-1790,30,'沿柱身流挂')
    scale.operation = 'MULTIPLY'
    vec = connect(scale, pos, (1.,1.,.105))
    rain = node('TexNoise',-1540,80,'水印')
    rain.inputs['Scale'].default_value = 9.5
    rain.inputs['Detail'].default_value = 3.2
    mask = connect(node('MapRange',-1300,30,'积尘分布'), connect(rain,vec), .34,.69,.08,.97)
    ao = node('AmbientOcclusion',-1520,785,'接缝滞灰')
    ao.inputs['Distance'].default_value = .13
    ao.samples = 2
    ao.only_local = True
    cavity = connect(node('MapRange',-1270,780,'小尺度转角'),ao.outputs['AO'],.97,.36,.055,.32)
    amount = op('MULTIPLY',mask,op('ADD',foot,cavity,-1040,470),-830,330,'雨溅与积尘')
    tint = node('MixRGB',-563,440,'暖灰水渍')
    t.links.new(connect(tint, amount, rgba, (.22,.195,.162,1.)),bs.inputs['Base Color'])
    t.links.new(op('ADD',rough,op('MULTIPLY',amount,.38,-635,92),-430,64,'表面失光'),bs.inputs['Roughness'])
    grain = node('TexNoise',-970,-254,'喷涂细纹')
    grain.inputs['Scale'].default_value = 78.
    grain.inputs['Detail'].default_value = 2.
    bump = node('Bump',-580,-276,'漆膜')
    bump.inputs['Strength'].default_value = .13
    bump.inputs['Distance'].default_value = .00048
    t.links.new(connect(grain,pos),bump.inputs['Height'])
    t.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    return m


def _palette(lit):
    return {
        'steel':_material('象牙白粉末钢',(.765,.766,.742),.342,.11,True),
        'skin':_material('暖白折板',(.745,.727,.691),.306,.19,True),
        'fold':_material('折板背漆',(.705,.702,.673),.358,.17,True),
        'edge':_material('包边铝',(.615,.624,.615),.352,.48,True),
        'joint':_material('阴缝与胶条',(.093,.098,.101),.595,.10),
        'inox':_material('拉丝钢',(.376,.401,.403),.324,.73),
        'lens':_material('环灯乳白罩',(.70,.676,.585),.289,.065,lit=lit),
    }


class Mesh:
    def __init__(self, obj):
        self.obj = obj
        self.v, self.f, self.mat, self.smooth = [], [], [], []

    def face(self, verts, key, smooth=False):
        self.f.append(verts)
        self.mat.append(key)
        self.smooth.append(smooth)

    def strip(self, a, b, key, smooth=False):
        for i in range(len(a)):
            self.face((a[i-1],a[i],b[i],b[i-1]),key,smooth)

    def prism(self, p, q, key):
        k = len(self.v)
        a = list(range(k,k+len(p)))
        b = [i+len(p) for i in a]
        self.v.extend(p)
        self.v.extend(q)
        self.face(a[::-1],key)
        self.strip(a,b,key)
        self.face(b,key)

    def lathe(self, x, y, profile, key, n=48, hollow=False):
        # Outside profile runs upwards. Hollow sections return down the inside.
        rings = []
        for r,z in profile:
            rings.append(list(range(len(self.v),len(self.v)+n)))
            self.v.extend((x+r*cos(tau*j/n),y+r*sin(tau*j/n),z) for j in range(n))
        for i in range(0 if hollow else 1,len(rings)):
            self.strip(rings[i-1],rings[i],key,n>=16 and profile[i][1]!=profile[i-1][1])
        if not hollow:
            self.face(rings[0][::-1],key)
            self.face(rings[-1],key)

    def finish(self, mats):
        mesh = D.meshes.new(TAG+' / '+self.obj.name)
        slots = list(dict.fromkeys(self.mat))
        mesh.from_pydata(self.v,[],self.f)
        for k in slots:
            mesh.materials.append(mats[k])
        mesh.polygons.foreach_set('material_index',[slots.index(k) for k in self.mat])
        mesh.polygons.foreach_set('use_smooth',self.smooth)
        mesh.update()
        if mesh.validate():
            raise ValueError(self.obj.name)
        return mesh


def _head(m, i, z):
    # Local coordinates around the existing object's original XY axis.
    m.lathe(0,0,[(.253,-.12-z),(.253,-.24),(.258,-.226),(.258,-.19)],'steel',64)
    m.lathe(0,0,[(.253,-.225),(.302,-.198),(.318,-.17),(.318,.075),(.295,.088)],'steel')
    m.lathe(0,0,[(.265,-.222),(.265,-.212)],'edge')
    for j in range(6):
        a = j*pi/3
        c,s = cos(a),sin(a)
        def ray(x,y,h):
            return (x*c-y*s,x*s+y*c,.13*x/R+h)
        # Tapered cantilever. The shoulder meets the column without a knee brace.
        def section(x, w, b):
            return [ray(x,y,h) for y,h in ((-w+.008,b),(w-.008,b),(w,b+.008),
                    (w,.061),(w-.008,.069),(-w+.008,.069),(-w,.061),(-w,b+.008))]
        m.prism(section(.272,.084,-.184),section(R-.024,.065,-.080),'steel')
        c,s = cos(a+pi/6),sin(a+pi/6)
        def panel(d,y,h):
            return (d*c-y*s,d*s+y*c,.13*d/H+h)
        def band(lo,hi,b,t,key,inset=.075):
            def ring(h):
                return [panel(d,side*(d/sqrt(3)-inset),h) for d,side in
                        ((lo,-1),(hi,-1),(hi,1),(lo,1))]
            m.prism(ring(b),ring(t),key)
        # Mitred fascias, a dark reveal and a narrow return on top.
        band(H-.064,H+.058,-.079,.058,'steel',.003)
        band(H+.049,H+.062,.042,.056,'joint',.005)
        band(H-.087,H+.070,.056,.080,'edge',.002)
        if (j-OPEN[i])%6 < 2:
            for k in range(1,15):
                d = k*H/15
                band(d-.044,d+.044,-.029,.052,'steel',.066)
        else:
            # Folded shallow trays over two cross-members. Recessed backing
            # remains visible through the thin panel joints, never sky.
            band(.248,H-.051,.046,.064,'fold',.058)
            for k in range(3):
                start = .246 if k==0 else H*k/3+.004
                end = H*(k+1)/3-.004 if k!=2 else H-.072
                band(start,end,.018,.047,'fold' if (i+3*j+k)%7==1 else 'skin',.083)
                if k:
                    d = k*H/3
                    band(d-.045,d+.045,-.067,.028,'steel',.060)
                    band(d+.046,d+.053,.013,.022,'edge',.086)


def _fittings(m,x,y,b,z):
    # Thin double-sided ring fixture; the lens sits inside a recessed channel.
    def ring(inner, outer, lo, hi, key):
        m.lathe(x,y,[(outer,lo),(outer,hi),(inner,hi),(inner,lo)],key,64,True)
    ring(.247,.302,z-.073,z+.073,'inox')
    ring(.296,.448,z-.038,z+.038,'edge')
    ring(.428,.461,z-.063,z+.063,'steel')
    ring(.301,.429,z-.046,z-.037,'joint')
    ring(.326,.405,z-.052,z-.045,'lens')
    ring(.315,.415,z+.037,z+.045,'lens')
    # Foot flange, rubber bedding and eight anchored studs per stem.
    ring(.244,.374,b+.091,b+.121,'joint')
    m.lathe(x,y,[(.386,b+.119),(.386,b+.148),(.379,b+.155),(.247,b+.155),(.247,b+.119)],'edge',48,True)
    ring(.245,.268,b+.154,b+.168,'steel')
    for k in range(8):
        a = k*pi/4
        u,v = x+.329*cos(a),y+.329*sin(a)
        m.lathe(u,v,[(.033,b+.154),(.033,b+.161)],'inox',16)
        m.lathe(u,v,[(.025,b+.160),(.025,b+.182),(.021,b+.186)],'inox',6)
        m.lathe(u,v,[(.013,b+.184),(.013,b+.194)],'inox',10)


def apply(lit=False):
    """Update exactly 20 canopy meshes and one hardware mesh, leaving object IDs intact."""
    trees = [D.objects['树伞 %02d / %s'%(i+1,'西' if i<10 else '东')] for i in range(20)]
    lamps = D.objects[LAMP]
    objs = trees+[lamps]
    if any(o.type!='MESH' or o.parent or o.rotation_euler.to_matrix().is_identity is False
           or tuple(o.scale)!=(1.,1.,1.) for o in objs):
        raise ValueError('Expected 27e translation-only meshes')
    if all(o.data.get(TAG)==1 for o in objs):
        lens = next(m for m in lamps.data.materials if '环灯乳白罩' in m.name)
        p = lens.node_tree.nodes.get('Principled BSDF')
        p.inputs['Emission Strength'].default_value = 14. if lit else 0.
        p.inputs['Emission Color'].default_value = (1.,.666,.328,1.)
    else:
        mats = _palette(lit)
        pending = []
        fixtures = Mesh(lamps)
        for i,ob in enumerate(trees):
            x,y,z = ob.location
            head = Mesh(ob)
            height = 10.82 if i<10 else 11.11
            _head(head,i,height)
            for k, (u,v,w) in enumerate(head.v):
                head.v[k] = (u,v,w+height-z)
            pending.append(head.finish(mats))
            lx,ly,lz = lamps.location
            _fittings(fixtures,x-lx,y-ly,-lz,(7.65 if i<10 else 8.)-lz)
        pending.append(fixtures.finish(mats))
        for ob, mesh in zip(objs,pending):
            mesh[TAG] = 1
            ob.data = mesh
    return dict(canopies=len(trees),open_bays=40,slats=560,trays=240,rings=20,studs=160,
                lit=bool(lit),vertices=sum(len(o.data.vertices) for o in objs),
                faces=sum(len(o.data.polygons) for o in objs))
