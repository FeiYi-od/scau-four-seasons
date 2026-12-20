"""Create a small original pier kit in a NEW Blender file. Background only."""
import json
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError('Run with --factory-startup --background, without opening a file')
args = sys.argv[sys.argv.index('--') + 1:]
output = Path(args[0]).resolve()
if output.exists() or output.suffix != '.blend':
    raise ValueError('Choose a new .blend path')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
collection = bpy.data.collections.new('栈桥 · 候船区')
scene.collection.children.link(collection)
collection['ws_package'] = 'landing'
collection['ws_map'] = 'tide'
collection['ws_label'] = '潮汐渡口'
collection['ws_asset'] = 'pier'
revision = '--finish' in args


def paint(name, rgb, metal=0., rough=.55):
    mat = bpy.data.materials.new(name)
    if not mat.node_tree:
        mat.use_nodes = True
    rgba = tuple((int(rgb[i:i+2], 16)/255)**2.2 for i in (0, 2, 4))+(1.,)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = rgba
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    mat.diffuse_color = rgba
    return mat


deck = paint('石灰石', 'B7B6A6')
iron = paint('搪瓷青', '1A5A62', .28, .31)
amber = paint('柚木', 'C27A42', 0., .4)
end = paint('深色木芯', '95522B')
red = paint('烤漆', '1D7785' if revision else 'D14D30', .21, .31)
cream = paint('瓷白', 'F1E8CA', .04)
gold = paint('铜扣', 'DCB363', .68, .24)
rubber = paint('护垫', '253836', .02)


def make(o, name, p, parent, yaw=0.):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    collection.objects.link(o)
    o.name, o.parent, o.location = name, parent, p
    o.rotation_euler.z = yaw
    return o


def marker(name, p, parent=None, yaw=0.):
    return make(bpy.data.objects.new(name, None), name, p, parent, yaw)


def cuboid(name, size, p, mat, rounding=.012, parent=None, yaw=0.):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = make(bpy.context.object, name, p, parent, yaw)
    o.data.transform(Matrix.Diagonal((*size, 1.)))
    o.data.materials.append(mat)
    if rounding:
        modifier = o.modifiers.new('圆边', 'BEVEL')
        modifier.width = rounding
        modifier.segments = 3
        modifier.harden_normals = True
        o.modifiers.new('表面法线', 'WEIGHTED_NORMAL')
    return o


def tag(o, ident, role, label):
    o['ws_id'], o['ws_role'], o['ws_label'] = 'landing.'+ident, role, label
    return o


def proxy(ident, role, label, p, size, yaw=0):
    o = tag(marker(label, p, yaw=yaw), ident, role, label)
    o.empty_display_type, o.empty_display_size = 'CUBE', .5
    o.scale = size
    return o


def child(o, parent):
    # Preserve the metre-authored geometry while the Empty encodes full size.
    o.parent = parent
    o.matrix_parent_inverse = Matrix.Diagonal((*parent.scale, 1.)).inverted()
    return o


def part(host, name, size, p, mat, rounding=.012):
    return child(cuboid(name, size, p, mat, rounding), host)


entry = tag(marker('上客点', (0, -1.12, 0)), 'start', 'anchor', '上客点')
collection['ws_spawn'] = entry
case_point = tag(marker('器材领取点', (1.95, -2.24, 0)), 'pickup', 'anchor', '器材领取点')
case_point['ws_target'] = marker('朝向器材', (1.95, -1.15, .25))
tag(cuboid('码头底座', (11, 10, .38), (0, 0, -.19), deck, .04), 'pier', 'fixed', '码头底座')
for side in (-1, 1):
    tag(cuboid('栏杆', (.20, 9.4, .65), (5.23*side, 0, .325), iron, .035),
        'rail.'+('west' if side < 0 else 'east'), 'fixed', '舷边护栏')
    cuboid('扶手', (.22, 9.41, .055), (5.23*side, 0, .63), amber)
    tag(cuboid('灯标立柱', (.32, .32, 3.08), (side*2.35, 3.4, 1.54), iron, .035),
        'beacon.'+('west' if side < 0 else 'east'), 'fixed', '灯标立柱')
    for z, mat in [(2.35, cream), (2.59, red), (2.83, cream)]:
        cuboid('灯标围带', (.343, .343, .18), (side*2.35, 3.4, z), mat)
    cuboid('铜檐', (.43, .43, .09), (side*2.35, 3.4, 3.07), gold)
for y in [-4.4, -3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3, 4.4]:
    cuboid('石板细缝', (10.2, .009, .001), (0, y, .0007), rubber, 0)
for i in range(-15, 16):
    cuboid('黄铜盲钉', (.18, .09, .003), (i*.31, 3.16, .002), gold, .001)

bench = proxy('seat', 'fixed', '柚木长凳', (0, 0, .25), (2.16, .52, .50), math.radians(-12))
for i in [-1, 0, 1]:
    part(bench, '榫接座板', (2.16, .161, .078), (0, .171*i, .211), amber, .016)
for side in [-1, 1]:
    x = side*.83
    part(bench, '座板托', (.095, .505, .079), (x, 0, .136), iron)
    for y in [-.176, .176]:
        part(bench, '铸铁脚', (.078, .078, .36), (x, y, -.071), iron)
        part(bench, '脚垫', (.117, .117, .027), (x, y, -.236), rubber)
    part(bench, '侧面黄铜牌', (.206, .008, .044), (x, -.252, .209), gold, .003)
