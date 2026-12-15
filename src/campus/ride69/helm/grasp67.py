# SPDX-License-Identifier: GPL-3.0-only
"""Temporary pickup and buckle poses, using the R64 hands on the two R67 close-ups."""

from pathlib import Path
import numpy as np
from math import radians
import bmesh
import bpy as b
from mathutils import Matrix as M, Vector as V, Quaternion
from profile67 import ease
from world66 import install


def _co(key):
    points = np.empty((len(key.data), 3), "f")
    key.data.foreach_get("co", points.ravel())
    return points


def prepare(w, shot):
    """Install relative hand shapes only in this shot's working copy."""
    b.context.view_layer.update()
    asset = Path(__file__).with_suffix(".npz")
    with np.load(asset, allow_pickle=False) as data:
        for side, part in w.parts.items():
            root = part["root"]
            root.parent = w.hat if shot == "lift" else w.rt
            root.matrix_parent_inverse = M.Identity(4)
            root.rotation_mode = "QUATERNION"
            prefix = shot + side
            rot = M(data[prefix + "rot"].tolist()).to_quaternion()
            at = V(data[prefix + "wrist"])
            part["grasp67"] = (rot, at)
            part["release67"] = []
            for role in ("skin", "nails"):
                obj = part[role]
                basis = _co(obj.data.shape_keys.key_blocks[0])
                pose = obj.shape_key_add(
                    name="取盔 · 托住" if shot == "lift" else "颏扣 · 对捏", from_mix=True
                )
                old = _co(pose)
                target = data[prefix + role] * 0.00001 + np.array(root["wrist"])
                n = len(target)
                if n > len(old) or (role == "nails" and n != len(old)):
                    raise ValueError("R64 手部顶点数不匹配")
                shift = target - old[:n]
                if role == "skin":
                    k = data[prefix + "keep"]
                    shift[k == 0] = 0
                    # Ease the armature influence through the wrist, ending before the palm.
                    co = np.empty((len(basis), 3), "f")
                    obj.data.attributes["腕掌坐标"].data.foreach_get("vector", co.ravel())
                    blend = np.clip((0.034 - co[:n, 1]) / 0.084, 0, 1)
                    if shot == "lift":
                        wrist = np.asarray(root["wrist"])
                        axis = np.asarray(root["elbow"]) - wrist
                        axis /= np.linalg.norm(axis)
                        axial = (basis[:n] - wrist) @ axis
                        # The wrist joint bends between the palm heel and forearm.
                        # The watch and wrist cuff both ride on the forearm.
                        local = np.clip((axial + 0.037) / 0.048, 0.0, 1.0)
                        hold = np.clip((0.032 - co[:n, 1]) / 0.024, 0.0, 1.0)
                        blend = np.maximum(blend, local * hold)
                        if side == "R":
                            sleeve = part["sleeve"]
                            # Only the first 3.4 mm of the ribbed edge have mixed weights.
                            fibres = np.empty((len(sleeve.data.vertices), 3), "f")
                            sleeve.data.attributes["纤维方向"].data.foreach_get(
                                "vector", fibres.ravel()
                            )
                            hem = np.flatnonzero(fibres[:, 2] < 22.0).tolist()
                            sleeve.vertex_groups["握把基准"].add(hem, 0.0, "REPLACE")
                            sleeve.vertex_groups["腕至肘"].add(hem, 1.0, "REPLACE")
                    blend = np.rint(blend * 100).astype(int)
                    for u in np.unique(blend):
                        ids = np.flatnonzero(blend == u).tolist()
                        obj.vertex_groups["握把基准"].add(ids, 1.0 - u * 0.01, "REPLACE")
                        obj.vertex_groups["腕至肘"].add(ids, u * 0.01, "REPLACE")
                    # R64's covered forearm is 22 rings plus one end cap. Allow
                    # another 2 mm beneath the sewn sleeve around a flexed elbow.
                    if len(basis) - n == 881:
                        rings = basis[n:-1].reshape(22, 40, 3)
                        axis = rings.mean(axis=1, keepdims=True)
                        radial = rings - axis
                        taper = np.interp(np.arange(22), [0, 4, 16, 21], [0.0, 0.002, 0.002, 0.0])
                        rings -= (
                            taper[:, None, None]
                            * radial
                            / np.maximum(1.0e-6, np.linalg.norm(radial, axis=2, keepdims=True))
                        )
                basis[:n] += shift
                pose.data.foreach_set("co", basis.ravel())
                pose.value = 1.0
                opened = obj.shape_key_add(name="放松指节", from_mix=False)
                gap = _co(obj.data.shape_keys.key_blocks[0])
                gap[:n] += data[prefix + role + "d"] * 0.00001
                opened.data.foreach_set("co", gap.ravel())
                part["release67"].append(opened)
                obj.data.update()


