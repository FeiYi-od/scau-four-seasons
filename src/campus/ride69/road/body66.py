# SPDX-License-Identifier: GPL-3.0-only
"""Seated Yun / R66. Bike coordinates, metres: +X forward, +Y left, +Z up.

install(w) once after the original rider and helmet are installed.
look(w, yaw=-25, pitch=5, frame=f) turns both neck and head in degrees.
eye(w) and hat_pose(w) are expressed in w.rt space, including chassis tilt.
first_person(w, False) restores the entire head for external cameras.
The source rehearsal bike, original hands and stowed chin strap are not drawn.
"""

import math
from math import sin, cos, pi, radians
from pathlib import Path
from types import SimpleNamespace
import bpy
from mathutils import Matrix as M, Vector as V, Euler, Quaternion
from mathutils.bvhtree import BVHTree
import numpy as np
import rider66

D = bpy.data
X, Y, Z = (V(v) for v in ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)))
_ACTOR = "云 · 小蓝 · "
_HAT = "上午 ∙ 小蓝 · 头盔 · 可取"
_SACK = "上午 ∙ 小黄 · "
_ACTOR_NAMES = (
    "动作",
    "clothes",
    "shoes",
    "visible",
    "hair",
    "brows",
    "eyes",
    "teeth",
    "lashes",
    "眼镜",
    "罗纹领、肩缝和银杏",
    "颏带与插扣",
)
_PACK_NAMES = (
    "书包 · 可交接",
    "课间 · 书包软身",
    "上开口 · 双头拉链与朱橙绳",
    "前袋 · 银杏刺绣和拉链",
    "橙绳 · 摆轴",
    "前袋 · 朱橙拉绳",
    "随身杯 · 可抽离",
    "保温杯 · 砂面、旋盖与金属圈",
    "侧兜 · 松紧口与织带",
)
# eye, look-at and focal length in the local bike frame
SIDE = ((0.30, -3.88, 1.041), (-0.029, 0.0, 0.847), 41.0)
REAR = ((-2.88, -2.49, 1.48), (-0.09, 0.0, 0.934), 39.0)
BUCKLE = ((1.023, -1.296, 1.388), (-0.094, 0.0, 1.474), 67.0)
SHOES = ((0.505, -1.47, 0.432), (0.046, 0.0, 0.401), 62.0)


def _select(path, col):
    by_role = {n: _ACTOR + n for n in _ACTOR_NAMES}
    by_role.update({n: _SACK + n for n in _PACK_NAMES})
    by_role["hat"] = _HAT
    with D.libraries.load(str(path), link=False) as (src, dst):
        lost = set(by_role.values()) - set(src.objects)
        if lost:
            raise ValueError(("actor66.blend 缺少原对象", sorted(lost)))
        dst.objects = list(by_role.values())
    added = dict(zip(by_role, dst.objects))
    for role, obj in added.items():
        col.objects.link(obj)
        obj.name = "R66 · 云 · " + role
        obj.hide_viewport = False
        obj.hide_render = obj.type != "MESH"
        if obj.type == "MESH":
            obj.visible_camera = True
            obj.visible_glossy = True
            obj.visible_diffuse = True
            obj.visible_transmission = True
            obj.visible_shadow = True
    return added


def _mask_old_arms(skin, col):
    # The actor has separate skin islands for face/neck, arms and ankles.
    # In the original rest mesh neither neckline nor ankles crosses this cut.
    xyz = _coords(skin.data)
    old = (np.abs(xyz[:, 0]) > 0.168) & (xyz[:, 2] > 0.76)
    if old.sum() != 4098:
        raise ValueError(("云的腕臂拓扑不匹配", int(old.sum())))
    group = skin.vertex_groups.new(name="云 · 头颈与脚踝")
    group.add(np.flatnonzero(~old).tolist(), 1.0, "REPLACE")
    mask = skin.modifiers.new("双臂替换为试装解算", "MASK")
    mask.mode = "VERTEX_GROUP"
    mask.vertex_group = group.name
    mask.threshold = 0.5
    # Entire disconnected islands are removed before Catmull-Clark.
    skin.modifiers.move(len(skin.modifiers) - 1, 0)
    # Make the ankle islands camera-visible even with a virtual eye inside
    # the skull. Both copies use the same material, bone weights and keys.
    ankles = skin.vertex_groups.new(name="云 · 脚踝")
    ankles.add(np.flatnonzero(xyz[:, 2] < 0.5).tolist(), 1.0, "REPLACE")
    isolate = skin.modifiers.new("头颈与脚踝独立显隐", "MASK")
    isolate.mode = "VERTEX_GROUP"
    isolate.vertex_group = ankles.name
    isolate.threshold = 0.5
    isolate.invert_vertex_group = True
    skin.modifiers.move(len(skin.modifiers) - 1, 1)
    foot = skin.copy()
    foot.name = "R66 · 云 · 脚踝"
    col.objects.link(foot)
    foot.modifiers[1].invert_vertex_group = False
    return foot


