"""An original photo supply counter. Run with Blender's factory startup.
All dimensions are in Blender metres, X right, +Y into the cabinet, Z up.
The whole kit is turned a quarter turn so local/world mistakes are visible.
"""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError('Start a background session without opening an existing file')
args = sys.argv[sys.argv.index('--')+1:]
output = Path(args[0]).resolve()
if output.exists() or output.suffix != '.blend':
    raise ValueError('Choose a new .blend path')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system, scene.unit_settings.scale_length = 'METRIC', 1
kit = bpy.data.collections.new('银盐 · 器材室')
scene.collection.children.link(kit)
kit['ws_package'], kit['ws_map'], kit['ws_label'] = 'silver', 'atelier', '银盐器材室'


def paint(name, rgb, metallic=0., roughness=.5):
    material = bpy.data.materials.new(name)
    if not material.node_tree:
        material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    material.diffuse_color = tuple((int(rgb[i:i+2], 16)/255)**2.2 for i in (0, 2, 4))+(1.,)
    shader.inputs['Base Color'].default_value = material.diffuse_color
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    return material


def place(o, name, p, parent=None):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    kit.objects.link(o)
    o.name, o.parent, o.location = name, parent, p
    return o


def marker(name, p, parent=None):
    o = place(bpy.data.objects.new(name, None), name, p, parent)
    o.empty_display_size = .05
    return o


def tag(o, key, role='fixed'):
    o['ws_id'], o['ws_role'], o['ws_label'] = 'silver.'+key, role, o.name
    return o


root = marker('器材室原点', (3, 2, 0))
root.rotation_euler.z = math.pi/2


def block(name, p, size, mat, radius=.003, parent=root, sides=0):
    if sides:
        bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=.5, depth=1)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1)
    o = place(bpy.context.object, name, p, parent)
    o.data.transform(Matrix.Diagonal((*size, 1.)))
    o.data.materials.append(mat)
    if radius:
        bevel = o.modifiers.new('滚边', 'BEVEL')
        bevel.width, bevel.segments, bevel.harden_normals = radius, 2, True
        o.modifiers.new('修整法线', 'WEIGHTED_NORMAL')
    if parent.empty_display_type == 'CUBE':
        # Proxy scale describes full size. Child meshes remain in metres.
        o.matrix_parent_inverse = Matrix.Diagonal((*parent.scale, 1.)).inverted()
    return o


def volume(name, key, role, p, size):
    o = tag(marker(name, p, root), key, role)
    if role == 'zone':
        # World-aligned zones keep their axes when the kit is turned.
        o.rotation_euler.z = -math.pi/2
        size = (size[1], size[0], size[2])
    o.empty_display_type, o.empty_display_size, o.scale = 'CUBE', .5, size
    return o


shell = paint('孔雀蓝烤漆', '257A83', .12, .32)
dark = paint('藏青', '194952', .12, .38)
warm = paint('栗木', 'B56D42')
light = paint('榆木', 'E8A961')
wall = paint('吸声墙板', 'EBE6D6', 0., .84)
silk = paint('丝印', 'FFF3CD', .06)
steel = paint('铝合金', 'ADBEC0', .52, .28)
black = paint('橡胶', '192326')
red = paint('橘红', 'EA5629', .05, .3)
grey = paint('灰石', '918E82')
tile = paint('浅灰石', 'B7B1A2')
entry = tag(marker('器材领取', (0, -.22, .1), root), 'entry', 'anchor')
entry['ws_target'] = marker('柜门中心', (0, 1.1, 1.21), root)
kit['ws_spawn'] = entry
desk = tag(marker('冲印窗口', (1.32, -.22, .1), root), 'counter', 'anchor')
desk['ws_target'] = marker('推窗中心', (1.32, 1.1, 1.21), root)
gate = volume('柜门操作区', 'reach', 'zone', (0, .2, 1.25), (3.7, 3., 2.5))
slot = volume('器材层', 'slot', 'zone', (0, 1.34, 1.21), (.95, .42, 1.2))
track = volume('推窗操作区', 'control', 'zone', (1.42, .2, 1.25), (2.8, 3., 2.5))

# The contact frame is hollow. Each physical side has its own fixed entity.
floor = volume('地坪', 'floor', 'fixed', (0, -1.8, 0), (9, 7.6, .2))
block('垫层', (0, 0, -.00625), (9, 7.6, .1875), grey, .003, floor)
for i in range(-5, 5):
    for j in range(-6, 2):
        block('水磨石', (.9*(i+.5), .95*(j+2.5), .09375), (.895, .945, .0125), tile, 0, floor)
