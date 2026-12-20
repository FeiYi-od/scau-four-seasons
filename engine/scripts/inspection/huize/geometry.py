# SPDX-License-Identifier: MIT
"""Blender subprocess for the read-only LS-029 comparison. No .blend is saved."""
import json
from pathlib import Path
import sys
from collections import defaultdict

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True


def mesh_arrays(obj, offset):
    mesh = obj.to_mesh()
    try:
        n, count = len(mesh.vertices), len(mesh.loop_triangles)
        co = np.empty(3*n, 'f4')
        tri = np.empty(3*count, 'i4')
        material = np.empty(count, 'i4')
        mesh.vertices.foreach_get('co', co)
        mesh.loop_triangles.foreach_get('vertices', tri)
        mesh.loop_triangles.foreach_get('material_index', material)
        m = np.array(obj.matrix_world)
        enu = co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3] + offset
        pos = enu[:, [0, 2, 1]] * [1, 1, -1] - [0., 6.13, 0.]
        colors = {s.name:list(s.diffuse_color) for s in mesh.materials if s}
        return (pos, tri.reshape(-1, 3), material), colors, [s.name if s else '' for s in mesh.materials]
    finally:
        obj.to_mesh_clear()


def collect(home, mode):
    if mode == 'old':
        # Only the SHA-checked upstream generator in a newly created directory.
        sys.path.insert(0, str(home/'script42'))
        import pavilion
        source = pavilion.build_pavilion(False)
        shift = np.array([-820.98, -209.38, -3.35])
    else:
        source = [o for o in bpy.data.objects if o.get('wushan_patch_role') == 'edit']
        if len(source) != 147:
            raise ValueError('Not the approved building selection')
        shift = np.zeros(3)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    for variant in ('raw', 'eval'):
        arrays, records, materials = [], [], {}
        for ob in source:
            geometry, colors, slots = mesh_arrays(ob.evaluated_get(graph) if variant == 'eval' else ob, shift)
            arrays.extend(geometry)
            materials.update(colors)
            records.append(dict(id=ob.get('wushan_patch_id', ob.name), name=ob.name,
                                vertices=len(geometry[0]), triangles=len(geometry[1]), colors=slots))
        stem = mode+'-'+variant
        np.savez(home/(stem+'.npz'), *arrays)
        (home/(stem+'.json')).write_text(json.dumps(dict(objects=records, materials=materials), ensure_ascii=False))


def srgb(rgba):
    c = np.array(rgba[:3])
    srgb = np.where(c <= .0031308, c*12.92, 1.055*np.power(np.maximum(c, 0), 1/2.4)-.055)
    return np.rint(srgb*255).astype('u1').tobytes().hex()


def colored_surfaces(home, version):
    # Retain both meshes. Bevelled edges on the evaluated model are not
    # necessarily the same as the source seen by a low-detail exporter.
    groups = defaultdict(list)
    for variant in ['raw', 'eval']:
        stem = version+'-'+variant
        data = json.loads((home/(stem+'.json')).read_bytes())
        with np.load(home/(stem+'.npz')) as source:
            for i, record in enumerate(data['objects']):
                p, t, m = (source['arr_'+str(3*i+j)] for j in range(3))
                for k, name in enumerate(record['colors']):
                    if name and (m == k).any():
                        groups[srgb(data['materials'][name])].append((i, p[t[m == k]]))
    return groups


def identify(home, tag, groups):
    with np.load(home/(tag+'.npz')) as src:
        p, ink = src['p'], src['ink']
    err = np.full((len(p), 4), np.inf)
    source = np.full(err.shape, -1, 'i2')
    for c in np.unique(ink):
        matches = groups.get(c.tobytes().hex()[:6])
        if not matches:
            continue
        faces = np.vstack([f for _, f in matches])
        ids = np.repeat([i for i, _ in matches], [len(f) for _, f in matches])
        bvh = BVHTree.FromPolygons(faces.reshape(-1, 3), np.arange(len(faces)*3).reshape(-1, 3),
                                    all_triangles=True)
        which = np.flatnonzero(ink == c)
        # Corner-only tests falsely accept triangles across deleted openings.
        for j in which:
            for k, v in enumerate([*p[j], p[j].mean(0)]):
                _, _, index, distance = bvh.find_nearest(v)
                err[j, k] = distance
                source[j, k] = ids[index]
    np.savez(home/(tag+'-fit.npz'), error=err, source=source)


if __name__ == '__main__':
    mode, folder = sys.argv[sys.argv.index('--')+1:]
    home = Path(folder)
    if mode in ('new', 'old'):
        collect(home, mode)
    elif mode == 'match':
        hz = colored_surfaces(home, 'new')
        for family in ('urban', 'urban_near'):
            identify(home, family, hz)
        identify(home, 'pond', colored_surfaces(home, 'old'))
    else:
        raise ValueError(mode)
