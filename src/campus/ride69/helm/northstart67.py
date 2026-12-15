# SPDX-License-Identifier: GPL-3.0-only
"""Optional R67 north/depart insert. In-place pickup, not a road connector.
Use via camera66.prepare. The caller action67.prepared.run supplies the lead.
"""

from math import atan2, cos, sin, sqrt
from mathutils import Vector as V
from world66 import pose
from profile67 import ease, ramp
from north_contact67 import _ray
import body66

FPS = 24
LAST = 30
V_END = 0.324  # m/s. Just over one fifth of a wheel turn before the cut.
ROLL_START = 0.0
ROLL_END = 0.88


def distance(t):
    return V_END * ramp(ROLL_START, ROLL_END, t)


def _contacts(w, p, axis, half):
    # The front contact crosses a 9 mm paving joint, at 52-60 mm travel.
    # A single centre ray would drop to the slab 85 mm beneath the bricks.
    # Fit the 190 mm rolling circle to both existing lips, with no new surface.
    radius = w.desc["radius"]
    for axle in (-half, half):
        h = -1.0e9
        for i in range(-36, 37):
            delta = i * 0.0005
            x = p.x + (axle + delta) * axis.x
            y = p.y + (axle + delta) * axis.y
            for surface in w.north_support67:
                z = _ray(surface, x, y)
                if z is not None:
                    h = max(h, z + sqrt(radius * radius - delta * delta) - radius)
        yield h


def _continue_background(w):
    # The two passers-by have 90-frame clips created afresh for each shot.
    # Continue their stride after fold:18 instead of restarting them at frame 1.
    actions = {a for a, _, _ in getattr(w, "_walk66", {}).get("actions", {}).values()}
    for action in actions:
        if action.get("northstart67_offset", 0) == 18:
            continue
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for curve in bag.fcurves:
                        for key in curve.keyframe_points:
                            key.co.x -= 18.0
                        curve.update()
        action["northstart67_offset"] = 18
    return len(actions)


def _settle_lead(w):
    # Replay only the fold head/neck motion to prime the spring. No keys,
    # geometry changes or callbacks. New frame 1 samples the state at fold:18.
    from ridecord67 import _state, _bow, BASKET
    from cord_m4 import HELMET

    state = _state(w)
    basket = w.rt.matrix_world.inverted_safe() @ w.idx["basket"].matrix_world @ BASKET
    for frame in range(1, 18):
        body66.look(w, pitch=4.0 * (1.0 - ease(1.0, 17.0, frame)))
        _bow(state, w, frame - 17, basket, body66.hat_pose(w) @ HELMET)


def prepare(w, shot="depart"):
    if w.key != "north" or shot != "depart" or not getattr(w, "north_support67", None):
        raise ValueError("Expected the R67 north pickup and its existing paving")
    w.enable("ride", "07:48")
    p0, yaw, z = w.pickup
    p0 = p0.copy()
    p0.z = z
    if abs(p0.x - 1218.73) > 0.001 or abs(p0.y - 624.20) > 0.001 or abs(yaw - 1.605703) > 0.0001:
        raise ValueError("The pickup changed. Recheck the clearances before using this insert.")
    if abs(w.s.render.fps / w.s.render.fps_base - FPS) > 0.001:
        raise ValueError("This insert is timed for 24 fps")
    w.camera("R67 · 北区 · 后轮初转")
    base = w.move(p0, yaw, {}, stand=1.0)
    body66.first_person(w, False)
    _settle_lead(w)
    half = w.desc["wheelbase"] * 0.5
    axis = V((cos(yaw), sin(yaw), 0.0))
    info = w.report["northstart67"] = dict(
        origin=list(p0),
        yaw=yaw,
        duration_frames=LAST,
        travel_m=distance((LAST - 1) / FPS),
        peak_mps=V_END,
        road_connector=False,
        pedestrian_actions=_continue_background(w),
    )

    def run(f, record=False):
        if not 1 <= f <= LAST:
            raise ValueError("North departure is a 30-frame insert")
        fn = f if record else None
        t = (f - 1.0) / FPS
        d = distance(t)
        p = p0 + d * axis
        back, front = _contacts(w, p, axis, half)
        if max(abs(front - z), abs(back - z)) > 0.0015:
            raise ValueError(("Paving changed beneath the pickup", f, back, front))
        # Match fold exactly at rest, then follow the measured grade of both tyre contacts.
        p.z = z if f == 1 else (back + front) * 0.5 + 0.00005
        pitch = atan2(front - back, 2.0 * half) * ease(0.0, 0.22, t)
        w.move(
            p,
            yaw,
            dict(distance_m=d),
            frame=fn,
            pitch=pitch,
            stand=1.0,
            throttle=0.047 * ease(0.0, 0.32, t),
        )
        body66.look(w, pitch=-0.34 * ease(0.05, 0.52, t) + 0.19 * ease(0.51, 0.94, t), frame=fn)
        # The lens stays on the apron. The wheel moves independently across the frame.
        u = ease(0.0, 1.24, t)
        eye = V((-0.642, 1.48, 0.347)).lerp(V((-0.526, 1.223, 0.281)), u)
        aim = V((-0.19 + 0.52 * d, 0.0, 0.276 - 0.031 * u))
        w.point(base @ pose(eye, aim), 43.0, (eye - aim).length, 7.1, 0.22, fn)
        info["last_support_z"] = [back, front]

    return run