part(bench, '横撑', (1.72, .07, .075), (0, 0, -.05), end)
slot = child(marker('中央座位', (0, 0, .25), yaw=math.pi), bench)
tag(slot, 'seat.middle', 'seat', '中央座位')
slot['ws_host'] = bench
for side in [-1, 1]:
    s = child(marker('两侧座位', (.64*side, 0, .25), yaw=math.pi), bench)
    tag(s, 'seat.'+('left' if side < 0 else 'right'), 'seat', '侧座')

box = proxy('case', 'dynamic', '海图箱', (1.95, -1.15, .20), (.49, .32, .38), math.radians(27))
box['ws_mass'], box['ws_reach'], box['ws_friction'] = 2.6, .74, .74
part(box, '海图箱外壳', (.48, .31, .22), (0, 0, -.07), red, .024)
part(box, '防水橡胶封条', (.49, .32, .018), (0, 0, .045), rubber, .008)
part(box, '上盖', (.488, .318, .067), (0, 0, .086), cream, .019)
for x in [-.15, .15]:
    part(box, '搭扣', (.042, .015, .068), (x, -.153, .045), gold, .004)
    for y in [-.094, .094]:
        part(box, '角垫', (.064, .06, .018), (x, y, -.181), rubber, .004)
for x in [-.078, .078]:
    part(box, '提把支柱', (.018, .03, .067), (x, 0, .15), gold, .004)
part(box, '提把', (.172, .038, .027), (0, 0, .176), iron, .01)
if revision:
    box.name = '海图箱 · 翻新'
# Light, uncollidable scenery outside the pier. The player's actual
# northern edge is the painted parapet, not an invisible activity zone.
tag(cuboid('临海防浪沿', (10.92, .24, .52), (0, 4.85, .26), iron, .025),
    'edge', 'fixed', '防浪沿')
cuboid('浅色压顶', (10.94, .26, .045), (0, 4.85, .526), cream)
for x in (-3.55, 3.55):
    cuboid('系船柱', (.245, .24, .52), (x, 4.52, .26), iron, .033)
    cuboid('缆桩横杆', (.52, .22, .10), (x, 4.52, .49), gold, .024)
water = paint('水面', '4E9A9D', .16, .30)
glint = paint('碎光', 'A6D3CB', .10, .22)
shore = paint('岬角', '506F69', 0., .76)
cuboid('海面', (280, 265, .1), (0, 14, -.69), water, 0)


def panels(name, quads, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([pt for face in quads for pt in face], [],
                     [(k, k+1, k+2, k+3) for k in range(0, 4*len(quads), 4)])
    mesh.materials.append(material)
    make(bpy.data.objects.new(name, mesh), name, (0, 0, 0), None)


rng = random.Random(913)
sparkles = []
for i in range(230):
    x, y = rng.uniform(-32, 32), rng.uniform(5.3, 62)
    length, width = rng.uniform(.23, 2.65), rng.uniform(.042, .2)
    sparkles.append([(x,y,-.631), (x+length,y,-.631),
                     (x+length-.13,y+width,-.631), (x+.21,y+width,-.631)])
panels('波纹', sparkles, glint)
hills = []
for x,y,w,h in [(-32,48,28,7), (35,52,26,5), (56,84,25,10), (-53,68,32,12)]:
    hills.append([(x-w,y,-1), (x+w,y,-1), (x+w*.21,y,h), (x-w*.42,y,h*.76)])
panels('远岬', hills, shore)
for u,v,t in [(-4.4, 13.3, 1.), (7., 20.5, .72)]:
    cuboid('远帆船身', (4.1*t,1.1*t,.62*t), (u,v,-.58+.25*t), cream,.17*t)
    cuboid('船舷涂带', (4.12*t,1.13*t,.14*t), (u,v,-.58+.48*t), iron,.048*t)
    cuboid('桅杆', (.072*t,.072*t,4.52*t), (u,v,-.58+2.44*t), iron,0)
    def sail(vertices, material):
        panels('帆影', [[(u+x*t,v,-.58+z*t) for x,z in vertices]],material)
    sail([(-1.68,.93),(-.12,.93),(-.12,4.47),(-.21,4.47)],cream)
    sail([(.13,.93),(1.67,.93),(.21,3.97),(.13,3.97)],amber)
    sail([(-.63,4.39),(-.05,4.39),(-.05,4.7),(-.56,4.57)],red)
# This huge object belongs to a different collection and must never be exported.
bpy.ops.mesh.primitive_cube_add(size=12)
bpy.context.object.name = '导出区外的量规'
if '--plain' in args:
    def detach(item):
        fields = {}
        for key in list(item.keys()):
            if key.startswith('ws_'):
                value = item[key]
                fields[key] = value.name if isinstance(value, bpy.types.Object) else value
                del item[key]
        return fields
    config = dict(schema=1, collection=detach(collection), objects={
        o.name:props for o in collection.all_objects if (props:=detach(o))
    })
    with output.with_suffix('.json').open('x', encoding='utf-8') as dest:
        json.dump(config, dest, indent=2, ensure_ascii=False)
if '--wrong-units' in args:
    scene.unit_settings.scale_length = .01
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(output))
