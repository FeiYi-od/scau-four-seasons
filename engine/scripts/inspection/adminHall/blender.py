# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild the administrative block only, in an empty Blender process."""
import sys
from pathlib import Path
import bpy
import numpy as np

if '--factory-startup' not in sys.argv or bpy.data.filepath or bpy.data.is_dirty:
    raise RuntimeError('Start a clean factory Blender process')
root = Path(__file__).resolve().parents[4]/'src/seasons'
sys.path.insert(0, str(root))
import architecture as ar
import glass11
import relief13

# The optional relief scan is outside the repository. It only adds two
# independent sculpted objects and consumes no RNG. Leave both WSP panels
# intact. Keep the original stone backing and its window in this build.
relief13.relief = lambda m, pt, x, side: None

bpy.ops.wm.read_factory_settings(use_empty=True)
sheets = '屋面板与檐口'
roof = ar.roof
starts, covers = [], []


def record(m, x, y, z, w, d, h, ridge, overhang):
    starts.append(len(m.groups.get((sheets, 0), ([],))[0]))
    covers.append((x, y, z, w, d, h, ridge, overhang))
    return roof(m, x, y, z, w, d, h, ridge, overhang)


ar.roof = record
ar.build_admin()
bpy.context.view_layer.update()
stats = glass11.apply(bpy.context.scene.collection)
bpy.context.view_layer.update()


def vertices(name):
    mesh = bpy.data.objects[name].data
    v = np.empty((len(mesh.vertices), 3), dtype='f')
    mesh.vertices.foreach_get('co', v.ravel())
    return v


points = vertices('行政楼｜'+sheets)
starts.append(len(points))
assert len(covers) == 8
# Keep the source's two independent glass sheets and all four corners.
# _pane emits a 4 x 4 lattice even for a partially open outward sash.
office = vertices('行政楼复核｜开启与固定玻扇').reshape(-1, 16, 3)
atrium = vertices('行政楼复核｜中庭双曲玻璃').reshape(-1, 16, 3)
assert len(office) == 6*stats['窗洞'] == 600 and len(atrium) == 5*14*3
np.savez(sys.argv[sys.argv.index('--')+1], covers=covers, starts=starts, points=points,
         office=office[:, [0, 3, 15, 12]], atrium=atrium[:, [0, 3, 15, 12]],
         clerestory=vertices('行政楼｜通透幕墙分片'))
print('Roof sheets', len(points), 'office', len(office), 'atrium', len(atrium))