def relax(part, amount, frame):
    for key in part["release67"]:
        key.value = amount
        if frame:
            key.keyframe_insert("value", frame=frame)


def place(part, at, frame, key):
    root = part["root"]
    rot = part["grasp67"][0]
    if root.rotation_quaternion.dot(rot) < 0:
        rot = -rot
    root.rotation_quaternion = rot
    root.location = at - rot @ V(root["wrist"])
    key(root, frame)


def clasp(w, buck, hat, eye, t, f, frame, key, link):
    goal = eye + V((-0.013, 0, -0.151))
    close = ease(2, 14, f)
    release = ease(15, 21, f)
    for o, strap, sg in buck:
        c = goal + V(
            (
                0.018 * (1.0 - ease(6, 14, f)),
                sg * (0.01315 + 0.046 * (1.0 - close)),
                -0.011 * (1.0 - t),
            )
        )
        o.location = c
        key(o, frame)
        route = [
            hat @ V((-0.028, 0.10165 * sg, -0.0471)),
            eye + V((-0.086, 0.107 * sg, -0.059)),
            eye + V((-0.070, 0.075 * sg, -0.096)),
            eye + V((-0.050, 0.056 * sg + 0.020 * sg * (1.0 - close), -0.125)),
            c + V((-0.009, 0.010 * sg, 0)),
        ]
        for obj, a, d in zip(strap, route, route[1:]):
            link(obj, a, d, frame)
        side = "L" if sg == 1 else "R"
        part = w.parts[side]
        root = part["root"]
        relax(part, ease(15, 19, f), frame)
        place(
            part,
            c
            + part["grasp67"][1]
            + V((0.085 * release, 0.052 * sg * release, -0.048 * release * release)),
            frame,
            key,
        )
        inv = root.matrix_basis.inverted_safe()
        shoulder = w.body.matrix_local @ M.Translation(-install.REAR) @ V(root["shoulder"])
        wrist = V(root["wrist"])
        axis = V(root["elbow"]) - wrist
        pole = (wrist + axis).lerp(inv @ V((0.055, sg * 0.40, 1.217)), 0.42)
        install.solve_reach(w.parts, side, inv @ shoulder, pole, frame=frame)
    return goal


def buckle(g, sg, mat, red):
    """A real receiving channel for the original 14 × 5 mm tongue."""
    if sg == -1:
        g.box((0, 0, 0), (0.023, 0.026, 0.012), mat)
        g.box((0, 0.017, 0), (0.014, 0.013, 0.005), mat)
    else:
        for sign in (-1, 1):
            g.box((0, 0, sign * 0.0046), (0.023, 0.026, 0.0028), mat)
            g.box((sign * 0.00965, 0, 0), (0.0037, 0.026, 0.0064), mat)
        g.box((0, 0.0065, 0), (0.0156, 0.013, 0.0064), mat)
        g.box((0.010, 0, 0), (0.004, 0.014, 0.007), red)


