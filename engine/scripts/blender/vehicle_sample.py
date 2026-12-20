"""Build an original tide-pier runabout in a NEW file; never edit a source."""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--')+1:]
out = Path(args[0]).resolve()
if not bpy.app.background or bpy.data.filepath or out.suffix != '.blend' or out.exists():
    raise RuntimeError('Run from --factory-startup -b and choose a new .blend output')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
group = bpy.data.collections.new('潮汐 · 巡岸车')
scene.collection.children.link(group)
group['ws_package'], group['ws_asset'], group['ws_map'] = 'coast', 'runabout', 'tide'
group['ws_label'], group['ws_requires'] = '巡岸车', 'landing'


def paint(name, rgb, rough, metal=0.):
    m = bpy.data.materials.new(name)
    if not m.node_tree:
        m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    rgba = tuple((int(rgb[i:i+2], 16)/255)**2.2 for i in (0, 2, 4))+(1.,)
    shader.inputs['Base Color'].default_value = rgba
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    m.diffuse_color = rgba
    return m


red = paint('瓷釉', 'EA552D' if '--teal' not in args else '00817A', .26, .13)
bone = paint('象牙白', 'F9E7C1', .29, .06)
ink = paint('框架', '162D36', .34, .18)
tyre = paint('轮胎', '21252A', .71)
brass = paint('黄铜', 'E5A343', .25, .73)
chrome = paint('车削铝', 'B4B9B4', .21, .78)
leather = paint('棕皮鞍', '773923', .46)
white = paint('灯罩', 'FFF9DB', .11)
stop = paint('尾灯', 'C91C13', .14)
glass = paint('仪表盖板', '101820', .13, .15)


def obj(name, parent, p, source=None, mat=None):
    o = source or bpy.data.objects.new(name, None)
    for c in list(o.users_collection):
        c.objects.unlink(o)
    group.objects.link(o)
    o.name, o.parent, o.location = name, parent, p
    if mat:
        o.data.materials.append(mat)
    return o


root = obj('巡岸车总成', None, (-1.75, -1.12, 0.))
root['ws_id'], root['ws_label'], root['ws_role'] = 'coast.bike', '巡岸车', 'vehicle'
root['ws_max_speed'], root['ws_summon'] = 5.8, True


def marker(name, role, p, parent=root, tilt=0.):
    # All drawing coordinates are in the rest frame of the vehicle.
    o = obj(name, parent, (0., 0., 0.))
    o['ws_part'] = role
    o.matrix_basis = parent.matrix_world.inverted() @ root.matrix_world @ Matrix.Translation(p) @ Matrix.Rotation(tilt,4,'X')
    bpy.context.view_layer.update()
    return o


bpy.context.view_layer.update()
fork = marker('转向管轴心', 'steering', (0,.38,.45), tilt=.27)
front = marker('前轮轴', 'front', (0,.52,.20), fork)
rear = marker('后轮轴', 'rear', (0,-.52,.20))
marker('右手落点', 'grip', (.232,.22,1.01), fork)
marker('右脚落点', 'foot', (.074,.052,.242))
marker('鞍面中心', 'seat', (0,-.285,.738))
lamp = marker('近光灯', 'headlamp', (0,.438,.858), fork)
tail = marker('红灯罩', 'stop', (0,-.677,.516))
screen = marker('仪表表面', 'speed', (0,.218,1.058), fork, .40)
screen['ws_width'], screen['ws_height'], screen['ws_accent'] = .127, .085, '#FFB655'


def primitive(name, parent, p, mat, rotation=Matrix.Identity(4)):
    o = obj(name, parent, (0.,0.,0.), bpy.context.object, mat)
    o.matrix_basis = parent.matrix_world.inverted() @ root.matrix_world @ Matrix.Translation(p) @ rotation
    return o


