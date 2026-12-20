# SPDX-License-Identifier: MIT
"""Surface graphics. School artwork belongs to SCAU. Supply the official square PNG."""

from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def decal_material(v, path):
    path = Path(path) if path else Path(__file__).with_name('scau.png')
    if not path.is_file():
        return None
    image = bpy.data.images.load(str(path.resolve()), check_existing=True)
    if image.size[0] != image.size[1]:
        raise ValueError('Use the square SCAU emblem with a transparent background')
    image.name = '华南农业大学 · 标准校徽'
    image.pack()
    image.filepath = '//scau.png'
    mat = v.mat('华农校徽 · 透明转印', 'FFFFFF', 0.015, 0.36)
    tree = mat.node_tree
    bsdf = tree.nodes['Principled BSDF']
    bsdf.inputs['Specular IOR Level'].default_value = 0.235
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.extension = 'CLIP'
    tex.location = (-560, 190)
    tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    tree.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    return mat


class Surface:
    """Project design coordinates in metres onto the actual loft, including its curvature."""

    def __init__(self, obj, origin, right, up):
        self.origin = Vector(origin)
        self.u = Vector(right).normalized()
        self.v = Vector(up).normalized()
        self.n = self.u.cross(self.v).normalized()
        self.bvh = BVHTree.FromPolygons(
            [obj.location + p.co for p in obj.data.vertices], [p.vertices[:] for p in obj.data.polygons]
        )

    def point(self, u, v, lift=0.00065):
        start = self.origin + self.u * u + self.v * v + self.n * 0.42
        p, _, _, _ = self.bvh.ray_cast(start, -self.n, 0.8)
        if p is None:
            raise ValueError(f'Detail off surface {self.origin} / {u} {v}')
        return p + self.n * lift

    def seal(self, v, c, radius):
        if c.emblem is None:
            return
        for name, factor, depth, mat in [
            ('白底', 1.058, 0.00065, c.ivory),
            ('华农校徽', 1, 0.00108, c.emblem),
        ]:
            # The circular backing and print share the panel curvature. Preserve
            # the official artwork, including its internal clear areas and type.
            rings, sides = 10, 96
            coords, faces = [(0.0, 0.0)], []
            for j in range(rings):
                for i in range(sides):
                    angle, r = tau * i / sides, (j + 1) / rings
                    coords.append((r * cos(angle), r * sin(angle)))
                    a, b = j * sides + i + 1, j * sides + (i + 1) % sides + 1
                    faces.append((0, a, b) if j == 0 else (a - sides, a, b, b - sides))
            vertices = [self.point(x * radius * factor, y * radius * factor, depth) for x, y in coords]
            mesh = v.mesh(name, vertices, faces, mat, smooth=True).data
            if mesh.polygons[0].normal.dot(self.n) < 0:
                mesh.flip_normals()
            if mat == c.emblem:
                uv = mesh.uv_layers.new()
                for loop in mesh.loops:
                    x, y = coords[loop.vertex_index]
                    uv.data[loop.index].uv = (0.5 + 0.5 * x, 0.5 + 0.5 * y)

    def type(self, v, text, offset, width, height, mat, *, skew=0.16, weight=0, spacing=1):
        """Convert Blender's internal typeface to mounted graphics without system fonts."""
        curve = bpy.data.curves.new('排版', 'FONT')
        curve.body, curve.space_character = text, spacing
        curve.offset = weight
        curve.resolution_u = 7
        curve.fill_mode = 'FRONT'
        obj = bpy.data.objects.new('临时排版', curve)
        bpy.context.scene.collection.objects.link(obj)
        try:
            graph = bpy.context.evaluated_depsgraph_get()
            mesh = obj.evaluated_get(graph).to_mesh()
            coords = [(p.co.x, p.co.y) for p in mesh.vertices]
            faces = [tuple(p.vertices) for p in mesh.polygons]
        finally:
            bpy.data.objects.remove(obj, do_unlink=True)
            bpy.data.curves.remove(curve)
        x0, x1 = min(x for x, _ in coords), max(x for x, _ in coords)
        y0, y1 = min(y for _, y in coords), max(y for _, y in coords)
        vertices = []
        for x, y in coords:
            u = width * ((x - x0) / (x1 - x0) - 0.5)
            t = height * ((y - y0) / (y1 - y0) - 0.5)
            vertices.append(self.point(offset[0] + u + skew * t, offset[1] + t, 0.0011))
        mesh = v.mesh('转印 · ' + text, vertices, faces, mat).data
        # Disconnected islands of single-sided ink must all face outwards.
        for face in mesh.polygons:
            if face.normal.dot(self.n) < 0:
                face.flip()
        mesh.update()