tag(block('背墙', (0, 1.72, 1.7), (9, .16, 3.2), wall), 'wall')
for x in (-4.41, 4.41):
    tag(block('边墙', (x, -1.1, .8), (.18, 5.5, 1.4), wall), 'left' if x<0 else 'right')
    block('压顶', (x, -1.1, 1.51), (.205, 5.5, .028), dark)
    block('踢脚板', (x, -1.1, .18), (.198, 5.5, .16), shell)
for i in range(-24, 25):
    block('杉木挂条', (i*.18, 1.613, 1.655), (.133, .04, 3.09), warm if i%3 else light, .005)
for z in (.148, 3.19):
    block('墙面压条', (0, 1.57, z), (8.74, .08, .105), dark)
tag(block('装裱框', (-2.02, 1.551, 1.524), (1.43, .07, 1.87), dark, .009), 'poster')
block('卡纸', (-2.02, 1.511, 1.524), (1.37, .011, 1.81), silk, 0)
block('冲印样张', (-2.02, 1.501, 1.647), (1.15, .012, 1.28), shell, 0)
sun = block('落日', (-2.02, 1.49, 1.72), (.765, .765, .014), red, 0, sides=48)
sun.rotation_euler.x = math.pi/2
for i in range(8):
    block('水纹', (-2.02, 1.48, 1.082+i*.06), (1.05-.025*i, .011, .042-.004*i), silk, 0)
for i in range(9):
    block('试色卡', (-2.5+i*.12, 1.501, .805), (.098, .012, .088),
          (red, warm, light, grey, tile, steel, shell, dark, black)[i], 0)
for y in (-.68, -.81):
    block('安全线', (0, y, .1008), (5, .037, .001), shell, 0)
for x, key in ((-.509, 'left'), (.509, 'right')):
    tag(block('柜侧板', (x, 1.34, .994), (.06, .42, 1.788), dark), 'case.'+key)
tag(block('干燥机座', (0, 1.334, .335), (.957, .436, .47), shell), 'case.base')
tag(block('托板', (0, 1.34, .59), (.958, .42, .04), light), 'shelf')
tag(block('柜背板', (0, 1.571, 1.21), (.957, .032, 1.2), dark), 'case.back')
tag(block('顶板', (0, 1.34, 1.851), (.958, .42, .074), shell), 'case.cap')
for i in range(-4, 5):
    block('拼接内衬', (i*.105, 1.553, 1.21), (.098, .004, 1.188), shell, 0)
block('滤网', (0, 1.105, .345), (.9, .03, .387), dark, .009)
for i in range(7):
    block('滤网片', (-.08, 1.085, .217+i*.043), (.66, .014, .012), steel, .001)
for i in range(3):
    block('面板指示标', (.361, 1.083, .26+i*.063), (.07, .018, .027), (black, light, silk)[i])
block('木顶线', (0, 1.33, 1.908), (1.12, .52, .042), light, .007)

# Markers may be at the height of a real hinge. Only the vertical axis
# matters. The pull, stripes, knuckles and door all share one moving node.
door = volume('器材柜门', 'hatch', 'panel', (0, 1.1, 1.21), (1., .04, 1.22))
door['ws_gate'], door['ws_pocket'] = gate, slot
door['ws_hinge'] = marker('下铰链轴心', (-.5, 1.08, .765), root)
door['ws_angle'], door['ws_seconds'] = -math.pi/2, .6
def leaf(name, p, size, mat, edge=.002, sides=0):
    return block(name, p, size, mat, edge, door, sides)
leaf('门芯', (0, .002, 0), (.996, .034, 1.216), shell, .009)
for x in (-.482, .482):
    leaf('竖折边', (x, -.017, 0), (.022, .007, 1.19), dark)
for z in (-.586, .586):
    leaf('横折边', (0, -.017, z), (.946, .007, .021), dark)
for z in (-.445, .445):
    leaf('铰链套筒', (-.5, -.02, z), (.025, .025, .145), steel, .002, 12)
    leaf('铰链卡扣', (-.465, -.022, z), (.058, .013, .064), steel)
    leaf('铰链油封', (-.5, -.02, z), (.027, .027, .012), black, .001, 12)
for j in range(5):
    z = -.48+j*.043
    leaf('进气口', (0, -.016, z), (.6, .005, .02), dark)
    leaf('导流罩', (0, -.022, z+.01), (.626, .014, .012), shell)
leaf('锁板', (.378, -.017, 0), (.096, .008, .297), dark)
for z in (-.107, .107):
    leaf('拉手底座', (.378, -.029, z), (.036, .02, .03), steel)