def box(name, p, dims, mat, bevel=.012, parent=root, angle=0.):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = primitive(name, parent, p, mat, Matrix.Rotation(angle, 4, 'X'))
    o.data.transform(Matrix.Diagonal((*dims, 1.)))
    m = o.modifiers.new('倒圆角', 'BEVEL')
    m.width, m.segments, m.harden_normals = bevel, 4, True
    return o


def tube(name, a, b, r, mat, parent=root, segments=16):
    a,b = Vector(a),Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=r, depth=(b-a).length)
    o = primitive(name, parent, (a+b)*.5, mat, (b-a).to_track_quat('Z','Y').to_matrix().to_4x4())
    for f in o.data.polygons:
        f.use_smooth = len(f.vertices) == 4


def ring(name, p, r, thickness, mat, parent, axis='Y'):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thickness, major_segments=64, minor_segments=16)
    o = primitive(name, parent, p, mat, Matrix.Rotation(math.pi/2,4,axis))
    for f in o.data.polygons:
        f.use_smooth = True


for side in (-1,1):
    # Two hubs, each with a machined rim, spokes and sidewall.
    y, wheel = side*.52, front if side==1 else rear
    ring('橡胶外胎',(0,y,.2),.161,.039,tyre,wheel)
    ring('轮辋',(0,y,.2),.128,.009,chrome,wheel)
    tube('轮毂',(-.046,y,.2),(.046,y,.2),.056,ink,wheel,32)
    for i in range(10):
        a = math.pi*i/5
        tube('辐条',(0,y,.2),(0,y+.13*math.cos(a),.2+.13*math.sin(a)),.0085,chrome,wheel,8)
    for sign in (-1,1):
        ring('胎肩滚边',(.038*sign,y,.2),.162,.0015,bone,wheel)
        tube('轴盖',(.046*sign,y,.2),(.053*sign,y,.2),.023,brass,wheel)
    support = fork if side==1 else root
    for i in range(18):
        a = (i-8.5)*.128
        box('泥瓦',(0,y+.224*math.sin(a),.2+.224*math.cos(a)),(.102,.031,.012),red,.003,support,-a)
    tube('前叉',(side*.065,.52,.2),(side*.065,.375,.62),.021,ink,fork)
    tube('前叉镀铬',(side*.065,.50,.25),(side*.065,.454,.39),.024,chrome,fork)
    tube('后摇臂',(side*.061,-.52,.2),(side*.061,-.06,.182),.032,ink)
    tube('后避震',(side*.068,-.52,.2),(side*.068,-.392,.54),.016,chrome)
    for i in range(10):
        t = .025*i
        tube('阻尼簧',(side*.068,-.52+.375*t,.2+t),(side*.068,-.517+.375*t,.208+t),.025,ink)
    tube('尾架斜撑',(side*.092,-.388,.423),(side*.092,-.612,.513),.013,chrome)
    tube('尾架横梁',(side*.092,-.37,.53),(side*.092,-.638,.53),.014,ink)
    tube('托架拉手',(side*.12,-.478,.584),(side*.12,-.571,.579),.012,chrome)
    tube('托架支杆',(side*.12,-.571,.579),(side*.094,-.625,.528),.012,chrome)
    tube('前转向灯座',(side*.062,.382,.812),(side*.116,.382,.812),.013,ink,fork)
    tube('琥珀转向灯',(side*.11,.38,.812),(side*.11,.419,.812),.019,brass,fork)
    tube('车把',(0,.281,.982),(side*.28,.214,1.01),.013,chrome,fork)
    tube('握把',(side*.175,.239,1.00),(side*.289,.212,1.012),.021,leather,fork)
    for i in range(5):
        t=.242-i*.006
        tube('握把防滑环',(side*t,.281-.24*t,.982+.1*t),(side*(t+.0025),.2804-.24*t,.9823+.1*t),.022,ink,fork)
    tube('端塞',(side*.288,.212,1.012),(side*.296,.209,1.013),.021,brass,fork)
    lever=marker('制动把手','brake-left' if side<0 else 'brake-right',(side*.157,.253,1.003),fork)
    tube('闸把',(side*.157,.253,1.003),(side*.188,.292,.989),.009,ink,lever)
    tube('闸柄',(side*.188,.292,.989),(side*.275,.276,.982),.008,ink,lever)
    tube('闸线',(side*.148,.25,1.00),(side*.06,.38,.66),.0035,ink,fork)

