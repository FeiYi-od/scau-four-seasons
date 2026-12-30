# SPDX-License-Identifier: GPL-3.0-only
"""Blender background job. Build the three author collections, without reference land or stand-in trees."""
from pathlib import Path
from functools import wraps
import inspect
import json
import sys

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[5] / 'src/districts/taishan/piaoxiang_north_gate'))
import config
import east_gate
import west_canopy
import south_lane


def remember(cls, method, key, colour):
    """Carry the authored solid tint through procedural node networks."""
    fn = getattr(cls, method)

    @wraps(fn)
    def wrapped(*args, **kwargs):
        values = inspect.signature(fn).bind(*args, **kwargs).arguments
        mat = fn(*args, **kwargs)
        c = values[colour]
        mat['tint'] = east_gate.hex_to_linear_rgba(c) if isinstance(c, str) else c
        if key and values.get(key):
            mat['pattern'] = values[key]
        return mat
    setattr(cls, method, wrapped)


def attr(seq, name, n, dtype='f'):
    arr = np.empty((len(seq), n), dtype=dtype)
    seq.foreach_get(name, arr.ravel())
    return arr


def extract(folder):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    remember(east_gate.MaterialFactory, 'get_simple', None, 'hex_color')
    remember(east_gate.MaterialFactory, 'get_textured', 'tex_key', 'fallback_rgba')
    remember(west_canopy.MaterialLibrary, 'get_pbr', 'tex_key', 'fallback_hex')
    remember(west_canopy.MaterialLibrary, 'get_sign', 'tex_key', 'fallback_hex')
    # Rail and tube centrelines, dimensions and junctions stay authored.
    # In the gameplay mesh reduce the section count of the repeated small tubes.
    pipe = south_lane.Part.pipe
    def game_pipe(self, path, radius, mat, sides=12, caps=True):
        return pipe(self, path, radius, mat, min(sides, 6) if np.max(radius) < .04 else sides, caps)
    south_lane.Part.pipe = game_pipe
    root = bpy.context.scene.collection
    context = dict(layout=config.load_layout(), textures_dir=folder)
    east_gate.build(root, context)
    west_canopy.build(root, context)
    south_lane.build_south_lane(tex_dir=folder, parent_collection=root)
    bpy.context.view_layer.update()
    arrays, names = {}, []
    for obj in sorted(bpy.data.objects, key=lambda o: o.name):
        if obj.type != 'MESH' or obj.name.startswith('NG_E08'):
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        triangles = mesh.loop_triangles
        vertices = attr(mesh.vertices, 'co', 3)
        mw = np.array(obj.matrix_world)
        pts = vertices @ mw[:3, :3].T + mw[:3, 3]
        key = str(len(names))
        arrays['p'+key] = pts[:, [0, 2, 1]] * [1, 1, -1] - [0, 6.13, 0]
        arrays['i'+key] = attr(triangles, 'vertices', 3, 'i')
        arrays['m'+key] = attr(triangles, 'material_index', 1, 'i').ravel()
        if mesh.uv_layers.active:
            uv = attr(mesh.uv_layers.active.data, 'uv', 2)
            uv[:, 1] = 1-uv[:, 1]
            arrays['u'+key] = uv[attr(triangles, 'loops', 3, 'i')]
        materials = []
        for mat in mesh.materials:
            bsdf = mat.node_tree.nodes.get('Principled BSDF')
            base = bsdf.inputs['Base Color'].default_value
            colour = list(mat.get('tint', base))[:3]
            images = [Path(n.image.filepath).stem for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
            pattern = mat.get('pattern', mat.get('tex_key', images[0] if images else ''))
            materials.append([mat.name, pattern, colour, bsdf.inputs['Metallic'].default_value])
        names.append([obj.name, materials])
    (folder/'sources.json').write_text(json.dumps(names, ensure_ascii=False), encoding='utf8')
    np.savez(folder/'source.npz', **arrays)


if __name__ == '__main__':
    extract(Path(sys.argv[-1]).resolve())