def _coords(mesh):
    a = np.empty(len(mesh.vertices) * 3, "f")
    mesh.vertices.foreach_get("co", a)
    return a.reshape((-1, 3)).astype(float)


def _local_mesh(obj, root):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    t = np.asarray(root.matrix_world.inverted_safe() @ ev.matrix_world)
    v = _coords(ev.data) @ t[:3, :3].T + t[:3, 3]
    return v, [tuple(p.vertices) for p in ev.data.polygons]


def _tree(obj, root):
    v, f = _local_mesh(obj, root)
    return BVHTree.FromPolygons(v.tolist(), f), v


def _parent(obj, par, pose):
    obj.parent = par
    obj.parent_type = "OBJECT"
    obj.matrix_parent_inverse = M.Identity(4)
    obj.matrix_basis = pose


def _anchor(col, root, name, pose):
    obj = D.objects.new("R66 · 云 · " + name, None)
    col.objects.link(obj)
    obj.empty_display_size = 0.025
    _parent(obj, root, pose)
    return obj


def _freeze(s, rig):
    # Use the same frame as R64's original upperarm solve, independent of
    # the frame at which the new district is being assembled.
    f, sub = s.frame_current, s.frame_subframe
    s.frame_set(1)
    bpy.context.view_layer.update()
    ev = rig.evaluated_get(bpy.context.evaluated_depsgraph_get())
    pose = {p.name: p.matrix_basis.copy() for p in ev.pose.bones}
    rig.animation_data_clear()
    for p in rig.pose.bones:
        p.rotation_mode = "QUATERNION"
        p.matrix_basis = pose[p.name]
    if (f, sub) != (1, 0.0):
        s.frame_set(f, subframe=sub)
    bpy.context.view_layer.update()


def _join_arms(w, actor):
    # R64 solves each elbow against these exact shoulders. The free hem
    # tracks the solved upper arm, even when handlebars turn about a tilted axis.
    errors = {}
    for side, parts in w.parts.items():
        b = actor.rig.pose.bones["upperarm_" + side.lower()]
        at = actor.rig.matrix_local @ b.head
        errors[side] = (at - V(parts["root"]["shoulder"])).length
        track = b.constraints.new("DAMPED_TRACK")
        track.name = "跟随冰袖 · 肩至肘"
        track.target = parts["armature"]
        track.subtarget = "肘至肩"
        track.head_tail = 0.0
        track.track_axis = "TRACK_Y"
    bpy.context.view_layer.update()
    if max(errors.values()) > 0.001:
        raise ValueError(("R64 肩点与原型不一致", errors))
    return errors


def _wear_helmet(w, a):
    # The R60 head-bone offset includes the measured lean and pad clearance.
    # Duplicate only the outer shell, live crown detail and liner of THIS
    # bike. The original basket helmet stays independent for the pickup.
    worn = []
    for source in tuple(w.hat.children):
        if source.type != "MESH":
            continue
        o = source.copy()
        o.name = "R66 · 已戴 · " + source.name
        a.col.objects.link(o)
        o.parent = a.helmet
        o.matrix_parent_inverse = source.matrix_parent_inverse.copy()
        o.matrix_basis = source.matrix_basis.copy()
        o.hide_render = False
        o.hide_viewport = False
        o.visible_shadow = True
        o.visible_glossy = True
        worn.append(o)
    if len(worn) < 2 or a.helmet.parent != a.rig:
        raise ValueError(("头盔装配异常", [o.name for o in worn]))
    a.shell = worn
    a.buckle = a.objs["颏带与插扣"]
    a.head_parts = worn + [
        a.objs[k]
        for k in ("visible", "hair", "brows", "eyes", "lashes", "teeth", "眼镜", "颏带与插扣")
    ]