# Parameterize the same reach with a continuous speed, slowing the close pass.
def _curve(rows, f):
    if f <= rows[0][0]:
        return rows[0][1]
    if f >= rows[-1][0]:
        return rows[-1][1]
    for (start, a, da), (end, b, db) in zip(rows, rows[1:]):
        if f <= end:
            n = end - start
            t = (f - start) / n
            return (
                a
                + (b - a) * t * t * (3.0 - 2.0 * t)
                + n * t * (1.0 - t) * (da * (1.0 - t) - db * t)
            )


def movement(f):
    if f <= 5.0 or f >= 30.0:
        return f
    return _curve(
        (
            (5.0, 5.0, 1.0),
            (9.0, 10.20, 1.40),
            (11.0, 12.98, 1.28),
            (14.0, 15.85, 0.62),
            (17.0, 17.85, 0.73),
            (20.0, 20.0, 0.69),
            (24.0, 22.65, 0.70),
            (26.0, 24.2, 0.91),
            (28.0, 26.70, 1.52),
            (30.0, 30.0, 1.43),
        ),
        f,
    )


def nod(t):
    return _curve(
        (
            (6.0, -107.0, 0.0),
            (9.0, -106.5, 0.6),
            (11.0, -102.0, 4.4),
            (13.0, -87.7, 9.2),
            (15.0, -68.6, 9.7),
            (17.0, -50.1, 8.0),
            (19.0, -34.8, 7.8),
            (21.0, -18.6, 8.4),
            (23.0, -1.3, 8.2),
            (24.8, 6.4, 0.0),
            (28.0, 0.0, -1.4),
            (31.0, -2.0, 0.0),
        ),
        t,
    )


SHOULDER = V((-0.1607055664, 0.0, 1.295))


def shirt(w):
    a = w.actor66
    w.upper67 = []
    for name in ("clothes", "罗纹领、肩缝和银杏"):
        src = a.objs[name]
        o = src.copy()
        o.name = "取盔 · " + name
        if name == "clothes":
            o.data = src.data.copy()
            # Remove only the separate trouser island from this copy.
            bm = bmesh.new()
            bm.from_mesh(o.data)
            visited = set()
            todo = [min(bm.verts, key=lambda v: v.co.z)]
            while todo:
                q = todo.pop()
                if q in visited:
                    continue
                visited.add(q)
                todo.extend(e.other_vert(q) for e in q.link_edges)
            if len(visited) != 886:
                raise ValueError(("原角色上衣拓扑已变", len(visited)))
            bmesh.ops.delete(bm, geom=list(visited), context="VERTS")
            bm.to_mesh(o.data)
            bm.free()
            o.data.update()
        w.arms.objects.link(o)
        w.upper67.append(o)
    a.base.rotation_mode = "QUATERNION"
    w.orig_shoulder67 = {
        s: a.rig.matrix_local @ a.rig.pose.bones["upperarm_" + s.lower()].head.copy()
        for s in ("L", "R")
    }

    w.clavs67 = {}
    for side in ("L", "R"):
        clav = a.rig.pose.bones["clavicle_" + side.lower()]
        axes = (a.rig.matrix_local @ clav.matrix).to_quaternion()
        w.clavs67[side] = (
            clav,
            clav.rotation_quaternion.copy(),
            axes,
            a.rig.matrix_local @ clav.head.copy(),
        )
    left = w.parts["L"]
    ctrl = b.data.objects.new("取盔 · 左腕转向", None)
    w.arms.objects.link(ctrl)
    ctrl.parent = w.hat
    ctrl.rotation_mode = "QUATERNION"
    ctrl.empty_display_size = 0.018
    left["root"].parent = ctrl
    pose = left["grasp67"][0]
    left["root"].rotation_quaternion = pose
    left["root"].location = -(pose @ V(left["root"]["wrist"]))
    with np.load(Path(__file__).with_suffix(".npz"), allow_pickle=False) as data:
        left["basket67"] = (ctrl, data["basket_turn"], data["basket_wrist"])


