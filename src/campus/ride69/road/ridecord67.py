# SPDX-License-Identifier: GPL-3.0-only
"""R67 moving bicycle only. Use ride_tether(w, frame_or_None, hat_matrix)
in action67.prepared.run after the head and fork updates. Leave prep unchanged.
All distances in metres. Baked curve has no drivers, handlers or scripts.
"""

import math
from types import SimpleNamespace
import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

# R60 basket datum on the rear exterior, approximately 5.5 mm behind the inner skin.
# The left-rear meridian on the worn helmet is unchanged. Terminate on its
# bottom rolled rim, not the old point 56 mm higher behind the shell.
BASKET = V((-0.143, 0.059, 0.0725))
HELMET = V((-0.058, 0.095, -0.04417))
RADIUS = 0.0021
# More control points at the small-radius change of direction on the head tube.
U = tuple(
    [i / 320.0 for i in range(49)]
    + [0.15 + i / 100.0 for i in range(1, 11)]
    + [0.25 + i / 40.0 for i in range(1, 30)]
    + [0.988, 0.995, 0.998, 0.999, 1.0]
)


def _obstacle(obj, parent):
    # Bake rigid triangles once in the parent's native space. No world-space
    # recentering of a 4 mm tube against kilometre-scale map coordinates.
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    xf = parent.matrix_world.inverted_safe() @ obj.matrix_world
    return BVHTree.FromPolygons(
        [xf @ v.co for v in mesh.vertices],
        [p.vertices[:] for p in mesh.loop_triangles],
        all_triangles=True,
    )


def _create(w, material):
    body = w.body
    tube = next(o for o in body.children if "低跨踏板" in o.name and "转向管" in o.name)
    cables = next(o for o in w.bar.children if " / bar / " in o.name and "裸把" in o.name)
    obstacles = [
        (parent, _obstacle(obj, parent)) for obj, parent in ((tube, body), (cables, w.bar))
    ]
    if material is None:
        from street66 import finish

        material = finish("弹力绳 · 藏青织层", (0.011, 0.021, 0.029), 0.7, 0, 0)
    data = bpy.data.curves.new("R67 · 骑行盔绳 · 连续可编辑曲线", "CURVE")
    data.dimensions = "3D"
    data.twist_mode = "MINIMUM"
    data.bevel_depth = RADIUS
    data.bevel_resolution = 3
    data.use_fill_caps = True
    data.materials.append(material)
    spline = data.splines.new("POLY")
    spline.use_smooth = True
    spline.points.add(len(U) - 1)
    obj = bpy.data.objects.new("R67 · 骑行盔绳", data)
    w.extra.objects.link(obj)
    obj.parent = w.rt
    return SimpleNamespace(
        obj=obj,
        obstacles=obstacles,
        frame=None,
        bow=None,
        velocity=V(),
        previous=None,
        at=None,
        curves=None,
    )


def _bow(state, w, frame, a, c):
    # First transverse mode. Acceleration is measured from the moving endpoints,
    # not inferred from a shot name or hand-keyed at a particular speed hump.
    root = w.rt.matrix_world
    mid = root @ ((a + c) * 0.5)
    dt = w.s.render.fps_base / w.s.render.fps
    sequential = frame is not None and state.frame is not None and frame == state.frame + 1
    acceleration = V()
    if sequential and state.previous is not None:
        acceleration = ((mid - state.at) - (state.at - state.previous)) / (dt * dt)
        if acceleration.length > 6.0:
            acceleration.length = 6.0
    external = root.to_3x3().transposed() @ (V((0, 0, -9.81)) - acceleration)
    # Small-deflection approximation. Longer span raises tension and reduces sag.
    sag = min(0.11, max(0.058, 0.084 - 0.55 * ((c - a).length - 1.117)))
    target = external * (sag / 9.81)
    target.y = max(-0.012, min(0.012, target.y))
    if frame is None:
        return target
    if not sequential:
        state.bow = target.copy()
        state.velocity = V()
    else:
        omega = 2 * math.pi * 2.12
        for _ in range(8):
            state.velocity += (
                (target - state.bow) * (omega * omega) - state.velocity * (0.88 * omega)
            ) * (dt / 8.0)
            state.bow += state.velocity * (dt / 8.0)
    state.frame, state.previous, state.at = frame, state.at if sequential else None, mid
    q = state.bow.copy()
    q.z = max(-0.137, min(-0.041, q.z))
    q.x = max(-0.038, min(0.038, q.x))
    return q


