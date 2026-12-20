"""Workshop 07. An original loading court, assembly hall and transfer deck.

Run in Blender with --factory-startup. This file writes one editable .blend.
The separate exporter reads custom markers, never object names, for identity.
Scene convention in these modelling helpers is X east, Y up, Z south, metres.
Blender stores the same space as east, north, up.
"""
import math
from math import cos, sin, pi, sqrt
from pathlib import Path
import random
import sys

import bpy
from mathutils import Matrix, Vector

scene = bpy.context.scene
BASIS = Matrix(((1.,0.,0.), (0.,0.,-1.), (0.,1.,0.)))
rng = random.Random(803072)
groups = {}
markers = {}
materials = {}

# Colors are specified in sRGB. The Blender and glTF materials share linear values.
PALETTE = {
    'wash': ('dfdbc6','concrete'), 'pier': ('b4b3a3','concrete'),
    'stone': ('b8b6ab','concrete'), 'plinth': ('909892','concrete'),
    'joint': ('616861','matte'), 'slate': ('757f7e','concrete'),
    'wall': ('d5d0b8','concrete'), 'block': ('c9c5b7','concrete'),
    'pearl': ('f1e8ca','paint'), 'chalk': ('fff4d6','matte'),
    'teal': ('236563','paint'), 'jade': ('388377','paint'),
    'dark': ('154c4c','paint'), 'ink': ('193339','paint'),
    'glass': ('91c5c8','glass'), 'sky': ('759c9e','paint'),
    'mirror': ('567f86','paint'), 'smoke': ('30505c','paint'),
    'mark': ('efac32','matte'), 'yellow': ('f6b52d','paint'),
    'gold': ('dd9322','paint'), 'clay': ('ac5e23','paint'),
    'oxide': ('b54425','paint'), 'rust': ('8d482d','paint'),
    'orange': ('eb592e','paint'), 'aqua': ('48c3ad','paint'),
    'red': ('bc3e2e','paint'), 'blue': ('34608d','paint'),
    'metal': ('708586','metal'), 'steel': ('9babab','metal'),
    'frame': ('34464a','metal'), 'rubber': ('242d30','matte'),
    'light': ('fff4d7','light'), 'body': ('080f11','paint'),
    'pine': ('355a41','matte'), 'leaf': ('4b7447','matte'), 'moss': ('7d964e','matte'),
    'lightleaf': ('a5b964','matte'), 'trunk': ('735035','matte'),
    'wood': ('bc8a50','matte'), 'edge': ('d3a76a','matte'),
    'water': ('6c9a9a','paint'), 'haze': ('9aaead','matte'),
    'ridge': ('a6b7b5','matte'), 'rubber-groove': ('2d3b3d','paint'),
}
for i, code in enumerate(('c8c7bd','bfbfb3','bdbbb3','c7c3b4','c4c2b5','c5c5ba','c4c0b2')):
    PALETTE['stone'+str(i)] = (code, 'concrete')


def linear(color):
    return tuple((x/255./12.92 if x/255. <= .04045 else ((x/255.+.055)/1.055)**2.4)
                 for x in bytes.fromhex(color))


def material(name):
    if name in materials:
        return materials[name]
    color, kind = PALETTE[name]
    c = linear(color)
    m = bpy.data.materials.new(name)
    m['ws_surface'] = kind
    m.use_nodes = True
    m.diffuse_color = (*c, .32 if kind=='glass' else 1.)
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*c, 1.)
    shader.inputs['Metallic'].default_value = .42 if kind == 'metal' else .08
    shader.inputs['Roughness'].default_value = {'glass':.21,'paint':.47,'metal':.39}.get(kind, .78)
    if kind == 'light':
        shader.inputs['Emission Color'].default_value = (*c, 1.)
        shader.inputs['Emission Strength'].default_value = .86
    if kind == 'glass':
        shader.inputs['Alpha'].default_value = .32
    materials[name] = m
    return m


def collection(name):
    if name not in groups:
        col = groups[name] = bpy.data.collections.new(name)
        scene.collection.children.link(col)
    return groups[name]


def empty(name, p, display='PLAIN_AXES', size=.2, layer='10 · 身份与碰撞'):
    o = bpy.data.objects.new(name, None)
    collection(layer).objects.link(o)
    o.empty_display_type = display
    o.empty_display_size = size
    o.location = BASIS @ Vector(p)
    return o


def marker(key, label, role, p, size=None, radius=None):
    assert key not in markers
    path = '11 · 传送与触发' if role in ('sensor','zone','anchor') else '10 · 身份与碰撞'
    o = empty(label+' · '+key, p, 'SPHERE' if radius else 'CUBE' if size else 'ARROWS', 1 if size or radius else .32, path)
    o['ws_id'] = 'workshop.'+key
    o['ws_label'] = label
    o['ws_role'] = role
    if size:
        a,b,c = size
        o.scale = (a/2,c/2,b/2)
    if radius:
        o.scale = (radius,)*3
    markers[key] = o
    return o


def anchor(key,label,p,target):
    ob = marker(key,label,'anchor',p)
    ob['ws_target'] = empty('视线 · '+key, target,'CIRCLE',.16,'11 · 传送与触发')
    ob['ws_travel'] = True
    return ob


def body(key,label,p,size):
    return marker(key,label,'fixed',p,size)


def fixed_detail(group,key,label,p,size):
    # Markers follow the assembly when an artist moves its parent empty.
    child=body(group+'.'+key,label,p,size)
    child.parent=markers[group]
    child.matrix_parent_inverse=child.parent.matrix_basis.inverted()
    return child


def location(key,label,p,size,priority):
    ob=marker(key,label,'zone',p,size)
    ob['ws_place']=True
    ob['ws_priority']=priority
    return ob


def prop(key,label,p,size,mass,reach,view,color,radius=None):
    ob = marker(key,label,'dynamic',p,size,radius)
    ob['ws_view'] = view
    ob['ws_mass'] = mass
    ob['ws_reach'] = reach
    ob['ws_color'] = color
    ob['ws_restitution'] = .79 if radius else .12
    ob['ws_friction'] = .45 if radius else .82
    return ob


class Part:
    """One editable mesh per visible assembly. Faces retain named materials."""

    def __init__(self, layer, title, parent=None):
        self.layer, self.title = layer,title
        self.parent = markers.get(parent) if isinstance(parent,str) else parent
        if parent is not None and self.parent is None:
            raise KeyError(parent)
        self.points, self.faces, self.colors = [], [], []

    def face(self, points, color):
        indices = list(range(len(self.points), len(self.points)+len(points)))
        self.points.extend(points)
        self.faces.append(indices)
        self.colors.append(color)

    def box(self, p, size, color, rot=None):
        x,y,z = p
        a,b,c = (q/2 for q in size)
        points = [(-a,-b,-c),(a,-b,-c),(a,b,-c),(-a,b,-c),
                  (-a,-b,c),(a,-b,c),(a,b,c),(-a,b,c)]
        if rot:
            points = [rot@Vector(q) for q in points]
        base = len(self.points)
        self.points.extend((x+i,y+j,z+k) for i,j,k in points)
        for order in [(0,3,2,1),(4,5,6,7),(1,2,6,5),(0,4,7,3),(3,7,6,2),(0,1,5,4)]:
            self.faces.append([base+i for i in order])
        self.colors.extend([color]*6)

    def tube(self, a, b, radius, color, sides=10, end_radius=None):
        a,b = Vector(a), Vector(b)
        n = (b-a).normalized()
        u = n.orthogonal().normalized()
        v = n.cross(u)
        base = len(self.points)
        for origin,r in ((a,radius),(b,radius if end_radius is None else end_radius)):
            for i in range(sides):
                t = 2*pi*i/sides
                self.points.append(origin+u*(r*cos(t))+v*(r*sin(t)))
        self.faces.extend([[base+i for i in reversed(range(sides))], [base+sides+i for i in range(sides)]])
        for i in range(sides):
            a,b = base+i,base+(i+1)%sides
            self.faces.append((a,b,b+sides,a+sides))
        self.colors.extend([color]*(sides+2))

    def beam(self, a, b, w, color, depth=None):
        a,b = Vector(a),Vector(b)
        diff = b-a
        m = Vector((0,1,0)).rotation_difference(diff.normalized()).to_matrix()
        self.box((a+b)*.5,(w,diff.length,depth or w), color,m)

    def ring(self,center,radius,thick,color,normal=(0,0,1),n=20,start=0,stop=2*pi):
        d = Vector(normal).normalized()
        a = d.orthogonal().normalized()
        b = d.cross(a)
        def pt(t):
            return Vector(center)+a*(radius*cos(t))+b*(radius*sin(t))
        for i in range(n):
            self.tube(pt(start+(stop-start)*i/n),pt(start+(stop-start)*(i+1)/n),thick,color,6)

    def finish(self):
        if not self.points:
            return
        raw = bpy.data.meshes.new(self.title)
        # Temporary Python vertices are world space. Keep the pivot by the parent marker.
        origin = Vector((0,0,0)) if not self.parent else self.parent.location
        raw.from_pydata([BASIS@Vector(q)-origin for q in self.points], [],self.faces)
        names = sorted(set(self.colors))
        for name in names:
            raw.materials.append(material(name))
        indices = {name:i for i,name in enumerate(names)}
        for p, color in zip(raw.polygons,self.colors):
            p.material_index = indices[color]
        ob = bpy.data.objects.new(self.title,raw)
        collection(self.layer).objects.link(ob)
        ob.location = origin
        if self.parent:
            ob.parent = self.parent
            m = self.parent.matrix_basis.copy()
            ob.matrix_parent_inverse = m.inverted()
        return ob


