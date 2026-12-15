# SPDX-License-Identifier: GPL-3.0-only
"""Kinematic prop, helmet pickup and cuts on stationary bicycle. Metres, Z up."""

from mathutils import Vector as V, Matrix as M, Quaternion
import bpy as b, math
from math import sin, cos, pi, radians
from world66 import pose, install
from street66 import Build, finish
from profile67 import ease
import body66, hump67, cord_m4


def key(o, f, scale=False):
    if not f:
        return
    for k in ["location", "rotation_quaternion"] + (["scale"] if scale else []):
        o.keyframe_insert(k, frame=f)


def rod(w, name, width, length, mat):
    g = Build(w)
    g.rod((0, 0, 0), (0, 0, length), width, mat, 10)
    o = g.done(name)
    o.parent = w.rt
    o.rotation_mode = "QUATERNION"
    return o


def link(o, a, c, f):
    d = c - a
    o.location = a
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    o.scale.z = d.length
    key(o, f, True)


def prep(w, shot):
    w.enable("prepare" if shot == "lift" else "ride", "07:48")
    p, yaw, z = w.pickup
    p = p.copy()
    p.z = z
    w.camera("R67 · " + shot)
    T = w.move(p, yaw, {}, stand=0)
    own = w.actor66
    if shot == "lift":
        # Only arm rigs are visible during the approach. Torso joins in the reverse cut.
        w.arms.hide_render = w.arms.hide_viewport = False
        own.col.hide_render = True
        # The head rig was hidden while the bicycle moved into world space.
        b.context.view_layer.update()
        start = T.inverted() @ w.hat.matrix_world
        end = body66.hat_pose(w)
        h = w.hat
        h.parent = w.rt
        h.matrix_parent_inverse = M.Identity(4)
        h.rotation_mode = "QUATERNION"
        import grasp67

        grasp67.prepare(w, shot)

        def pickup(f, record=False):
            fn = f if record else None
            a = ease(5, 24, f)
            u = ease(16, 29, f)
            v = ease(24, 30, f)
            center = (
                start.translation.lerp(V((0.526, 0, 1.18)), a)
                .lerp(V((0.074, 0, 1.78)), u)
                .lerp(end.translation, v)
            )
            h.location = center
            h.rotation_quaternion = start.to_quaternion().slerp(end.to_quaternion(), a)
            key(h, fn)
            b.context.view_layer.update()
            gaze = V((0.207, -0.019, 1.503)).lerp(V((-0.136, 0.009, 1.453)), u)
            for side, part in w.parts.items():
                sg = 1 if side == "L" else -1
                grasp67.lift(part, sg, h, f, fn, key)
                grasp67.reach(w, side, sg, h.matrix_basis @ part["root"].matrix_basis, gaze, f, fn)
            cord_m4.lift_tether(w, fn, h.matrix_basis, a)
            at = V((0.574, 0, 0.625)).lerp(V((0.627, 0, 1.458)), ease(7, 29, f))
            w.point(T @ pose(gaze, at), 16.7, 1.05 - 0.39 * a, 9.5, 0.12, fn)

        return pickup
    body66.first_person(w, False)
    if shot == "clasp":
        import grasp67

        grasp67.prepare(w, shot)
        mat = finish("颏扣 · 黑尼龙", (0.008, 0.013, 0.017), 0.54, 0, 0)
        red = finish("颏扣 · 释放面", (0.64, 0.067, 0.009), 0.45, 0, 0)
        buck = []
        for sg in (-1, 1):
            g = Build(w)
            grasp67.buckle(g, sg, mat, red)
            o = g.done("颏扣 · " + str(sg), 0.001)
            o.parent = w.rt
            o.rotation_mode = "QUATERNION"
            buck.append((o, [rod(w, "系紧 · 颏带", 0.0055, 1, mat) for _ in range(4)], sg))
        own.buckle.hide_render = True

    def show(f, record=False):
        fn = f if record else None
        t = ease(1, 17, f)
        H = w.move(p, yaw, {}, stand=t if shot == "fold" else 0.0, frame=fn)
        body66.look(w, pitch=4 * (1 - t), frame=fn)
        hat = body66.hat_pose(w)
        cord_m4.ride_tether(w, fn, hat)
        if shot == "clasp":
            goal = grasp67.clasp(w, buck, hat, body66.eye(w), t, f, fn, key, link)
            pos = goal + V((0.611, -0.018 + 0.018 * t, 0.001))
            aim = goal + V((0, 0, 0.045))
            w.point(H @ pose(pos, aim), 47.0, (pos - aim).length, 7.1, 0.23, fn)
        else:
            pos = V((-0.642, 1.48, 0.227 + 0.12 * t))
            aim = V((-0.19, 0, 0.276))
            w.point(H @ pose(pos, aim), 43.0, (pos - aim).length, 7.1, 0.22, fn)

    return show


def prepared(w, shot):
    import camera66

    if shot in ("lift", "clasp", "fold"):
        return prep(w, shot)
    anim = (
        hump67.prepare(w, shot)
        if shot in ("bump", "contact", "bumpSide")
        else camera66.prepare(w, shot)
    )

    def run(f, record=False):
        anim(f, record)
        if w.bike and not w.bike.hide_render:
            cord_m4.dispatch(w, f if record else None, shot)

    return run