def first_person(w, enabled=True):
    """Primary visibility only. All face, lenses, helmet, hair and buckle
    surfaces remain present for reflections, indirect light and shadows.
    The jersey, harness, knees, footwear and both hands are always visible.
    """
    a = w.actor66
    for o in a.head_parts:
        o.visible_camera = not enabled
    a.pov = bool(enabled)


def look(w, yaw=0.0, pitch=0.0, roll=0.0, frame=None):
    """Positive yaw looks left. Positive pitch looks down. Delta in degrees
    from the donor's resting gaze. No camera changes or frame handlers.
    """
    a = w.actor66
    delta = Euler(tuple(map(radians, (roll, pitch, yaw))), "XYZ").to_quaternion()
    near = Quaternion().slerp(delta, 0.402)
    for k, rotation in (("neck_01", near), ("head", near.inverted() @ delta)):
        base, axes = a.neutral[k]
        bone = a.rig.pose.bones[k]
        value = base @ axes.inverted() @ rotation @ axes
        if value.dot(bone.rotation_quaternion) < 0.0:
            value.negate()
        bone.rotation_quaternion = value
        if frame is not None:
            bone.keyframe_insert("rotation_quaternion", frame=frame, group="头颈联动")
    bpy.context.view_layer.update()
    return eye(w)


def eye(w):
    """Live binocular centre in metres, relative to w.rt."""
    a = w.actor66
    head = a.rig.pose.bones["head"]
    return (
        w.body.matrix_local @ a.base.matrix_local @ a.rig.matrix_local @ head.matrix @ a.eye_in_bone
    )


def hat_pose(w):
    """Return worn helmet root matrix relative to w.rt, with original scale."""
    return w.rt.matrix_world.inverted_safe() @ w.actor66.helmet.matrix_world


def diagnostic(w, view=SIDE):
    """Opt-in side / rear / buckle / shoes review after w.move()."""
    first_person(w, False)
    cam = w.camera("云 · 骑姿复核")
    p, q, mm = view
    aim = V(q) - V(p)
    T = w.rt.matrix_world @ M.Translation(V(p)) @ aim.to_track_quat("-Z", "Y").to_matrix().to_4x4()
    w.point(T, mm, aim.length, 8.0)
    return cam


def _fabric(name, rgb, rough, sheen):
    m = rider66._mat(name, rgb, rough)
    nt = m.node_tree
    bs = rider66._shader(m).inputs
    bs["Sheen Weight"].default_value = sheen
    bs["Sheen Roughness"].default_value = 0.711
    co = rider66._node(nt, "TexCoord", -1890, 30).outputs["Object"]
    cloth = rider66._noise(nt, co, 1120.0, 2.1, 220)
    rider66._grain(nt, bs, cloth, 0.00014, 0.34)
    return m


def _envelope(tree, pivot, normal, across, width, limit=0.345):
    # Distances from an axis inside the shirt. An outward ray alone would
    # catch the wrong side of a double-fold, so solve from the outside in.
    h = []
    for du in (-1.0, -0.55, 0.0, 0.55, 1.0):
        origin = pivot + across * (du * width) + normal * limit
        hit, _, _, distance = tree.ray_cast(origin, -normal, limit)
        if hit is not None:
            h.append(limit - distance)
    return max(h, default=0.08)


def _smooth_cover(series):
    a = np.array(series, float)
    for _ in range(18):
        a[1:-1] = np.maximum(a[1:-1], (a[:-2] + a[2:]) * 0.5 - 0.00026)
    return a


def _back_fit(tree):
    # Trace actual posterior garment vertices, allowing for the loaded
    # daypack's 73 mm depth and the real forward lean of the seated spine.
    start = 0.914
    samples = []
    for z in np.arange(start, 1.305, 0.017):
        for y in (-0.062, -0.031, 0.0, 0.031, 0.062):
            p, _, _, _ = tree.ray_cast(V((-0.84, y, z)), X, 0.85)
            if p is not None and p.x < -0.18:
                samples.append((p.x, p.z))
    if len(samples) < 10:
        raise ValueError("骑手后背未命中")
    back = np.asarray(samples)
    m = np.clip(np.polyfit(back[:, 1] - start, back[:, 0], 1)[0], 0.19, 0.37)
    tilt = math.atan(float(m))
    offset = np.min(back[:, 0] - m * (back[:, 1] - start)) - 0.081 / cos(tilt)
    return V((float(offset), 0.0, start)), tilt