def rows(start,stop,n):
    return [start+(stop-start)*i/n for i in range(n+1)]


TREES=((-9.2,-7.15,3.61),(-10.4,-9.46,4.789),(-9.01,-9.78,2.88))


def define():
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.
    scene['ws_package'] = 'workshop'
    scene['ws_asset'] = 'workshop'
    scene['ws_label'] = '物理工坊'
    scene['ws_spawn'] = anchor('entry','卸货广场',(3.26,.1,-8.7),(.33,1.65,0))
    anchor('hall','装配车间',(-3.2,.1,7.2),(0,1.4,0))
    anchor('deck','装卸平台',(9.35,.94,-6.60),(2.2,.95,-4.55))
    location('yard-area','卸货广场',(0,3.45,-7.49),(24,7,15.1),1)
    location('hall-area','装配车间',(0,3.45,7.52),(24,7,15.05),2)['ws_tags']='interior'
    location('deck-area','装卸平台',(9.7,3.55,-7.05),(4.62,6.9,9.4),3)
    # A lengthwise bench projects 2.46 m beyond the player. An extra 1.44 m
    # lets the motor clear the centreline as the player approaches at 2.45 m/s.
    gate = marker('sensor','光电门区','sensor',(0,1.28,0),(2.7,2.9,7.8))
    door = marker('door','七号滑门','slider',(0,1.325,0),(1.46,2.45,.11))
    door['ws_sensor'] = gate
    door['ws_end'] = empty('全开限位',(1.52,1.325,0),'ARROWS',.22,'11 · 传送与触发')
    door['ws_seconds'] = .8
    door['ws_delay'] = .48
    marker('drop','装配定位框','zone',(0,.604,5.5),(3.24,1.06,1.86))
    prop('bench','榉木长凳',(0,.351,-4.6),(2.1,.48,.41),12.,.91,'bench','#bd8044')
    prop('crate','周转木箱',(2.75,.35,-2.09),(.48,)*3,3.,.71,'crate','#bc8859').rotation_euler.z=pi
    prop('upper-crate','平台木箱',(8.22,1.19,-4.18),(.48,)*3,3.,.71,'crate','#c79a63')
    prop('ball','练习用球',(4.10,.233,-7.36),None,.61,.45,'ball','#de682c',.122)
    body('floor','装卸场地坪',(0,-.15,0),(24.4,.5,30.4))
    body('north-rail','北侧护堤',(0,.89,-15.08),(24.4,1.58,.24))
    body('west-rail','西侧护堤',(-12.08,.89,-7.5),(.24,1.58,15))
    body('east-rail','东侧护堤',(12.08,1.5,-7.5),(.24,2.8,15))
    for side,key in [(-1,'west'),(1,'east')]:
        body(key+'-wall','厂房侧墙',(12*side,4.10,7.5),(.3,8,15.3))
        body(key+'-portal','门座' if side<0 else '门袋',(6.44*side,3.10,.27),(11.42,6,.36))
        for i,x in enumerate((3.80,7.78,11.77),1):
            fixed_detail(key+'-portal','pier'+str(i),'前柱脚',(x*side,1.36,-.032),(.272,2.52,.289))
        for i,x in enumerate((2.4,6.,9.6),1):
            fixed_detail(key+'-portal','return'+str(i),'内侧立柱',(x*side,3.2,.51),(.18,6.2,.18))
        for i,z in enumerate((.69,4.06,7.56,11.06,14.63),1):
            fixed_detail(key+'-wall','pier'+str(i),'主柱脚',(11.655*side,1.10,z),(.39,2.0,.33))
    fixed_detail('west-portal','abutment','门挡',(-.82,1.325,.006),(.17,2.45,.148))
    fixed_detail('west-portal','panel','控制柜',(-1.96,1.446,-.067),(.77,.91,.292))
    fixed_detail('west-portal','lines','管线',(-5.16,1.347,.015),(.41,2.51,.092))
    body('lintel','门头过梁',(0,4.33,.27),(1.46,3.56,.36))
    fixed_detail('lintel','porch','悬挑雨棚',(0,3.135,-.57),(5.98,.131,1.33))
    fixed_detail('lintel','light','采光带',(0,7.12,.25),(24.14,1.82,.24))
    body('rear','装配车间端墙',(0,4.10,15.06),(24.3,8,.3))
    fixed_detail('rear','trim','防护墙裙',(0,1.02,14.87),(24.2,1.87,.11))
    for i,x in enumerate((-11.65,-6.725,-1.58,1.03,6.32,11.65),1):
        fixed_detail('rear','pier'+str(i),'侧柱防护',(x,.62,14.73),(.38,1.045,.27))
    for i,x in enumerate((-.55,.55),1):
        fixed_detail('rear','sign'+str(i),'站位标牌立柱',(x,2.52,14.731),(.175,4.84,.29))
    body('roof','采光屋面',(0,8.14,7.5),(24.3,.26,15.34))
    for i,z in enumerate((8.16,9.46),1):
        fixed_detail('roof','beam'+str(i),'起重机横梁',(0,5.50,z),(22.56,.66,.33))
    fixed_detail('roof','cab','起重机卷筒',(-4.35,5.1,8.81),(1.70,.82,1.98))
    fixed_detail('roof','hook','吊钩',(-4.35,3.569,8.81),(.53,.779,.32))
    body('deck-slab','卸货平台',(9.7,.52,-7.05),(4.6,.84,9.40))
    body('deck-north','北护栏',(9.7,1.52,-11.69),(4.6,1.16,.11))
    body('deck-south','南护栏',(9.7,1.52,-2.41),(4.6,1.16,.11))
    body('deck-rear','北端护栏',(7.46,1.52,-10.74),(.11,1.16,1.9))
    body('deck-mid','中段护栏',(7.46,1.52,-6.48),(.11,1.16,1.80))
    body('deck-front','南端护栏',(7.46,1.52,-2.74),(.11,1.16,.66))
    # The upper surface, not the centre of the sloped box, passes through both landings.
    angle = math.atan2(.84,5.4)
    half = .104
    ramp = body('ramp','斜坡',(4.7+sin(angle)*half,.52-cos(angle)*half,-4.30),
                (math.hypot(5.4,.84),half*2,2.50))
    ramp.rotation_euler[1] = -angle
    # Four hidden boxes fill the volume under the slope. With a .208 m slab
    # they overlap at the higher end and stay below the walking surface.
    for i in range(1,5):
        h=.168*i-.014
        fixed_detail('ramp','fill'+str(i),'坡道基础',(2+1.08*(i+.5),.1+h*.5,-4.30),(1.08,h,2.488))
    for n in range(5):
        h = (n+1)*.168
        step = body('step'+str(n+1),'五级踏步 · '+str(n+1),(5.51+n*.42,.1+h*.5,-8.59),(.42,h,2.40))
        step['ws_stair']='workshop.flight'
    for x,key in [(-9.65,'west'),(9.65,'east')]:
        body('work-'+key,'工装柜',(x,.74,5.9),(3.,1.28,2.26))
    body('press','检修台',(-7.72,.64,12.68),(5.1,1.08,2.62))
    for i,x in enumerate((-9.38,-7.77,-6.08),1):
        fixed_detail('press','motor'+str(i),'待修电机',(x,1.61,12.53),(1.026,.88,1.80))
    body('rack','料架',(8.33,1.91,13.5),(5.64,3.62,2.1))
    body('garden','工坊绿岛',(-9.72,.431,-8.45),(3.42,.662,4.54))
    for i,(x,z,h) in enumerate(TREES,1):
        fixed_detail('garden','tree'+str(i),'绿岛树干',(x+.053,.5*(h+.66),z+.064),(.208,h-.66,.213))
    body('plant','气泵站',(-9.82,1.43,-1.16),(3.53,2.66,2.16))
    bpy.context.view_layer.update()