def _support(points, obstacles):
    # Minimum extra lateral deflection around the actual steering head and
    # control cables. Take the upper hull of the unilateral contact constraints.
    # This keeps the line tangent on entry and exit; no invisible guide object.
    hull = [(0.0, 0.0)]
    for u, p in zip(U[1:], points[1:]):
        lift = 0.0
        if u < 0.25:
            for mat, tree in obstacles:
                left = mat.to_3x3() @ V((0, 1, 0))
                query = mat @ p
                start = query + left * 0.15
                hit = tree.ray_cast(start, -left, 0.154)[0]
                if hit is None:
                    continue
                offset = (hit - query).dot(left)
                lift = max(lift, offset + RADIUS + 0.00082)
        while len(hull) >= 2:
            s, h = hull[-2]
            t, k = hull[-1]
            if (k - h) * (u - t) > (lift - k) * (t - s):
                break
            hull.pop()
        hull.append((u, lift))
    j = 1
    for u, p in zip(U, points):
        while u > hull[j][0]:
            j += 1
        s, h = hull[j - 1]
        t, k = hull[j]
        p.y += h + (k - h) * (u - s) / (t - s)


def _state(w, material=None):
    state = getattr(w, "_riding_lead67", None)
    if state is None:
        state = w._riding_lead67 = _create(w, material)
    return state


def ride_tether(w, frame, hat_matrix, material=None, *, endpoint=HELMET):
    """One call per riding frame, in sequence. No changes to any cameras or actors."""
    state = _state(w, material)
    inv = w.rt.matrix_world.inverted_safe()
    basket_pose = inv @ w.idx["basket"].matrix_world
    a = basket_pose @ BASKET
    c = hat_matrix @ endpoint
    bow = _bow(state, w, frame, a, c)
    path = [a.lerp(c, t) + bow * (4.0 * t * (1.0 - t)) for t in U]
    # Short Hermite transition from the outer wall towards the free span.
    # A grazing-angle exit would sink one side of the tube into the basket.
    initial = c - a + 4.0 * bow
    exit_dir = basket_pose.to_3x3() @ V((-0.995, 0.0, 0.1))
    adjustment = exit_dir * initial.length - initial
    for t, p in zip(U, path):
        if t >= 0.024:
            break
        p += adjustment * (t * (1.0 - t / 0.024) ** 2)
    _support(
        path,
        [((inv @ parent.matrix_world).inverted_safe(), tree) for parent, tree in state.obstacles],
    )
    return _bake(w, frame, path, state)


def _bake(w, frame, path, state):
    data = state.obj.data
    assert len(path) == len(data.splines[0].points)
    for p, v in zip(data.splines[0].points, path):
        p.co = (*v, 1.0)
        if frame is not None:
            p.keyframe_insert("co", frame=frame)
    if frame is not None:
        if state.curves is None:
            state.curves = [
                fc
                for layer in data.animation_data.action.layers
                for s in layer.strips
                for bag in s.channelbags
                for fc in bag.fcurves
            ]
        for fc in state.curves:
            fc.keyframe_points[-1].interpolation = "LINEAR"
    length = sum((p - q).length for p, q in zip(path, path[1:]))
    lo, hi = w.report.get("cord_range_m", (length, length))
    w.report["cord_range_m"] = [min(lo, length), max(hi, length)]
    return state.obj
