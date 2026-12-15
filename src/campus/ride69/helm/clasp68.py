# SPDX-License-Identifier: GPL-3.0-only
"""R68 chin strap, single-shot geometry module for the existing original blue fleet vehicle.
Only called for the locked stationary clasp shot. No frame handlers, external textures or renders.
All positions in metres in vehicle coordinates unless noted. Measurements inside the scene are estimates.
"""

from math import pi, cos, sin, radians as rad, sqrt
import bpy as b, numpy as np
from mathutils import Matrix as M, Vector as V, Quaternion
from profile67 import ease
from world66 import pose, install
import body66, grasp67, cord_m4
from street66 import Build, finish

X, Y, Z = [V(a) for a in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]


def mm(x, y, z):
    return V((x * 0.001, y * 0.001, z * 0.001))


def turn(x, y, z):
    return M.Rotation(rad(z), 3, "Z") @ M.Rotation(rad(y), 3, "Y") @ M.Rotation(rad(x), 3, "X")


def _co(key):
    a = np.empty((len(key.data), 3), "f")
    key.data.foreach_get("co", a.ravel())
    return a.astype("f8")


def _get(seq, attr, n):
    a = np.empty((len(seq), n), "f")
    seq.foreach_get(attr, a.ravel())
    return a.astype("f8")