# Compact single-line lettering. Each stroke uses the same physical wall plane as the sign.
TYPE = {
    '0':'103041473818070110','1':'022028 082848','2':'01103041430848',
    '3':'004024344547381807','4':'3038 300646','5':'400004344547381807',
    '6':'4130100107183847453404','7':'00404218','8':'103041433414030110 143445473818070514',
    '9':'34041110304147381807', 'A':'082048 1636','B':'00083847453404 0030414334',
    'C':'4130100107183847','D':'08003041473808','E':'40000848 0434',
    'F':'400008 0434','G':'41301001071838474424','H':'0008 4048 0444',
    'I':'002040 2028 082848', 'J':'4047381807','K':'0008 400448','L':'000848',
    'M':'0800244048','N':'08004840','O':'103041473818070110','P':'08003041433404',
    'Q':'103041473818070110 2648','R':'08003041433404 2448','S':'413010010314344547381807',
    'T':'0040 2028','U':'000718384740','V':'002840','W':'0008244840',
    'X':'0048 4008','Y':'002440 2428','Z':'00400848','-':'0444'
}


def text(a, value, origin, height, color='chalk', normal=(0,0,-1), up=(0,1,0), weight=.12, width=.62):
    n,u,o = Vector(normal).normalized(), Vector(up).normalized(), Vector(origin)
    r = u.cross(n)
    start = -((width+.28)*(len(value)-1)+width)/2
    for idx, char in enumerate(value):
        if char == ' ':
            continue
        start_x = start+(width+.28)*idx
        for stroke in TYPE[char].split():
            pairs = zip(stroke[::2],stroke[1::2])
            points = [o+u*(height*(.5-int(y)/8))+r*(height*(start_x+width*int(x)/4)) for x,y in pairs]
            # Shared miters keep painted corners sharp even on the large sign.
            half = height*weight*.5
            tangents = [(q-p).normalized() for p,q in zip(points,points[1:])]
            closed = (points[0]-points[-1]).length < 1e-5
            sides = []
            for i,p in enumerate(points):
                before = tangents[i-1] if i or closed else tangents[0]
                after = tangents[i % len(tangents)] if i<len(tangents) or closed else tangents[-1]
                miter = n.cross((before+after).normalized())
                extent = half/max(.43, miter.dot(n.cross(before)))
                if not closed:
                    if i == 0:
                        p = p-before*half
                    elif i == len(tangents):
                        p = p+after*half
                sides.append((p-miter*extent,p+miter*extent))
            for (p0,p1),(q0,q1) in zip(sides,sides[1:]):
                a.face([p0,q0,q1,p1],color)


def stripe(a,p,w,length,color='yellow',axis='x'):
    a.box(p,(length,.002,w) if axis=='x' else (w,.002,length),color)


def ground():
    a=Part('01 · 场地','分格混凝土 · 卸货区与装配区','floor')
    a.box((0,-.16,0),(24.4,.504,30.4),'joint')
    for i in range(12):
        for j in range(20):
            z=-14.25+1.5*j
            color='stone'+str(rng.randint(0,6)) if z<0 else ('slate' if i in (0,11) else 'stone'+str(rng.randint(1,4)))
            a.box((-11+2*i,.094,z),(1.989,.012,1.492),color)
    for z in (-12.95,-1.24,13.0):
        a.box((.05,.1005,z),(15.8,.004,.16),'frame')
        for x in rows(-7.75,7.85,116):
            a.box((x,.104,z),(.099,.004,.117),'ink')
    for x in (-1.87,1.87):
        stripe(a,(x,.102,-6.2),.047,11.15,'chalk','z')
        for z in (-11.71,-9.3,-4.6,-.82):
            stripe(a,(x,.104,z),.062,.48,'mark')
        stripe(a,(x,.102,3.07),.07,5.7,'mark','z')
    for z in (-10.56,-6.52,-3.15):
        for sign in [-1,1]:
            a.box((.15*sign,.104,z),(.36,.003,.064),'chalk',Matrix.Rotation(.60*sign,3,'Y'))
    # Alignment ticks for a typical 1.46 m door.
    for x in (-.73,.73):
        for j in range(5):
            stripe(a,(x,.104,-.32-j*.33),.058,.15,'mark','z')
    a.finish()
    b=Part('01 · 场地','收货框 · 黄线','drop')
    for side in (-1,1):
        stripe(b,(side*1.62,.104,5.50),.115,1.97,'mark','z')
        stripe(b,(0,.104,5.50+side*.93),.115,3.24,'mark')
        for dz in (-.78,.78):
            stripe(b,(side*1.38,.104,5.5+dz),.04,.27,'chalk')
        for x in [-1.7+i*.28 for i in range(13)]:
            b.box((x,.104,5.5+side*1.24),(.08,.003,.27),'chalk',Matrix.Rotation(-.62,3,'Y'))
    text(b,'DROP',(0,.105,5.50),.39,'gold',(0,1,0),(0,0,1))
    b.finish()


def rails(a, p, q, y, height=1.12, tint='gold', n=4):
    a0,b0=Vector((p[0],y,p[1])),Vector((q[0],y,q[1]))
    for i in range(n+1):
        base = a0.lerp(b0,i/n)
        a.tube(base, base+Vector((0,height,0)),.034,tint,8)
        a.box(base+Vector((0,.046,0)),(.10,.092,.10),'frame')
    for h in (height*.49,height):
        lift = Vector((0,h,0))
        a.tube(a0+lift,b0+lift,.039 if h==height else .025,tint,8)
    if tint!='pearl':
        # Guard cables make the solid rail collider legible to a ball thrower.
        n=math.ceil(height/.20)
        for i in range(1,n):
            if abs(i/n-.49)<.059:
                continue
            lift=Vector((0,height*i/n,0))
            a.tube(a0+lift,b0+lift,.008,'metal',5)