def _ribbon(mesh, points, guides, widths, thick, mat, edge, thread):
    """A rolled edge and a pair of stitching lines along a padded strap."""
    rows = []
    for i, (p, guide, w) in enumerate(zip(points, guides, widths)):
        t = (points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]).normalized()
        n = (guide - t * guide.dot(t)).normalized()
        axis = n.cross(t).normalized()
        row = [
            1000.0 * (p + axis * (w * x) + n * (thick * y))
            for x, y in (
                (-0.82, -0.97),
                (0.82, -0.97),
                (0.985, -0.58),
                (1.0, 0.23),
                (0.88, 0.81),
                (0.58, 0.97),
                (0.0, 1.09),
                (-0.58, 0.97),
                (-0.88, 0.81),
                (-1.0, 0.23),
                (-0.985, -0.58),
            )
        ]
        rows.append(row)
    mesh.grid(rows, mat)
    for i in (4, 8):
        line = [v[i] for v in rows]
        mesh.tube(line, 0.96 if thick > 0.004 else 0.68, edge, 7)
        inner = [v[i].lerp(v[6], 0.15) for v in rows]
        for a, b in zip(inner, inner[1:]):
            count = max(1, int((b - a).length / 4.3))
            for j in range(count):
                mesh.tube([a.lerp(b, j / count), a.lerp(b, (j + 0.62) / count)], 0.314, thread, 5)


def _drape(tree, path, guides, spans):
    # Roll each strap across the slope of the deltoid. Sampling only the
    # highest point leaves the opposite piping visibly above the shirt.
    section, out, tilt = [], [], []
    for i, (p, g, w) in enumerate(zip(path, guides, spans)):
        t = (path[min(i + 1, len(path) - 1)] - path[max(0, i - 1)]).normalized()
        n = (g - t * g.dot(t)).normalized()
        axis = n.cross(t)
        h = []
        for du in (-0.84, -0.42, 0.0, 0.42, 0.84):
            pos = p + axis * (w * du) + n * 0.021
            hit, _, _, d = tree.ray_cast(pos, -n, 0.079)
            if hit is not None:
                h.append((w * du, 0.021 - d))
        section.append(h)
        out.append((n, axis))
        m = (h[-1][1] - h[0][1]) / (h[-1][0] - h[0][0]) if len(h) > 2 else 0.0
        tilt.append(max(-0.93, min(0.93, m)))
    slope = np.asarray(tilt)
    for _ in range(5):
        slope[1:-1] = (slope[:-2] + slope[2:]) * 0.25 + slope[1:-1] * 0.5
    adjust = [
        max((v - x * m for x, v in h), default=-0.0065) + 0.0063 * math.hypot(1.0, m)
        for h, m in zip(section, slope)
    ]
    delta = np.clip(_smooth_cover(adjust), -0.021, 0.004)
    for i, ((n, axis), m, off) in enumerate(zip(out, slope, delta)):
        f = min(1.0, max(0.0, (i - 5) / 6.0))
        path[i] = path[i] + n * float(f * off)
        guides[i] = (n - axis * float(f * m)).normalized()


