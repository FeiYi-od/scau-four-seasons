# SPDX-License-Identifier: GPL-3.0-only
"""Generated geometry and kinematic inspection of a Qilin South speed hump.
Non-site-specific teaching detail, referenced to an actual patch of road. No shake preset.
"""

from math import atan2, cos, sin, pi, radians as rad, degrees
from mathutils import Matrix as M, Vector as V, Quaternion
import math, random, os
import bpy as b
from world66 import hit, pose, motion, install
from street66 import Build, finish
from camera66 import Track
import body66, profile66 as k

Z = V((0.0, 0.0, 1.0))


def surface(w):
    if os.environ.get("R67_CONTROL") != "1":
        raise RuntimeError("R66 isolated comparison only")
    if getattr(w, "ramp", None):
        return w.ramp
    tr = Track(w)
    cen, hd = tr.at(k.CHAIN)
    X = V((cos(hd), sin(hd), 0))
    Y = V((X.y, -X.x, 0))

    def pt(u, v, h):
        xy = cen + u * X + v * Y
        z = hit(w.road, xy.x, xy.y)
        if z is None:
            raise ValueError(("减速带超出车行道", u, v))
        xy.z = z + h
        return xy

    rr = random.Random(6942)
    r = rr.uniform
    black = [
        finish("橡胶 · 老化黑胎", v, 0.699, 0.004, 0.48)
        for v in ((0.021, 0.022, 0.025), (0.032, 0.029, 0.024), (0.025, 0.025, 0.024))
    ]
    paint = [
        finish("橡胶 · 磨旧的黄", v, 0.582, 0.015, 0.41)
        for v in ((0.551, 0.268, 0.013), (0.604, 0.329, 0.016), (0.655, 0.326, 0.027))
    ]
    bolts = finish("沉头旧锌", (0.227, 0.225, 0.197), 0.38, 0.742, 0.21)
    g = Build(w)
    trim = Build(w)
    s = 0.461
    for i in range(-7, 7):
        left = i * s + 0.0036
        right = (i + 1) * s - 0.003
        m = rr.choice(black if i % 2 else paint)
        x0 = -k.HALF

        def block(lo, hi, mat):
            # Real contact profile throughout the patch.
            vs = []
            fs = []
            for j in range(27):
                u = -k.HALF + 2 * k.HALF * j / 26
                h = k.road(u) + 0.001
                w0 = lo + (0.0022 + 0.0011 * math.cos(3 * pi * u))
                w1 = hi - 0.0028
                vs.extend(
                    [
                        pt(u, lo, -0.008),
                        pt(u, lo, max(-0.001, h - 0.003)),
                        pt(u, w0, h),
                        pt(u, w1, h),
                        pt(u, hi, max(-0.001, h - 0.003)),
                        pt(u, hi, -0.008),
                    ]
                )
                if j:
                    d = 6 * (j - 1)
                    fs.extend(
                        [(d + a, d + (a + 1) % 6, d + (a + 1) % 6 + 6, d + a + 6) for a in range(6)]
                    )
            g.add(vs, fs + [(5, 4, 3, 2, 1, 0), tuple(range(156, 162))], mat, True)

        block(left, right, m)
        for j in (1, 2, 3):
            a = left + s * j * 0.25
            for side in (-1, 1):
                for s1 in range(4):
                    u = side * (0.047 + 0.029 * s1)
                    q = u + 0.029 * side
                    trim.rod(
                        pt(u, a, k.road(u) + 0.00027), pt(q, a, k.road(q) + 0.00027), 0.0029, m, 7
                    )
        for a in (left + 0.068, right - 0.068):
            p = pt(0.0, a, k.H + 0.001)
            trim.rod(p, p + Z * 0.0008, 0.0136, black[0], 18)
            trim.rod(p + Z * 0.0007, p + Z * 0.0021, 0.0081, bolts, 6)
            trim.rod(p + Z * 0.002, p + Z * 0.0025, 0.0031, black[1], 6)
        # Small chips on paint, concentrated along the travel path.
        if not i % 2:
            for j in range(rr.randrange(13, 27)):
                a = r(left + 0.013, right - 0.015)
                v = r(-0.12, 0.12)
                p = pt(v, a, k.road(v) + 0.0012)
                rad0 = r(0.00059, 0.00314)
                trim.add(
                    [p + X * rad0, p - Y * rad0 * 0.61, p - X * rad0 * 1.9, p + Y * rad0],
                    [(0, 1, 2, 3)],
                    black[1],
                )
    w.ramp = g.done("启林南 · 缓速橡胶模块")
    trim.done("启林南 · 铆钉和防滑槽")
    w.ramp["说明"] = "创作布置，未核对校道实际位置。"
    w.ramp["chainage"] = k.CHAIN
    w.ramp["height_m"] = k.H
    w.report["speedbump"] = {**k.check(), "chainage": k.CHAIN, "center": list(pt(0.0, 0.0, 0.0))}
    return w.ramp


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
        joints, err = install.solve_reach(w.parts, side, aim, pole, frame=f)
        if err > 0.0024:
            raise ValueError(("腕肩超伸", side, err, f))
        w.report["rider_residual_mm"] = round(
            max(w.report.get("rider_residual_mm", 0.0), err * 1000), 4
        )