def smooth(a, b, q):
    t = np.clip((q - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def nodal_mat(label, rgb, rough, bloom, scale, depth):
    m = finish(label, rgb, rough, 0, 0)
    nt = m.node_tree
    bs = next(x for x in nt.nodes if x.type == "BSDF_PRINCIPLED")
    bs.inputs["Sheen Weight"].default_value = bloom
    tex = nt.nodes.new("ShaderNodeTexCoord")
    tex.location = (-720, -125)
    fine = nt.nodes.new("ShaderNodeTexNoise")
    fine.location = (-488, -125)
    fine.inputs["Scale"].default_value = scale
    fine.inputs["Detail"].default_value = 2.2
    dot = nt.nodes.new("ShaderNodeBump")
    dot.location = (-216, -125)
    dot.inputs["Distance"].default_value = depth
    dot.inputs["Strength"].default_value = 0.26
    nt.links.new(tex.outputs["Object"], fine.inputs["Vector"])
    nt.links.new(fine.outputs["Fac"], dot.inputs["Height"])
    nt.links.new(dot.outputs["Normal"], bs.inputs["Normal"])
    return m


def refine_sleeve(part, sg):
    skin = part["skin"]
    me = skin.data
    j = me.shape_keys.key_blocks["颏扣 · 对捏"]
    p = _co(j)
    wr = np.array(part["root"]["wrist"])
    el = np.array(part["root"]["elbow"])
    y = _get(me.attributes["腕掌坐标"].data, "vector", 3)[:, 1]
    n = len(p) - 881
    if n != 6893:
        raise ValueError("R64 arm topology changed. Retarget before baking.")
    radial = el - wr
    radial /= np.linalg.norm(radial)
    # Move load gradually into the forearm. Palm and finger pads stay in the existing grip.
    hand = smooth(-0.010, 0.033, y[:n])
    v = np.rint(hand * 100).astype(int)
    for k in np.unique(v):
        ids = np.flatnonzero(v == k).tolist()
        skin.vertex_groups["握把基准"].add(ids, 0.01 * k, "REPLACE")
        skin.vertex_groups["腕至肘"].add(ids, 1.0 - 0.01 * k, "REPLACE")
    pos = p[:n]
    axis = wr + np.outer((pos - wr) @ radial, radial)
    # Allow the watch and the turnback to compress the soft tissue.
    fac = smooth(0.010, -0.014, y[:n]) * (1.0 - smooth(-0.050, -0.074, y[:n]))
    pos -= (pos - axis) * fac[:, None] * (0.060 if sg > 0 else 0.055)
    arr = p[n:-1].reshape(22, 40, 3)
    center = arr.mean(1, keepdims=True)
    uniform = np.interp(
        np.arange(22), [0, 3, 6, 10, 13, 16, 20, 21], [0, 0, 0.0015, 0.003, 0.0028, 0.001, 0.000, 0]
    )
    delta = arr - center
    arr -= (
        uniform[:, None, None]
        * delta
        / np.maximum(1.0e-8, np.linalg.norm(delta, axis=2, keepdims=True))
    )
    # Subtle relief in the uncovered dorsal hand after adoption of the new pinching pose.
    rest = _get(me.attributes["腕掌坐标"].data, "vector", 3)[:n] * 1000.0
    x, v, z = rest.T
    up = smooth(-3, 11, z) * smooth(5, 38, v) * (1.0 - smooth(129, 151, v))
    bumps = 0.0
    for i, (cx, cy) in enumerate([(-28.0, 110.0), (0.0, 109.0), (20.0, 102.0), (41.0, 94.0)]):
        k = cx * (0.36 + 0.64 * smooth(7.0, cy, v)) + 0.81 * np.sin(v * 0.12 + 0.64 * i + 0.38 * sg)
        bumps += 0.00087 * np.exp(-(((x - k) / 4.0) ** 2) - ((v - 0.71 * cy) / 36.0) ** 2)
        bumps += 0.00139 * np.exp(-(((x - cx) / 7.7) ** 2) - ((v - cy) / 8.0) ** 2)
        bumps -= 0.00043 * np.exp(-(((x - k - 9.0) / 5.4) ** 2) - ((v - cy * 0.78) / 22.0) ** 2)
    normals = np.zeros_like(p)
    F = np.empty((len(me.loop_triangles), 3), "i")
    me.loop_triangles.foreach_get("vertices", F.ravel())
    a, b1, c = p[F[:, 0]], p[F[:, 1]], p[F[:, 2]]
    N = np.cross(b1 - a, c - a)
    for i in range(3):
        np.add.at(normals, F[:, i], N)
    normals /= np.maximum(1.0e-10, np.linalg.norm(normals, axis=1, keepdims=True))
    pos += normals[:n] * (bumps * up)[:, None]
    j.data.foreach_set("co", np.ascontiguousarray(p, dtype="f").ravel())
    me.update()


def material_faces(w):
    a = w.actor66
    for k in ("visible", "eyes", "lashes", "brows"):
        o = a.objs[k]
        sk = o.data.shape_keys
        if sk and sk.animation_data:
            # Drop only this actor's rehearsal on a one-shot append; control the facial keys below.
            sk.animation_data.action = None
        if k == "visible":
            for m in o.modifiers:
                if m.type == "SUBSURF":
                    m.levels = max(1, m.levels)
                    m.render_levels = max(1, m.render_levels)
        for mat in o.data.materials:
            nt = mat.node_tree
            bs = next((x for x in nt.nodes if x.type == "BSDF_PRINCIPLED"), None)
            if not bs:
                continue
            if k == "eyes":
                bs.inputs["Roughness"].default_value = 0.214
                bs.inputs["Coat Weight"].default_value = 0.31
                bs.inputs["Coat Roughness"].default_value = 0.138
            if k in ("lashes", "brows"):
                link = next(iter(bs.inputs["Alpha"].links), None)
                if link:
                    src = link.from_socket
                    mult = nt.nodes.new("ShaderNodeMath")
                    mult.operation = "MULTIPLY"
                    mult.inputs[1].default_value = 0.37 if k == "lashes" else 0.68
                    nt.links.remove(link)
                    nt.links.new(src, mult.inputs[0])
                    nt.links.new(mult.outputs[0], bs.inputs["Alpha"])


def expression(w, f, fn):
    glance = ease(11.8, 18.2, f)
    start = ease(1.0, 6.8, f)
    blink = ease(12.6, 14.94, f) * (1.0 - ease(14.92, 18.36, f))
    values = {
        "上下视线": -0.71 - 0.22 * start + 0.87 * glance,
        "左右视线": -0.16 - 0.045 * start + 0.66 * glance,
        "眨眼": 0.101 * (1.0 - glance) + 0.858 * blink,
        "眯眼": 0.133 + 0.076 * start - 0.141 * glance,
        "嘴角": 0.043 + 0.085 * glance,
        "凝神": 0.125 + 0.085 * start - 0.184 * glance,
        "抬眉": 0.012 + 0.118 * glance,
        "张口": 0.024 * (1.0 - start),
        "呼吸": 0.15 + 0.28 * ease(1.0, 21.0, f),
    }
    for k in ("eyes", "visible", "brows", "lashes", "teeth"):
        sk = w.actor66.objs[k].data.shape_keys
        if sk:
            for a, v in values.items():
                if a not in sk.key_blocks:
                    continue
                key = sk.key_blocks[a]
                key.value = v
                if fn:
                    key.keyframe_insert("value", frame=fn)
    return glance


def make_clips(w):
    mat = nodal_mat("R68 · 颏扣 · 注塑石墨", (0.014, 0.019, 0.022), 0.45, 0.025, 3200.0, 0.000048)
    red = nodal_mat("R68 · 回弹键 · 橙红", (0.505, 0.046, 0.009), 0.39, 0.018, 2400.0, 0.000057)
    rib = finish("R68 · 回弹键 · 按压纹", (0.705, 0.073, 0.018), 0.482, 0.0, 0.0)
    steel = finish("R68 · 颏带 · 镀镍转轴", (0.201, 0.238, 0.273), 0.327, 0.71, 0.0)
    recess = finish("R68 · 壳缝", (0.004, 0.006, 0.008), 0.589, 0.0, 0.0)
    clips = {}
    for sg in (-1, 1):
        g = Build(w)

        def box(x, y, z, sx, sy, sz, m=mat):
            g.box(mm(x, y, z), mm(sx, sy, sz), m)

        if sg < 0:
            box(0, 0, 0, 23, 26, 12)
            box(0, 17, 0, 14, 13, 5)
            # The slot and its two shoulders remain distinct.
            for sign in (-1, 1):
                box(sign * 7.14, 14.6, 0, 0.66, 4.35, 4.28)
            box(11.45, 1, 0, 0.34, 10.2, 0.48, recess)
        else:
            for sign in (-1, 1):
                box(0, 0, sign * 4.6, 23, 26, 2.8)
                box(sign * 9.65, 0, 0, 3.7, 26, 6.4)
            box(0, 6.5, 0, 15.6, 13, 6.4)
            box(11.35, -1.7, 0, 0.61, 16.15, 8.24, recess)
            box(11.94, -1.7, 0, 1.36, 14.2, 6.52, red)
            for j in (-1, 0, 1):
                box(12.62, -1.7 + 2.79 * j, 0, 0.31, 0.57, 4.92, rib)
        for sign in (-1, 1):
            box(10.4 * sign, sg * 14.82, 0, 2.2, 5.35, 5.82)
            g.rod(
                mm(sign * 10.5, sg * 15.98, 0), mm(sign * 11.68, sg * 15.98, 0), 0.00124, steel, 14
            )
        g.rod(mm(-10.4, sg * 15.99, 0), mm(10.4, sg * 15.99, 0), 0.00161, mat, 16)
        o = g.done("颏扣 · " + str(sg), 0.00049)
        o.parent = w.rt
        o.rotation_mode = "QUATERNION"
        clips[sg] = o
    return clips


def palmpose(w, f, fn, sg, R, c, key):
    part = w.parts["L" if sg > 0 else "R"]
    root = part["root"]
    release = ease(15.5 if sg > 0 else 14.9, 21.65 if sg > 0 else 21.1, f)
    grasp67.relax(part, ease(15.2 if sg > 0 else 14.6, 19.0, f), fn)
    neutral = M.Rotation(rad(6.0 * sg if sg < 0 else 3.1), 3, "Z")
    extra = turn(-sg * 5.0 * release, -13.0 * release, -sg * 7.0 * release)
    G = extra @ R @ neutral
    # Keep a common pad centre while allowing slightly different wrist rotation.
    pivot = mm(3.95, sg * 7.19, 0)
    q0, offset = part["grasp67"]
    q = G.to_quaternion() @ q0
    if root.rotation_quaternion.dot(q) < 0.0:
        q.negate()
    d = R @ mm(100 * release, sg * 52 * release, 7 * release * release)
    wrist = c + R @ pivot + G @ (offset - pivot) + d
    root.rotation_quaternion = q
    root.location = wrist - q @ V(root["wrist"])
    key(root, fn)
    shoulder = w.body.matrix_local @ M.Translation(-install.REAR) @ V(root["shoulder"])
    inv = root.matrix_basis.inverted_safe()
    pole = mm(36 if sg > 0 else 22, sg * 430, 1224 if sg > 0 else 1195)
    out, err = install.solve_reach(
        w.parts, "L" if sg > 0 else "R", inv @ shoulder, inv @ pole, frame=fn
    )
    if err > 0.0002:
        raise RuntimeError(("shoulder", sg, f, err))
    return wrist, root.matrix_basis @ out[1]


def _basis(w, hat, eye):
    # Hat offsets are measured in its own helmet asset space, including the shell's import scale.
    rest = M(
        ((1.1176, -0.0450, -0.1475), (0.0477, 1.0640, -0.0034), (0.1668, -0.0031, 0.9891))
    ).normalized()
    return hat.to_3x3().normalized() @ rest.inverted()


def dance(f, eye, A):
    together = ease(2, 13.8, f)
    snap = ease(14.0, 15.0, f) * (1.0 - ease(15.0, 17.8, f))
    glance = ease(14.0, 21.0, f)
    at = eye + A @ mm(
        -20.0 + 7.5 * (1.0 - together) - 0.45 * snap,
        1.2 + 2.6 * (1.0 - together),
        -146.0 - 6.0 * (1.0 - together) + 0.55 * snap,
    )
    yaw = 0.1 + 0.44 * glance
    R = A @ turn(-0.4 + 0.29 * glance, 48.0 - 1.5 * glance, yaw)
    result = {}
    for sg in (-1, 1):
        # Brake the leading hand first, align axes before the tip enters the receiver.
        phase = ease(1.7 if sg > 0 else 2.2, 12.8 if sg > 0 else 14.0, f)
        float_in = 1.0 - ease(3.0, 7.35, f)
        change = turn(sg * 5.1 * float_in, 2.6 * sg * float_in, -7.1 * sg * float_in)
        loose = A @ mm(
            (-2.65 if sg > 0 else 3.25) * float_in, 0, (1.2 if sg > 0 else 0.65) * float_in
        )
        c = at + R @ mm(0, sg * (13.15 + (23.5 if sg > 0 else 34.5) * (1.0 - phase)), 0) + loose
        result[sg] = (c, R @ change)
    return at, result


def camera(w, H, f, fn, goal, eye):
    follow = ease(1.0, 21.0, f)
    # Slightly off the rider's axis. The latch, cheek, ear strap and sleeves read at once.
    pos = V((0.916, -0.303 + 0.041 * follow, 1.370 + 0.014 * follow))
    at = V((-0.030, 0.001, 1.483 + 0.006 * follow))
    focus = (pos - (goal * 0.69 + eye * 0.31)).length
    w.point(H @ pose(pos, at), 56.0, focus, 8.0, 0.24, fn)


def prepare(w, p, yaw, key):
    grasp67.prepare(w, "clasp")
    w.actor66.buckle.hide_render = True
    for side, sg in [("L", 1), ("R", -1)]:
        refine_sleeve(w.parts[side], sg)
    material_faces(w)
    clips = make_clips(w)
    web = web_prepare(w)

    def show(f, record=False):
        fn = f if record else None
        H = w.move(p, yaw, {}, stand=0.0, frame=fn)
        glance = expression(w, f, fn)
        nod = ease(1.0, 7.0, f)
        look = ease(13.6, 21.3, f)
        eye = body66.look(
            w,
            yaw=-4.75 - 1.1 * nod + 6.76 * look,
            pitch=4.2 + 1.55 * nod - 6.9 * look,
            roll=1.25 - 0.73 * nod - 0.4 * look,
            frame=fn,
        )
        hat = body66.hat_pose(w)
        cord_m4.ride_tether(w, fn, hat)
        A = _basis(w, hat, eye)
        goal, actions = dance(f, eye, A)
        for sg in (1, -1):
            c, R = actions[sg]
            o = clips[sg]
            o.location = c
            o.rotation_quaternion = R.to_quaternion()
            key(o, fn)
            palmpose(w, f, fn, sg, R, c, key)
            rest = web_show(w, web, sg, f, fn, A, eye, c, R, key)
            if fn:
                w.report.setdefault("clasp68_web", []).append([f, sg, rest])
        camera(w, H, f, fn, goal, eye)

    return show


class Weave:
    """Rectangular two-sided webbing with woven edge binding. All poses are ordinary shape keys."""

    def __init__(self, w, name, materials, n=23, width=0.0156):
        self.w = w
        self.name = name
        self.n = n
        self.width = width
        self.o = None
        self.mats = materials
        self.t = np.linspace(0.0, 1.0, n)

    def bezier(self, q):
        p, a, b1, c = q
        t = self.t[:, None]
        u = 1.0 - t
        return (
            u**3 * np.array(p)
            + 3 * (u**2 * t) * np.array(a)
            + 3 * (t**2 * u) * np.array(b1)
            + t**3 * np.array(c)
        )

    def lower(self, sg, start, end, A, R):
        # Solve the amount of slack while maintaining one rest length over all poses.
        sign = sg
        L = 0.1220 if sg > 0 else 0.1233

        def make(bend):
            q = (
                start,
                start + A @ mm(13.0, 5.0 * sg * bend, -52 * bend),
                end + R @ mm(-7.0 * bend, 38.0 * sg * bend, -5.0 * bend),
                end,
            )
            p = self.bezier(q)
            return np.linalg.norm(np.diff(p, axis=0), axis=1).sum(), p

        lo = 0.0
        hi = 1.45
        for k in range(13):
            a = (lo + hi) * 0.5
            if make(a)[0] < L:
                lo = a
            else:
                hi = a
        return make((lo + hi) * 0.5)

    def place(self, p, g0, g1, f):
        t = self.t
        u = np.gradient(p, axis=0)

        def norm(d):
            return d / np.maximum(1.0e-9, np.linalg.norm(d, axis=1, keepdims=True))

        u = norm(u)
        g0 = np.array(g0)
        g1 = np.array(g1)
        nblend = smooth(0.04, 0.965, t)[:, None]
        g = g0 + (g1 - g0) * nblend
        v = norm(g - u * (g * u).sum(1, keepdims=True))
        n = norm(np.cross(u, v))
        pts = []
        types = []
        faces = []

        def tube(spec, typ):
            station = np.arange(len(t))
            j = len(pts)
            for i in station:
                for h, d in spec:
                    pts.append(p[i] + v[i] * h + n[i] * d)
            m = len(spec)
            for i in range(len(t) - 1):
                for l in range(m):
                    a = j + i * m + l
                    b1 = j + i * m + (l + 1) % m
                    faces.append((a, b1, b1 + m, a + m))
                    types.append(typ)
            faces.append(tuple(range(j + m - 1, j - 1, -1)))
            types.append(typ)
            faces.append(tuple(range(j + (len(t) - 1) * m, j + len(t) * m)))
            types.append(typ)

        r = self.width * 0.5
        tube(
            [
                (-r + 0.00032, -0.00061),
                (r - 0.00032, -0.00061),
                (r, -0.00035),
                (r, 0.00035),
                (r - 0.00032, 0.00061),
                (-r + 0.00032, 0.00061),
                (-r, 0.00035),
                (-r, -0.00035),
            ],
            0,
        )
        for sign in [-1.0, 1.0]:
            tube(
                [
                    (sign * (r - 0.00123) + 0.00026 * cos(i * pi / 3), 0.00067 * sin(i * pi / 3))
                    for i in range(6)
                ],
                1,
            )
        xyz = np.array(pts, dtype="f")
        if not self.o:
            mesh = b.data.meshes.new(self.name)
            mesh.from_pydata(pts, [], faces)
            for m in self.mats:
                mesh.materials.append(m)
            mesh.polygons.foreach_set("material_index", types)
            mesh.update()
            o = b.data.objects.new(self.name, mesh)
            self.w.extra.objects.link(o)
            o.parent = self.w.rt
            self.o = o
        o = self.o
        if f is None:
            if o.data.shape_keys is None:
                o.data.vertices.foreach_set("co", xyz.ravel())
                o.data.update()
            return
        if o.data.shape_keys is None:
            o.shape_key_add(name="织带基形", from_mix=False)
        sh = o.shape_key_add(name="过扣 · %02d" % f, from_mix=False)
        sh.data.foreach_set("co", xyz.ravel())
        for d, k in [(-1, 0.0), (1, 0.0), (0, 1.0)]:
            sh.value = k
            sh.keyframe_insert("value", frame=f + d)
        o.data.update()


def web_prepare(w):
    cloth = nodal_mat("R68 · 细纹涤纶", (0.012, 0.018, 0.024), 0.67, 0.287, 2650.0, 0.00011)
    edge = finish("R68 · 织带 · 机锁边", (0.041, 0.053, 0.063), 0.57, 0.0, 0.0)
    hard = finish("R68 · 耳下分带器", (0.012, 0.016, 0.020), 0.37, 0.0, 0.0)
    web = {}
    for sg in (-1, 1):
        g = Build(w)
        g.box((0, 0, 0), mm(21.0, 3.6, 12.0), hard)
        for x in (-1, 1):
            g.box(mm(x * 9.7, 0, -4), mm(1.7, 4.65, 11), hard)
        g.rod(mm(-8.9, 0, -8), mm(8.9, 0, -8), 0.00145, hard, 14)
        o = g.done("骑行盔 · 耳下分带器", 0.00068)
        o.parent = w.rt
        o.rotation_mode = "QUATERNION"
        web[sg] = [o] + [
            Weave(
                w,
                "系紧 · 颏带 · " + ("左" if sg > 0 else "右") + k,
                (cloth, edge),
                23 if i < 2 else 37,
                0.0136 if i < 2 else 0.0152,
            )
            for i, k in enumerate(("盔前", "盔后", "下颌"))
        ]
    return web


def web_show(w, web, sg, f, fn, A, eye, c, R, key):
    slider, front, rear, bottom = web[sg]
    mid = eye + A @ mm(-85.0, 75.0 * sg, -69.0)
    slider.location = mid
    slider.rotation_quaternion = A.to_quaternion()
    key(slider, fn)
    for obj, values in [
        (front, [(-30, 101, 24), (-34, 88, -9), (-54, 72, -56), (-81, 75, -67)]),
        (rear, [(-154, 91, 17), (-151, 85, -14), (-122, 78, -54), (-89, 75, -67)]),
    ]:
        pts = [eye + A @ mm(x, sg * y, z) for x, y, z in values]
        obj.place(obj.bezier(pts), A @ X, A @ X, fn)
    start = mid + A @ mm(0, 0, -0.8)
    end = c + R @ mm(0, sg * 16.0, -1.96)
    length, pts = bottom.lower(sg, start, end, A, R)
    bottom.place(pts, A @ X, R @ X, fn)
    return float(length)