def _wear_sack(a, tree):
    origin, tilt = _back_fit(tree)
    # Turn the emblem, bottle and front pocket outwards. Keep their original
    # relative transforms. The folded basket straps are never imported.
    front = V((cos(tilt), 0.0, -sin(tilt)))
    up = V((sin(tilt), 0.0, cos(tilt)))
    T = M.Translation(origin) @ M.Rotation(tilt, 4, "Y") @ M.Rotation(pi, 4, "Z")
    bag = a.objs["书包 · 可交接"]
    bag.animation_data_clear()
    _parent(bag, a.base, T)
    a.pack = bag
    mesh = rider66._Parts()
    cloth = _fabric("肩带 · 墨蓝斜纹", (0.016, 0.031, 0.059), 0.694, 0.24)
    pipe = _fabric("肩带 · 双层包边", (0.039, 0.067, 0.098), 0.62, 0.17)
    thread = _fabric("肩带 · 明线", (0.171, 0.222, 0.246), 0.553, 0.12)
    slider = rider66._mat("肩带 · 梯扣", (0.023, 0.028, 0.036), 0.382, 0.18)
    alloy = rider66._mat("肩带 · 氧化合金", (0.191, 0.204, 0.218), 0.361, 0.73)
    mm = lambda points: [1000.0 * v for v in points]
    # Rebuild the back handle with room for the neck and the moving helmet.
    arch = [
        origin + front * 0.039 + Y * (0.046 * cos(pi * u)) + up * (0.366 + 0.051 * sin(pi * u))
        for u in np.linspace(0.0, 1.0, 29)
    ]
    _ribbon(mesh, arch, [front] * len(arch), [0.0083] * len(arch), 0.0018, cloth, pipe, thread)
    for sign in (-1.0, 1.0):
        out = Y * sign
        # Padded bolsters touch the garment behind the shoulder blades.
        cushion = []
        for h in np.linspace(0.049, 0.341, 31):
            center = origin + up * h + out * 0.041
            pt, _, _, _ = tree.ray_cast(center, front, 0.25)
            gap = (pt - center).dot(front) if pt is not None else 0.087
            depth = min(0.114, max(0.076, gap - 0.0008))
            half = max(0.007, (depth - 0.058) * 0.5)
            r = 0.026 * (0.64 + 0.36 * max(0.0, sin(pi * (h - 0.049) / 0.292)) ** 0.5)
            cushion.append(
                mm(
                    [
                        center + front * (0.058 + half + half * cos(q)) + Y * (r * sin(q))
                        for q in np.linspace(0.0, 2 * pi, 16, endpoint=False)
                    ]
                )
            )
        mesh.grid(cushion, cloth)
        # Cross the actual shoulder through a series of transverse five-ray
        # samples. The larger clearance at the outer edge accounts for trim.
        pivots, normals, spans, radius = [], [], [], []
        for u in np.linspace(0.0, 1.0, 66):
            theta = 2.94 - 3.30 * u
            side = 0.064 + 0.045 * sin(pi * u) ** 1.38 + 0.044 * u * u
            p = origin + up * 0.302 + front * 0.211 + out * side
            n = front * cos(theta) + up * sin(theta)
            width = 0.0165 + 0.0078 * sin(pi * u) ** 1.35
            r = _envelope(tree, p, n, Y, width, 0.222 if theta < 0.0 else 0.345)
            pivots.append(p)
            normals.append(n)
            spans.append(width)
            radius.append(max(0.096, r + 0.0082))
        path = [p + n * float(r) for p, n, r in zip(pivots, normals, _smooth_cover(radius))]
        root = origin + up * 0.355 + out * 0.066 + front * 0.042
        for i in range(5):
            path[i] = root.lerp(path[5], i / 5.0)
        for _ in range(4):
            path[2:11] = [
                path[i].lerp(path[i - 1].lerp(path[i + 1], 0.5), 0.60) for i in range(2, 11)
            ]
        _drape(tree, path, normals, spans)
        _ribbon(mesh, path, normals, spans, 0.00585, cloth, pipe, thread)
        # The lower webbing wraps the ribs, passes through the adjuster and
        # ends on the reinforcement patch at the bottom back corner.
        p0 = path[-1]
        n0 = normals[-1]
        d = (path[-1] - path[-2]).normalized()
        across = n0.cross(d).normalized()
        width = 0.0182
        for k in (-1.0, 1.0):
            mesh.tube(
                mm([p0 + d * q + across * (width * k) for q in (-0.006, 0.035)]), 2.34, slider, 9
            )
        for u in (-0.006, 0.0145, 0.035):
            mesh.tube(mm([p0 + d * u + across * q for q in (-width, width)]), 2.52, slider, 9)
        mesh.tube(
            mm([p0 + d * 0.0145 + across * q + n0 * 0.002 for q in (-0.009, 0.009)]), 0.94, alloy, 8
        )
        ret, nr, rr = [], [], []
        for t in np.linspace(0.0, 1.0, 57):
            theta = 0.882 + 1.918 * t
            z = 0.197 - 0.134 * t + 0.006 * sin(2 * pi * t)
            p = origin + up * z + front * 0.214
            n = front * cos(theta) + out * sin(theta)
            r = _envelope(tree, p, n, up, 0.014, 0.28)
            ret.append(p)
            nr.append(n)
            rr.append(max(0.086, r + 0.00415))
        route = [p + n * float(r) for p, n, r in zip(ret, nr, _smooth_cover(rr))]
        anchor = origin + up * 0.049 + out * 0.089 + front * 0.046
        for j in range(6):
            route[-j - 1] = anchor.lerp(route[-7], j / 6.0)
        p1 = p0 + d * 0.013 + n0 * 0.003
        p2 = p0 + d * 0.039 + n0 * 0.002
        lead = [p1, p2]
        for t in (0.25, 0.5, 0.75):
            lead.append(p2.lerp(route[0], t) + front * (0.008 * sin(pi * t)))
        for _ in range(6):
            route[-11:-2] = [
                route[i].lerp(route[i - 1].lerp(route[i + 1], 0.5), 0.62) for i in range(-11, -2)
            ]
        guides = [n0.lerp(nr[0], t).normalized() for t in (0.0, 0.10, 0.36, 0.62, 0.87)]
        route = lead + route
        _ribbon(mesh, route, guides + nr, [0.0136] * len(route), 0.00198, cloth, pipe, thread)
        tail = [
            p1 + n0 * (0.007 + 0.007 * sin(pi * u)) + d * (0.061 * u) - out * (0.007 * u * u)
            for u in np.linspace(0.0, 1.0, 12)
        ]
        _ribbon(mesh, tail, [n0] * len(tail), [0.0132] * len(tail), 0.0018, pipe, cloth, thread)
    a.harness = mesh.emit("云 · 骑行肩带、背垫和梯扣", a.col, a.base)
    return {"origin": list(origin), "tilt_degrees": math.degrees(tilt)}


