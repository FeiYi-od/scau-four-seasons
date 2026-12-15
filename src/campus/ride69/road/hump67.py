# SPDX-License-Identifier: GPL-3.0-only
from math import atan2, cos, sin, pi, radians as rad, degrees
from mathutils import Matrix as M, Vector as V, Quaternion
import math, random, os
import bpy as b
from world66 import hit, pose, motion, install
from street66 import Build, finish
from camera66 import Track
import body66, profile67 as k

Z = V((0.0, 0.0, 1.0))
import verge67


def suspension(w, amount, f=None, twist=0):
    a = w.actor66
    rig = a.rig
    if not hasattr(a, "upfit"):
        a.upfit = {}
        for key in ("spine_01", "spine_02", "spine_03"):
            p = rig.pose.bones[key]
            a.upfit[key] = (
                p.rotation_quaternion.copy(),
                (rig.matrix_local @ p.matrix).to_quaternion(),
            )
        a.packBase = [(o, o.matrix_local.copy()) for o in (a.harness, a.pack)]
    for key, weight in [("spine_01", 0.245), ("spine_02", 0.378), ("spine_03", 0.377)]:
        p = rig.pose.bones[key]
        q0, base = a.upfit[key]
        delta = Quaternion((0, 1, 0), weight * amount) @ Quaternion((0, 0, 1), weight * twist)
        q = q0 @ base.inverted() @ delta @ base
        if q.dot(p.rotation_quaternion) < 0:
            q.negate()
        p.rotation_quaternion = q
        if f is not None:
            p.keyframe_insert("rotation_quaternion", frame=f, group="卸力 · 腰背")
    pivot = V((-0.235, 0.0, 0.946))
    T = (
        M.Translation(pivot)
        @ M.Rotation(amount * 0.89, 4, "Y")
        @ M.Rotation(twist * 0.77, 4, "Z")
        @ M.Translation(-pivot)
    )
    for o, base in a.packBase:
        o.rotation_mode = "QUATERNION"
        o.matrix_basis = T @ base
        if f is not None:
            o.keyframe_insert("location", frame=f)
            o.keyframe_insert("rotation_quaternion", frame=f)
    b.context.view_layer.update()
    for side, p in w.parts.items():
        marker = rig.pose.bones["upperarm_" + side.lower()].head
        trans = p["root"].matrix_world.inverted_safe()
        aim = trans @ (rig.matrix_world @ marker)
        pole = trans @ (a.base.matrix_world @ V(p["root"]["elbow"]))
        # The shoulders follow the spine. A small outward component gives the two elbows freedom on compression.
        sgn = 1 if side.upper() == "L" else -1
        soft = min(0.035, max(-0.024, amount)) * (0.84 if sgn > 0 else 1.0)
        pole += (
            trans.to_3x3()
            @ a.base.matrix_world.to_3x3()
            @ V((-0.16 * soft, sgn * 0.46 * soft, -0.22 * soft))
        )
        joints, err = install.solve_reach(w.parts, side, aim, pole, frame=f)
        if err > 0.0024:
            raise ValueError(("腕肩超伸", side, err, f))
        w.report["rider_residual_mm"] = round(
            max(w.report.get("rider_residual_mm", 0.0), err * 1000), 4
        )


