# SPDX-License-Identifier: GPL-3.0-only
"""Local set dressing only, never edits linked sources. No unverified road signs."""

from math import atan2, sin, cos, hypot, radians, pi
import bpy as b, random, math
from mathutils import Vector as V, Matrix as M
from street66 import Build, finish, floor_at, stock
from world66 import hit
from camera66 import Track
import walk66


def cover(w, col, parent, origin):
    # Opaque, blank rubber shutter over the old illustration, never a real payload.
    U = V((0, -1, 0))
    V0 = V((0.987, 0, 0.161)).normalized()
    N = U.cross(V0)
    T = M.Translation(origin) @ M([U, V0, N]).transposed().to_4x4()
    g = Build(w)
    g.box(
        (0, 0.001, 0.0084),
        (0.074, 0.076, 0.0036),
        finish("遮码盖 · 海蓝硅胶", (0.012, 0.042, 0.066), 0.56, 0, 0),
    )
    g.box(
        (0, -0.034, 0.0104),
        (0.023, 0.004, 0.0013),
        finish("遮码盖 · 开启片", (0.085, 0.159, 0.199), 0.58, 0, 0),
    )
    o = g.done("R67 · 遮码盖", 0.001)
    w.extra.objects.unlink(o)
    col.objects.link(o)
    if parent:
        o.parent = parent
    o.matrix_basis = T


def vehicle(w):
    cover(w, w.bike, w.bar, (0, 0, 0))
    for o in list(w.bike.all_objects):
        if "/ cord /" in o.name or "便签" in o.name and o.type == "MESH" or "扫码用车" in o.name:
            o.hide_render = True
    info = w.report["blue_fit"]
    assert info["rise_over_saddle_mm"] > 170
    w.report["facetype"] = [
        o.data.body for o in w.bike.all_objects if "校名" in o.name and o.type == "FONT"
    ]
    assert w.report["facetype"] == ["华南农业大学"] * 2


def classes(w):
    # Footpaths only. Probe the two endpoints and intermediate grades before assigning an actor.
    if w.key == "river":
        return  # bridge owns its own path, handrail and students
    if w.key == "north":
        import north_contact67

        return north_contact67.classes(w)
    jobs = {"deck": [(-1368.35, 160.4, -1.58, 1.06, 2, 0.24)]}
    placed = []
    for i, (x, y, yaw, speed, theme, phase) in enumerate(jobs.get(w.key, [])):
        z = 0.134
        walk66.passing(
            w, w.key + " · 去早课 " + str(i), (x, y, z), yaw, speed, theme, phase, frames=90
        )
        placed.append([x, y])
    if w.key in ("south", "circle", "junction"):
        tr = Track(w)
        start = dict(south=597, circle=2126, lane=2832, junction=2024)[w.key]
        for i, side in enumerate((1, -1)):
            for j in (4.7, 5.3, 5.9, 6.45):
                p, yaw = tr.at(start + 5 * i, j * side)
                speed = 1.18 + 0.12 * i
                yaw += pi * i
                run = 3.75 * speed
                pts = [p + V((cos(yaw), sin(yaw), 0)) * run * u * 0.25 for u in range(5)]
                if any(hit(w.road, q.x, q.y) != None for q in pts):
                    continue
                z = [floor_at(w, q.x, q.y) for q in pts]
                if (
                    min(z) < -50
                    or max(z) - min(z) > 0.33
                    or max(abs(v - z[0] - (z[-1] - z[0]) * i / 4) for i, v in enumerate(z)) > 0.04
                ):
                    continue
                walk66.passing(
                    w,
                    w.key + " · 路侧行人 " + str(i),
                    (p.x, p.y, z[0]),
                    yaw,
                    speed,
                    3 + i,
                    0.27 + 0.43 * i,
                    frames=90,
                    grade=(z[-1] - z[0]) / run,
                )
                placed.append(list(p))
                break
    w.report["pedestrians67"] = placed