def _give_ease(obj, rig):
    """Give the cotton hem room over the compression sleeve. Move both
    the stitched trim and its underlying surface in the same rest frame."""
    v = _coords(obj.data)
    for side in ("l", "r"):
        bone = rig.data.bones["upperarm_" + side]
        start = np.asarray(bone.head_local)
        direction = np.asarray((bone.tail_local - bone.head_local).normalized())
        length = (v - start) @ direction
        radial = v - start - length[:, None] * direction
        r = np.linalg.norm(radial, axis=1)
        mask = (
            (length > 0.074)
            & (length < 0.175)
            & (r < 0.083)
            & (v[:, 0] * np.sign(start[0]) > 0.168)
        )
        strength = rider66._smooth((length[mask] - 0.074) / 0.047)
        strength *= rider66._smooth((0.083 - r[mask]) / 0.018)
        push = strength * np.maximum(0.0014, 0.0498 - r[mask])
        v[mask] += radial[mask] * (push / np.maximum(0.005, r[mask]))[:, None]
    obj.data.vertices.foreach_set("co", v.astype("f").ravel())
    obj.data.update()


def _support(w, a):
    """Seat/contact check in bicycle space, independent of district origin."""
    saddle = next(o for o in w.bike.all_objects if "皮纹单座" in o.name)
    seat, _ = _tree(saddle, a.base)
    garment = a.objs["clothes"]

    def contacts(v):
        chosen = np.flatnonzero(
            (v[:, 2] < 0.837)
            & (v[:, 2] > 0.733)
            & (v[:, 0] < -0.084)
            & (v[:, 0] > -0.45)
            & (abs(v[:, 1]) < 0.135)
        )
        result = {}
        for index in chosen:
            x, y, z = v[index]
            pt = seat.ray_cast(V((x, y, 0.909)), -Z, 0.214)[0]
            if pt is not None:
                result[int(index)] = float(z - pt.z)
        return result

    v, _ = _local_mesh(garment, a.base)
    # R60 already models compression. Close the small residual air gap
    # on each side of the rolled saddle without changing leg kinematics.
    gaps = contacts(v)
    modifier = None
    if gaps and len(v) == len(garment.data.vertices):
        group = garment.vertex_groups.new(name="坐垫 · 后缘贴合")
        for i, gap in gaps.items():
            if not 0.0011 < gap < 0.041:
                continue
            delta = min(0.011, gap - 0.00086) * min(1.0, (0.041 - gap) / 0.018)
            group.add([i], float(delta / 0.012), "REPLACE")
        modifier = garment.modifiers.new("软鞍与牛仔布接触", "DISPLACE")
        modifier.vertex_group = group.name
        modifier.mid_level = 0.0
        modifier.direction = "Z"
        modifier.space = "LOCAL"
        modifier.strength = -0.012
        where = next((j for j, m in enumerate(garment.modifiers) if m.type == "SUBSURF"), None)
        if where is not None:
            garment.modifiers.move(len(garment.modifiers) - 1, where)
    shoes = a.objs["shoes"]
    for o in (garment, shoes):
        for m in o.modifiers:
            if m.type == "SUBSURF":
                m.levels = m.render_levels
    bpy.context.view_layer.update()
    if modifier is not None:
        # At render subdivision the seat rim can sit between the original
        # denim vertices. Solve the largest safe compression from every
        # subdivided contact. Z-only displacement leaves the XY hits fixed.
        trial, _ = _local_mesh(garment, a.base)
        trial_gaps = contacts(trial)
        modifier.strength = 0.0
        bpy.context.view_layer.update()
        rest, _ = _local_mesh(garment, a.base)
        ids = np.fromiter(trial_gaps, dtype=int)
        dz = rest[ids, 2] - trial[ids, 2]
        free = np.fromiter(trial_gaps.values(), dtype=float) - 0.00015
        valid = dz > 0.00002
        factor = 1.0
        if np.any(valid):
            factor = float(np.clip(1.0 + np.min(free[valid] / dz[valid]), 0.0, 1.0))
        modifier.strength = -0.012 * factor
        bpy.context.view_layer.update()
    deck = next(o for o in w.bike.all_objects if "低跨踏板" in o.name)
    floor, _ = _tree(deck, a.base)
    v, _ = _local_mesh(shoes, a.base)
    sole_gaps = []
    for side in (1, -1):
        touch = []
        for x, y, z in v[(v[:, 1] * side > 0.0) & (v[:, 2] < 0.327)]:
            if -0.105 < x < 0.203 and abs(y) < 0.108:
                pt = floor.ray_cast(V((x, y, 0.335)), -Z, 0.064)[0]
                if pt is not None:
                    touch.append(float(z - pt.z))
        if not touch:
            raise ValueError("鞋底未进入踏板覆盖区")
        sole_gaps.append(round(min(touch) * 1000.0, 3))
    tree, v = _tree(garment, a.base)
    gaps = contacts(v)
    seat_gap = round(min(gaps.values()) * 1000.0, 3) if gaps else None
    return tree, {"sole_gap_mm": sole_gaps, "saddle_gap_mm": seat_gap}


