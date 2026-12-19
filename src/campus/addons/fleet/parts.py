# SPDX-License-Identifier: MIT
"""Geometry in vehicle coordinates (metres). Use local origins at the pivots."""

from math import cos, pi, sin, tau

import bmesh
import bpy
from mathutils import Vector

from . import surfaces


def linear(hexcolor):
    def channel(value):
        x = value / 255
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4

    return tuple(map(channel, bytes.fromhex(hexcolor.lstrip('#'))))


class Vehicle:
    def __init__(self, name):
        self.collection = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(self.collection)
        self.materials = {}
        self.origins = {None: Vector()}
        self.root = self.group(name + ' · 整车移动', (0, 0, 0), kind='vehicle')
        self.root['坐标'] = '车头 +X，单位米。Blender 左 +Y、上 +Z。glTF 左 −Z、上 +Y。'

    def mat(self, name, hexcolor, metallic=0, roughness=0.38, alpha=1, emission=0):
        key = (name, hexcolor, metallic, roughness, alpha, emission)
        if key not in self.materials:
            mat = bpy.data.materials.new(name)
            mat.diffuse_color = (*linear(hexcolor), alpha)
            mat.use_nodes = True
            inputs = mat.node_tree.nodes.get('Principled BSDF').inputs
            inputs['Base Color'].default_value = mat.diffuse_color
            inputs['Roughness'].default_value = roughness
            inputs['Metallic'].default_value = metallic
            inputs['Alpha'].default_value = alpha
            if any(word in name for word in ('漆', '管架', '涂装', '车色')):
                inputs['Coat Weight'].default_value = 0.32 if roughness < 0.31 else 0.14
                inputs['Coat Roughness'].default_value = max(0.11, roughness - 0.105)
            if any(word in name for word in ('皮革', '鞍座', '坐垫', '织带')):
                inputs['Sheen Weight'].default_value = 0.12
                inputs['Sheen Roughness'].default_value = 0.56
            if emission:
                inputs['Emission Color'].default_value = mat.diffuse_color
                inputs['Emission Strength'].default_value = emission
            self.materials[key] = mat
        return self.materials[key]

    def surfaces(self):
        surfaces.apply(self)

    def microfinish(self):
        """Add object-space grain in Cycles after exporting the portable glTF materials."""
        for (name, _, metal, roughness, alpha, glow), mat in self.materials.items():
            if glow or alpha < 1 or mat.node_tree.nodes['Principled BSDF'].inputs['Normal'].is_linked:
                continue
            if any(key in name for key in ('鞍座', '皮革', '织带', '坐垫')):
                scale, depth = 740, 0.00028
            elif '胎' in name or '橡胶' in name:
                scale, depth = 1150, 0.00020
            elif '漆' in name or '碳纤' in name:
                scale, depth = 440, 0.000018
            elif roughness >= 0.41 and metal < 0.4:
                scale, depth = 925, 0.000095
            else:
                continue
            nodes, links = mat.node_tree.nodes, mat.node_tree.links
            uv = nodes.new('ShaderNodeTexCoord')
            noise = nodes.new('ShaderNodeTexNoise')
            bump = nodes.new('ShaderNodeBump')
            uv.location, noise.location, bump.location = (-950, -110), (-705, -110), (-400, -110)
            noise.inputs['Scale'].default_value = scale
            noise.inputs['Detail'].default_value = 2
            bump.inputs['Strength'].default_value = 0.47
            bump.inputs['Distance'].default_value = depth
            links.new(uv.outputs['Object'], noise.inputs['Vector'])
            links.new(noise.outputs['Fac'], bump.inputs['Height'])
            links.new(bump.outputs['Normal'], nodes['Principled BSDF'].inputs['Normal'])

    def _object(self, name, data, center, parent):
        obj = bpy.data.objects.new(name, data)
        self.collection.objects.link(obj)
        obj.parent = parent
        obj.location = Vector(center) - self.origins[parent]
        return obj

    def group(self, name, center, parent=None, kind='part'):
        obj = self._object(name, None, center, parent or getattr(self, 'root', None))
        self.origins[obj] = Vector(center)
        obj.empty_display_type = 'PLAIN_AXES'
        obj.empty_display_size = 0.27 if kind == 'vehicle' else 0.10
        obj['kind'] = kind
        if kind in ('steer', 'wheel'):
            obj['旋转轴'] = '转向 · Blender Z / glTF Y' if kind == 'steer' else '滚动 · Blender Y / glTF −Z'
        return obj

    def mesh(self, name, verts, faces, mat, parent=None, bevel=0, smooth=False, *, center=None, segments=3):
        verts = [Vector(p) for p in verts]
        if center is None:
            center = sum(verts, Vector()) / len(verts)
        data = bpy.data.meshes.new(name)
        data.from_pydata([p - Vector(center) for p in verts], [], list(faces))
        # The same profiles are often mirrored for the two sides.
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(data)
        bm.free()
        data.update()
        if smooth:
            data.polygons.foreach_set('use_smooth', [True] * len(data.polygons))
        if isinstance(mat, str):
            mat = self.mat('涂装 · ' + mat, mat)
        data.materials.append(mat)
        obj = self._object(name, data, center, parent or self.root)
        if bevel:
            mod = obj.modifiers.new('圆角', 'BEVEL')
            mod.width = bevel
            mod.segments = segments
            mod.harden_normals = True
            mod.limit_method = 'ANGLE'
            mod.angle_limit = 0.49
            obj.modifiers.new('面法线', 'WEIGHTED_NORMAL')
        return obj

    def box(self, name, center, size, mat, bevel=0, rot=(0, 0, 0), parent=None, segments=3):
        verts = [
            (center[0] + i * size[0] / 2, center[1] + j * size[1] / 2, center[2] + k * size[2] / 2)
            for k in (-1, 1)
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        ]
        faces = [(3, 2, 1, 0), (4, 5, 6, 7)]
        faces += [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)]
        obj = self.mesh(name, verts, faces, mat, parent, bevel, center=center, segments=segments)
        obj.rotation_euler = rot
        return obj

    def rod(self, name, a, b, radius, mat, n=16, parent=None, bevel=0):
        return self.tube(name, [a, b], radius, mat, parent, n, bevel=bevel)

    def wheel_profile(self, name, center, profile, mat, parent, arch=False):
        """Closed tyre section or mudguard, swept about the local Y axle."""
        x, y, z = center
        n, m = (24 if arch else 48), len(profile)
        verts, faces = [], []
        for i in range(n + int(arch)):
            angle = (i / n * (pi + 0.24) - 0.12) if arch else i * tau / n
            for offset, r in profile:
                verts.append((x + r * cos(angle), y + offset, z + r * sin(angle)))
        for i in range(n):
            a, b = i * m, ((i + 1) * m) % len(verts)
            for j in range(m):
                k = (j + 1) % m
                faces.append((a + j, b + j, b + k, a + k))
        if arch:
            faces.extend([tuple(range(m)), tuple(reversed(range(n * m, n * m + m)))])
        return self.mesh(name, verts, faces, mat, parent=parent, smooth=not arch)

    def torus(self, name, center, major, minor, mat, axis='Y', parent=None, n=40, m=12):
        direction = Vector(
            {'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}[axis] if isinstance(axis, str) else axis
        )
        rot = Vector((0, 0, 1)).rotation_difference(direction.normalized())
        verts, faces = [], []
        for i in range(n):
            u = i * tau / n
            for j in range(m):
                a = j * tau / m
                r = major + minor * cos(a)
                verts.append(Vector(center) + rot @ Vector((r * cos(u), r * sin(u), minor * sin(a))))
                k, h = i * m, (i + 1) % n * m
                q = (j + 1) % m
                faces.append((k + j, h + j, h + q, k + q))
        return self.mesh(name, verts, faces, mat, parent, smooth=True, center=center)

    def tube(self, name, points, radius, mat, parent=None, n=8, cyclic=False, *, bevel=0):
        pts = [Vector(p) for p in points]
        if pts[0] == pts[-1]:
            pts.pop()
            cyclic = True
        verts, faces = [], []
        count = len(pts)
        prev = None
        for i, pt in enumerate(pts):
            a = pts[i - 1] if i or cyclic else pt
            b = pts[(i + 1) % count] if i + 1 < count or cyclic else pt
            tangent = ((pt - a).normalized() + (b - pt).normalized()).normalized()
            if not tangent.length:
                raise ValueError('Degenerate tube: ' + name)
            if prev is None:
                side = tangent.orthogonal().normalized()
            else:
                side = prev.rotation_difference(tangent) @ side
            up = tangent.cross(side)
            prev = tangent
            for j in range(n):
                angle = j * tau / n
                verts.append(pt + radius * (cos(angle) * side + sin(angle) * up))
                if cyclic or i < count - 1:
                    k, h, q = i * n, (i + 1) % count * n, (j + 1) % n
                    faces.append((k + j, k + q, h + q, h + j))
        if not cyclic:
            faces.extend((tuple(reversed(range(n))), tuple(range((count - 1) * n, count * n))))
        obj = self.mesh(name, verts, faces, mat, parent, bevel, smooth=True)
        if not cyclic:
            for poly in obj.data.polygons[-2:]:
                poly.use_smooth = False
        return obj
