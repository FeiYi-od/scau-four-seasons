# SPDX-License-Identifier: MIT
"""Optional read-only Blender source check for the panels retained by audit.ts.

Look up original, unmodified loop triangles by ordered local coordinates.
Do not assume an extractor's filtered face index equals a Blender polygon ID.
"""
from pathlib import Path
import sys
import hashlib
import json
import bpy
import numpy as np


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def verify(site, directory, out):
    source = json.loads((out/'source.json').read_text())
    audit = json.loads((out/'audit.json').read_text())
    frame = next(s for s in source['sites'] if s['id'] == site)
    if source['source'] != audit['source']:
        raise ValueError('Source and audit differ')
    for name, sha in frame['files'].items():
        if digest(directory/name) != sha:
            raise ValueError('Extract changed '+name)
    objects = json.loads((directory/(site+'.json')).read_text())
    model = Path(bpy.data.filepath)
    record = dict(file=model.name, sha256=digest(model), blender=bpy.app.version_string,
                  source=audit['source'], version=audit['version'], matches=[])
    with np.load(directory/(site+'.npz'), allow_pickle=False) as arrays:
        for row in audit['rows']:
            if row['site'] != site or row['stage'] != 'candidate':
                continue
            p = row['panel']
            name, group, key, pose = objects[p['obj']]
            obj = bpy.context.scene.objects[name]
            if (name != p['node'] or key != p['mesh'] or group != p['family']
                    or obj.hide_render or group != obj.users_collection[0].name
                    or not np.array_equal(np.array(obj.matrix_world), pose)):
                raise ValueError('Different object '+name)
            mesh = obj.data
            mesh.calc_loop_triangles()
            vertices = np.empty((len(mesh.vertices), 3), dtype=np.float32)
            indices = np.empty((len(mesh.loop_triangles), 3), dtype=np.int32)
            mesh.vertices.foreach_get('co', vertices.ravel())
            mesh.loop_triangles.foreach_get('vertices', indices.ravel())
            points = vertices[indices]
            extract = arrays['p'+str(key)]
            faces = []
            for i, *_ in p['faces']:
                found = np.flatnonzero(np.all(points == extract[i], axis=(1, 2)))
                if len(found) != 1:
                    raise ValueError(f'Expected one exact triangle in {name} for {i}')
                tri = mesh.loop_triangles[int(found[0])]
                faces.append(dict(extract=i, triangle=tri.index, polygon=tri.polygon_index,
                                  vertices=list(tri.vertices), slot=tri.material_index,
                                  material=obj.material_slots[tri.material_index].name))
            record['matches'].append(dict(id=row['id'], node=name, data=mesh.name, faces=faces))
            print(row['id'], sorted({f['polygon'] for f in faces}), sorted({f['material'] for f in faces}))
    (out/(site+'.blender.json')).write_text(json.dumps(record, ensure_ascii=False, indent=2)+'\n')


key, folder, target = sys.argv[sys.argv.index('--')+1:]
verify(key, Path(folder), Path(target))