def install(w):
    """Populate w.arms with the original clothed rig, fitted pack and worn
    version of the enhanced bike helmet. All three follow chassis, not fork.
    """
    if getattr(w, "actor66", None) is not None:
        return w.actor66
    path = Path(w.assets) / "actor66.blend"
    col = D.collections.new("R66 · 云 · 骑行全身")
    w.arms.children.link(col)
    items = _select(path, col)
    anchor = _anchor(col, w.body, "后轮相对基准", M.Translation(-V(w.desc["rear"])))
    rig = items["动作"]
    _parent(rig, anchor, M.Rotation(-pi * 0.5, 4, "Z"))
    _freeze(w.s, rig)
    a = SimpleNamespace(col=col, objs=items, base=anchor, rig=rig, helmet=items["hat"])
    a.ankles = _mask_old_arms(items["visible"], col)
    _give_ease(items["clothes"], rig)
    _give_ease(items["罗纹领、肩缝和银杏"], rig)
    errors = _join_arms(w, a)
    _wear_helmet(w, a)
    a.neutral = {}
    for k in ("neck_01", "head"):
        bone = rig.pose.bones[k]
        a.neutral[k] = (
            bone.rotation_quaternion.copy(),
            (rig.matrix_local @ bone.matrix).to_quaternion(),
        )
    # Use the actual centres of the two eyeballs, before pose transforms.
    eyes = _coords(items["eyes"].data)
    centers = []
    for sign in (-1.0, 1.0):
        v = eyes[eyes[:, 0] * sign > 0.0]
        centers.append((v.min(0) + v.max(0)) * 0.5)
    a.eye_in_bone = rig.data.bones["head"].matrix_local.inverted_safe() @ V(
        np.mean(centers, axis=0)
    )
    bpy.context.view_layer.update()
    torso, measured = _support(w, a)
    measured["pack"] = _wear_sack(a, torso)
    w.actor66 = a
    first_person(w)
    bpy.context.view_layer.update()
    measured["upper_arm_error_mm"] = {k: round(v * 1000.0, 4) for k, v in errors.items()}
    measured["eye"] = list(eye(w))
    measured["hat"] = list(hat_pose(w).translation)
    measured["meshes"] = sum(o.type == "MESH" for o in col.all_objects)
    w.report["actor66"] = measured
    print("ACTOR66", measured, flush=True)
    return a