def body(w, f, frame, key):
    settle = ease(26, 31, f)
    x = 0.483 - 0.460 * ease(10, 19, f) - 0.144 * ease(16, 24, f) - 0.0397 * settle
    z = (
        1.271
        + 0.078 * ease(7, 15, f)
        + 0.045 * (ease(8, 12, f) - ease(13, 17, f))
        + 0.046 * ease(17, 25, f)
        - 0.100 * settle
    )
    bend = 75.0 * (1.0 - ease(8, 18, f))
    center = V((x, 0.0, z))
    T = M.Translation(center) @ M.Rotation(radians(bend), 4, "Y") @ M.Translation(-SHOULDER)
    a = w.actor66.base
    a.matrix_basis = w.body.matrix_local.inverted_safe() @ T
    key(a, frame)
    goals = {}
    for side, sg in [("L", 1), ("R", -1)]:
        clav, base, axes, pivot = w.clavs67[side]
        turn = Quaternion((1, 0, 0), radians(-sg * 34.0 * (1.0 - ease(7, 15, f))))
        relative = T.to_quaternion().inverted() @ turn @ T.to_quaternion()
        clav.rotation_quaternion = base @ axes.inverted() @ relative @ axes
        if frame:
            clav.keyframe_insert("rotation_quaternion", frame=frame)
        goals[side] = T @ (pivot + relative @ (w.orig_shoulder67[side] - pivot))
    w.eye67 = T @ V((0.01236, 0.0, 1.52563))
    return goals


def grip(part, sg, h, f, frame, key):
    _, offset = part["grasp67"]
    release = ease(30, 35, f)
    approach = 1.0 - ease(1, 5, f)
    relax(part, approach + release, frame)
    delta = V(
        (
            -0.025 * release,
            sg * (0.038 * approach + 0.102 * release),
            0.064 * approach + 0.032 * release,
        )
    )
    delta = h.rotation_quaternion.inverted() @ delta
    if sg == 1:
        ctrl, rot, pos = part["basket67"]
        u = max(0.0, min(8.0, f - 14.0))
        n = min(7, int(u))
        t = u - n
        ctrl.location = V(pos[n]).lerp(V(pos[n + 1]), t) + delta
        ctrl.rotation_quaternion = Quaternion(rot[n]).slerp(Quaternion(rot[n + 1]), t)
        key(ctrl, frame)
        return h.matrix_basis @ ctrl.matrix_basis @ part["root"].matrix_basis
    place(part, offset + delta, frame, key)
    return h.matrix_basis @ part["root"].matrix_basis


def reach(w, side, sg, hand, T, f, frame):
    target = T[side]
    inv = hand.inverted_safe()
    root = w.parts[side]["root"]
    elbow = V(root["elbow"])
    aiming = V((0.475 if sg == 1 else 0.558, sg * 0.466, 0.941)).lerp(
        V((0.582, sg * 0.551, 1.279)), ease(7, 14, f)
    )
    before = inv @ aiming
    mid = inv @ V((0.186, sg * 0.412, 1.12))
    lower = before.lerp(mid, ease(14, 18, f))
    after = elbow.lerp(inv @ V((-0.06, sg * 0.48, 1.33)), 0.12)
    pole = lower.lerp(after, ease(17, 22, f))
    if side == "R":
        arc = V((0.186, -0.412, 1.12)).lerp(V((-0.16, -0.632, 1.731)), ease(11, 22, f))
        arc.y -= 0.45 * (ease(16, 21, f) - ease(21, 26, f))
        outward = (inv @ arc).lerp(elbow, 0.91 * ease(19, 30, f))
        pole = before.lerp(outward, ease(14, 18, f))
    if side == "L":
        wrist = V(root["wrist"])
        axis = (inv @ target - wrist).normalized()
        turn = Quaternion(axis, radians(20.0 * (1.0 - ease(8.0, 14.0, f))))
        pole = wrist + turn @ (pole - wrist)
    install.solve_reach(w.parts, side, inv @ target, pole, frame=frame)


