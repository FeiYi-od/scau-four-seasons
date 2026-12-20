# SPDX-License-Identifier: MIT
"""Capture only the authored buildings from the contributors' local Blender scenes.
blender --factory-startup -b --disable-autoexec <file> --python-exit-code 1 \
    -P scripts/inspection/districts/north_sources.py -- lake|hospital <packets>
"""
from pathlib import Path
import sys
import math
from types import SimpleNamespace
import bpy
from mathutils import Matrix
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from r79_blender import DATUM, FRAME, export, digest

# Blender XY ENU origin, rotation (degrees), rigid local zero in Three metres.
# The two historical buildings are siblings; their offsets are already in the scene.
RECIPE = {
    'lake': [('history-twelve', 'LS-010', '383469184', -655.928, -158.55, 0., -6.38),
             ('history-thirteen', 'LS-011', '857432476', -655.928, -158.55, 0., -6.89)],
    'hospital': [('yanshan-hospital', 'YS-016', '1154193763', -539.685, 753.781, -20.8004, -8.62)]
}
SOURCE = {'lake': 'fc7ebc1462331d459c669218e26005a2281eb52f',
          'hospital': 'df46fc18465306ca588b6d9e591b033b94a7cf27'}


def inside(o, code):
    if o.type != 'MESH' or o.hide_render:
        return False
    if code.startswith('LS'):
        return any(c.name.startswith(code + ' ') for c in o.users_collection)
    # Standalone roads, grounds, landscaping and parked vehicles would overwrite
    # the playable campus itself. Carry only the buildings and their fittings.
    return not any(c.name.startswith(('08  ', '09  ', 'SITE_')) for c in o.users_collection)


def capture(kind, output):
    path = Path(bpy.data.filepath)
    signature = digest(path)
    if path.name != {'lake': 'Hongze-North.blend', 'hospital': 'SCAU-Hospital.blend'}[kind]:
        raise ValueError('Select a freshly rebuilt project')
    scene = bpy.context.scene
    original = [(o, o.matrix_world.copy()) for o in scene.objects if not o.parent]
    output.mkdir(parents=True, exist_ok=True)
    for site, code, parcel, x, y, angle, base in RECIPE[kind]:
        if (output/(site+'.json')).exists():
            raise ValueError('Choose a fresh packet directory')
        move = Matrix.Translation((x, y, base + DATUM)) @ Matrix.Rotation(math.radians(angle), 4, 'Z')
        for ob, matrix in original:
            ob.matrix_world = move @ matrix
        objects = [o for o in scene.objects if inside(o, code)]
        # Web profile follows game_mesh.py. Tiny fillets otherwise multiply
        # draw and contact geometry by up to 25x. Never edit the source file.
        for o in objects:
            for modifier in list(o.modifiers):
                if modifier.type == 'BEVEL':
                    o.modifiers.remove(modifier)
        bpy.context.view_layer.update()
        if not objects:
            raise ValueError(code)
        group = SimpleNamespace(name=code, children_recursive=scene.collection.children_recursive, all_objects=objects)
        meta = dict(schema=1, sha256=signature, scene=path.name, base=SOURCE[kind],
                    coordinateFrame=FRAME, datum=DATUM, geometry='evaluated', profile='without-bevel', registration=[x,y,angle,base], campusParcel=parcel)
        export(site, site.split('-')[0], [code], None,
               group, [], meta, bpy.context.evaluated_depsgraph_get(), output, mesh_only=True)
    if signature != digest(path):
        raise ValueError('Source changed on disk')


if __name__ == '__main__':
    key, folder = sys.argv[sys.argv.index('--') + 1:]
    capture(key, Path(folder))
