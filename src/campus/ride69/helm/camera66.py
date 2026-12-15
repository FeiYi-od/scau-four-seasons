# SPDX-License-Identifier: GPL-3.0-only
"""Virtual documentary camera. No view-dependent geometry. Camera and fork move independently."""

import bpy as b, math, json, os, bisect, random
import numpy as np
from math import radians as rad, pi, cos, sin, tan, atan2
from mathutils import Vector as V, Matrix as M
from world66 import pose, hit, DIR, motion

# Real centreline sample, metres from the candidate departure node.
PATHS = {
    "north": (16, 2.35),
    "river": (202, 2.64),
    "south": (580, 2.95),
    "junction": (2012, 2.47),
    "circle": (2117, 2.45),
    "lane": (2761, 2.75),
    "deck": (0, 1.81),
}


class Track:
    def __init__(self, w):
        self.w = w
        self.key = w.key
        if w.pool:
            self.ruler = None
            return
        a = w.level
        self.ruler = np.array([r[:3] for r in a])
        self.dist = self.ruler[:, 0]

    def at(self, d, off=0.0):
        if self.key == "deck":
            return V((-1365.20 - 0.0121 * d - off, 173.4 - d, 0)), -pi * 0.5 - 0.0121

        def loc(q):
            return V(
                (
                    np.interp(q, self.dist, self.ruler[:, 1]),
                    np.interp(q, self.dist, self.ruler[:, 2]),
                    0,
                )
            )

        v = loc(d + 1.5) - loc(d - 1.5)
        u = loc(d)
        yaw = atan2(v.y, v.x)
        return u + V((sin(yaw) * off, -cos(yaw) * off, 0.0)), yaw

    def z(self, p):
        return hit(self.w.road, p.x, p.y, hit(self.w.ground, p.x, p.y, 0.0) + 0.18)