leaf('铬色拉手', (.378, -.036, 0), (.021, .016, .225), steel, .004)
leaf('识别条', (0, -.018, .373), (.941, .008, .188), silk)
leaf('标牌', (-.301, -.023, .373), (.224, .005, .158), red)
# Geometric aperture mark and a two-digit stencil made of metal inlays.
for i in range(6):
    a = math.pi*i/3
    o = leaf('光圈叶片', (-.301+.047*math.sin(a), -.027, .373+.047*math.cos(a)), (.049, .003, .017), silk, 0)
    o.rotation_euler.y = a+.38
for i in range(2):
    x = .226+i*.098
    for sign in (-1, 1):
        leaf('编号', (x+.031*sign, -.024, .373), (.014, .004, .118), dark, 0)
        leaf('编号', (x, -.024, .373+.052*sign), (.052, .004, .014), dark, 0)
    if i:
        leaf('编号', (x, -.024, .373), (.05, .004, .014), dark, 0)
for i, w in enumerate((.21, .133, .187)):
    leaf('索引', (-.135+w/2, -.024, .413-.04*i), (w, .004, .012), shell, 0)

# The second panel uses a world-space endpoint and no shelf assistance.
tag(block('冲印台', (1.57, 1.326, .46), (2., .43, .72), dark), 'counter.base')
tag(block('台面', (1.57, 1.347, .846), (2.04, .43, .052), light), 'counter.top')
tag(block('顶梁', (1.57, 1.345, 1.631), (2.04, .43, .066), dark), 'counter.rail')
for z in (.152, .758, 1.631):
    block('横向压线', (1.57, 1.101, z), (1.985, .025, .039), shell)
for i in range(5):
    block('显影刻度', (.738, 1.109, .323+i*.055), (.14 if i%2 == 0 else .067, .022, .017), silk, 0)
tag(block('传递窗背衬', (1.57, 1.568, 1.231), (1.82, .041, .71), shell), 'counter.back')
for i in range(3):
    block('底片架', (1.02+i*.545, 1.542, 1.231), (.485, .012, .39), dark, 0)
    block('底片', (1.02+i*.545, 1.531, 1.231), (.418, .012, .259), (light, red, steel)[i], 0)
    for j in range(7):
        for z in (1.067, 1.395):
            block('边孔', (.84+i*.545+j*.06, 1.531, z), (.031, .012, .021), silk, 0)
for x in (.618, 2.526):
    tag(block('窗口侧板', (x, 1.343, 1.235), (.084, .42, .725), shell), 'counter.'+('left' if x<1 else 'right'))
window = volume('冲印推窗', 'shutter', 'panel', (1.32, 1.1, 1.227), (.817, .04, .69))
window['ws_gate'], window['ws_seconds'] = track, .72
window['ws_end'] = marker('推窗全开中心', (2.17, 1.1, 1.227), root)
block('推窗框', (0, 0, 0), (.817, .04, .69), dark, .005, window)
for i in range(11):
    block('扁木条', ((i-5)*.071, -.024, 0), (.059, .012, .636), light, .003, window)
block('推窗把手', (-.312, -.036, 0), (.036, .016, .236), shell, .006, window)
case = volume('镜头箱', 'lens', 'dynamic', (0, .3, .21), (.19, .17, .14))
case['ws_mass'], case['ws_reach'] = .91, .5
block('箱体', (0, 0, -.005), (.189, .169, .13), red, .013, case)
block('防水圈', (0, 0, .019), (.192, .172, .007), black, .003, case)
block('提手', (0, 0, .064), (.102, .018, .013), black, .004, case)
for x in (-.065, .065):
    block('锁扣', (x, -.085, .019), (.021, .009, .038), steel, .002, case)
    block('箱顶加强筋', (x, 0, .061), (.013, .125, .008), black, .002, case)
    block('箱侧加强筋', (x, -.084, -.024), (.013, .008, .055), black, .002, case)
    for y in (-.071, .071):
        block('护角', (x, y, -.056), (.027, .026, .027), black, .003, case)
for y in (-.043, .043):
    block('镜头箱色带', (0, y, .061), (.074, .011, .006), silk, .001, case)
block('镜头标签', (0, -.084, -.017), (.058, .005, .024), silk, .001, case)

if '--blocked' in args:
    # A post misses both endpoints but catches the swinging leaf.
    tag(block('临时支架', (.145, .613, 1.23), (.047, .045, .62), red), 'post')
if '--plain' in args:
    def detach(item):
        data = {}
        for key in list(item.keys()):
            if key.startswith('ws_'):
                value = item[key]
                data[key] = value.name if isinstance(value, bpy.types.Object) else value
                del item[key]
        return data
    config = dict(schema=1, collection=detach(kit), objects={
        o.name:props for o in kit.all_objects if (props:=detach(o))
    })
    with output.with_suffix('.json').open('x', encoding='utf-8') as dest:
        json.dump(config, dest, ensure_ascii=False, indent=2)
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(output))