def dock():
    a=Part('03 · 装卸平台','装卸平台 · 反光带','deck-slab')
    a.box((9.7,.52,-7.05),(4.6,.84,9.4),'pier')
    a.box((9.7,.64,-11.755),(4.6,.195,.025),'ink')
    for x in rows(7.6,11.6,15):
        a.box((x,.64,-11.775),(.116,.22,.015),'yellow',Matrix.Rotation(.53,3,'Z'))
    for x in (7.68,11.72):
        stripe(a,(x,.943,-7.03),.065,8.93,'mark','z')
    for z in [-9.84,-7.4,-5.61,-2.97]:
        stripe(a,(8.29,.943,z),.055,1.22,'pearl')
    for i in range(2):
        text(a,'A'+str(2-i),(10.21,.946,-4.35-i*4.24),.87,'chalk',(0,1,0),(1,0,0))
    a.finish()
    for name,p,q,n in [('deck-north',(7.46,-11.69),(11.98,-11.69),4),
                       ('deck-south',(7.46,-2.41),(11.98,-2.41),4),
                       ('deck-rear',(7.46,-11.69),(7.46,-9.79),2),
                       ('deck-mid',(7.46,-7.38),(7.46,-5.58),2),
                       ('deck-front',(7.46,-3.04),(7.46,-2.41),1)]:
        a=Part('03 · 装卸平台','平台护栏 · '+name,name)
        rails(a,p,q,.94,1.12,'yellow',n)
        a.finish()
    for n in range(5):
        top=.1+.168*(n+1)
        x=5.51+n*.42
        a=Part('03 · 装卸平台','防滑踏步 · '+str(n+1),'step'+str(n+1))
        a.box((x,.1+.084*(n+1),-8.59),(.42,.168*(n+1),2.40),'plinth')
        a.box((x-.185,top+.001,-8.59),(.048,.003,2.38),'yellow')
        a.box((x-.211,top-.013,-8.59),(.005,.027,2.39),'gold')
        for i in range(3):
            a.box((x-.137+i*.032,top+.001,-8.59),(.012,.003,2.29),'joint')
        a.finish()
    a=Part('03 · 装卸平台','装卸坡道 · 连续面','ramp')
    angle=math.atan2(.84,5.4)
    rot=Matrix.Rotation(angle,3,'Z')
    point=Vector((4.7,.52,-4.3))
    length=math.hypot(5.4,.84)
    a.box(point+rot@Vector((0,-.104,0)),(length,.208,2.50),'pier',rot)
    for side in [-1,1]:
        z=-4.30+side*1.245
        pts=[(2,.1,z),(7.399,.1,z),(7.399,.934,z)]
        a.face(pts if side>0 else pts[::-1],'slate')
        a.box(point+rot@Vector((0,.002,side*1.16)),(length,.004,.094),'yellow',rot)
    for x in rows(-length/2+.09,length/2-.09,36):
        a.box(point+rot@Vector((x,.002,0)),(.016,.003,2.22),'joint',rot)
    a.finish()


def portal_front():
    # Looking south toward the hall. The eastern post is recessed behind the door pocket.
    a=Part('02 · 滑门','门头 · 轨道和状态灯','lintel')
    a.box((0,4.33,.27),(1.46,3.56,.36),'dark')
    a.box((.76,2.73,.015),(3.24,.346,.286),'ink')
    a.box((.76,2.785,-.15),(3.29,.205,.045),'yellow')
    a.box((.76,2.627,-.12),(3.26,.061,.028),'frame')
    for x in [-.77,-.26,.25,.75,1.29,1.80,2.30]:
        a.tube((x,2.799,-.176),(x,2.799,-.184),.021,'steel',8)
    a.box((0,2.632,-.16),(.34,.086,.142),'body')
    a.box((0,2.632,-.236),(.15,.029,.02),'aqua')
    for x in (-.788,.788):
        a.box((x,1.325,.087),(.104,2.45,.022),'yellow')
        a.box((x,1.325,.46),(.104,2.45,.038),'yellow')
    a.box((0,2.75,.497),(2.08,.386,.087),'ink')
    text(a,'OUT',(0,2.75,.545),.191,'chalk',(0,0,1))
    # Inside, a backlit exit sign, upper bay and two return arrows mark the same door.
    a.box((0,3.013,.49),(2.32,.086,.134),'light')
    a.box((0,4.33,.51),(3.48,2.36,.135),'teal')
    a.box((0,4.33,.59),(3.32,2.21,.044),'dark')
    text(a,'07',(0,4.377,.619),1.19,'pearl',(0,0,1),weight=.152,width=.71)
    for side in (-1,1):
        a.box((side*1.45,2.14,.482),(1.04,.578,.062),'jade')
        for i in (0,1,2):
            for sign in (-1,1):
                a.box((side*(1.195+.246*i),2.14+sign*.093,.522),
                      (.061,.24,.012),'pearl',Matrix.Rotation(-sign*side*.572,3,'Z'))
        for j in (0,1):
            a.tube((side*2.16,3.011+ .114*j,.519),(side*11.71,3.011+.114*j,.519),.036,'metal',8)
        for x in (2.68,5.21,8.54,11.48):
            a.box((x*side,3.062,.531),(.072,.258,.102),'frame')
    a.finish()
    a=Part('02 · 滑门','导轨 · 警戒色','west-portal')
    a.box((-.82,1.325,.006),(.17,2.45,.148),'frame')
    for i in range(13):
        a.box((-.822,.21+i*.184,-.074),(.125,.085,.016),'yellow',Matrix.Rotation(-.45,3,'Z'))
    a.finish()
    a=Part('02 · 滑门','面板 · 七号门','door')
    for x in (-.681,.681):
        a.box((x,1.325,0),(.098,2.45,.096),'gold')
        a.box((x,1.325,-.051),(.051,2.45,.006),'yellow')
    for h,t in [(2.498,.104),(1.02,.144),(.15,.10)]:
        a.box((0,h,0),(1.27,t,.094),'yellow')
    a.box((0,.57,0),(1.27,.78,.064),'yellow')
    for side in (-1,1):
        a.box((0,.56,side*.036),(1.15,.56,.011),'gold')
        a.box((0,.56,side*.044),(1.066,.484,.006),'yellow')
        a.box((0,.225,side*.046),(1.25,.069,.014),'frame')
        text(a,'07',(0,.56,side*.051),.255,'ink',(0,0,side))
        for x in (-.627,.627):
            a.box((x,1.765,side*.013),(.024,1.36,.037),'ink')
        for h in (1.10,2.44):
            a.box((0,h,side*.016),(1.265,.025,.019),'ink')
        a.box((0,1.58,side*.015),(1.236,.04,.01),'pearl')
        for i in range(6):
            a.box((-.57+.225*i,1.513,side*.015),(.112,.04,.01),'pearl')
    # Thin panel cannot double up the real corridor behind the glass.
    a.face([(-.63,1.1,0),(.63,1.1,0),(.63,2.45,0),(-.63,2.45,0)],'glass')
    a.finish()

def panel(a,x0,x1,y0,y1,z,face=-1,axis='x',nx=8,ny=3):
    """Steel window band with a shallow, solid sill and a translucent clerestory."""
    def box(x,y,c,d,w,h,t):
        p=(x,y,z+d*face) if axis=='x' else (z+d*face,y,x)
        size=(w,h,t) if axis=='x' else (t,h,w)
        a.box(p,size,c)
    g=.068
    for j in range(ny):
        for i in range(nx):
            x=x0+(i+.5)*(x1-x0)/nx
            y=y0+(j+.5)*(y1-y0)/ny
            tint=rng.choice(('mirror','sky','smoke','sky','mirror'))
            box(x,y,tint,-.04,(x1-x0)/nx-.008,(y1-y0)/ny-.01,.016)
            if j==ny-1:
                box(x,y+(y1-y0)/ny*.41,'sky',-.028,(x1-x0)/nx,.075,.012)
    for x in rows(x0,x1,nx):
        box(x,(y0+y1)/2,'ink',.02,g,y1-y0,.115)
    for y in rows(y0,y1,ny):
        box((x0+x1)/2,y,'dark',.02,x1-x0,g,.115)
    for h in (y0-.068,y1+.052):
        box((x0+x1)/2,h,'pearl',.02,x1-x0+.17,.078,.22)


