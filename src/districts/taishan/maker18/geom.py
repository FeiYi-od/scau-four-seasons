# SPDX-License-Identifier: GPL-3.0-only
"""TS-012 局部米制 BMesh 可编辑建筑几何工具。
所有构件按局部建筑坐标 (u, v, z) 构建并统一刚体变换到五山世界坐标，
保证每块几何体闭合、外法线一致、零重复面，且在 Blender 大纲中按用途清晰分组可编辑。
"""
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
    """按物体名和材质归组创建独立可编辑 Blender Mesh 对象。"""

    def __init__(self, root_collection: bpy.types.Collection, palette: dict[str, bpy.types.Material]):
        self.root = root_collection
        self.palette = palette
        self.world_mat = local_matrix()
        self.subcols: dict[str, bpy.types.Collection] = {}
        # (subcol, obj_name) -> {mat_key: bmesh}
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
        """轴对齐长方体（建筑局部坐标）。"""
        if u1 <= u0 + 1e-6 or v1 <= v0 + 1e-6 or z1 <= z0 + 1e-6:
            return
        bm = self._bm(group, name, mat_key)
        cx, cy, cz = 0.5 * (u0 + u1), 0.5 * (v0 + v1), 0.5 * (z0 + z1)
        sx, sy, sz = (u1 - u0), (v1 - v0), (z1 - z0)
        mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=mat)

    def prism(
        self,
        group: str,
        name: str,
        poly_uv: list[tuple[float, float]],
        z0: float,
        z1: float,
        mat_key: str,
    ):
        """任意逆时针凸/简单多边形在 [z0, z1] 挤出的闭合柱体。"""
        if len(poly_uv) < 3 or z1 <= z0 + 1e-6:
            return
        # Ensure CCW orientation in UV plane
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

    def quad_wall(
        self,
        group: str,
        name: str,
        p0: tuple[float, float],
        p1: tuple[float, float],
        thick: float,
        z0: float,
        z1: float,
        mat_key: str,
        inward_side: float = 1.0,
    ):
        """沿任意线段 p0 -> p1 构造带实厚（向内偏移 thick）的墙体段。"""
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        length = math.hypot(dx, dy)
        if length < 1e-5 or z1 <= z0 + 1e-5:
            return
        # Left normal (-dy, dx)/L
        nx, ny = (-dy / length) * inward_side, (dx / length) * inward_side
        poly = [
            p0,
            p1,
            (p1[0] + nx * thick, p1[1] + ny * thick),
            (p0[0] + nx * thick, p0[1] + ny * thick),
        ]
        self.prism(group, name, poly, z0, z1, mat_key)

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
        """任意 3D 方向矩形截面杆件/斜撑。"""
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
        segments: int = 16,
    ):
        """任意 3D 方向闭合圆柱（管道、栏杆、灯杆、天线、校徽盘等）。"""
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
            radius2=radius,
            depth=length,
            matrix=mat,
        )

    def icosphere(
        self,
        group: str,
        name: str,
        center: tuple[float, float, float],
        radii: tuple[float, float, float],
        mat_key: str,
        subdivisions: int = 2,
        deform_fn=None,
    ):
        """可变形椭球/岩石/灌木球闭合实体。"""
        bm = self._bm(group, name, mat_key)
        ret = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
        cx, cy, cz = center
        rx, ry, rz = radii
        for v in ret["verts"]:
            p = Vector((v.co.x * rx, v.co.y * ry, v.co.z * rz))
            if deform_fn is not None:
                p = deform_fn(p)
            v.co = Vector((cx + p.x, cy + p.y, cz + p.z))

    def extruded_glyph(
        self,
        group: str,
        name: str,
        glyph_data: dict,
        origin_uvz: tuple[float, float, float],
        height: float,
        depth: float,
        front_mat: str,
        side_mat: str,
        facing: str = "WEST",
        width_scale: float = 1.0,
    ):
        """从 glyphs.json 三角化轮廓构建双面闭合且正/侧面分材质的 3D 立体字。
        facing='WEST': 字正面朝 -U（西正立面），字横向沿 -V（从左到右为北向南！）。
        """
        verts_2d = glyph_data["v"]
        faces_2d = glyph_data["f"]
        edges_2d = glyph_data["e"]
        ou, ov, oz = origin_uvz

        def pt(x2: float, y2: float, d_off: float) -> tuple[float, float, float]:
            sx = x2 * height * width_scale
            sy = y2 * height
            if facing == "WEST":
                # 面对西立面看：左是 +V(北)，右是 -V(南)，前出是 -U(西)
                return (ou - d_off, ov - sx, oz + sy)
            if facing == "SOUTH":
                # 面对南立面看：左是 -U(西)，右是 +U(东)，前出是 -V(南)
                return (ou + sx, ov - d_off, oz + sy)
            return (ou + sx, ov + d_off, oz + sy)

        # Front & back faces on front_mat, extruded rim on side_mat
        bm_f = self._bm(group, name, front_mat)
        f_verts = [bm_f.verts.new(pt(x, y, depth)) for x, y in verts_2d]
        b_verts = [bm_f.verts.new(pt(x, y, 0.0)) for x, y in verts_2d]
        for tri in faces_2d:
            a, b, c = f_verts[tri[0]].co, f_verts[tri[1]].co, f_verts[tri[2]].co
            if (b - a).cross(c - a).length < 1e-7:
                continue
            try:
                bm_f.faces.new((f_verts[tri[0]], f_verts[tri[1]], f_verts[tri[2]]))
            except ValueError:
                pass
            try:
                bm_f.faces.new((b_verts[tri[2]], b_verts[tri[1]], b_verts[tri[0]]))
            except ValueError:
                pass

        bm_s = self._bm(group, name, side_mat)
        sf_verts = [bm_s.verts.new(pt(x, y, depth)) for x, y in verts_2d]
        sb_verts = [bm_s.verts.new(pt(x, y, 0.0)) for x, y in verts_2d]
        for i0, i1 in edges_2d:
            if (sf_verts[i1].co - sf_verts[i0].co).length < 1e-5:
                continue
            try:
                bm_s.faces.new((sb_verts[i0], sb_verts[i1], sf_verts[i1], sf_verts[i0]))
            except ValueError:
                pass

    def finalize(self) -> list[bpy.types.Object]:
        """将所有归组 BMesh 合并材质槽、校准外法线并按世界刚体矩阵写入可编辑 Blender 对象。"""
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
                # 清理可能残留的孤立顶点或极小退化面
                bad_f = [f for f in sub_bm.faces if f.calc_area() < 1e-8]
                if bad_f:
                    bmesh.ops.delete(sub_bm, geom=bad_f, context="FACES")
                loose_v = [v for v in sub_bm.verts if not v.link_faces]
                if loose_v:
                    bmesh.ops.delete(sub_bm, geom=loose_v, context="VERTS")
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
            # 保持对象自身局部坐标干净可编辑，通过 matrix_world 刚体装配到五山世界坐标
            ob.matrix_world = self.world_mat
            target_col.objects.link(ob)
            created.append(ob)
        self._buckets.clear()
        return created
