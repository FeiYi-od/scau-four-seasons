# SPDX-License-Identifier: MIT
"""Read both authored Huashan variants. No linked data, rendering or mesh edits."""
from pathlib import Path
import json
import sys
import bpy
import numpy as np


def values(data, field, count, dtype):
    result = np.empty((len(data), count), dtype)
    data.foreach_get(field, result.ravel())
    return result


def extract(path, dest):
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    assert not bpy.data.libraries and scene.unit_settings.scale_length == 1
    dest.mkdir(parents=True, exist_ok=False)
    names, objects = {}, []
    # Keep only the two wings. The unmodified tower and courtyard stay in
    # the survey with their own approach, trees, cellar and transition steps.
    for ob in sorted(scene.objects, key=lambda o: o.name):
        if ob.type != 'MESH' or ob.hide_render:
            continue
        if not ob.name.startswith(('HS_12栋', 'HS_13栋', '12栋_', '13栋_', 'HS17 ',
                                   'HS_StairRest_', 'HS_Site_Aprons17')):
            continue
        me = ob.data
        assert all(m.type == 'BEVEL' for m in ob.modifiers)
        assert all(slot.link == 'DATA' for slot in ob.material_slots)
        if me.name not in names:
            key = len(names)
            names[me.name] = key
            vertices = values(me.vertices, 'co', 3, np.float32)
            faces = values(me.loop_triangles, 'vertices', 3, np.int32)
            slots = values(me.loop_triangles, 'material_index', 1, np.int32).ravel()
            materials = [a.name for a in me.materials]
            colors = [a.diffuse_color[:3] for a in me.materials]
            np.savez(dest / f'{key}.npz', vertices=vertices, faces=faces, slots=slots,
                     materials=materials, colors=colors)
        objects.append(dict(name=ob.name, mesh=me.name, key=names[me.name],
                            matrix=np.array(ob.matrix_world).tolist(),
                            collection=ob.users_collection[0].name, bay=ob.get('bay')))
    (dest / 'objects.json').write_text(json.dumps(objects, ensure_ascii=False))
    if scene.get('HS17_layout'):
        rows = json.loads(bpy.data.texts['HS17 rooms.json'].as_string())
        assert len(rows) == 152 and all(row['door_gap'] == 8.75 for row in rows)
        (dest / 'rooms.json').write_text(json.dumps(rows))
    print(path.name, len(objects), 'objects,', len(names), 'meshes')


if __name__ == '__main__':
    source, folder = map(Path, sys.argv[sys.argv.index('--') + 1:])
    extract(source / 'huashan-12-13.blend', folder / 'before')
    extract(source / 'huashan-12-13-six.blend', folder / 'after')