def setdress(w):
    from world66 import D
    import fit66

    b.context.view_layer.update()
    log = w.report["set67"] = {"masked": [], "parked": [], "stock": {}}
    # Screen out legacy placards and the old procedural scattered cycles with unresolved contact.
    for o in tuple(w.s.objects):
        if any(
            s in o.name for s in ("假字", "横幅", "二维码", "校园圆徽", "示意 · 扫码", "车把识别牌")
        ) or (o.name.startswith(("校园 · 日常停放", "H64 试景 · 校园 · 日常停放")) and o.modifiers):
            o.hide_render = True
            log["masked"].append(o.name)
    if w.key == "north":
        # The round planter in front of the steps is separate from the six new square planters.
        for o in w.s.objects:
            if any(k in o.name for k in ("花池", "花坛", "树池", "花盆")):
                log.setdefault("planters", []).append(o.name)
        import north_contact67

        north_contact67.prepare(w)
    if w.key == "south":
        from street66 import bike

        tr = Track(w)
        for i in range(6):
            p, y = tr.at(594.8 + i * 1.06, -5.4)
            if hit(w.road, p.x, p.y) is None:
                z = floor_at(w, p.x, p.y)
                if z > -50:
                    bike(w, "blue" if i % 3 else "yellow", (p.x, p.y, z), y - 1.27 + 0.04 * i)
        # Continue the existing tree avenue past the clipping edge. No flat sky cards.
        for i in range(14):
            for side in (-1, 1):
                p, y = tr.at(636 + i * 6.55, side * (5.55 + 0.45 * sin(i)))
                z = hit(w.ground, p.x, p.y)
                if z is not None and hit(w.road, p.x, p.y) is None:
                    w.plant(p.x, p.y, z - 0.07, 1.16 + 0.13 * cos(i * 1.8), 6790 + i + side * 22)
    for color, col in getattr(w, "station", {}).items():
        names = [o.data.body for o in col.all_objects if o.type == "FONT" and "校名" in o.name]
        assert names == ["华南农业大学"] * 2 and not any(
            "校园圆徽" in o.name for o in col.all_objects
        ), names
        log["stock"][color] = names
        if color == "blue":
            T = M.Translation(fit66.BAR + V((0.057, 0, 0.144))) @ M.Rotation(radians(-12.5), 4, "Y")
            cover(w, col, None, (0, 0, 0))
            o = next(o for o in col.objects if o.name.startswith("R67 · 遮码盖"))
            o.matrix_basis = T @ o.matrix_basis
    for o in tuple(w.s.objects):
        if (
            o.instance_type != "COLLECTION"
            or o.instance_collection not in getattr(w, "station", {}).values()
            or o.hide_render
        ):
            continue
        if o.parent:
            continue
        p = o.location.copy()
        yaw = o.rotation_euler.z
        if w.key == "north" and north_contact67.park(w, o):
            log["parked"].append((o.name, round(o.location.z - p.z, 4)))
            continue
        pts = [p + V((cos(yaw), sin(yaw), 0)) * a for a in (-0.52, 0.52)]

        def support(q):
            z = floor_at(w, q.x, q.y)
            if w.key == "north" and 1204.6 < q.x < 1234.55 and 616.9 < q.y < 634.78:
                z = max(z, -1.665)
            return z

        a, c = map(support, pts)
        if min(a, c) < -50 or abs(a - c) > 0.11 or abs(p.z - (a + c) / 2) > 1.8:
            o.hide_render = True
            log["masked"].append(o.name)
            continue
        o.location.z = 0.5 * (a + c) + 0.002
        o.rotation_euler.y = -atan2(c - a, 1.04)
        log["parked"].append((o.name, round(o.location.z - p.z, 4)))
    treeline(w, log)
    classes(w)
    b.context.view_layer.update()


def treeline(w, log):
    # Discard only individually rooted street trees for which the trunk cylinder overlaps a road.
    from trim66 import centers

    center = centers.get(w.key, centers["pool"])
    culled = []
    for o in list(w.s.objects):
        if (
            o.hide_render
            or o.type != "MESH"
            or not o.name.startswith(
                ("G66 · 细叶榕", "常绿冠层 ·", "落羽杉 ·", "R66 · 小乔", "R66 · 棕榈型")
            )
        ):
            continue
        x, y, z = o.matrix_world.translation
        if hypot(x - center[0], y - center[1]) > 135:
            continue
        if any(
            hit(w.road, x + u, y + v) is not None
            for u, v in ((0, 0), (0.17, 0), (-0.17, 0), (0, 0.17), (0, -0.17))
        ):
            culled.append([o.name, x, y])
            o.hide_render = True
    log["trunks_on_road"] = culled
    if w.key == "deck":
        # Plant rooted mesh patches where the grade above the gutter is exposed.
        for j in range(46):
            x = -1362.33 + (j % 4) * 0.42
            y = 144 + j * 0.93
            z = hit(w.ground, x, y)
            if z is not None and hit(w.road, x, y) is None:
                w.eco.at("lrfg"[j % 4], x, y, z - 0.027, 0.96 + 0.18 * sin(j))
    if w.key == "lane":
        for o in w.s.objects:
            if o.name.startswith(("中心虚线", "车行中心虚线")):
                o.hide_render = True
        # Centre seam on a lighter composite roadway, not a yellow painted centerline.
        for m in w.road.data.materials:
            if not m or not m.use_nodes:
                continue
            b0 = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if b0 and b0.inputs["Base Color"].is_linked:
                a = b0.inputs["Base Color"]
                old = a.links[0].from_socket
                mix = m.node_tree.nodes.new("ShaderNodeMixRGB")
                mix.blend_type = "MIX"
                mix.inputs[0].default_value = 0.34
                mix.inputs[2].default_value = (0.246, 0.229, 0.211, 1)
                m.node_tree.links.new(old, mix.inputs[1])
                m.node_tree.links.new(mix.outputs[0], a)
