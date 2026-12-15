# SPDX-License-Identifier: GPL-3.0-only
"""Blue studio revision. All values in metres. Front assembly proportions are visual estimates.
Use the fixed SCAU name. No substitute badge, invented English, asset code or generated text image.
"""

import bpy as b, bmesh, re, math, os
from mathutils import Vector as V, Matrix as M
from math import radians as rad
from world66 import D
import faces66

X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
UNIVERSITY = "华南农业大学"
BAR = V((0.269, 0, 0.894))


def font_text(
    col, body, center, u, v, width, mat, name, par=None, font="campus", size=None, relief=0.000045
):
    t = D.curves.new("活字 · " + name, "FONT")
    t.body = body
    t.align_x = t.align_y = "CENTER"
    t.font = faces66.load(font)
    t.size = 0.04 if size is None else size
    t.resolution_u = 6
    t.extrude = relief
    t.space_character = 1.02
    t.materials.append(mat)
    o = D.objects.new(name, t)
    col.objects.link(o)
    o.parent = par
    o.matrix_parent_inverse = M.Identity(4)
    o.matrix_basis = M.Translation(V(center)) @ M([u, v, u.cross(v)]).transposed().to_4x4()
    b.context.view_layer.update()
    xs = [p[0] for p in o.bound_box]
    span = max(xs) - min(xs)
    if width:
        assert span > 0.002, (name, span)
        t.size *= width / span
    return o


def plates(col, par=None, aux=False):
    from street66 import finish

    keep = []
    removed = 0
    found = []
    # Old type may be either an individual converted mesh or a mesh split by R60's rig builder.
    for o in tuple(col.all_objects):
        if o.type not in ("MESH", "FONT"):
            continue
        source = o.get("source", o.name)
        name = re.sub(r"\.\d{3,}$", "", source.split(" · ", 1)[-1])
        if name in (
            "1909",
            "SOUTH CHINA AGRICULTURAL UNIVERSITY",
            "安全骑行",
            UNIVERSITY,
            "HN - SCAU",
        ) or (len(name) == 1 and name in UNIVERSITY):
            keep.append(o)
            continue
        if "侧校名与电池" in name:
            mesh = o.data.copy()
            o.data = mesh
            bm = bmesh.new()
            bm.from_mesh(mesh)
            # Coordinates relative to the rear and front contact midpoint. Original panel is kept.
            mat = o.matrix_world.copy()
            cut = []
            for v in bm.verts:
                x, y, z = mat @ v.co
                if 0.1353 < abs(y) < 0.1396 and 0.446 < z < 0.558 and -0.323 < x < -0.207:
                    cut.append(v)
            if len(cut) < 100:
                raise ValueError(("旧徽几何未匹配", o.name, len(cut), list(mat.translation)))
            # Follow each old raised wire all the way to its end caps, including tips outside the nominal relief.
            connected = set(cut)
            front = list(cut)
            while front:
                p = front.pop()
                for edge in p.link_edges:
                    vv = edge.other_vert(p)
                    if vv not in connected:
                        connected.add(vv)
                        front.append(vv)
            cut = list(connected)
            assert all(-0.34 < (mat @ p.co).x < -0.19 for p in cut)
            bmesh.ops.delete(bm, geom=cut, context="VERTS")
            bm.to_mesh(mesh)
            mesh.update()
            bm.free()
            removed += len(cut)
            found.append(o.name)
    for o in keep:
        D.objects.remove(o, do_unlink=True)
    assert len(found) == 2 and len(keep) >= 12, (
        found,
        len(keep),
        [o.name for o in col.all_objects if "校名" in o.name],
    )
    white = finish("车侧 · 白色丝印", (0.889, 0.903, 0.886), 0.49, 0.01, 0.0)
    for side in (-1, 1):
        p = V((-0.265, side * 0.13693, 0.46))
        if par:
            p = par.matrix_world.inverted_safe() @ p
        o = font_text(
            col,
            UNIVERSITY,
            p,
            -side * X,
            Z,
            0.228,
            white,
            "小蓝 · 校名 " + ("左" if side > 0 else "右"),
            par,
        )
        assert o.data.body == UNIVERSITY
    print("LETTERING66", len(keep), removed, UNIVERSITY, "×2", flush=True)
    return [len(keep), removed]


