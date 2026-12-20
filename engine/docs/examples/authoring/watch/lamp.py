# SPDX-License-Identifier: MIT
"""Original lamp and landing mark for scripts/blender/sample.py. No embedded code."""
import sys
from pathlib import Path
from math import cos, sin, pi
import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
if not bpy.app.background or bpy.data.filepath or out.suffix != '.blend' or out.exists():
    raise ValueError('Use factory startup, background mode and a new .blend path')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
group = bpy.data.collections.new('夜航 · 交接灯')
scene.collection.children.link(group)
group['ws_map'], group['ws_requires'] = 'tide', 'landing'
group['ws_package'], group['ws_asset'], group['ws_label'] = 'keeper', 'wick', '引航灯具'


def paint(name, colour, metal=0, rough=.42):
    mat = bpy.data.materials.new(name)
    if not mat.node_tree:
        mat.use_nodes = True
    rgb = tuple((x / 255) ** 2.2 for x in bytes.fromhex(colour)) + (1.,)
    mat.diffuse_color = rgb
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = rgb
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    return mat


def empty(name, point, key=None, role=None):
    o = bpy.data.objects.new(name, None)
    group.objects.link(o)
    o.location = point
    if key:
        o['ws_id'], o['ws_role'], o['ws_label'] = 'keeper.' + key, role, name
    return o


def part(name, mat, p, host=None, bevel=0):
    o = bpy.context.object
    for c in list(o.users_collection):
        c.objects.unlink(o)
    group.objects.link(o)
    o.name, o.parent, o.location = name, host, p
    o.data.materials.append(mat)
    if bevel:
        edge = o.modifiers.new('小圆角', 'BEVEL')
        edge.width, edge.segments = bevel, 2
        o.modifiers.new('法线', 'WEIGHTED_NORMAL')
    return o


jade = paint('深绿搪瓷', '12605C', .26, .3)
ruby = paint('朱红标带', 'D54525', .12)
gold = paint('拉丝铜', 'D89A49', .63, .31)
ink = paint('防滑胶', '203338', .03)
opal = paint('乳白灯罩', 'FFE3AB', .03, .25)
chalk = paint('甲板漆', 'FFF3D4', .06, .62)
# Blender +Y faces forward. The importer derives the box from evaluated child meshes.
x = -2.15
lamp = empty('一号引航灯', (x, -1.15, .012), 'lamp', 'dynamic')
lamp['ws_reach'], lamp['ws_mass'], lamp['ws_surface'] = .72, 1.35, 'metal'
lamp['ws_friction'], lamp['ws_restitution'] = .78, .035
base = empty('领灯处', (x, -2.24, 0), 'desk', 'anchor')
base['ws_target'] = empty('看向灯罩', (x, -1.15, .48))


def bar(name, a, b, radius, mat):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius, depth=(b-a).length)
    o = part(name, mat, (a+b)/2, lamp, .001)
    o.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()


for name, z, h, lo, hi, material in [
    ('足垫', .009, .018, .122, .122, ink), ('储油座', .044, .064, .12, .108, jade),
    ('铜箍', .071, .012, .115, .115, gold), ('标带', .049, .014, .122, .119, ruby),
    ('灯罩下沿', .088, .022, .102, .105, jade), ('乳白灯罩', .181, .168, .092, .079, opal),
    ('灯罩上沿', .266, .017, .101, .097, gold), ('防雨檐', .286, .028, .124, .081, jade),
    ('烟筒', .313, .032, .069, .069, ink), ('烟筒盖', .335, .013, .077, .074, ruby),
    ('铜顶', .349, .016, .048, .034, gold)
]:
    bpy.ops.mesh.primitive_cone_add(vertices=36, radius1=lo, radius2=hi, depth=h)
    part(name, material, (0, 0, z), lamp, .002)
for z in [.127, .181, .235]:
    bpy.ops.mesh.primitive_torus_add(major_segments=36, minor_segments=6, major_radius=.099, minor_radius=.003)
    part('横向护圈', gold, (0, 0, z), lamp)
for i in range(6):
    u = pi*(i+.5)/3
    bar('护笼', (.101*cos(u), .101*sin(u), .088), (.098*cos(u), .098*sin(u), .272), .005, jade)
for s in [-1, 1]:
    bar('转轴', (.073*s, 0, .281), (.131*s, 0, .281), .015, gold)
    bar('提梁', (.122*s, 0, .281), (.122*s, 0, .394), .006, gold)
    curve = [(s*(.064+.058*cos(i*pi/16)), 0, .394+.058*sin(i*pi/16)) for i in range(9)]
    for a, b in zip(curve, curve[1:]):
        bar('圆角', a, b, .006, gold)
bar('木柄', (-.069, 0, .452), (.069, 0, .452), .013, ink)
bar('调光旋钮', (0, -.103, .047), (0, -.137, .047), .016, gold)

zone = empty('白框交接区', (x, 1.2, 1.0), 'pad', 'zone')
zone.empty_display_type, zone.empty_display_size, zone.scale = 'CUBE', .5, (1.7, 1.7, 2.1)
# Paint shares the actual sensor's footprint, but is not a solid obstacle.
for s in [-1,1]:
    for dx, dy, width, length in [(s*.822, 0, .055, 1.70), (0, s*.822, 1.59, .055)]:
        bpy.ops.mesh.primitive_cube_add(size=1)
        part('白色边线', chalk, (x+dx, 1.2+dy, .006)).scale = (width, length, .004)
for r, mat in [(.28, ruby), (.35, chalk)]:
    bpy.ops.mesh.primitive_torus_add(major_segments=48, minor_segments=6, major_radius=r, minor_radius=.023)
    part('落点环', mat, (x, 1.2, .007)).scale.z = .15
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = lamp
lamp.select_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(out), compress=True)