def _mix(a, b, t):
    # Match normalized linear quaternion interpolation used by film66.
    p, q = a
    r, s = b
    if q.dot(s) < 0:
        s = -s
    rot = Quaternion(tuple(x + (y - x) * t for x, y in zip(q, s))).normalized()
    return M.Translation(p.lerp(r, t)) @ rot.to_matrix().to_4x4()


def pose_arms(w, h, f, frame, key):
    hands = {
        k: grip(p, 1 if k == "L" else -1, h, movement(f), frame, key) for k, p in w.parts.items()
    }
    left = w.parts["L"]
    anchors = (h, left["basket67"][0], w.parts["R"]["root"])

    def solve(t, mats, at):
        t = movement(t)
        torso = body(w, t, at, key)
        for k, mat in mats.items():
            reach(w, k, 1 if k == "L" else -1, mat, torso, t, at)

    if frame:
        current = [(o.location.copy(), o.rotation_quaternion.copy()) for o in anchors]
        last, prior = getattr(w, "pose67", (None, None))
        if last == f - 1:
            for u in (0.25, 0.5, 0.75):
                hat, L, R = [_mix(a, b, u) for a, b in zip(prior, current)]
                solve(last + u, {"L": hat @ L @ left["root"].matrix_basis, "R": hat @ R}, last + u)
        w.pose67 = f, current
    solve(f, hands, frame)


def camera(w, T, h, f, frame):
    f = movement(f)
    eye = w.eye67.lerp(V((-0.006, 0, 1.490)), ease(17, 25, f))
    eye = eye.lerp(V((0.002, 0, 1.505)), ease(26, 31, f))
    # Continue one smooth nod from looking into the basket to the campus horizon.
    pitch = radians(nod(f))
    R = M.Rotation(-pitch, 4, "Y") @ M(((0, 0, -1, 0), (-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    dist = max(0.235, (h.location - eye).length - 0.080)
    ahead = ease(21.0, 28.0, f)
    focus = 1.0 / ((1.0 - ahead) / dist + ahead / 2.1)
    w.point(T @ M.Translation(eye) @ R, 19.0, focus, 10.0, 0.12, frame)
    if frame:
        _measure(w, frame)


def _measure(w, frame):
    """Retain the M4 shoulder-centre test and record real mesh separation in metres."""
    cam = w.cam
    view = np.linalg.inv(np.asarray(cam.matrix_world))
    x = 0.5 * cam.data.sensor_width / cam.data.lens
    y = 0.75 * x
    # Frustum planes, positive outward. One shared separating plane suffices
    # for a whole closed ring, even when the mesh is nearly edge-on.
    normals = np.array([[0, 0, 1], [1, 0, x], [-1, 0, x], [0, 1, y], [0, -1, y]], float)
    normals /= np.linalg.norm(normals, axis=1)[:, None]
    graph = b.context.evaluated_depsgraph_get()

    def margin(obj, pts):
        V = view @ np.asarray(obj.matrix_world)
        local = pts @ V[:3, :3].T + V[:3, 3]
        return float((local @ normals.T).min(axis=0).max())

    def points(role, p):
        o = p[role].evaluated_get(graph)
        v = np.empty((len(o.data.vertices), 3), dtype="f")
        o.data.vertices.foreach_get("co", v.ravel())
        return o, v

    joints = []
    caps = []
    bands = []
    for k in ("L", "R"):
        p = w.parts[k]
        rig = p["armature"].evaluated_get(graph)
        joints.append(margin(rig, np.array([rig.pose.bones["肘至肩"].tail])))
        skin, v = points("skin", p)
        caps.append(margin(skin, v[-41:]))
        sleeve, v = points("sleeve", p)
        mid = len(v) // 2
        bands.append(margin(sleeve, v[mid - 1900 : mid + 1900]))
    for name, values in [
        ("shoulder_margin_m", joints),
        ("arm_cap_margin_m", caps),
        ("sleeve_band_margin_m", bands),
    ]:
        w.report.setdefault(name, []).append([frame, *values])
