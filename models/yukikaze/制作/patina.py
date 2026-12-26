# SPDX-License-Identifier: GPL-3.0-only
"""Tile at physical scale using the same tangent-space generator as the garage."""
from pathlib import Path
import importlib.util
import numpy as np
import bpy

here = Path(__file__).resolve()
source = here.with_name('fleet_surfaces.py')  # portable source bundle
if not source.is_file():
    source = here.parents[3] / 'src/campus/addons/fleet/surfaces.py'
spec = importlib.util.spec_from_file_location('fleet_surfaces', source)
fleet = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fleet)


def surface(name):
    key = name.lower().split('_')[-1]
    if key in ('leather', 'piping'):
        return 'leather', .029, .53
    if key in ('canvas', 'stitch'):
        return 'weave', .018, .59
    if key in ('mat', 'cable', 'black', 'rubber'):
        return 'rubber', .057, .61
    if key in ('brass', 'dark steel', 'nickel', 'metal coping', 'iron', 'burnished',
               'blued', 'copper', 'graphite', 'chrome', 'cast iron') or name.endswith('_steel'):
        return 'satin', .083, .42
    if key in ('non skid', 'floor'):
        return 'tread', .115, .81
    if key in ('railwood', 'teak'):
        return 'grain', .274, .42
    if key in ('hull', 'lip', 'deep', 'sasebo grey', 'locker', 'whaleback', 'paint',
               'top', 'ivory', 'enamel', 'gray', 'salt white', 'off white', 'hull light'):
        return 'enamel', .131, .41
    return None


def make_normal(kind):
    if kind in ('leather', 'rubber', 'weave'):
        return fleet._maps(kind)[1]
    y, x = np.indices((384, 384)) / 384
    grit = np.random.default_rng(1945).normal(0, 1, x.shape)

    def softened(a, axis, n):
        for i in range(n):
            a = (2 * a + np.roll(a, 1, axis) + np.roll(a, -1, axis)) * .25
        return a

    if kind == 'tread':
        # Alternate raised lozenges, with flattened crowns and softened edges.
        u, v = 8 * x, 8 * y
        across = ((np.floor(u) + np.floor(v)) % 2) == 0
        a, b = u % 1 - .5, v % 1 - .5
        w = np.where(across, a, b)
        h = np.where(across, b, a)
        shape = np.clip(1 - (w / .118)**2 - (h / .46)**2, 0, .78)
        height = softened(softened(shape * 3, 0, 3), 1, 3) + .048 * grit
    elif kind == 'satin':
        height = .265 * softened(grit, 1, 12) + .025 * grit
    elif kind == 'grain':
        height = .52 * softened(grit, 1, 23) + .033 * grit
        height += .17 * np.sin(np.pi * (112 * y + np.sin(4 * np.pi * x + 6 * np.pi * y)))
    else:
        height = .056 * grit + .38 * softened(softened(grit, 1, 3), 0, 3)
    dx, dy = (np.roll(height, 1, d) - np.roll(height, -1, d) for d in (1, 0))
    s = .5 / np.sqrt(dx * dx + dy * dy + 1)
    return fleet._map('Yuki ' + kind, (.5 + dx * s, .5 + dy * s, .5 + s))


def apply():
    spans, maps = {}, {}
    for mat in bpy.data.materials:
        recipe = surface(mat.name)
        if not recipe or not mat.node_tree:
            continue
        tree = mat.node_tree
        bsdf = tree.nodes.get('Principled BSDF')
        if not bsdf or bsdf.inputs['Base Color'].is_linked:
            continue
        kind, spans[mat], strength = recipe
        if kind not in maps:
            maps[kind] = make_normal(kind)
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image, tex.location = maps[kind], (-870, -305)
        nm = tree.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = strength
        nm.location = (-448, -270)
        tree.links.new(tex.outputs['Color'], nm.inputs['Color'])
        tree.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    for mesh in bpy.data.meshes:
        if not mesh.polygons or not any(m in spans for m in mesh.materials):
            continue
        # Keep artwork UVs on hull sides, charts, flag and deck. Replace only
        # corners that use a tiled surface. Work once per shared mesh.
        prev = mesh.uv_layers.active
        fleet._project(mesh, 1.)
        uv = mesh.uv_layers[-1]
        ids = np.empty(len(mesh.polygons), 'i')
        lengths = np.empty_like(ids)
        mesh.polygons.foreach_get('material_index', ids)
        mesh.polygons.foreach_get('loop_total', lengths)
        scale = np.repeat(np.array([spans.get(m, 0) for m in mesh.materials])[ids], lengths)
        data = np.empty((len(mesh.loops), 2), 'f')
        uv.data.foreach_get('uv', data.ravel())
        mask = scale > 0
        data[mask] /= scale[mask, None]
        if prev is not None:
            old = np.empty_like(data)
            prev.data.foreach_get('uv', old.ravel())
            old[mask] = data[mask]
            prev.data.foreach_set('uv', old.ravel())
            mesh.uv_layers.remove(uv)
        else:
            uv.data.foreach_set('uv', data.ravel())