def front():
    for side,key in [(-1,'west'),(1,'east')]:
        a=Part('04 · 外皮','主立面 · '+key,key+'-portal')
        a.box((6.44*side,3.10,.294),(11.42,6,.30),'wall')
        a.box((6.44*side,1.19,.129),(11.42,2.18,.038),'teal')
        a.box((6.44*side,.32,.124),(11.42,.44,.043),'slate')
        a.box((6.44*side,2.326,.119),(11.42,.095,.032),'gold')
        a.box((6.44*side,5.80,.125),(11.42,.54,.041),'jade')
        panel(a,*(sorted([4.01*side,11.58*side])),2.812,5.19,.087,nx=8)
        # Milled metal uprights and low curb. Keep the whole pocket clear.
        for x in (3.80,7.78,11.77):
            x*=side
            a.box((x,3.07,.06),(.144,5.94,.18),'ink')
            a.box((x,.69,-.045),(.277,1.18,.26),'plinth')
            a.box((x,3.49,-.043),(.221,4.42,.066),'dark')
            for y in (.35,1.12,3.25,4.50):
                a.tube((x,y,-.177 if y<2 else -.078),(x,y,-.187 if y<2 else -.088),.034,'metal',8)
        # Reveals on the assembly hall side.
        a.box((6.44*side,.84,.445),(11.42,1.48,.022),'dark')
        a.box((6.44*side,1.623,.456),(11.42,.12,.017),'yellow')
        panel(a,*sorted((3.9*side,11.5*side)),2.8,5.19,.50,1,nx=8)
        for x in (2.40,6.,9.6):
            a.box((x*side,3.2,.51),(.18,6.2,.18),'jade')
        for x in (4.24,8.191):
            a.box((x*side,2.171,.498),(2.145,.77,.051),'plinth')
            a.box((x*side,2.171,.531),(2.021,.62,.039),'ink')
            for h in rows(1.93,2.409,6):
                a.box((x*side,h,.568),(1.973,.033,.079),'metal')
            for u in (-.57,.57):
                a.box((x*side+u,2.17,.576),(.042,.625,.09),'frame')
        a.finish()
    a=Part('04 · 外皮','07 · 转运门楣','lintel')
    a.box((0,4.53,.048),(7.37,3.16,.166),'dark')
    for x in rows(-3.65,3.65,39):
        a.box((x,4.53,-.052),(.055,3.13,.051),'teal')
    # Raised riveted sign flanked by two vertical strip lights.
    a.box((0,4.58,-.127),(4.04,2.64,.13),'frame')
    a.box((0,4.58,-.201),(3.926,2.52,.033),'ink')
    for side in (-1,1):
        for y in (3.42,5.74):
            a.tube((side*1.85,y,-.22),(side*1.85,y,-.245),.046,'steel',8)
        x=side*2.59
        a.box((x,4.36,-.131),(.194,1.91,.12),'frame')
        a.box((x,4.36,-.209),(.088,1.68,.076),'light')
        for y in rows(3.55,5.19,5):
            a.box((x,y,-.251),(.175,.022,.022),'metal')
    text(a,'07',(0,4.82,-.222),1.39,'yellow',weight=.178,width=.74)
    text(a,'WORKSHOP',(0,3.738,-.224),.275,'chalk',weight=.125,width=.65)
    a.box((0,6.185,.04),(24.41,.18,.74),'frame')
    a.box((0,6.22,-.332),(24.40,.115,.029),'jade')
    a.box((0,6.08,-.277),(24.38,.052,.058),'gold')
    # A slim cantilever canopy. Gussets are above the clear envelope.
    for side in (-1,1):
        a.beam((side*2.70,3.9,.018),(side*2.70,3.27,-1.09),.071,'frame')
        a.box((side*2.70,3.16,-.54),(.095,.15,1.19),'dark')
    a.box((0,3.153,-.57),(5.98,.085,1.33),'yellow')
    a.box((0,3.108,-1.225),(5.99,.17,.113),'gold')
    a.box((0,3.058,-1.288),(5.97,.051,.018),'clay')
    a.box((0,3.076,-.728),(2.8,.058,.171),'light')
    a.finish()
    a=Part('04 · 外皮','门侧维修箱和线路','west-portal')
    for z in (-.002,.055):
        a.tube((-2.35,.12,z),(-2.35,3.02,z),.034,'metal',8)
    a.box((-1.96,1.446,-.041),(.77,.91,.239),'frame')
    a.box((-1.96,1.45,-.166),(.694,.82,.026),'pearl')
    a.box((-1.96,1.38,-.191),(.48,.255,.045),'ink')
    a.box((-1.96,1.39,-.216),(.363,.139,.017),'aqua')
    for i in range(4):
        a.box((-1.96,1.662+i*.039,-.194),(.41,.017,.037),'metal')
    for color,s in [('orange',-1),('jade',0),('yellow',1)]:
        a.tube((-1.96+s*.183,1.14,-.203),(-1.96+s*.183,1.14,-.23),.048,color)
    for x in (-5.0,-5.16,-5.32):
        a.tube((x,.1,.015),(x,2.605,.015),.046,'orange')
    a.tube((-3.3,2.665,0),(-11.44,2.665,0),.062,'orange')
    for x in (-4.9,-5.34,-3.3,-11.42,-9.49):
        a.tube((x,2.665,0),(x-.073,2.665,0),.095,'metal')
    a.finish()
    a=Part('04 · 外皮','料台指引','east-portal')
    a.box((5.55,1.43,.072),(2.45,1.08,.1),'ink')
    text(a,'RAMP',(5.74,1.43,.015),.31,'pearl',weight=.124)
    for s in (-1,1):
        a.box((4.82,1.43+s*.113,.013),(.316,.059,.009),'yellow',Matrix.Rotation(-s*.75,3,'Z'))
    a.finish()


def rear():
    a=Part('05 · 装配车间','装配工位 · 端墙','rear')
    a.box((0,4.04,15.06),(24.2,8.08,.30),'wash')
    a.box((0,1.02,14.87),(24.2,1.87,.11),'dark')
    a.box((0,1.99,14.84),(24.2,.091,.057),'gold')
    panel(a,1.21,11.47,3.81,6.845,14.81,nx=10,ny=3)
    panel(a,-11.47,-1.74,3.81,6.845,14.81,nx=10,ny=3)
    for x in (-11.65,-6.725,-1.58,1.03,6.32,11.65):
        a.box((x,4.1,14.78),(.19,8,.18),'frame')
        a.box((x,.62,14.73),(.38,1.045,.27),'slate')
    for x in (-.55,.55):
        a.box((x,2.52,14.731),(.175,4.84,.29),'teal')
    a.box((-.25,5.12,14.585),(2.41,2.579,.14),'ink')
    a.box((-.25,5.12,14.495),(2.219,2.375,.068),'jade')
    text(a,'B',(-.25,5.10,14.452),1.27,'pearl',weight=.19)
    a.box((-.25,3.28,14.508),(2.31,.995,.148),'ink')
    a.box((-.25,3.28,14.419),(2.18,.86,.038),'yellow')
    text(a,'07',(-.25,3.29,14.393),.472,'ink',weight=.16)
    for sign in (-1,1):
        a.tube((11.61*sign,6.89,14.54),(1.53*sign,6.89,14.54),.114,'orange')
        for i in range(5):
            x=(1.61+2.4*i)*sign
            a.tube((x,6.89,14.54),(x+sign*.096,6.89,14.54),.145,'steel')
    a.finish()
    for side,key in ((-1,'west'),(1,'east')):
        a=Part('05 · 装配车间','天窗侧墙 · '+key, key+'-wall')
        x=12*side
        a.box((x,4.1,7.5),(.3,8,15.28),'wash')
        a.box((x-.159*side,1.20,7.51),(.068,2.20,15.),'teal')
        a.box((x-.205*side,2.365,7.5),(.031,.116,15.),'gold')
        panel(a,.79,14.54,3.53,6.734,x-.22*side,-side,'z',nx=12,ny=3)
        for z in (.69,4.06,7.56,11.06,14.63):
            a.box((x-.32*side,4.05,z),(.24,7.90,.185),'dark')
            a.box((x-.45*side,1.04,z),(.184,1.85,.33),'slate')
            a.box((x-.45*side,2.02,z),(.175,.129,.33),'yellow')
        a.finish()
    a=Part('05 · 装配车间','北侧高窗 · 采光带','roof')
    panel(a,-11.72,11.72,6.34,8.0,.252,nx=22,ny=2)
    a.box((0,7.20,.248),(24.03,1.60,.132),'glass')
    a.box((0,8.09,.26),(24.22,.16,.56),'dark')
    for x in rows(-11.9,11.9,6):
        a.beam((x,6.22,.017),(x,8.18,.017),.132,'jade')
    # Two long skylights. Service trusses below them cast interior structure shadows.
    for lo,hi in [(0.,2.12),(4.43,9.09),(11.53,15.17)]:
        z=(lo+hi)/2
        a.box((0,8.16,z),(24.42,.29,hi-lo),'block')
        for x in rows(-12.1,12.1,37):
            a.box((x,7.961,z),(.047,.11,hi-lo),'plinth')
    for lo,hi in [(2.12,4.43),(9.09,11.53)]:
        z=(lo+hi)*.5
        a.face([(-12,8.12,lo),(-12,8.12,hi),(12,8.12,hi),(12,8.12,lo)],'glass')
        for x in rows(-12.,12.,16):
            a.box((x,8.12,z),(.078,.17,hi-lo),'steel')
        for c in (lo,z,hi):
            a.box((0,8.12,c),(24.18,.17,.082),'frame')
    for z in (.74,4.47,7.77,11.48,14.51):
        for h in (7.20,7.88):
            a.box((0,h,z),(23.97,.122,.143),'jade')
        for i,x in enumerate(rows(-11.74,11.74,19)[:-1]):
            low, high=(7.20,7.88) if i%2 else (7.88,7.20)
            a.beam((x,low,z),(x+23.48/19,high,z),.083,'teal')
        for x in (-11.27,-5.5,0,5.5,11.27):
            a.box((x,7.54,z),(.089,.78,.19),'dark')
            if abs(x)<10:
                a.box((x,7.048,z),(2.20,.184,.44),'frame')
                a.box((x,6.949,z),(2.05,.049,.351),'light')
    for side in (-1,1):
        x=11.16*side
        a.tube((x,6.72,.37),(x,6.72,14.62),.22,'metal',14)
        for z in rows(1,14,12):
            a.tube((x,6.72,z),(x,6.72,z+.094),.242,'steel',14)
        a.box((x,5.64,7.61),(.339,.487,14.7),'dark')
        for h in (5.40,5.90):
            a.box((x,h,7.61),(.452,.082,14.7),'teal')
    a.finish()