def prepare(w, shot):
    tr = Track(w)
    surface(w)
    w.enable("ride", "07:50")
    w.camera("启林南 · " + shot)
    view = shot in ("bump", "brake", "bumpOpen", "bumpDown")
    body66.first_person(w, view)

    def travel(frm):
        return k.distance(frm / 24.0), k.steering(frm / 24.0)

    integ = motion.integrate(w.desc, travel)
    origin, yaw0 = tr.at(k.START, 1.906)
    steps = k.bake(162)

    def animate(f, record=False):
        st = steps[f - 1]
        t = st["t"]
        v = integ(f - 1)
        yaw = yaw0 + v["yaw"]
        p = origin + M.Rotation(yaw0, 3, "Z") @ V((v["x"], v["y"], 0.0))
        step = V((cos(yaw), sin(yaw), 0)) * 0.52
        rear = tr.z(p - step) + st["rear"]
        front = tr.z(p + step) + st["front"]
        pitch = atan2(front - rear, 1.04)
        p.z = (rear + front) * 0.5 + k.RADIUS * (1 - cos(pitch))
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
        down0 = 22.5 + 7.62 * k.ease(0.12, 1.49, t) - 9.66 * k.ease(2.17, 3.97, t)
        pan = -1.98 + 1.42 * sin(t * 1.61 - 0.31)
        eye = body66.look(
            w,
            yaw=0.45 * pan,
            pitch=0.48 * (down0 - 23.0) + 0.45 * degrees(st["pitch"] - st["pitchGoal"] - a),
            frame=fn,
        )
        if view:
            base = 13.83 if shot == "bump" else 12.85 if shot == "bumpOpen" else 16.05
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
                2.52 if shot != "brake" else 1.04,
                9.0,
                0.12,
                fn,
            )
        else:
            C = M.Translation(p) @ M.Rotation(yaw0, 4, "Z")
            if shot == "bumpSide":
                e = V((0.484 + 0.399 * sin(1.22 * t), -3.683, 1.08 - p.z * 0.0))
                look = V((0.059, 0.0, 0.878))
                lens = 39.0
                foc = 3.78
            elif shot == "contact":
                e = V((0.63 - 0.78 * k.ease(1.71, 2.74, t), -1.91, 0.262))
                look = V((0.45 - 0.9 * k.ease(1.73, 2.67, t), 0.0, 0.311))
                lens = 48.0
                foc = 1.878
            else:
                e = V((2.536, -2.81, 1.076))
                look = V((0.0, 0.0, 0.854))
                lens = 41.0
                foc = 3.72
            # Dolly is level relative to gravity, independent of the fork and rider.
            e.z -= st["body"]
            look.z -= st["body"]
            w.point(C @ pose(e, look), lens, foc, 5.6, 0.13, fn)
        w.report["speedbump"]["last_evaluation"] = {
            "frame": f,
            "pitch_deg": degrees(pitch),
            "front_mm": st["front"] * 1000,
            "rear_mm": st["rear"] * 1000,
            "speed": st["velocity"],
            "brake": brake,
            "throttle": throttle,
        }

    return animate
