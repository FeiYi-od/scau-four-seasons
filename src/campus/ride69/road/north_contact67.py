# SPDX-License-Identifier: GPL-3.0-only
"""North only. Metres in R64 coordinates. No new support surfaces or frame callbacks."""

from math import atan2, cos, sin, sqrt

# Origins fitted to the four existing GLB soles, in street66.person orientation.
# Keep both feet on one tread and leave the front edge of the left bench free.
STATIC = {
    "student-with-backpack": (1215.50, 634.32, -1.63317),
    "woman-in-jeans": (1216.53, 634.94, -1.63101),
    "chinese-man-in-casual-clothes": (1224.05, 639.52, -1.29993),
    "young-woman-in-white-t-shirt": (1210.68, 636.70, -1.66293),
}
# x, y, heading, speed, theme, phase, height at frame 1, longitudinal grade.
# Sampled on the brick run using the existing 24 fps, 90-frame shoes.
WALKS = (
    (1217.668, 631.064, -0.17, 1.13, 3, 0.38, -1.6075736, 0.0049256),
    (1223.009, 628.566, 3.27, 1.29, 1, 0.75, -1.5755987, -0.0033306),
)
CENTER = (1216.45, 627.04)


def _ray(surface, x, y):
    from mathutils import Vector

    t = surface.matrix_world
    inv = t.inverted_safe()
    ok, p, _, _ = surface.ray_cast(
        inv @ Vector((x, y, 0.1)), inv.to_3x3() @ Vector((0, 0, -1)), distance=4.0
    )
    return (t @ p).z if ok else None


def _wheels(w, p, yaw, half):
    out = []
    for d in (-half, half):
        x, y = p.x + d * cos(yaw), p.y + d * sin(yaw)
        out.append(max(z for s in w.north_support67 if (z := _ray(s, x, y)) is not None))
    return out


def _plants(w, pool, report):
    import numpy as np

    x0, y0 = CENTER
    soil = _ray(pool, x0, y0)
    if soil is None or abs(soil + 1.51955) > 0.003:
        raise ValueError(("启林北树池土面已变更", soil))
    # Inner stone is a polygon, inradius 1.078 m. Fit actual low fronds,
    # including anisotropic stretch and random tilt, inside a 1.045 m circle.
    limit = 1.045
    tightened = 0
    for i in range(33):
        kind = "lgrgf"[i % 5]
        angle = i * 2.39996
        r = (0.063 if kind == "f" else 0.108) * sqrt(i)
        delta = np.array([r * cos(angle), r * sin(angle)])
        x, y = x0 + delta[0], y0 + delta[1]
        z = _ray(pool, x, y)
        if z is None or abs(z - soil) > 0.001:
            raise ValueError(("启林北植株离土", i, x, y, z))
        o = w.eco.at(kind, float(x), float(y), z - 0.003, 0.73 + 0.17 * sin(i))
        v = np.empty((len(o.data.vertices), 3), dtype="f")
        o.data.vertices.foreach_get("co", v.ravel())
        t = np.asarray(o.matrix_basis.to_3x3())
        p = v @ t.T
        # Include tilted fronds that could dip under the rim after a change of girth.
        low = np.minimum(p[:, 2], v[:, 2] * t[2, 2]) <= 0.072
        if np.linalg.norm(p[low, :2] + delta, axis=1).max() > limit:
            upright = v[low, 2:3] * t[:2, 2]
            span = np.linalg.norm(p[low, :2] - upright, axis=1).max()
            fac = (limit - r - np.linalg.norm(upright, axis=1).max()) / span
            o.scale.x *= float(fac)
            o.scale.y *= float(fac)
            tightened += 1
    report["planter"] = dict(center=CENTER, soil=soil, count=33, adjusted=tightened)


def prepare(w):
    assert w.key == "north"
    surfaces = [o for o in w.s.objects if o.type == "MESH" and not o.hide_render]
    w.north_support67 = [
        o for o in surfaces if "庭院步路" in o.name or o.name.startswith("稻香园 · 餐前广场延续")
    ]
    info = w.report["north_contact67"] = {"standing": [], "parked": []}
    if hasattr(w, "pickup"):
        p, yaw, _ = w.pickup
        rear, front = _wheels(w, p, yaw, 0.52)
        if abs(rear - front) > 0.002:
            raise ValueError(("取车点坡度已变更", rear, front))
        # All lift/clasp/fold transforms use this same root, including the camera.
        p = p.copy()
        p.z = 0.5 * (rear + front) + 0.00005
        w.pickup = p, yaw, p.z
        info["pickup"] = dict(rear=rear, front=front, root=list(p))
    for o in w.s.objects:
        if o.type == "EMPTY" and not o.parent and o.name.startswith("课前 · "):
            key = o.name[len("课前 · ") :]
            if key in STATIC:
                o.location = STATIC[key]
                info["standing"].append(key)
    if hasattr(w, "eco"):
        _plants(w, next(o for o in surfaces if "石砌树池" in o.name), info)


def park(w, o):
    """Handle only the ten foreground instances. Return False for the legacy fleet."""
    p = o.location
    if not (1212.3 < p.x < 1226.1 and 623.75 < p.y < 624.65):
        return False
    yellow = o.instance_collection == w.station.get("yellow")
    if yellow and abs(p.x - 1223.09245) < 0.01 and abs(p.y - 624.40605) < 0.01:
        p.y -= 0.20  # place both feet of the stand clear of a raised brick edge
    half = 0.5302 if yellow else 0.52
    a, c = _wheels(w, p, o.rotation_euler.z, half)
    if abs(a - c) > 0.018:
        raise ValueError(("停车点跨过路沿", o.name, a, c))
    p.z = 0.5 * (a + c) + 0.00004
    o.rotation_euler.y = -atan2(c - a, 2 * half)
    w.report["north_contact67"]["parked"].append([o.name, a, c, p.z])
    return True


def classes(w):
    import walk66

    placed = []
    for i, (x, y, yaw, speed, theme, phase, z, grade) in enumerate(WALKS):
        walk66.passing(
            w,
            "north · 去早课 " + str(i),
            (x, y, z),
            yaw,
            speed,
            theme,
            phase,
            frames=90,
            grade=grade,
        )
        placed.append([x, y])
    w.report["pedestrians67"] = placed
