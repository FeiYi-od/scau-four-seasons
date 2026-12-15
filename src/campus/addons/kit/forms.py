# SPDX-License-Identifier: GPL-3.0-only
"""米制几何。X 向右，Y 向纵深，Z 向上，旋转角用弧度。

G(collection, name, T) 批量构建局部网格，commit() 后清空批次。
matrix、inst 和 linkcopy 用于变换与实例化，area、pose、cam 用于布光与取景。
本模块不负责清场、字体加载、文件读写或自动修改其他物体。
"""

from math import sin, cos, pi, tau
import bpy as b
from mathutils import Vector as V, Matrix as M

D = b.data
X = V((1, 0, 0))
Y = V((0, 1, 0))
Z = V((0, 0, 1))


def matrix(p, a=0):
    return M.Translation(p) @ (
        M.Rotation(a, 4, "Z")
        if isinstance(a, (float, int))
        else a.to_4x4()
        if hasattr(a, "to_4x4")
        else a.to_matrix().to_4x4()
    )


def orient(x, u):
    x = V(x).normalized()
    y = V(u).normalized()
    return M((x, y, x.cross(y).normalized())).transposed()


def group(parent, name):
    c = D.collections.new(name)
    if parent:
        parent.children.link(c)
    return c


def obj(col, name, data=None, mat=None, matrix=None):
    o = D.objects.new(name, data)
    col.objects.link(o)
    if mat:
        o.data.materials.append(mat)
    if matrix is not None:
        o.matrix_world = matrix
    return o


def linkcopy(o, col, T, name):
    p = o.copy()
    p.name = name
    col.objects.link(p)
    p.matrix_world = T
    return p


def empty(col, name, T, kind="PLAIN_AXES", r=0.15):
    o = obj(col, name, matrix=T)
    o.empty_display_type = kind
    o.empty_display_size = r
    return o


def localparent(child, par):
    t = child.matrix_world.copy()
    child.parent = par
    child.matrix_parent_inverse = par.matrix_world.inverted_safe()
    child.matrix_world = t


def inst(col, name, source, T):
    o = empty(col, name, T, "PLAIN_AXES", 0.06)
    o.instance_type = "COLLECTION"
    o.instance_collection = source
    return o


def mesh_obj(c, name, pts, faces, material=None, matidx=None, soft=None, T=None):
    mesh = D.meshes.new(name)
    mesh.from_pydata(pts, [], faces)
    if isinstance(material, list):
        for m in material:
            mesh.materials.append(m)
    elif material:
        mesh.materials.append(material)
    if matidx is not None:
        mesh.polygons.foreach_set("material_index", matidx)
    if soft is not None:
        mesh.polygons.foreach_set("use_smooth", soft)
    mesh.update()
    return obj(c, name, mesh, matrix=T)


def bevel(o, width=0.002, seg=2):
    if not width:
        return o
    m = o.modifiers.new("边缘倒角", "BEVEL")
    m.width = width
    m.segments = seg
    m.limit_method = "ANGLE"
    m.angle_limit = 0.78
    m.use_clamp_overlap = True
    m.harden_normals = True
    return o


def apply(o):
    if not o.modifiers:
        return o
    dg = b.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    n = D.meshes.new_from_object(ev, depsgraph=dg)
    orig = o.data
    o.modifiers.clear()
    o.data = n
    if orig.users == 0:
        D.meshes.remove(orig)
    return o