box('电池下托',(0,-.018,.175),(.276,.69,.083),ink,.041)
box('脚踏外壳',(0,.04,.213),(.288,.47,.042),red,.019)
box('脚踏垫',(0,.046,.236),(.258,.39,.012),ink,.005)
for i in range(11):
    box('防滑纹',(0,-.125+i*.033,.242),(.224,.008,.004),tyre,.002)
box('座箱',(0,-.265,.42),(.283,.35,.45),red,.082)
for side in (-1,1):
    x = side*.142
    for i in range(4):
        box('电池散热孔',(x,-.337+i*.044,.345),(.005,.014,.045),ink,.002,angle=-.23)
    box('电池舱标识带',(x,-.265,.493),(.006,.173,.026),bone,.003)
    tube('电池舱圆徽',(x,-.264,.493),(x+side*.006,-.264,.493),.047,bone,root,40)
    tube('徽章底色',(x+side*.006,-.264,.493),(x+side*.01,-.264,.493),.036,ink,root,40)
    for i in range(3):
        box('潮线',(x+side*.012,-.264,.48+i*.013),(.004,.042-i*.007,.005),bone,.002,angle=.16)

box('副车架',(0,-.306,.62),(.272,.459,.091),ink,.044)
box('鞍座镶边',(0,-.297,.659),(.31,.47,.041),bone,.02)
box('马鞍',(0,-.297,.691),(.312,.474,.094),leather,.047)
box('尾托',(0,-.57,.516),(.22,.177,.061),ink,.03)
box('尾灯透镜',(0,-.664,.516),(.189,.027,.042),stop,.013,tail)
tube('前立管',(0,.258,.217),(0,.387,.675),.065,ink)
box('挡风面罩',(0,.388,.551),(.276,.12,.441),red,.049,angle=-.16)
for i in range(4):
    box('前进气口',(0,.442+.0031*i,.507+.019*i),(.113-i*.015,.009,.008),ink,.003,angle=-.16)
tube('前徽外圈',(0,.461,.668),(0,.475,.668),.044,bone,root,36)
tube('前徽内衬',(0,.475,.668),(0,.479,.668),.034,ink,root,36)
for i in range(3):
    box('潮线',(0,.48,.656+i*.012),(.047-i*.007,.005,.005),bone,.002)

tube('转向柱',(0,.377,.55),(0,.267,1.003),.042,chrome,fork)
tube('头灯外壳',(0,.275,.858),(0,.428,.858),.089,bone,fork,48)
ring('灯圈',(0,.43,.858),.079,.008,brass,fork,'X')
tube('灯罩',(0,.429,.858),(0,.438,.858),.075,white,lamp,48)
ring('透镜饰边',(0,.437,.858),.064,.002,chrome,fork,'X')
for i in (-2,-1,0,1,2):
    z=.858+i*.014
    tube('灯罩棱线',(-.055,.438,z),(.055,.438,z),.0016,chrome,fork,8)
box('表座',(0,.233,1.024),(.161,.118,.061),ink,.024,fork,.4)
box('表玻璃',(0,.22,1.054),(.137,.096,.006),glass,.003,fork,.4)
for side in (-1,1):
    box('转向按钮',(side*.132,.251,1.001),(.048,.055,.055),ink,.01,fork)
    box('标记',(side*.132,.24,1.029),(.027,.017,.006),red if side==1 else bone,.003,fork)

if '--wrong-hub' in args:
    front.location.z += .038
if '--wrong-parent' in args:
    lamp.parent = root
if '--wrong-screen' in args:
    screen['ws_width'] = -1.
if '--hidden-screen' in args:
    screen.location.z -= .045
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(out))