def prepare(w, shot):
    if shot == "roll" and w.key == "north":
        import northstart67

        return northstart67.prepare(w, "depart")
    if shot in ("bump", "bumpSide", "contact", "bumpFront", "brake", "bumpOpen", "bumpDown"):
        import bump66

        return bump66.prepare(w, shot)
    tr = Track(w)
    key = w.key
    start, speed = PATHS[key]
    from profile67 import ease, ramp

    stopshot = shot in ("search", "miss", "park")
    begin = shot == "depart"
    if shot == "search":
        start = 257.6  # leave the span before the stop
    if shot == "miss":
        start = 9.6
    if shot == "park":
        start = 15.4
    if shot in ["halt", "gate"]:
        start = 7
    if shot == "road":
        start += 7.0
    if shot == "approach":
        start -= 4.0
    if shot == "rail":
        start += 13
    if shot == "recall":
        start += 23
    if shot == "turn0":
        start = 6.6
    if shot == "arrival":
        start = 0
    if shot == "stop":
        start = 11.0
    if shot == "far":
        start += 8.0
    if shot == "hill":
        start += 30.0
    if key == "river" and shot == "approach":
        start = 173.1
    if key == "river" and shot == "rail":
        start = 202.2
    if key == "river" and shot == "recall":
        start = 210.0
    if os.getenv("START66"):
        start = float(os.environ["START66"])
    clock = {
        "north": "07:48",
        "river": "07:49",
        "south": "07:50",
        "junction": "07:54",
        "circle": "07:55",
        "lane": "07:56",
        "deck": "07:57",
    }[key]
    mode = (
        "prepare"
        if shot in ["halt", "hero", "helmet", "gate"]
        else "scene"
        if shot
        in (
            "small",
            "float",
            "blocks",
            "pool",
            "water",
            "arc",
            "across",
            "canopy",
            "court",
            "corner",
            "overview",
            "wetbank",
            "upstream",
            "bench",
            "canteen",
            "porch",
            "hall",
        )
        else "ride"
    )
    w.enable(mode, clock)
    cam = w.camera("骑行 · " + key + " · " + shot)
    if mode == "scene":
        fixed = {
            "wetbank": ((1027.537, 489.703, -0.579), (1014.674, 504.321, -5.146), 28.0, 14.0, 9.0),
            "upstream": ((1018.493, 498.556, -3.147), (1026.24, 475.841, -2.337), 25.0, 17.0, 8.0),
            "canteen": ((1217.31, 623.12, 0.008), (1217.77, 640.15, 1.98), 22.4, 16.0, 7.1),
            "porch": ((1222.83, 632.25, -0.022), (1217.31, 640.2, 1.19), 25.7, 9.0, 8.0),
            "hall": ((1214.86, 627.03, -0.073), (1217.12, 640.2, 1.007), 29.5, 13.0, 7.1),
            "small": ((-1373.95, 162.49, 1.395), (-1384.91, 146.57, 1.086), 25.5, 13.0, 6.3),
            "float": ((-1374.66, 140.48, 0.589), (-1384.57, 152.57, 0.983), 29, 5.8, 7.1),
            "blocks": ((-1393.89, 141.176, 1.515), (-1403.64, 159.142, 1.057), 33.4, 13.0, 7.1),
            "across": ((-1422.42, 184.74, 1.195), (-1401.82, 163.34, -0.4), 32, 14.0, 8),
            "canopy": ((-1378.14, 137.59, 1.242), (-1386.86, 154.58, 1.34), 24.0, 11.0, 8.0),
            "pool": ((-1374.04, 160.96, 1.31), (-1386.63, 145.4, 0.94), 32, 11.3, 7.1),
            "water": ((-1375.49, 163.19, 0.49), (-1377.38, 154.59, 0.51), 50, 4.7, 4.5),
            "arc": ((-1379.41, 162.999, 1.31), (-1387.91, 147.33, 0.65), 40, 12.0, 7.1),
            "court": ((-1372.25, 157.51, 1.495), (-1382.1, 146.37, 0.94), 30, 8.4, 8),
            "corner": ((-1365.96, 163.67, 1.687), (-1369.3, 154.88, 1.27), 30, 8.4, 7.1),
            "overview": ((-1364.98, 236.74, 47.34), (-1401.82, 163.34, -0.4), 32.0, 76.0, 9),
        }

        def animate(f, record=False):
            eye, at, lens, focus, stop = fixed[shot]
            t = (f - 1) / 24.0
            offset = V((-0.173 * t, -0.098 * t, 0.007 * sin(t * 1.78)))
            w.point(
                pose(V(eye) + offset, V(at) + offset * 0.31),
                lens,
                focus,
                stop,
                0.0,
                f if record else None,
            )

        return animate
    baseoff = float(
        os.getenv(
            "OFF66",
            dict(
                north=0.82,
                river=1.26 if start < 196 else 2.28,
                south=1.84,
                junction=1.84,
                circle=1.84,
                lane=1.97,
                deck=0.52,
            ).get(key, 1.12),
        )
    )
    if mode == "prepare":
        p0, yaw = tr.at(7.4, 3.43)
        yaw -= rad(13)
        z = hit(w.road, p0.x, p0.y, hit(w.ground, p0.x, p0.y, -1.87) + 0.183)
        if hasattr(w, "pickup"):
            p0, yaw, z = w.pickup
        p0.z = z
        T = w.move(p0, yaw, {}, stand=0)
        fixed = {
            "halt": ((-0.127, -0.188, 1.51), (0.479, 0.026, 0.892), 28.8, 0.92, 5.5),
            "helmet": ((-0.012, 0.514, 1.527), (0.47, 0.006, 0.817), 29.4, 0.935, 6.3),
            "gate": ((-0.282, -0.149, 1.542), (0.562, -0.011, 0.933), 27.1, 1.01, 7.1),
            "hero": ((0.131, -0.63, 1.522), (0.481, -0.003, 0.79), 32, 1.02, 5.2),
        }

        def parked(f, record=False):
            eye, at, lens, focus, stop = fixed[shot]
            t = (f - 1) / 24.0
            offset = V((0.043 * sin(1.26 * t), 0.022 * sin(t * 0.84), -0.019 * sin(t * 1.5)))
            w.point(
                T @ pose(V(eye) + offset, V(at) + 0.18 * offset, -1.23 + 0.42 * sin(t)),
                lens,
                focus,
                stop,
                0.12,
                f if record else None,
            )

        return parked

    def travel(f):
        seconds = f / 24.0
        if stopshot:
            return speed * (seconds - ramp(0.02, 0.72, seconds)), 0.51 * (
                1 - ease(0.06, 0.6, seconds)
            )
        if begin:
            return 1.86 * seconds + (speed - 1.86) * ramp(0.0, 0.76, seconds), -0.92 * ease(
                0.31, 1.1, seconds
            )
        return speed * seconds, -1.23 * sin(2.82 * seconds) + 0.69 * sin(1.62 * seconds)

    integrate = motion.integrate(w.desc, travel)

    def ride(f, record=False):
        t = (f - 1) / 24.0
        a = integrate(f - 1)
        u, v = a["x"], a["y"]
        p, yaw = tr.at(start, baseoff)
        if shot == "turn0":
            p = V((-1365.52, 166.8, 0))
            yaw = -1.583
        p += M.Rotation(yaw, 3, "Z") @ V((u, v, 0))
        p.z = tr.z(p)
        yaw += a["yaw"]
        step = V((cos(yaw), sin(yaw), 0)) * 0.52
        z0, z1 = tr.z(p - step), tr.z(p + step)
        slope = atan2(z1 - z0, 1.04)
        p.z = (z0 + z1) * 0.50
        if abs(slope) > 0.145:
            raise RuntimeError(("路面跳变", key, f, p, slope))
        frame = f if record else None
        lean = -rad(0.37) * a["steer_deg"]
        br = 0.33 * ease(0, 0.34, t) * (1.0 - ease(0.77, 0.98, t)) if stopshot else 0.0
        power = 0.0 if stopshot else 0.122 + 0.038 * ease(0.0, 0.4, t) if begin else 0.16
        stand = 1.0 - ease(0.81, 1.26, t) if shot == "park" else 1.0
        T = w.move(
            p,
            yaw,
            a,
            frame=frame,
            stand=stand,
            throttle=power,
            cover=1.0 if stopshot else 0.0,
            brake=br,
            pitch=slope,
            lean=lean,
        )
        if stopshot and t >= 0.75:
            w.report["stationary_after_m"] = round(a["distance_m"], 5)
        # Optical centre and sightline are damped with respect to the bike. Do not parent to steering stem.
        if hasattr(w, "actor66"):
            import body66

            if shot in ("RIM", "FRONT", "LEFT", "HAND", "ARM", "TYPER", "TYPEL"):
                import fit66

                fit66.diag(w, shot)
                return
            if shot in ("SIDE", "BUCKLE", "REAR", "SHOES"):
                body66.diagnostic(w, getattr(body66, shot))
                return
            body66.first_person(w, True)
        lens, down, pan, focus, fs = {
            "west": (28.0, -7.0, 45.0, 17.0, 7.1),
            "east": (29.0, -8.4, -46.0, 14.0, 7.1),
            "window": (45.0, -7.32, 69.0, 15.3, 8.0),
            "turn0": (15.9, 31.55, -11.59, 2.24, 8.0),
            "ride": (14.8, 20.2, -3.8, 2.65, 9.0),
            "road": (16.1, 18.4, 1.5, 3.1, 10.0),
            "sight": (18.0, 13.5, 1.2, 6.0, 8.0),
            "approach": (15.4, 19.5, -8.9, 3.4, 9.0),
            "rail": (16.9, 23.0, -13.8, 3.55, 8.0),
            "arrival": (15.35, 21.4, -11.25, 2.92, 9.0),
            "recall": (19.0, 14.2, -31.0, 4.5, 8.0),
            "stop": (17.5, 28.0, -18.0, 1.92, 8.0),
            "far": (21.5, 11.5, -0.5, 8.0, 8.0),
            "hill": (15.3, 21.0, 1.0, 2.84, 8.0),
            "grip": (23.4, 35.0, -7.5, 1.02, 8.0),
            "focus": (27.0, 39.0, 2.0, 0.873, 6.3),
            "depart": (15.8, 32.0 - 11 * ease(0.2, 1.2, t), -3.0, 1.7, 10.0),
            "search": (
                20.8,
                9.0 - 3.0 * ease(1.76, 2.57, t),
                -5.0 + 66.0 * ease(0.78, 1.63, t) - 43.0 * ease(1.77, 2.58, t),
                8.0,
                10.0,
            ),
            "miss": (17.0, 16.0, -8.0 - 62.0 * ease(0.78, 1.62, t), 4.0, 10.0),
            "park": (17.0, 21.0 + 16 * ease(0.8, 1.33, t), -11.0, 2.0, 10.0),
        }[shot]
        eye = V((-0.244, -0.014, 1.471)) if shot != "turn0" else V((-0.118, 0, 1.455))
        if os.getenv("GATE66") == "1":
            eye = V((0.014, 0.003, 1.529))
            lens, down, pan, focus, fs = {
                "ride": (12.4, 27.5, -1.3, 2.3, 10.0),
                "road": (13.7, 28.0, 1.0, 2.61, 10.0),
                "sight": (18.6, 15.5, 2.0, 5.9, 9.0),
                "grip": (19.5, 48.0, 3.76, 0.88, 7.1),
                "approach": (17.4, 15.5, -4.0, 5.7, 9.0),
                "rail": (23.0, 10.0, -62.0, 7.1, 10.0),
                "recall": (20.0, 10.8, 37.4, 6.8, 8.0)
                if key == "river"
                else (19.0, 12.2, -29.0, 5.0, 8.0),
                "arrival": (18.8, 19.0, -15.0, 3.7, 8.0),
                "focus": (31.2, 52.0, 2.0, 0.76, 6.3),
                "far": (23.0, 9.25, 1.0, 9.0, 7.1),
                "hill": (16.1, 24.0, -2.0, 3.0, 10.0),
            }.get(shot, (lens, down, pan, focus, fs))
        if hasattr(w, "actor66"):
            body66.look(w, yaw=pan * 0.55, pitch=(down - 23) * 0.44, frame=frame)
            eye = body66.eye(w)
        eye += V(
            (
                0.008 * sin(t * 2.68),
                0.009 * sin(t * 3.4),
                0.0032 * sin(6.27 * t) + 0.0018 * sin(13.02 * t),
            )
        )
        va = rad(pan + 1.6 * sin(t * 1.87) - 0.37 * a["steer_deg"])
        el = rad(down + 0.76 * sin(2.37 * t) + 0.18 * sin(5.7 * t))
        look = eye + V((cos(va) * cos(el), sin(va) * cos(el), -sin(el)))
        w.point(T @ pose(eye, look, -0.39 * sin(2.28 * t)), lens, focus, fs, 0.2, frame)

    return ride
