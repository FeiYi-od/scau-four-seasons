# SPDX-License-Identifier: GPL-3.0-only
"""Low-speed tests. No script registration or handler needed. Frame coordinates from rear contact.
The kinematic integrator also works without Blender. Positive signed distance moves along local +X.
"""

from math import sin, cos, atan2, hypot, sqrt, pi, radians, degrees


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * x * (10 + x * (-15 + 6 * x))


def smooth(a, b, x):
    return ease((x - a) / (b - a))


def integrate(desc, steer_travel, fps=24, substeps=12):
    """steer_travel(t) returns rear distance in m and bar angle in degrees, with t in frame units.
    Iterate integ(frame_number) in nondecreasing order. First frame is a zero-offset pose.
    """
    L = desc["wheelbase"]
    R = desc["radius"]
    xc, _, zc = desc["head"]
    a, _, c = desc["steer_axis"]
    s = -a
    offset = (L * 0.5 - xc) * c + (R - zc) * s
    rc = 0.19 if L < 1.05 else 0.093
    t0 = 0.0
    x = -L * 0.5
    y = 0.0
    yaw = 0.0
    front = 0.0
    back = 0.0
    side = 0.0
    side_rate = 0.0
    maxResidual = 0.0

    def integ(frame):
        nonlocal t0, x, y, yaw, front, back, side, side_rate, maxResidual
        assert frame >= t0
        n = round((frame - t0) * substeps)
        for j in range(n):
            t = t0 + j / substeps
            r0, h0 = steer_travel(t)
            r1, h1 = steer_travel(t + 1 / substeps)
            ds = r1 - r0
            dsteer = radians(h1 - h0)
            delta = radians((h1 + h0) * 0.5)
            # Rotate front axle and rolling direction around the actual inclined steering stem.
            # The projected tyre contact lies on the lower envelope of a toroidal tyre.
            h = cos(delta)
            v = sin(delta)
            l = hypot(h, c * v)
            tx, ty = h / l, c * v / l
            nx, ny = -ty, tx
            px = L + offset * c * (h - 1) - rc * s * v * nx
            py = offset * v - rc * s * v * ny
            # The instantaneous velocity at the front contact includes steering about the rake axis.
            # Choose the chassis yaw increment to cancel that velocity in the lateral direction.
            vx = ds - dsteer * c * py
            vy = dsteer * (c * (px - (L * 0.5 + xc)) - s * zc)
            dh = -(nx * vx + ny * vy) / (px * ny - py * nx)
            vx -= py * dh
            vy += px * dh
            df = vx * tx + vy * ty
            maxResidual = max(maxResidual, abs(nx * vx + ny * vy))
            # Midpoint quadrature, exact for constant curvature.
            d = ds * sin(0.5 * dh) / (0.5 * dh) if abs(dh) > 1.0e-10 else ds
            x += d * cos(yaw + 0.5 * dh)
            y += d * sin(yaw + 0.5 * dh)
            yaw += dh
            front += df
            back += ds
            # Damped small-angle hanging pull on a 47 mm cord.
            dt = 1 / (substeps * fps)
            side_rate += (
                -9.81 * sin(side) / 0.047 - 7.6 * side_rate - ds * dh / (dt * dt * 0.047)
            ) * dt
            side += side_rate * dt
        t0 = frame
        return {
            "x": x + L * 0.5 * cos(yaw),
            "y": y + L * 0.5 * sin(yaw),
            "yaw": yaw,
            "distance_m": back,
            "front_extra_m": front - back,
            "steer_deg": steer_travel(frame)[1],
            "sway_deg": degrees(side),
            "cross_residual": maxResidual,
        }

    return integ


def profile(desc, blue, fps=24):
    # Both wheels are at rest while the stand moves. The vehicles roll a little over one turn of a wheel each.
    start, stop = (19, 110) if blue else (27, 120)
    travel = 1.39 if blue else 1.27
    sign = 1 if blue else -1

    def route(t):
        u = max(0.0, min(1.0, (t - start) / (stop - start)))
        return travel * ease(u), sign * 25 * sin(pi * u) * sin(2 * pi * u)

    advance = integrate(desc, route, fps)
    for n in range(1, 145):
        step = advance(n)
        step.update(
            frame=n,
            stand=smooth(start - 15, start - 1, n) * (1 - smooth(stop + 3, stop + 17, n)),
            throttle=0.41 * smooth(start, start + 22, n) * (1 - smooth(stop - 47, stop - 22, n)),
            lamp=0.71 * smooth(start - 16, start - 10, n) * (1 - smooth(stop + 12, stop + 20, n)),
            brake=0.85
            * (
                smooth(start - 16, start - 9, n) * (1 - smooth(start - 6, start, n))
                + smooth(stop - 37, stop - 17, n) * (1 - smooth(stop + 3, stop + 13, n))
            ),
        )
        yield step


def key_motion(desc, root, rows, bag=None):
    """Key an unanimated root on a flat set. Local heading is measured about world +Z."""
    import bpy as b
    from mathutils import Vector as V

    if root.animation_data and root.animation_data.action:
        raise RuntimeError("Use an unkeyed assembly.")
    x0, y0, z0 = root.location
    heading = root.rotation_euler.z
    assert abs(root.rotation_euler.x) + abs(root.rotation_euler.y) < 1.0e-6 and root.parent is None
    for d in rows:
        f = d["frame"]
        u, v = d["x"], d["y"]
        root.location = (
            x0 + cos(heading) * u - sin(heading) * v,
            y0 + sin(heading) * u + cos(heading) * v,
            z0,
        )
        root.rotation_euler.z = heading + d["yaw"]
        root.keyframe_insert("location", frame=f, group="后轴路径")
        root.keyframe_insert("rotation_euler", index=2, frame=f, group="后轴路径")
        for k in ["steer_deg", "distance_m", "front_extra_m", "stand", "throttle", "lamp", "brake"]:
            root[k] = float(d[k])
            root.keyframe_insert('["' + k + '"]', frame=f, group="操纵")
        if bag:
            bag["sway_deg"] = float(d["sway_deg"])
            bag.keyframe_insert('["sway_deg"]', frame=f, group="随车")
    for ob in [root] + ([bag] if bag else []):
        act = ob.animation_data.action
        for layer in act.layers:
            for strip in layer.strips:
                for channelbag in strip.channelbags:
                    for fc in channelbag.fcurves:
                        for k in fc.keyframe_points:
                            k.interpolation = "LINEAR"