def overhead():
    a=Part('05 · 装配车间','桥式起重机 · 卷筒与吊环','roof')
    for z in (8.16,9.46):
        a.box((0,5.5,z),(22.51,.563,.219),'yellow')
        for h in (5.187,5.80):
            a.box((0,h,z),(22.56,.081,.36),'gold')
        for x in rows(-10.92,10.92,21):
            a.box((x,5.51,z),(.072,.531,.317),'gold')
    for x in (-10.89,10.89):
        a.box((x,5.84,8.8),(.49,.48,2.75),'ink')
        a.box((x,5.87,8.8),(.515,.221,2.62),'orange')
        for z in (7.64,9.97):
            a.tube((x-.321,5.83,z),(x+.313,5.83,z),.241,'frame',12)
    x=-4.35
    a.box((x,5.20,8.81),(1.70,.491,1.98),'frame')
    a.box((x,5.20,7.799),(1.52,.363,.116),'ink')
    text(a,'2 T',(x,5.215,7.72),.183,'pearl')
    a.tube((x-.6,4.97,8.81),(x+.6,4.97,8.81),.273,'oxide',16)
    for u in (-.26,-.14,.14,.26):
        a.tube((x+u,4.85,8.81),(x+u*.42,3.86,8.81),.018,'rubber',6)
    a.box((x,3.77,8.81),(.55,.35,.33),'yellow')
    for u in (-.19,0,.19):
        a.box((x+u,3.77,8.64),(.071,.30,.016),'ink',Matrix.Rotation(.53,3,'Z'))
    a.tube((x,3.62,8.81),(x,3.49,8.81),.069,'frame')
    a.ring((x,3.375,8.81),.148,.044,'frame',n=16)
    a.finish()

def palette_crate(a,p,w,h,d,tone='wood',band='frame'):
    x,y,z=p
    a.box(p,(w-.03,h-.02,d-.03),tone)
    for side in (-1,1):
        a.box((x,y+side*(h*.48),z),(w,.042,d),'edge')
        for dx in [-.35,.35]:
            a.box((x+w*dx,y,z),(.036,h+.025,d+.01),band)
        a.box((x,y,z+side*(d*.5+.009)),(w*.22,.148,.012),'pearl')


def equipment():
    for sign,key in ((-1,'west'),(1,'east')):
        x=sign*9.65
        a=Part('06 · 设备与物料','装配工位 · '+key,'work-'+key)
        a.box((x,.748,5.90),(2.9,1.124,2.16),'dark')
        a.box((x,1.336,5.90),(3,.094,2.26),'metal')
        a.box((x,1.39,5.9),(2.979,.031,2.23),'wood')
        for side in (-1,1):
            for z in (5.12,5.88,6.64):
                a.box((x+side*1.42,.20,z),(.13,.2,.16),'frame')
                for y in rows(.422,1.16,4):
                    a.box((x+side*1.462,y,z),(.045,.153,.69),'jade' if y<.81 else 'teal')
                    a.box((x+side*1.494,y+.025,z),(.044,.023,.41),'steel')
        for j in range(4):
            a.box((x-.98+j*.67,.75,4.795),(.59,.901,.04),'teal')
            a.box((x-.98+j*.67,.92,4.746),(.031,.23,.067),'steel')
        a.finish()
    a=Part('06 · 设备与物料','装配压台','press')
    a.box((-7.72,.445,12.68),(5.10,.69,2.62),'slate')
    a.box((-7.72,.91,12.68),(4.96,.31,2.51),'ink')
    a.box((-7.72,1.12,12.68),(5.1,.121,2.62),'metal')
    for idx,x in enumerate((-9.38,-7.77,-6.08)):
        a.tube((x,1.52,11.939),(x,1.52,13.388),.471,'jade',16)
        a.tube((x,1.52,11.922),(x,1.52,11.866),.49,'dark',16)
        a.tube((x,1.52,11.853),(x,1.52,11.749),.4,'frame',16)
        a.tube((x,1.52,11.749),(x,1.52,11.664),.28,'ink',14)
        for u in rows(-.24,.24,5):
            a.box((x+u,1.52,11.621),(.012,.42,.035),'metal')
        for z in rows(12.02,13.29,4):
            a.tube((x,1.52,z),(x,1.52,z+.089),.53,'gold',16)
    a.finish()
    a=Part('06 · 设备与物料','物料架','rack')
    for x in rows(5.58,11.08,3):
        for z in (12.50,14.5):
            a.box((x,1.91,z),(.111,3.62,.111),'dark')
            a.box((x,.27,z),(.15,.339,.18),'yellow')
    for k,y in enumerate(rows(.25,3.61,3)):
        a.box((8.33,y,13.5),(5.64,.114,2.10),'orange')
        if k<3:
            for j,x in enumerate(rows(6.49,10.17,2)):
                palette_crate(a,(x,y+.541,13.46),1.64,.93,1.62,
                              ['wood','gold','teal','pier','oxide'][(j+2*k)%5])
                txt=str(1+j+3*k)
                text(a,txt,(x,y+.539,12.626),.091,'ink',weight=.155)
    a.finish()
    a=Part('06 · 设备与物料','空气泵与滤网','plant')
    a.box((-9.82,.45,-1.16),(3.53,.70,2.16),'slate')
    a.box((-9.82,1.74,-1.16),(3.45,1.907,2.09),'teal')
    a.box((-9.82,2.723,-1.16),(3.53,.074,2.16),'metal')
    for x in (-10.63,-9.05):
        a.tube((x,1.71,-2.146),(x,1.71,-2.243),.686,'frame',24)
        a.ring((x,1.71,-2.248),.648,.031,'steel',n=20)
        for theta in rows(0,1.8*pi,9):
            a.box((x+.306*sin(theta),1.71+.306*cos(theta),-2.254),
                  (.18,.54,.032),'metal',Matrix.Rotation(-theta-.4,3,'Z'))
        a.tube((x,1.71,-2.27),(x,1.71,-2.332),.119,'yellow',10)
    for y in rows(.994,2.517,12):
        a.box((-8.08,y,-1.16),(.112,.072,1.79),'ink')
    a.finish()


