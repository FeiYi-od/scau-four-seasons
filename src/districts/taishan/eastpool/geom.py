# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-009/TS-010 局部米制 BMesh 可编辑建筑几何构建器。"""
from __future__ import annotations
import math
import bpy
import bmesh
from mathutils import Matrix, Vector
import config


def local_matrix() -> Matrix:
    """局部 (u, v, z) -> 五山世界 (x, y, z) 刚体变换矩阵。"""
    ux, uy = config.U_AXIS
    vx, vy = config.V_AXIS
    return Matrix((
        (ux, vx, 0.0, config.ORIGIN_X),
        (uy, vy, 0.0, config.ORIGIN_Y),
        (0.0, 0.0, 1.0, config.Z_BASE),
        (0.0, 0.0, 0.0, 1.0),
    ))


class Builder:
    """按集合和物体名归组创建闭合、外法线一致、零退化面的可编辑 Blender Mesh 对象。"""

    def __init__(self, root_collection: bpy.types.Collection, palette: dict[str, bpy.types.Material]):
        self.root = root_collection
        self.palette = palette
        self.world_mat = local_matrix()
        self.subcols: dict[str, bpy.types.Collection] = {}
        self._buckets: dict[tuple[str, str], dict[str, bmesh.types.BMesh]] = {}

    def _bm(self, group: str, name: str, mat_key: str) -> bmesh.types.BMesh:
        key = (group, name)
        if key not in self._buckets:
            self._buckets[key] = {}
        sub = self._buckets[key]
        if mat_key not in sub:
            sub[mat_key] = bmesh.new()
        return sub[mat_key]

    def box(
        self,
        group: str,
        name: str,
        u0: float,
        u1: float,
        v0: float,
        v1: float,
        z0: float,
        z1: float,
        mat_key: str,
    ):
        """轴对齐闭合长方体（局部米制）。"""
        if u1 <= u0 + 1e-6 or v1 <= v0 + 1e-6 or z1 <= z0 + 1e-6:
            return
        bm = self._bm(group, name, mat_key)
        cx, cy, cz = 0.5 * (u0 + u1), 0.5 * (v0 + v1), 0.5 * (z0 + z1)
        sx, sy, sz = (u1 - u0), (v1 - v0), (z1 - z0)
        mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=mat)

    def quad_face(
        self,
        group: str,
        name: str,
        pts: list[tuple[float, float, float]],
        mat_key: str,
    ):
        """单面多边形（仅用于水体顶面、围网透明片等无厚单面层）。"""
        if len(pts) < 3:
            return
        bm = self._bm(group, name, mat_key)
        vs = [bm.verts.new(p) for p in pts]
        try:
            bm.faces.new(vs)
        except ValueError:
            pass

    def prism_uv(
        self,
        group: str,
        name: str,
        poly_uv: list[tuple[float, float]],
        z0: float,
        z1: float,
        mat_key: str,
    ):
        """UV 平面多边形沿 Z 挤出闭合柱体。"""
        if len(poly_uv) < 3 or z1 <= z0 + 1e-6:
            return
        area2 = sum(
            poly_uv[i][0] * poly_uv[(i + 1) % len(poly_uv)][1]
            - poly_uv[(i + 1) % len(poly_uv)][0] * poly_uv[i][1]
            for i in range(len(poly_uv))
        )
        pts = list(poly_uv) if area2 > 0 else list(reversed(poly_uv))
        bm = self._bm(group, name, mat_key)
        bot = [bm.verts.new((u, v, z0)) for u, v in pts]
        top = [bm.verts.new((u, v, z1)) for u, v in pts]
        n = len(pts)
        bm.faces.new(list(reversed(bot)))
        bm.faces.new(top)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((bot[i], bot[j], top[j], top[i]))

    def prism_uz(
        self,
        group: str,
        name: str,
        poly_uz: list[tuple[float, float]],
        v0: float,
        v1: float,
        mat_key: str,
    ):
        """UZ 断面多边形沿 V 轴挤出闭合体（用于斜向看台侧墙、斜板与出发台斜面）。"""
        if len(poly_uz) < 3 or v1 <= v0 + 1e-6:
            return
        area2 = sum(
            poly_uz[i][0] * poly_uz[(i + 1) % len(poly_uz)][1]
            - poly_uz[(i + 1) % len(poly_uz)][0] * poly_uz[i][1]
            for i in range(len(poly_uz))
        )
        pts = list(poly_uz) if area2 > 0 else list(reversed(poly_uz))
        bm = self._bm(group, name, mat_key)
        f0 = [bm.verts.new((u, v0, z)) for u, z in pts]
        f1 = [bm.verts.new((u, v1, z)) for u, z in pts]
        n = len(pts)
        bm.faces.new(f0)
        bm.faces.new(list(reversed(f1)))
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((f0[j], f0[i], f1[i], f1[j]))

    def prism_vz(
        self,
        group: str,
        name: str,
        poly_vz: list[tuple[float, float]],
        u0: float,
        u1: float,
        mat_key: str,
    ):
        """VZ 断面多边形沿 U 轴挤出闭合体（用于南北向斜坡出发台与斜挡墙）。"""
        if len(poly_vz) < 3 or u1 <= u0 + 1e-6:
            return
        area2 = sum(
            poly_vz[i][0] * poly_vz[(i + 1) % len(poly_vz)][1]
            - poly_vz[(i + 1) % len(poly_vz)][0] * poly_vz[i][1]
            for i in range(len(poly_vz))
        )
        pts = list(poly_vz) if area2 > 0 else list(reversed(poly_vz))
        bm = self._bm(group, name, mat_key)
        f0 = [bm.verts.new((u0, v, z)) for v, z in pts]
        f1 = [bm.verts.new((u1, v, z)) for v, z in pts]
        n = len(pts)
        bm.faces.new(list(reversed(f0)))
        bm.faces.new(f1)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((f0[i], f0[j], f1[j], f1[i]))

    def beam(
        self,
        group: str,
        name: str,
        a: tuple[float, float, float],
        b: tuple[float, float, float],
        w: float,
        d: float,
        mat_key: str,
    ):
        """任意 3D 方向矩形截面杆件。"""
        va, vb = Vector(a), Vector(b)
        diff = vb - va
        length = diff.length
        if length < 1e-5:
            return
        bm = self._bm(group, name, mat_key)
        axis_z = diff.normalized()
        ref = Vector((0, 0, 1)) if abs(axis_z.z) < 0.95 else Vector((1, 0, 0))
        axis_x = axis_z.cross(ref).normalized()
        axis_y = axis_z.cross(axis_x).normalized()
        mid = 0.5 * (va + vb)
        rot = Matrix((
            (axis_x.x * w, axis_y.x * d, axis_z.x * length, mid.x),
            (axis_x.y * w, axis_y.y * d, axis_z.y * length, mid.y),
            (axis_x.z * w, axis_y.z * d, axis_z.z * length, mid.z),
            (0.0, 0.0, 0.0, 1.0),
        ))
        bmesh.ops.create_cube(bm, size=1.0, matrix=rot)

    def cylinder(
        self,
        group: str,
        name: str,
        a: tuple[float, float, float],
        b: tuple[float, float, float],
        radius: float,
        mat_key: str,
        segments: int = 12,
        r2: float | None = None,
    ):
        """任意 3D 方向闭合圆柱或圆台（灯杆、扶手、泳道浮标、排水盖、灯罩）。"""
        va, vb = Vector(a), Vector(b)
        diff = vb - va
        length = diff.length
        if length < 1e-5 or radius <= 1e-5:
            return
        bm = self._bm(group, name, mat_key)
        axis_z = diff.normalized()
        ref = Vector((0, 0, 1)) if abs(axis_z.z) < 0.95 else Vector((1, 0, 0))
        axis_x = axis_z.cross(ref).normalized()
        axis_y = axis_z.cross(axis_x).normalized()
        mid = 0.5 * (va + vb)
        mat = Matrix((
            (axis_x.x, axis_y.x, axis_z.x, mid.x),
            (axis_x.y, axis_y.y, axis_z.y, mid.y),
            (axis_x.z, axis_y.z, axis_z.z, mid.z),
            (0.0, 0.0, 0.0, 1.0),
        ))
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=segments,
            radius1=radius,
            radius2=radius if r2 is None else r2,
            depth=length,
            matrix=mat,
        )

    def torus_ring(
        self,
        group: str,
        name: str,
        center: tuple[float, float, float],
        major_r: float,
        minor_r: float,
        mat_key: str,
        major_segs: int = 20,
        minor_segs: int = 8,
    ):
        """水平救生圈环体。"""
        cx, cy, cz = center
        for i in range(major_segs):
            a0 = i * math.tau / major_segs
            a1 = (i + 1) * math.tau / major_segs
            p0 = (cx + major_r * math.cos(a0), cy + major_r * math.sin(a0), cz)
            p1 = (cx + major_r * math.cos(a1), cy + major_r * math.sin(a1), cz)
            self.cylinder(group, name, p0, p1, minor_r, mat_key, segments=minor_segs)

    def extruded_digit(
        self,
        group: str,
        name: str,
        glyph_data: dict,
        origin_uvz: tuple[float, float, float],
        height: float,
        depth: float,
        mat_key: str,
        facing: str = "SOUTH",
    ):
        """从 digits.json 构建出发台 3D 立体道号（朝 -V 南向紫荆路，或朝 +V 北向泳池）。"""
        verts_2d = glyph_data["v"]
        faces_2d = glyph_data["f"]
        edges_2d = glyph_data["e"]
        ou, ov, oz = origin_uvz

        def pt(x2: float, y2: float, d_off: float) -> tuple[float, float, float]:
            sx = x2 * height
            sy = y2 * height
            if facing == "SOUTH":
                return (ou + sx, ov - d_off, oz + sy)
            return (ou - sx, ov + d_off, oz + sy)

        bm = self._bm(group, name, mat_key)
        f_verts = [bm.verts.new(pt(x, y, depth)) for x, y in verts_2d]
        b_verts = [bm.verts.new(pt(x, y, 0.0)) for x, y in verts_2d]
        for tri in faces_2d:
            a, b, c = f_verts[tri[0]].co, f_verts[tri[1]].co, f_verts[tri[2]].co
            if (b - a).cross(c - a).length < 1e-8:
                continue
            try:
                bm.faces.new((f_verts[tri[0]], f_verts[tri[1]], f_verts[tri[2]]))
            except ValueError:
                pass
            try:
                bm.faces.new((b_verts[tri[2]], b_verts[tri[1]], b_verts[tri[0]]))
            except ValueError:
                pass
        for i0, i1 in edges_2d:
            if (f_verts[i1].co - f_verts[i0].co).length < 1e-5:
                continue
            try:
                bm.faces.new((b_verts[i0], b_verts[i1], f_verts[i1], f_verts[i0]))
            except ValueError:
                pass

    def finalize(self) -> list[bpy.types.Object]:
        """将所有归组 BMesh 合并材质槽、校准外法线并写入可编辑 Blender 对象。"""
        created: list[bpy.types.Object] = []
        for (group, name), mat_map in self._buckets.items():
            if group not in self.subcols:
                sc = bpy.data.collections.new(group)
                self.root.children.link(sc)
                self.subcols[group] = sc
            target_col = self.subcols[group]

            combined = bmesh.new()
            mat_keys = list(mat_map.keys())
            for m_idx, mk in enumerate(mat_keys):
                sub_bm = mat_map[mk]
                bad_f = [f for f in sub_bm.faces if f.calc_area() < 1e-8]
                if bad_f:
                    bmesh.ops.delete(sub_bm, geom=bad_f, context="FACES")
                loose_v = [v for v in sub_bm.verts if not v.link_faces]
                if loose_v:
                    bmesh.ops.delete(sub_bm, geom=loose_v, context="VERTS")
                # 单面水面/围网不做外法线翻转，实体全部统一外法线
                if mk not in ("pool_water", "fence_mesh", "shade_green"):
                    bmesh.ops.recalc_face_normals(sub_bm, faces=sub_bm.faces)
                v_map = {}
                for v in sub_bm.verts:
                    v_map[v] = combined.verts.new(v.co)
                for f in sub_bm.faces:
                    try:
                        nf = combined.faces.new([v_map[v] for v in f.verts])
                        nf.material_index = m_idx
                    except ValueError:
                        pass
                sub_bm.free()

            if len(combined.faces) == 0:
                combined.free()
                continue

            me = bpy.data.meshes.new(name)
            combined.to_mesh(me)
            combined.free()
            for mk in mat_keys:
                me.materials.append(self.palette[mk])
            me.update()

            ob = bpy.data.objects.new(name, me)
            ob.matrix_world = self.world_mat
            target_col.objects.link(ob)
            created.append(ob)
        self._buckets.clear()
        return created