class G:
    def __init__(self, col=None, tag="", T=None):
        self.col = col
        self.tag = tag
        self.T = M.Identity(4) if T is None else T
        self.p = []
        self.f = []
        self.idx = []
        self.s = []
        self.m = []
        self.mi = {}

    def mindex(self, m):
        if not isinstance(m, b.types.Material):
            from .finish60 import mat

            m = mat(m)
        if m not in self.mi:
            self.mi[m] = len(self.m)
            self.m.append(m)
        return self.mi[m]

    def add(self, p, f, m, soft=False):
        n = len(self.p)
        self.p.extend(p)
        self.f.extend(tuple(i + n for i in face) for face in f)
        self.idx.extend([self.mindex(m)] * len(f))
        self.s.extend(([soft] * len(f)) if isinstance(soft, bool) else soft)

    def face(self, p, m, soft=False):
        n = len(self.p)
        self.p.extend(p)
        self.f.append(tuple(range(n, n + len(p))))
        self.idx.append(self.mindex(m))
        self.s.append(soft)

    def box(self, p, size, m, a=None):
        x, y, z = p
        w, d, h = size
        w *= 0.5
        d *= 0.5
        h *= 0.5
        if min(w, d, h) < 0.0000005:
            return
        if a is None or a == 0:
            x0, x1 = x - w, x + w
            y0, y1 = y - d, y + d
            z0, z1 = z - h, z + h
            pts = (
                (x0, y0, z0),
                (x1, y0, z0),
                (x1, y1, z0),
                (x0, y1, z0),
                (x0, y0, z1),
                (x1, y0, z1),
                (x1, y1, z1),
                (x0, y1, z1),
            )
        else:
            t = M.Rotation(a, 3, "Z") if isinstance(a, (float, int)) else a
            pts = [
                tuple(V(p) + t @ V((w * u, d * v, h * s)))
                for s in (-1, 1)
                for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))
            ]
        self.add(
            pts, ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)), m
        )

    def slab(self, x, y, w, d, z0, z1, m, a=None):
        self.box((x, y, (z0 + z1) * 0.5), (w, d, z1 - z0), m, a)

    def span(self, x0, x1, y0, y1, z0, z1, m):
        self.box(((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5), (x1 - x0, y1 - y0, z1 - z0), m)

    def beam(self, p, q, w, h, m, up=(0, 0, 1)):
        a = V(p)
        d = V(q) - a
        if d.length < 1.0e-6:
            return
        u = d.normalized()
        v = V(up).cross(u)
        if v.length < 0.00001:
            v = Y.copy()
        v.normalize()
        t = M((u, v, u.cross(v).normalized())).transposed()
        self.box(a + d * 0.5, (d.length, w, h), m, t)

    def sweep(self, rows, m, cap=True, loop=True, soft=False):
        if not rows:
            return
        l = len(rows)
        n = len(rows[0])
        faces = []
        sm = []
        for i in range(l - 1):
            a = i * n
            for j in range(n if loop else n - 1):
                k = (j + 1) % n
                faces.append((a + j, a + k, a + n + k, a + n + j))
                sm.append(soft)
        if cap:
            faces.extend((tuple(range(n - 1, -1, -1)), tuple(range((l - 1) * n, l * n))))
            sm.extend((False, False))
        self.add([p for r in rows for p in r], faces, m, sm)

    def tube(self, p, q, r, m, n=10, r2=None, cap=True):
        a = V(p)
        axis = V(q) - a
        if axis.length < 1.0e-6:
            return
        axis.normalize()
        u = axis.cross(Y if abs(axis.y) < 0.8 else X).normalized()
        v = axis.cross(u)
        uvs = [u * cos(tau * i / n) + v * sin(tau * i / n) for i in range(n)]
        self.sweep(
            [
                [tuple(V(c) + vec * rr) for vec in uvs]
                for c, rr in ((p, r), (q, r if r2 == None else r2))
            ],
            m,
            cap,
            True,
            True,
        )

    def profile(self, x, y, pairs, m, n=20, cap=True):
        s = [(cos(tau * i / n), sin(tau * i / n)) for i in range(n)]
        self.sweep([[(x + r * ca, y + r * sa, z) for ca, sa in s] for z, r in pairs], m, cap, True, True)

    def ring(self, p, axis, r, wire, m, n=24, h=8):
        t = V(axis).normalized().to_track_quat("Z", "Y").to_matrix()
        self.sweep(
            [
                [
                    tuple(
                        V(p)
                        + t
                        @ V(
                            (
                                (r + wire * cos(-tau * j / h)) * cos(tau * i / n),
                                (r + wire * cos(-tau * j / h)) * sin(tau * i / n),
                                wire * sin(-tau * j / h),
                            )
                        )
                    )
                    for j in range(h)
                ]
                for i in range(n + 1)
            ],
            m,
            False,
            True,
            True,
        )

    def ellip(self, p, r, m, n=12, h=7, rot=None):
        a = V(p)
        rx, ry, rz = r

        def at(i, j):
            t = tau * i / n
            b = -pi / 2 + 0.004 + j * (pi - 0.008) / h
            v = V((rx * cos(t) * cos(b), ry * sin(t) * cos(b), rz * sin(b)))
            return tuple(a + (v if rot is None else rot @ v))

        self.sweep([[at(i, j) for i in range(n)] for j in range(h + 1)], m, True, True, True)

    def pill(self, p, size, r, m, n=4, rot=None, curve=0):
        w, d, h = size
        pts = []
        r = min(r, d * 0.499, w * 0.499)
        for i, (a, c) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
            for j in range(n + 1):
                angle = (i + j / n) * pi * 0.5
                pts.append(((w / 2 - r) * a + r * cos(angle), (d / 2 - r) * c + r * sin(angle)))
        rows = []
        for z in (-h * 0.5, h * 0.5):
            row = []
            for x, y in pts:
                v = V((x, y, z + curve * (x / w) ** 2))
                row.append(tuple(V(p) + (v if rot is None else rot @ v)))
            rows.append(row)
        self.sweep(rows, m, True, True, True)

    def path(self, pts, r, m, n=8):
        for j in range(len(pts) - 1):
            self.tube(pts[j], pts[j + 1], r, m, n)
            if j > 0:
                self.ellip(pts[j], (r, r, r), m, n, 4)

    def commit(self, be=0, seg=2, bake=False):
        if not self.p:
            return
        o = mesh_obj(self.col, self.tag, self.p, self.f, self.m, self.idx, self.s, self.T)
        self.p = []
        self.f = []
        self.idx = []
        self.s = []
        self.m = []
        self.mi = {}
        if be:
            bevel(o, be, seg)
            if bake:
                apply(o)
        return o


def curve(col, name, T, p, r, m, kind="BEZIER", cyclic=False):
    from .finish60 import mat

    d = D.curves.new(name, "CURVE")
    d.dimensions = "3D"
    d.resolution_u = 8
    d.bevel_depth = r
    d.bevel_resolution = 2
    line = d.splines.new(kind)
    if kind == "BEZIER":
        line.bezier_points.add(len(p) - 1)
        for q, v in zip(line.bezier_points, p):
            q.co = v
            q.handle_left_type = "AUTO"
            q.handle_right_type = "AUTO"
    else:
        line.points.add(len(p) - 1)
        for q, v in zip(line.points, p):
            q.co = tuple(v) + (1,)
    line.use_cyclic_u = cyclic
    return obj(col, name, d, mat(m), T)


def area(c, T, name, point, target, color, power, size, size_y=None, shadow=True):
    d = D.lights.new(name, "AREA")
    d.energy = power
    d.color = color
    d.shape = "RECTANGLE"
    d.size = size
    d.size_y = size if size_y is None else size_y
    d.use_shadow = shadow
    return obj(c, name, d, matrix=T @ matrix(point, (V(target) - V(point)).to_track_quat("-Z", "Y")))


def pose(T, c, aim, lens, name, ev=1.0, stop=5.6, focus=None, inside=True, time="day"):
    a = T @ V(c)
    q = T @ V(aim)
    return dict(
        name=name,
        eye=list(a),
        at=list(q),
        lens=lens,
        ev=ev,
        fstop=stop,
        focus=focus or (a - q).length,
        interior=inside,
        time=time,
    )


def cam(s, params, collection=None, name=None):
    a = V(params["eye"])
    q = V(params["at"])
    d = D.cameras.new(name or params["name"])
    o = obj(
        collection or s.collection,
        name or params["name"],
        d,
        matrix=matrix(a, (q - a).to_track_quat("-Z", "Y")),
    )
    d.lens = params["lens"]
    d.sensor_fit = "HORIZONTAL"
    d.sensor_width = 36.0
    d.display_size = 0.2
    d.clip_end = 28500
    d.clip_start = 0.022
    d.dof.use_dof = True
    d.dof.aperture_fstop = params.get("fstop", 5.6)
    d.dof.focus_distance = params.get("focus", (a - q).length)
    o["视轴目标"] = list(q)
    return o