def hedge(a,x,y,z,h):
    # Curved tropical foliage. Two slopes per lance, split on the central vein.
    for i in range(12):
        angle=rng.uniform(0,2*pi)
        length=h*rng.uniform(.69,1.16)
        d=Vector((sin(angle),0,cos(angle)))
        left=Vector((cos(angle),.10,-sin(angle)))*h*.105
        p=Vector((x,y,z))
        q=p+d*(length*rng.uniform(.21,.70))+Vector((0,length*rng.uniform(.37,.89),0))
        u=q.lerp(p,.44)+Vector((0,length*.11,0))
        t=u+Vector((0,.042,0))
        for k,c in [(-1,'leaf'),(1,rng.choice(('lightleaf','moss','leaf')))]:
            vs=(p,u+left*k,q,t)
            a.face(vs,c)
            a.face(vs[::-1],'leaf')


def crown(a, centre, radius, seed):
    """Faceted clusters over the small lance leaves and branching trunks."""
    local=random.Random(seed)
    cx,cy,cz=centre
    rings=[]
    for j in range(5):
        f=j*pi/4
        ring=[]
        for i in range(9):
            t=2*pi*(i/9.+j*.043)
            r=radius*local.uniform(.84,1.16)*sin(f)
            ring.append((cx+cos(t)*r,cy+radius*.82*cos(f)+.06*sin(f)*sin(t*3),
                         cz+sin(t)*r*.89))
        rings.append(ring)
    for row,(top,low) in enumerate(zip(rings,rings[1:])):
        palette=(('lightleaf','moss','moss'),('moss','moss','leaf'),
                 ('leaf','leaf','moss'),('leaf','pine'))[row]
        for i in range(9):
            j=(i+1)%9
            pts=(top[i],top[j],low[j],low[i])
            if row==0:
                pts=pts[1:]
            if row==3:
                pts=pts[:-1]
            a.face(pts,local.choice(palette))


def harbour():
    """Low-detail industrial waterfront, entirely outside the play perimeter."""
    ship=Part('08 · 远景','港池 · 拖轮')
    # Waterline -1.45 m. Two sloping gunwales join the rounded bow.
    z=-39.0
    x=-3.85
    hull=[(-7.1,-1.41),(-5.86,-2.43),(3.61,-2.43),(6.41,-1.49),
          (7.53,0),(6.41,1.49),(3.61,2.43),(-5.86,2.43),(-7.1,1.41)]
    def layer(h,s):
        return [(x+u*s,h,z+v*s) for u,v in hull]
    for h1,s1,h2,s2,c in [(-2,.83,-.67,.97,'smoke'),(-.67,.97,-.25,1,'orange'),
                          (-.25,1,.12,1.01,'frame'),(.12,1.01,.31,1.,'ink')]:
        lo=layer(h1,s1);hi=layer(h2,s2)
        for i in range(len(hull)):
            ship.face((lo[i-1],hi[i-1],hi[i],lo[i]),c)
    ship.face(layer(.31,1)[::-1],'teal')
    ship.box((x+1,1.24,z),(5.61,1.84,3.25),'pearl')
    ship.box((x+1,2.18,z),(5.93,.161,3.59),'oxide')
    ship.box((x+2,2.94,z),(3.39,1.4,3.13),'pearl')
    ship.box((x+2,3.7,z),(3.94,.17,3.66),'clay')
    for s in (-1,1):
        for u in [-1,0,1]:
            ship.box((x+2+1.047*u,3.078,z+s*1.58),(.91,.83,.061),'mirror')
            ship.tube((x+2.18+u,.14,z+s*2.41),(x+2.18+u,.68,z+s*2.46),.18,'rubber',7)
        for u in (-1.,.16,2.18,3.11):
            ship.box((x+u,1.44,z+s*1.635),(.676,.68,.083),'sky')
        ship.box((x+1.2,1.2,z+s*1.65),(.725,1.61,.1),'teal')
        rails(ship,(x-5.39,z+s*2.14),(x+3.67,z+s*2.14),.31,.785,'pearl',8)
    ship.tube((x-3.54,.3,z),(x-3.54,3.10,z),.49,'orange',9)
    ship.tube((x-3.54,3.09,z),(x-3.54,3.52,z),.53,'ink',9)
    ship.tube((x+2,3.79,z),(x+2,6,z),.073,'frame',8)
    ship.box((x+2,5.19,z),(2.01,.111,.114),'steel')
    ship.box((x+2.39,5.72,z),(.75,.37,.037),'oxide')
    ship.finish()
    quay=Part('08 · 远景','远岸 · 防波堤与货柜')
    quay.box((0,-.9,-59),(201,1.48,3.5),'slate')
    for side in [-1,1]:
        quay.box((side*22.42,-.952,-10.2),(8.03,1.126,83.5),'slate')
        for i in range(23):
            z=-49+i*3.56
            x=side*18.91
            quay.box((x,-.11,z),(.85,2.91,.824),'frame')
            quay.box((x,1.37,z),(.925,.173,.943),'pier')
    for idx,(x,z) in enumerate([(-15,-54),(16,-51),(11,-61),(-32,-56),(44,-52)]):
        for i in range(2+(idx%2)):
            h=.69+2.15*i
            tint=('oxide','teal','pier','sky','gold')[(i+idx)%5]
            quay.box((x,h,z),(6.17,2.112,2.611),tint)
            for u in rows(-2.98,2.98,11):
                quay.box((x+u,h,z+1.317),(.07,2.009,.12),tint)
            for s in (-1,1):
                quay.box((x,h+s*1.012,z+1.349),(6.22,.095,.133),'metal')
    for x in (-39,-29,9,37):
        quay.tube((x,-1.6,-61),(x,10.8,-61),1.392,'pier',10,1.095)
        quay.tube((x,10.8,-61),(x,13,-61),1.095,'rust',10,.987)
        quay.tube((x,13,-61),(x,14.9,-61),.987,'wash',10,.908)
        quay.tube((x,14.9,-61),(x,16,-61),.908,'rust',10,.887)
        quay.tube((x,16,-61),(x,16.27,-61),.923,'slate',10)
    quay.finish()


