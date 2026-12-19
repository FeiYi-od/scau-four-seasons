# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-008（东区运动场西看台 / 主席台）局部米制 BMesh 可编辑建筑几何构建器。"""
from __future__ import annotations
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
        self._smooth_keys: set[tuple[str, str]] = set()

    def _bm(self, group: str, name: str, mat_key: str) -> bmesh.types.BMesh:
        key = (group, name)
        if key not in self._buckets:
            self._buckets[key] = {}
        sub = self._buckets[key]
        if mat_key not in sub:
            sub[mat_key] = bmesh.new()
        return sub[mat_key]

    def mark_smooth(self, group: str, name: str):
        self._smooth_keys.add((group, name))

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

    def prism_vz(
        self,
        group: str,
        name: str,
        poly_vz: list[tuple[float, float]],
        u0: float,
        u1: float,
        mat_key: str,
    ):
        """VZ 断面多边形沿 U 轴挤出闭合体（用于南北拱座梯形块、斜坡侧墙）。"""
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

    def prism_uz(
        self,
        group: str,
        name: str,
        poly_uz: list[tuple[float, float]],
        v0: float,
        v1: float,
        mat_key: str,
    ):
        """UZ 断面多边形沿 V 轴挤出闭合体（用于斜向阶梯翼墙、斜梁）。"""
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

    def hex_solid(
        self,
        group: str,
        name: str,
        bot4: list[tuple[float, float, float]],
        top4: list[tuple[float, float, float]],
        mat_key: str,
    ):
        """任意 8 顶点六面体（用于弧形背墙逐段闭合壳体与压顶）。"""
        bm = self._bm(group, name, mat_key)
        b = [bm.verts.new(p) for p in bot4]
        t = [bm.verts.new(p) for p in top4]
        for face in (
            (b[3], b[2], b[1], b[0]),
            (t[0], t[1], t[2], t[3]),
            (b[0], b[1], t[1], t[0]),
            (b[1], b[2], t[2], t[1]),
            (b[2], b[3], t[3], t[2]),
            (b[3], b[0], t[0], t[3]),
        ):
            try:
                bm.faces.new(face)
            except ValueError:
                pass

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
        segments: int = 10,
        r2: float | None = None,
    ):
        """任意 3D 方向闭合圆管/圆台（空间管桁架弦杆、腹杆、V 型支座、不锈钢扶手）。"""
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

    def tube_polyline(
        self,
        group: str,
        name: str,
        pts: list[tuple[float, float, float]],
        radii: list[float] | float,
        mat_key: str,
        segments: int = 10,
    ):
        """沿 3D 折线生成连续无缝闭合圆管（主拱弦管、放射肋弦管、弧形檩条）。"""
        n = len(pts)
        if n < 2:
            return
        if isinstance(radii, (int, float)):
            r_list = [float(radii)] * n
        else:
            r_list = list(radii)
        bm = self._bm(group, name, mat_key)
        vecs = [Vector(p) for p in pts]
        rings: list[list[bmesh.types.BMVert]] = []
        prev_x = None
        for i in range(n):
            if i == 0:
                t = (vecs[1] - vecs[0]).normalized()
            elif i == n - 1:
                t = (vecs[-1] - vecs[-2]).normalized()
            else:
                t = ((vecs[i] - vecs[i - 1]).normalized() + (vecs[i + 1] - vecs[i]).normalized())
                t = t.normalized() if t.length > 1e-6 else (vecs[i + 1] - vecs[i]).normalized()
            if prev_x is None:
                ref = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((1, 0, 0))
                ax = t.cross(ref).normalized()
            else:
                # 平行传输防扭转
                ax = prev_x - t * prev_x.dot(t)
                ax = ax.normalized() if ax.length > 1e-6 else t.cross(Vector((0, 0, 1))).normalized()
            ay = t.cross(ax).normalized()
            prev_x = ax
            r = r_list[i]
            ring = []
            for k in range(segments):
                ang = k * 6.283185307179586 / segments
                off = ax * (r * __import__("math").cos(ang)) + ay * (r * __import__("math").sin(ang))
                ring.append(bm.verts.new(vecs[i] + off))
            rings.append(ring)

        for i in range(n - 1):
            r0, r1 = rings[i], rings[i + 1]
            for k in range(segments):
                kn = (k + 1) % segments
                try:
                    bm.faces.new((r0[k], r0[kn], r1[kn], r1[k]))
                except ValueError:
                    pass
        try:
            bm.faces.new(list(reversed(rings[0])))
        except ValueError:
            pass
        try:
            bm.faces.new(rings[-1])
        except ValueError:
            pass

    def thick_grid(
        self,
        group: str,
        name: str,
        grid: list[list[tuple[float, float, float]]],
        thickness: float,
        mat_key: str,
    ):
        """将双曲网格点阵 grid[nu][nv] 构造成平滑闭合薄壳（用于白色张拉 PTFE 膜结构屋面）。"""
        nu = len(grid)
        nv = len(grid[0]) if nu else 0
        if nu < 2 or nv < 2:
            return
        bm = self._bm(group, name, mat_key)
        # 计算每个格点的法向
        pts = [[Vector(grid[i][j]) for j in range(nv)] for i in range(nu)]
        top_v = []
        bot_v = []
        half_t = 0.5 * thickness
        for i in range(nu):
            tr, br = [], []
            for j in range(nv):
                du = pts[min(nu - 1, i + 1)][j] - pts[max(0, i - 1)][j]
                dv = pts[i][min(nv - 1, j + 1)] - pts[i][max(0, j - 1)]
                nrm = du.cross(dv)
                nrm = nrm.normalized() if nrm.length > 1e-8 else Vector((0, 0, 1))
                if nrm.z < 0:
                    nrm = -nrm
                tr.append(bm.verts.new(pts[i][j] + nrm * half_t))
                br.append(bm.verts.new(pts[i][j] - nrm * half_t))
            top_v.append(tr)
            bot_v.append(br)

        for i in range(nu - 1):
            for j in range(nv - 1):
                try:
                    bm.faces.new((top_v[i][j], top_v[i + 1][j], top_v[i + 1][j + 1], top_v[i][j + 1]))
                except ValueError:
                    pass
                try:
                    bm.faces.new((bot_v[i][j], bot_v[i][j + 1], bot_v[i + 1][j + 1], bot_v[i + 1][j]))
                except ValueError:
                    pass
        # 封闭四条边界收边
        for j in range(nv - 1):
            for edge_quad in (
                (bot_v[0][j], top_v[0][j], top_v[0][j + 1], bot_v[0][j + 1]),
                (top_v[nu - 1][j], bot_v[nu - 1][j], bot_v[nu - 1][j + 1], top_v[nu - 1][j + 1]),
            ):
                try:
                    bm.faces.new(edge_quad)
                except ValueError:
                    pass
        for i in range(nu - 1):
            for edge_quad in (
                (top_v[i][0], bot_v[i][0], bot_v[i + 1][0], top_v[i + 1][0]),
                (bot_v[i][nv - 1], top_v[i][nv - 1], top_v[i + 1][nv - 1], bot_v[i + 1][nv - 1]),
            ):
                try:
                    bm.faces.new(edge_quad)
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
            if (group, name) in self._smooth_keys:
                for p in me.polygons:
                    p.use_smooth = True
            me.update()

            ob = bpy.data.objects.new(name, me)
            ob.matrix_world = self.world_mat
            target_col.objects.link(ob)
            created.append(ob)
        self._buckets.clear()
        return created
