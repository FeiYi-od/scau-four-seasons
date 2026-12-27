# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild only OSM 614119155 from this checkout. Use an empty Blender job."""
from pathlib import Path
import sys
import bpy
import numpy as np

if '--factory-startup' not in sys.argv or bpy.data.filepath or bpy.data.is_dirty:
    raise RuntimeError('Start a clean factory Blender process')
source = Path(__file__).resolve().parents[4]/'src/campus'
sys.path[:0] = list(map(str, (source, source/'landmarks', source/'retake25', source/'retake26')))
import landmarks
import historic24
import porch25
import facade26

bpy.ops.wm.read_factory_settings(use_empty=True)
name, osm, x, y, yaw = landmarks.SITES['geo']
assert osm == 614119155
group = bpy.data.collections.new(name)
bpy.context.scene.collection.children.link(group)
landmarks.five(group)
bpy.context.view_layer.update()
historic24.apply()
porch25.apply()
transom = facade26.transom(bpy.data.objects['校史馆 ∙ 门窗 · 斗纹铁花与明窗'])
assert transom == 40
bricks = facade26.courses(bpy.data.objects['校史馆 ∙ 三层主楼、双翼和连座'])
assert bricks == 8518
bpy.context.view_layer.update()


def vertices(label):
    mesh = bpy.data.objects[label].data
    a = np.empty((len(mesh.vertices), 3), dtype='f')
    mesh.vertices.foreach_get('co', a.ravel())
    return a


title = '校史馆 ∙ 五片屋顶、歇山与吻兽'
all_points = vertices(title)
ids = []
# As in historic24.roof: four adjacent quads between five-point sections.
for f in bpy.data.objects[title].data.polygons:
    a = f.vertices[0]
    if tuple(f.vertices) == (a, a+1, a+6, a+5):
        ids.extend(f.vertices)
tiles = np.unique(ids)
assert len(tiles) == 2388*50
other = np.setdiff1d(np.arange(len(all_points)), tiles)
# Front and inner sheet of the 19 mm opaque glass lining after R24.
# Retain the full slab for validating both faces through WSP quantisation.
def gallery():
    name = '校史馆 ∙ 铁艺窗与门楣'
    points = vertices(name)
    for f in bpy.data.objects[name].data.polygons:
        if not bpy.data.objects[name].data.materials[f.material_index].name.endswith('校史馆 · lining'):
            continue
        if f.normal.z > -.99 or len(f.vertices) != 4:
            continue
        start = min(f.vertices)
        slab = points[start:start+8]
        width = np.linalg.norm(slab[1]-slab[0])
        if width > 1.9 and slab[4, 2]-slab[0, 2] > 1.99:
            assert abs(np.linalg.norm(slab[3]-slab[0])-.019) < .0001
            yield slab[[0, 1, 5, 4, 2, 3, 7, 6]]


def walls():
    name = '校史馆 ∙ 三层主楼、双翼和连座'
    points = vertices(name)
    for f in bpy.data.objects[name].data.polygons:
        wall = points[list(f.vertices)]
        if np.ptp(wall[:, 2]) > 7 and f.area > 50:
            yield wall


glass = np.array(list(gallery()))
body = np.array(list(walls()))
assert glass.shape == (158, 8, 3) and body.shape == (20, 4, 3)
# The R24 west door and pleated curtains share a Blender object.
# Keep the opaque leaves, the two glass inserts and fabric runs separate.
panes = '五号楼 · 旧窗与筒瓦 / 分片玻璃、帘与西门'
layout = vertices(panes)
wood, inserts, cloth = [], [], []
lights, tints = [], []
for face in bpy.data.objects[panes].data.polygons:
    material = bpy.data.objects[panes].data.materials[face.material_index].name
    part = layout[list(face.vertices)]
    # The 8 transom lights and 2 large door inserts stay with the door.
    if material.endswith(('校史馆 · dark', '校史馆 · clear', '校史馆 · aged')):
        if np.linalg.norm(part[1]-part[0]) > .3 and np.ptp(part[:, 2]) < .8:
            lights.append(part)
            tints.append(('clear', 'aged', 'dark').index(material.split(' · ')[-1]))
    if material.endswith(('校史馆 · linen', '校史馆 · blind')):
        cloth.extend(part)
    if np.ptp(part[:, 0]) > .9 and np.ptp(part[:, 2]) > 1.5 and abs(part[:, 1].mean()+1.8) < .05:
        if material.endswith('木门'):
            wood.append(part)
        elif material.endswith('校史馆 · dark'):
            inserts.append(part)
assert np.bincount(tints).tolist() == [2668, 462, 1566]
assert len(wood) == 4 and len(inserts) == 2
# Reuse the exact landmark component without importing another hall.
porch = landmarks.Section('西廊柱', 'geo', None)
for u in (-9.30, -6.535, -2.31, 2.31, 6.535, 9.30):
    landmarks.column(porch, u, -5.517, 1.2, 7.22)
with Path(sys.argv[sys.argv.index('--')+1]).open('xb') as out:
    np.savez(out, transom=vertices('西廊26 · 上亮窗 · 分片旧玻璃'),
             lights=lights, tints=tints, columns=porch.verts, wood=wood, inserts=inserts, cloth=cloth, glass=glass, walls=body, anchor=[x, y, yaw], tiles=all_points[tiles], fittings=all_points[other],
             laps=vertices('五号楼 · 旧窗与筒瓦 / 筒瓦搭接'), clay=vertices('西廊26 · 清水砖与灰缝'))
