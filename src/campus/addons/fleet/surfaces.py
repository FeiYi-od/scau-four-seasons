# SPDX-License-Identifier: MIT
"""Small tileable surface maps generated in Blender and embedded in both formats."""

import bpy
import numpy as np


def _map(name, channels, color=False):
    old = bpy.data.images.get(name)
    if old:
        return old
    h, w = channels[0].shape
    image = bpy.data.images.new(name, width=w, height=h, alpha=False)
    if not color:
        image.colorspace_settings.name = 'Non-Color'
    rgba = np.stack([*channels, np.ones((h, w))], axis=-1).astype('float32')
    image.pixels.foreach_set(np.clip(rgba, 0, 1).ravel())
    image.update()
    image.pack()
    return image


def _maps(kind):
    size = 256
    y, x = np.indices((size, size)) / size
    rng = np.random.default_rng(1909)
    noise = rng.normal(0, 1, x.shape)
    albedo = None
    if kind == 'carbon':
        # Two-over-two diagonal twill. Each bundle is 2.8 mm across.
        u, w = x * 16, y * 16
        row = ((np.floor(u) + np.floor(w)) % 4) < 2
        cross = np.where(row, u, w)
        arc = np.sin(np.pi * (cross % 1)) ** 0.47
        strands = np.cos(6 * np.pi * cross)
        level = (0.09 + np.where(row, 0.077, 0.001) + 0.014 * strands) * (0.78 + 0.22 * arc)
        albedo = _map('预浸布 · 斜纹', (level * 0.94, level, level * 1.064), True)
        height = 0.57 * arc + 0.041 * strands + 0.018 * noise
    elif kind == 'weave':
        # 0.56 mm plain weave with alternating warp and weft under the coating.
        u, v = 32 * x, 32 * y
        across = ((np.floor(u) + np.floor(v)) % 2) == 0
        arc = np.sin(np.pi * (np.where(across, u, v) % 1))
        height = 0.27 * arc**0.7 + 0.037 * noise + 0.036 * np.cos(2 * np.pi * np.where(across, v, u))
    elif kind == 'leather':
        # Periodic grain with soft ridges between irregular cells.
        height = np.full(x.shape, 5.0)
        jx, jy = rng.random((2, 26, 26))
        a, b = np.floor(x * 26).astype(int), np.floor(y * 26).astype(int)
        for i in range(-1, 2):
            for j in range(-1, 2):
                pair = ((a + i) % 26, (b + j) % 26)
                dx, dy = x * 26 - a - i - jx[pair], y * 26 - b - j - jy[pair]
                height = np.minimum(height, dx * dx + dy * dy)
        height = -1.45 * height + 0.065 * noise
    else:
        height = noise * 0.046
        for d in (2, 4, 8):
            height += 0.022 * (np.roll(noise, d, 0) + np.roll(noise, -d, 1))
    dx = np.roll(height, 1, 1) - np.roll(height, -1, 1)
    dy = np.roll(height, 1, 0) - np.roll(height, -1, 0)
    scale = 0.5 / np.sqrt(dx * dx + dy * dy + 1)
    normal = _map(kind + ' · tangent', (0.5 + dx * scale, 0.5 + dy * scale, 0.5 + scale))
    return albedo, normal


def _project(mesh, span):
    # Physical scale, projected down each face's dominant axis in object space.
    count = len(mesh.loops)
    ix = np.empty(count, dtype=np.int32)
    vertices = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    normals = np.empty(len(mesh.polygons) * 3, dtype=np.float32)
    lengths = np.empty(len(mesh.polygons), dtype=np.int32)
    mesh.loops.foreach_get('vertex_index', ix)
    mesh.vertices.foreach_get('co', vertices)
    mesh.polygons.foreach_get('normal', normals)
    mesh.polygons.foreach_get('loop_total', lengths)
    axis = np.repeat(np.argmax(abs(normals.reshape(-1, 3)), axis=1), lengths)
    coords = vertices.reshape(-1, 3)
    uv = mesh.uv_layers.new(name='材质纹理')
    data = np.stack([coords[ix, (axis + 1) % 3], coords[ix, (axis + 2) % 3]], axis=1) / span
    uv.data.foreach_set('uv', data.astype('float32').ravel())


def apply(vehicle):
    profiles, textures = {}, {}
    for (name, _, _, _, _, _), mat in vehicle.materials.items():
        if '碳纤' in name:
            kind, span, strength = 'carbon', 0.048, 0.51
        elif '织带' in name:
            kind, span, strength = 'weave', 0.018, 0.59
        elif any(t in name for t in ('皮革', '鞍座', '坐垫')):
            kind, span, strength = 'leather', 0.029, 0.53
        elif any(t in name for t in ('注塑', '塑料', '包胶', '护盖')):
            kind, span, strength = 'rubber', 0.033, 0.42
        elif '橡胶' in name or '外胎' in name or '热熔胎' in name or '真空胎' in name:
            kind, span, strength = 'rubber', 0.057, 0.68
        else:
            continue
        if kind not in textures:
            textures[kind] = _maps(kind)
        base, normal = textures[kind]
        tree = mat.node_tree
        bsdf = tree.nodes['Principled BSDF']
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image, tex.location = normal, (-810, -110)
        nm = tree.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = strength
        nm.location = (-448, -96)
        tree.links.new(tex.outputs['Color'], nm.inputs['Color'])
        tree.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        if base:
            color = tree.nodes.new('ShaderNodeTexImage')
            color.image, color.location = base, (-595, 350)
            tree.links.new(color.outputs['Color'], bsdf.inputs['Base Color'])
            bsdf.inputs['Coat Weight'].default_value = 0.165
            bsdf.inputs['Coat Roughness'].default_value = 0.23
        profiles[mat] = span
    for obj in vehicle.collection.objects:
        if obj.type == 'MESH' and not obj.data.uv_layers:
            span = next((profiles[m] for m in obj.data.materials if m in profiles), None)
            if span is not None:
                _project(obj.data, span)
