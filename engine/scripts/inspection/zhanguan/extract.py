# SPDX-License-Identifier: MIT
"""Read the already built, packed R3.5 scene in a factory Blender, with auto-exec disabled."""
import hashlib
import json
import sys
from pathlib import Path

import bpy
import mathutils
from mathutils.bvhtree import BVHTree
import numpy as np

out = Path(sys.argv[sys.argv.index('--') + 1])
out.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene
source = Path(bpy.data.filepath)
digest = hashlib.sha256(source.read_bytes()).hexdigest()
scene.frame_set(3)
graph = bpy.context.evaluated_depsgraph_get()
atlas = bpy.data.images['prints.png']
if atlas.packed_file is None or scene.unit_settings.scale_length != 1:
    raise ValueError('Need the packed, metre-scale R3.5 scene')
(out / 'prints.png').write_bytes(atlas.packed_file.data)
materials = []
for m in bpy.data.materials:
    images = [n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE'] if m.node_tree else []
    if any(img != atlas for img in images):
        raise ValueError('Unexpected texture in ' + m.name)
    materials.append(dict(name=m.name, print=bool(images), color=list(m.diffuse_color[:3])))


def attr(rows, key, size, dtype=np.float32):
    data = np.empty(len(rows) * size, dtype=dtype)
    rows.foreach_get(key, data)
    return data.reshape(-1, size)


parts, faces = [], []
for obj in scene.objects:
    if obj.type != 'MESH' or obj.hide_render:
        continue
    active = obj.evaluated_get(graph)
    mesh = active.to_mesh()
    mesh.calc_loop_triangles()
    matrix = active.matrix_world
    # Keep both handles and all four hinges. Rotate the leaves about the
    # source pivots, from the half-latched state to an open, 87-degree stop.
    if obj.name.startswith(('正门左扇', '正门右扇')):
        pivot, delta = (.30, -77) if obj.name.startswith('正门左扇') else (2.10, 73)
        t = mathutils.Matrix.Translation((pivot, 0, 0))
        matrix = t @ mathutils.Matrix.Rotation(np.deg2rad(delta), 4, 'Z') @ t.inverted() @ matrix
    affine = np.array(matrix, dtype='f')
    rows = mesh.loop_triangles
    loops = attr(rows, 'loops', 3, 'i')
    corners = attr(rows, 'vertices', 3, 'i')
    p = attr(mesh.vertices, 'co', 3) @ affine[:3, :3].T + affine[:3, 3]
    # The host already has a second-storey slab. Only shorten the hidden
    # part above the studio ceiling, leaving its underside at 3.25 m.
    if obj.name.startswith('顶棚楼板与纵横主梁'):
        p[:, 2] = np.minimum(p[:, 2], 3.27)
    normals = attr(mesh.corner_normals, 'vector', 3) @ np.linalg.inv(affine[:3, :3])
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-6)
    uv = attr(mesh.uv_layers.active.data, 'uv', 2) if mesh.uv_layers.active else np.zeros((len(mesh.loops), 2), 'f')
    uv[:, 1] = 1 - uv[:, 1]
    palette = np.array([bpy.data.materials.find(m.name) for m in mesh.materials])
    index = palette[attr(rows, 'material_index', 1, 'i').ravel()]
    parts.append(dict(name=obj.name, mesh=obj.data.name, collection=obj.users_collection[0].name,
                      materials=sorted(set(index.tolist())), triangles=len(rows)))
    faces.append((p[corners], normals[loops], uv[loops], index, np.full(len(rows), len(parts)-1)))
    active.to_mesh_clear()
if len(parts) != 52 or sum(o['triangles'] for o in parts) != 167026:
    raise ValueError((len(parts), sum(o['triangles'] for o in parts)))
data = {k: np.concatenate(v) for k, v in zip(('p', 'normal', 'uv', 'material', 'object'), zip(*faces))}
# Bake only the short-range contact shadow. A fixed spherical stencil
# avoids a runtime AO pass, extra lights and stochastic export differences.
opaque = [i for i,m in enumerate(materials) if not m['print'] and not m['name'].endswith('/ glass')]
solid = data['p'][np.isin(data['material'], opaque)].reshape(-1, 3)
tree = BVHTree.FromPolygons(solid.tolist(), np.arange(len(solid)).reshape(-1, 3).tolist(), all_triangles=True)
vertices, inverse = np.unique(np.concatenate((data['p'], data['normal']), axis=2).reshape(-1, 6),
                              axis=0, return_inverse=True)
rays = []
for i in range(28):
    z = (i + .5) / 14 - 1
    r, a = (1 - z*z)**.5, i * 2.3999632297
    rays.append(mathutils.Vector((r * np.cos(a), r * np.sin(a), z)))


def ambient(vertex):
    n = mathutils.Vector(vertex[3:])
    origin = mathutils.Vector(vertex[:3]) + n * .003
    weight = blocked = 0
    for ray in rays:
        cosine = n.dot(ray)
        if cosine <= 0:
            continue
        weight += cosine
        d = tree.ray_cast(origin, ray, .68)[3]
        if d is not None:
            blocked += cosine * (1 - d / .68)**2
    return 1 - .64 * blocked / max(1, weight)


data['ambient'] = np.array(list(map(ambient, vertices)), 'f')[inverse].reshape(-1, 3)
np.savez(out / 'triangles.npz', **data)
(out / 'parts.json').write_text(json.dumps(dict(source=source.name, sha256=digest, materials=materials,
                                                parts=parts), ensure_ascii=False, indent=2))
print('R3.5', digest, len(parts), 'meshes,', sum(o['triangles'] for o in parts), 'triangles')