def reshape(o, T_old, T_new):
    # Leave the existing front cable anchorage on the fork and preserve the axis lower bearing.
    # Transform the upper ends jointly with the grips, smoothly rerouting cable slack.
    if o.type != "MESH" or "裸把" not in o.name:
        return 0
    o.data = o.data.copy()
    imat = T_new.inverted_safe()
    n = 0
    for v in o.data.vertices:
        p = T_old @ v.co
        if p.z >= 0.841:
            continue
        nextpt = T_new @ v.co
        a = p.z
        if abs(p.y) < 0.048 and p.x < 0.365 and a > 0.674:
            k = max(0.0, min(1.0, (a - 0.769) / 0.024))
        else:
            k = max(0.0, min(1.0, (a - 0.474) / 0.36))
        k = k * k * (3.0 - 2.0 * k)
        v.co = imat @ p.lerp(nextpt, k)
        n += 1
    o.data.update()
    return n


def install(w):
    if getattr(w, "fit66", False):
        return
    b.context.view_layer.update()
    w.report["blue_lettering"] = plates(w.bike, w.body)
    advance = float(os.getenv("ADV66", ".057"))
    rise = float(os.getenv("RISE66", ".144"))
    angle = -float(os.getenv("TILT66", "12.5"))
    T = {
        o: o.matrix_world.copy()
        for o in w.bar.children_recursive
        if o.type == "MESH" and "裸把" in o.name
    }
    T0 = w.bar.matrix_world.copy()
    w.bar.location += V((advance, 0, rise))
    w.bar.rotation_euler.y += rad(angle)
    b.context.view_layer.update()
    new = w.bar.matrix_world.copy() @ T0.inverted_safe()
    reroute = sum(reshape(o, old, o.matrix_world) for o, old in T.items())
    assert reroute > 45, ("未发现线束", reroute, [o.name for o in T])
    # Slightly eased shaft with the black factory moulding and a folded clamp cover.
    from street66 import Build, finish

    g = Build(w)
    rub = finish("哑黑防尘套", (0.019, 0.023, 0.027), 0.487, 0.13, 0.12)
    alu = finish("把立卡箍", (0.071, 0.078, 0.084), 0.33, 0.68, 0.03)
    p = V((0.301, 0, 0.748))
    q = new @ V((0.272, 0, 0.826))
    v = q - p
    g.rod(p - 0.022 * v, p + 0.828 * v, 0.044, rub, 32, t=0.0362)
    g.rod(p + 0.756 * v, p + 0.916 * v, 0.0398, alu, 32, t=0.0394)
    for j in range(3):
        a = 0.077 + j * 0.051
        g.rod(p + a * v, p + (a + 0.022) * v, 0.0454 - 0.0006 * j, rub, 36)
    for k in (-1, 1):
        a = p + 0.837 * v + k * 0.036 * Y
        g.rod(a, a + k * 0.0072 * Y, 0.0082, alu, 12)
        g.rod(a + k * 0.007 * Y, a + k * 0.0075 * Y, 0.0043, rub, 6)
    o = g.done("小蓝 · 前管伸展与束口", 0.00066)
    for link in list(o.users_collection):
        link.objects.unlink(o)
    w.bike.objects.link(o)
    o.parent = w.idx["fork"]
    o.matrix_parent_inverse = w.idx["fork"].matrix_world.inverted_safe()
    left = new @ V((0.22715, 0.2484, 0.88110))
    right = new @ V((0.22715, -0.2484, 0.88110))
    measurements = dict(
        handle_m=list(left),
        right_m=list(right),
        saddle_m=0.77208,
        rise_over_saddle_mm=round((left.z - 0.77208) * 1000, 1),
        rerouted=reroute,
    )
    w.report["blue_fit"] = measurements
    w.fit66 = True
    print("FIT66", measurements, flush=True)