def surroundings():
    # Blue hour views from inside still have a legible exterior.
    for key,p,q,h in [('north-rail',(-11.98,-15.08),(11.98,-15.08),1.67),
                      ('west-rail',(-12.08,.05),(-12.08,-15.08),1.67),
                      ('east-rail',(12.08,.05),(12.08,-15.08),2.88)]:
        a=Part('01 · 场地','临水栏杆 · '+key,key)
        a0,b0=Vector((p[0],.345,p[1])),Vector((q[0],.345,q[1]))
        a.box(((a0+b0)*.5),(.23 if p[0]==q[0] else abs(p[0]-q[0]),.51,
                              .23 if p[1]==q[1] else abs(p[1]-q[1])),'pier')
        if key=='east-rail':
            for y in rows(.79,2.36,7):
                a.box((12.08,y,-7.55),(.111,.188,15.13),'teal')
        rails(a,p,q,.6,h-.62,'dark',8 if key=='north-rail' else 6)
        a.finish()
    a=Part('01 · 场地','雨水花园','garden')
    a.box((-9.72,.383,-8.45),(3.42,.571,4.54),'wall')
    a.box((-9.72,.659,-8.45),(3.12,.133,4.22),'trunk')
    for sign in (-1,1):
        a.box((-9.72+1.642*sign,.699,-8.45),(.13,.124,4.54),'pearl')
        a.box((-9.72,.701,-8.45+2.198*sign),(3.35,.129,.132),'pearl')
    for i in range(51):
        hedge(a,rng.uniform(-11.05,-8.54),.713,rng.uniform(-10.37,-6.59),rng.uniform(.39,1.13))
    for x,z,h in TREES:
        a.tube((x,.66,z),(x+.11,h,z+.13),.111,'trunk',9,.076)
        for j in range(5):
            t=2*pi*j/5
            end=Vector((x+.14+cos(t)*.62,h+rng.random()*.61,z+.14+sin(t)*.71))
            a.tube((x+.10,h-.89,z+.079),end,.065,'trunk',7,.018)
            hedge(a,*end,.91)
            crown(a,end,.774,int(1000*h)+j)
        crown(a,(x+.22,h+.6,z+.09),.917,int(h*1233))
    a.finish()
    a=Part('08 · 远景','水运码头 · 港池与远岸')
    a.box((0,-1.59,-60),(422,.284,190),'water')
    for i in range(100):
        x,z=rng.uniform(-78,78),rng.uniform(-56,-15.26)
        a.box((x,-1.43,z),(rng.uniform(.35,4),.017,rng.uniform(.015,.107)),
              rng.choice(['sky','haze','mirror']))
    for i in range(44):
        x=-105+i*4.9
        w=rng.uniform(3.8,7.8)
        h=rng.uniform(3.,14.2)
        z=rng.uniform(-95,-64)
        a.box((x,-1.28+.5*h,z),(w,h,7.),rng.choice(['ridge','haze','pier']))
        a.box((x+1,.54+h-1.28,z),(w*.41,1.06,4.),'haze')
        for h1 in rows(1.6,h-1.5,max(1,int(h/2.56))):
            a.box((x,h1-1.28,z+3.58),(w*.85,.69,.092),'sky' if i%5 else 'mirror')
        if i%3==0:
            for xx in (-w*.29,0,w*.29):
                a.box((x+xx,.5*h-1.28,z+3.66),(.232,h,.117),'ridge')
    for side in [-1,1]:
        for j in range(9):
            x=side*rng.uniform(24,57)
            z=-44+j*6.91
            h=rng.uniform(5,9.47)
            a.box((x,.5*h-1.34,z),(12,h,6.6),rng.choice(['haze','block','wall']))
            a.box((x,h-1.19,z),(12.27,.38,6.8),rng.choice(['jade','oxide','steel']))
            a.box((x-side*6.03,.09,z),(.18,1.01,6.64),'slate')
            a.box((x-side*6.03,1.88,z),(.29,.108,6.58),'steel')
            for k in range(3):
                a.box((x-side*6.016,2.97,z-2.18+k*2.1),(.11,1.67,1.76),'mirror')
                a.box((x-side*6.089,3.12,z-2.18+k*2.1),(.057,.089,1.77),'haze')
            for k in range(4):
                a.box((x-side*6.109,h*.5-1.36,z-3.18+k*2.119),(.22,h,.187),'pier')
            for k in range(6):
                a.box((x-5.+k*1.98,2.84,z+3.34),(1.611,1.56,.09),'sky')
            a.box((x,1.88,z+3.42),(12.23,.163,.284),'slate')
            a.box((x+side,h-.9,z),(2.96,.91,3.16),'haze')
            if j%3==1:
                for h1 in rows(h-1.4,h+1.89,3):
                    a.tube((x-side*3,h1,z),(x-side*3,h1+1.13,z),.53,'steel',9)
                    a.tube((x-side*3,h1,z),(x-side*3,h1+.096,z),.57,'frame',9)
    a.finish()
    for j,(x,z,s) in enumerate([(-24,6,.84),(27,-37,1.14)]):
        a=Part('08 · 远景','港机 · '+str(j+1))
        def pt(cx,cy,z0=0.):
            return Vector((x+cx*s,cy*s,z+z0*s))
        base='oxide' if j==0 else 'yellow'
        for dz in (-1.7,1.7):
            for dx in (-1,1):
                a.beam(pt(4.22*dx,-1.3,dz),pt(dx*1.4,14.6,dz),.52,base)
            for k in range(4):
                a.beam(pt(-3.+k*.38,k*3.54,dz),pt(3.4-k*.38,3.54*(k+1),dz),.18,base)
                a.beam(pt(3.1-k*.38,k*3.54,dz),pt(-3.4+k*.38,3.54*(k+1),dz),.18,base)
        a.box(pt(0,14.07),(6*s,1.28*s,5*s),base)
        a.box(pt(1,15.15),(3*s,1.51*s,4*s),'frame')
        a.box(pt(1,15.15),(2.8*s,1.11*s,4.061*s),'sky')
        for dz in (-.7,.7):
            for h in (16.33,17.43):
                a.beam(pt(-6,h,dz),pt(18,h,dz),.22,base)
            for i in range(16):
                a.beam(pt(-6+1.5*i,16.33+(i%2)*1.1,dz),pt(-4.5+1.5*i,17.43-(i%2)*1.1,dz),.128,base)
        a.box(pt(-4.8,15.63),(3.5*s,1.25*s,2.8*s),'frame')
        a.beam(pt(-1,17.38),pt(.2,21),.22,base)
        a.beam(pt(1,17.38),pt(.2,21),.22,base)
        for t in (-5.85,15):
            a.tube(pt(t,17.2),pt(.2,21),.066,'ink',6)
        a.tube(pt(11,16.2),pt(11,9.54),.07,'frame',6)
        a.box(pt(11,9.43),(.68,.72,.6),'ink')
        a.finish()


def appearance_proxies():
    # Visible only in the .blend. The play build instantiates the physical prefabs.
    for key in ['crate','upper-crate','bench','ball']:
        m=markers[key]
        p=Vector((m.location.x,m.location.z,-m.location.y))
        a=Part('09 · 动态道具示意',m['ws_label']+' · 示意',m)
        if key=='ball':
            for i in range(12):
                y0=-pi*.5+i*pi/12
                y1=y0+pi/12
                for j in range(20):
                    def point(lon,lat):
                        u=lon*pi/10
                        return p+Vector((.122*cos(lat)*cos(u),.122*sin(lat),.122*cos(lat)*sin(u)))
                    a.face([point(j,y0),point(j,y1),point(j+1,y1),point(j+1,y0)],'orange')
        elif key=='bench':
            for i in (-1,0,1):
                a.box(p+Vector((0,.206,.135*i)),(2.1,.068,.128),'wood')
            for s in (-1,1):
                for t in (-1,1):
                    a.box(p+Vector((s*.811,-.034,t*.129)),(.073,.412,.076),'dark')
                a.box(p+Vector((s*.811,.106,0)),(.091,.072,.38),'ink')
        else:
            palette_crate(a,p,.463,.449,.436)
        a.finish()


def look():
    scene.name='物理工坊 · 卸货场'
    scene.world = bpy.data.worlds.new('厂区日光')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.527,.746,.849,1)
    scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.71
    collection('00 · 晴空')
    sun=bpy.data.lights.new('工业港 · 午后','SUN')
    sun.energy=3.9
    sun.angle=.054
    sun.color=(1.,.894,.733)
    ob=bpy.data.objects.new('工业港 · 午后',sun)
    groups['00 · 晴空'].objects.link(ob)
    ob.location=Vector((-25,32,45))
    ob.rotation_euler=(-ob.location).to_track_quat('-Z','Y').to_euler()
    for name,eye,target in [('卸货场',(3.26,1.75,-8.7),(.33,2.19,0)),
                            ('定位框',(-2.3,1.75,1.12),(0,2.41,7.54)),
                            ('装卸平台', (8.2,2.59,-6),(-1,1.86,-3.7))]:
        camdata=bpy.data.cameras.new(name)
        camdata.lens=26
        o=bpy.data.objects.new(name,camdata)
        groups['00 · 晴空'].objects.link(o)
        o.location=BASIS@Vector(eye)
        o.rotation_euler=(BASIS@Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
        if name=='卸货场':
            scene.camera=o
    for a in bpy.context.screen.areas if bpy.context.screen else []:
        if a.type=='VIEW_3D':
            a.spaces.active.overlay.show_overlays=False
            a.spaces.active.region_3d.view_perspective='CAMERA'
            a.spaces.active.shading.color_type='MATERIAL'
    scene.render.engine='CYCLES'
    scene.cycles.samples=28
    scene.render.resolution_x=1536
    scene.render.resolution_y=864
    scene.render.resolution_percentage=100
    scene.render.use_file_extension=True


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global scene
    scene = bpy.context.scene
    define()
    ground()
    dock()
    portal_front()
    front()
    rear()
    overhead()
    equipment()
    surroundings()
    harbour()
    appearance_proxies()
    look()
    scene['ws_note']='物理工坊。显示叠加层可检查碰撞与锚点。修改空物体的 ws_id 需要同步引用和存档迁移。'
    scene['ws_authoring_version']=1
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.view_layer.update()


if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    output=Path(args[0]).resolve()
    if output.exists() and '--replace' not in args:
        raise ValueError('Choose a new .blend path or pass --replace')
    output.parent.mkdir(parents=True,exist_ok=True)
    build()
    bpy.ops.wm.save_as_mainfile(filepath=str(output),compress=True)