def prepare(w, shot):
    import island67, forest67, equipment67, distant67

    tr = Track(w)
    verge67.surface(w)
    island67.apply(w)
    forest67.apply(w)
    equipment67.apply(w)
    distant67.apply(w)
    if os.getenv("SITE69") == "1":
        import site69

        site69.apply(w)
    if os.getenv("DEPTH69") == "1":
        import depth69

        depth69.apply(w)
    w.enable("ride", "07:56")
    w.camera("扬子江路 · " + shot)
    view = shot in ("bump", "brake", "bumpOpen", "bumpDown")
    body66.first_person(w, view)

    def travel(frm):
        return k.distance(frm / 24.0), k.steering(frm / 24.0)

    integ = motion.integrate(w.desc, travel)
    origin, yaw0 = tr.at(k.START, 2.33)
    steps = k.bake(162, 4)

    def animate(f, record=False):
        st = steps[round(4 * (f - 1))]
        t = st["t"]
        v = dict(integ(f - 1))
        v["distance_m"] += st["arcR"]
        v["front_extra_m"] += st["arcF"] - st["arcR"]
        yaw = yaw0 + v["yaw"]
        p = origin + M.Rotation(yaw0, 3, "Z") @ V((v["x"], v["y"], 0.0))
        step = V((cos(yaw), sin(yaw), 0)) * 0.52
        rear = tr.z(p - step) + st["rear"]
        front = tr.z(p + step) + st["front"]
        pitch = atan2(front - rear, 1.04)
        p.z = (rear + front) * 0.5 + k.RADIUS * (1 - cos(pitch))
        pitch = verge67.contact(w, p, yaw, v, pitch)
        throttle, cover, brake = k.handles(t)
        fn = f if record else None
        T = w.move(
            p,
            yaw,
            v,
            frame=fn,
            throttle=throttle,
            cover=cover,
            brake=brake,
            pitch=pitch,
            lean=rad(-0.32 * v["steer_deg"]),
        )
        a = (
            st["spine"]
            + 0.016 * k.ease(0.52, 1.13, t) * (1 - k.ease(2.51, 3.14, t))
            + 0.004 * sin(1.92 * t)
        )
        suspension(w, a, fn, 0.0038 * sin(2.16 * t))
        down0 = 18.1 + 5.7 * k.ease(0.35, 1.38, t) - 6.8 * k.ease(2.16, 3.37, t)
        pan = -1.98 + 1.42 * sin(t * 1.61 - 0.31)
        eye = body66.look(
            w,
            yaw=0.45 * pan,
            pitch=0.48 * (down0 - 23.0) + 0.45 * degrees(st["pitch"] - st["pitchGoal"] - a),
            frame=fn,
        )
        if view:
            base = 15.25 if shot == "bump" else 12.85 if shot == "bumpOpen" else 16.05
            down = down0 + 0.26 * sin(2.58 * t) + degrees(st["pitch"] - st["pitchGoal"])
            if shot == "brake":
                down += 13.93
            if shot == "bumpDown":
                down += 6.7
            eye += V(
                (
                    0.0021 * sin(t * 4.5),
                    0.0059 * sin(t * 3.7),
                    0.0024 * sin(6.0 * t) + st["headTravel"],
                )
            )
            el = rad(down)
            va = rad(pan)
            look = eye + V((cos(va) * cos(el), sin(va) * cos(el), -sin(el)))
            w.point(
                T @ pose(eye, look, -0.19 * sin(2.2 * t)),
                base,
                0.845 if shot != "brake" else 0.78,
                14.0,
                0.12,
                fn,
            )
        else:
            C = M.Translation(p) @ M.Rotation(yaw0, 4, "Z")
            if shot == "bumpSide":
                e = V((0.98 - 0.96 * k.ease(0.12, 3.35, t), 3.61, 1.21 + 0.082 * sin(0.74 * t)))
                look = V((0.043, 0.0, 0.895))
                lens = 38.5
                foc = (look - e).length
            elif shot == "contact":
                e = V((0.399 - 0.779 * k.ease(1.49, 2.76, t), 1.83, 0.303 + 0.024 * cos(1.75 * t)))
                look = V((0.254 - 0.493 * k.ease(1.49, 2.76, t), 0.0, 0.299))
                lens = 46.0
                foc = (look - e).length
            else:
                e = V((2.536, -2.81, 1.076))
                look = V((0.0, 0.0, 0.854))
                lens = 41.0
                foc = 3.72
            # Dolly is level relative to gravity, independent of the fork and rider.
            e.z -= st["body"]
            look.z -= st["body"]
            w.point(
                C
                @ pose(
                    e, look, 0.08 * sin(0.85 * t) if shot == "bumpSide" else 0.02 * sin(1.23 * t)
                ),
                lens,
                foc,
                7.1 if shot == "bumpSide" else 6.3,
                0.12,
                fn,
            )
        w.report["speedbump"]["last_evaluation"] = {
            "frame": f,
            "pitch_deg": degrees(pitch),
            "front_mm": st["front"] * 1000,
            "rear_mm": st["rear"] * 1000,
            "speed": st["velocity"],
            "brake": brake,
            "throttle": throttle,
        }

    # 96 Hz support keys around the two impacts, with a full 24 fps output.
    # Keep the evaluation clock and wheel support synchronized during the shutter.
    def oversampled(f, record=False):
        if record and 32 <= f <= 73 and isinstance(f, int):
            for i in range(1, 4):
                sub = 0.25 * i
                w.s.frame_set(f - 1, subframe=sub)
                animate(f - 1 + sub, True)
            w.s.frame_set(f)
        return animate(f, record)

    return oversampled