def parked(w, col, color):
    if col.get("lettered_66"):
        return
    from street66 import Build, finish

    if color == "blue":
        plates(col, None, True)
        # Unrigged stock. Use the same handle pivot as the hero, including its cable falloff.
        T = (
            M.Translation(
                BAR + V((float(os.getenv("ADV66", ".057")), 0, float(os.getenv("RISE66", ".144"))))
            )
            @ M.Rotation(rad(-float(os.getenv("TILT66", "12.5"))), 4, "Y")
            @ M.Translation(-BAR)
        )
        moved = 0
        for o in tuple(col.all_objects):
            name = re.sub(r"\.\d{3,}$", "", o.name.split(" · ", 1)[-1])
            if (
                name in ("H", "哈啰出行", "车把识别牌", "扫码用车")
                or "短蓝表头" in name
                or "裸把" in name
            ):
                assert not o.parent
                q = o.matrix_world.copy()
                # Four saddle H emblems are not part of the handlebar assembly.
                if name == "H" and q.translation.z < 0.8:
                    continue
                reshape(o, q, T @ q)
                o.matrix_world = T @ q
                moved += 1
        assert moved >= 3, ("parked handle", moved)
        g = Build(w)
        rub = finish("停放 · 前管套", (0.019, 0.023, 0.027), 0.48, 0.12, 0.0)
        alu = finish("停放 · 卡箍", (0.071, 0.078, 0.084), 0.33, 0.67, 0.0)
        p = V((0.301, 0, 0.748))
        q = T @ V((0.272, 0, 0.826))
        v = q - p
        g.rod(p - 0.022 * v, p + 0.828 * v, 0.044, rub, 24, t=0.0362)
        g.rod(p + 0.756 * v, p + 0.916 * v, 0.0398, alu, 24, t=0.0394)
        o = g.done("小蓝 · 停车前管")
        w.extra.objects.unlink(o)
        col.objects.link(o)
        w.report["parked_handle"] = moved
    else:
        # Keep the other bike ads separate. The old yellow badge had distorted glyphs.
        badge = [o for o in col.all_objects if "校园圆徽" in o.name]
        labels = [o for o in col.all_objects if "双面车身贴字" in o.name]
        assert len(badge) == len(labels) == 1, (col.name, len(badge), len(labels))
        for o in badge:
            D.objects.remove(o, do_unlink=True)
        o = labels[0]
        o.data = o.data.copy()
        bm = bmesh.new()
        bm.from_mesh(o.data)
        cuts = {
            v
            for v in bm.verts
            if -0.284 < v.co.x < -0.136 and 0.37 < v.co.z < 0.521 and 0.088 < abs(v.co.y) < 0.091
        }
        assert len(cuts) == 22280 and all(
            e.other_vert(v) in cuts for v in cuts for e in v.link_edges
        ), (o.name, len(cuts))
        bmesh.ops.delete(bm, geom=list(cuts), context="VERTS")
        assert len(bm.verts) == 29056 and len(bm.faces) == 21572
        bm.to_mesh(o.data)
        bm.free()
        o.data.update()
        dark = finish("小黄 · 绿色丝印", (0.018, 0.142, 0.075), 0.57, 0.0, 0.0)
        for side in (-1, 1):
            o = font_text(
                col,
                UNIVERSITY,
                (-0.209836, side * 0.08885, 0.44572),
                -side * X,
                Z,
                0.155,
                dark,
                "小黄 · 校名 " + ("左" if side > 0 else "右"),
            )
            assert o.data.body == UNIVERSITY
        w.report["yellow_badge_removed"] = len(cuts)
    col["lettered_66"] = True


def fleet(w):
    from street66 import stock

    a = []
    for o in tuple(w.s.objects):
        if (
            not o.name.startswith(("R57 · ", "H64 试景 · R57 · "))
            or o.instance_type != "COLLECTION"
        ):
            continue
        color = "blue" if "小蓝" in o.name else "yellow" if "小黄" in o.name else None
        if not color:
            continue
        old = o.instance_collection.name
        o.instance_collection = stock(w, color)
        a.append([o.name, old, o.instance_collection.name])
    w.report["legacy_instances_rebound"] = a
    return a


def diag(w, shot):
    import body66

    return body66.diagnostic(
        w,
        {
            "RIM": ((0.589, -3.67, 1.12), (-0.019, 0, 0.872), 41.0),
            "FRONT": ((2.985, -2.597, 1.192), (0.038, 0, 0.914), 43.0),
            "LEFT": ((0.046, 3.87, 1.034), (0.021, 0, 0.866), 45.0),
            "HAND": ((1.313, -1.801, 1.267), (0.126, -0.16, 1.065), 69.0),
            "ARM": ((-0.317, 1.621, 1.137), (0.081, 0.18, 1.132), 54.0),
            "TYPER": ((-0.249, -0.831, 0.501), (-0.265, -0.137, 0.464), 64.0),
            "TYPEL": ((-0.256, 0.836, 0.478), (-0.265, 0.137, 0.459), 64.0),
        }[shot],
    )
