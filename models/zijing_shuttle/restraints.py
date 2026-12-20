# SPDX-License-Identifier: GPL-3.0-only
"""Two-point lap restraints. Metres relative to the vehicle, no occupants.

Restraint.NN.Fixed stays on the cushion. Display exactly one of Open
(stowed on the cushion) and Closed (around a seated occupant) per place.
NN follows the seat anchors in rig.py, beginning with 00 for the driver.
"""

from math import cos, sin, pi
from geometry import Geometry, cross, normal, sub
from seats import PLACES, ROWS


# In the reference seat frame the belt feeds from the negative X side.
# These datums are shared by both poses and the receiving buckle.
FEED = (-0.175, 0.099, 0.026)
SOCKET = (0.167, -0.026, 0.096)
FOOT = (0.175, 0.118, -0.006)
STRAP_END = -0.034
LOOP = 0.007
METAL = "seat_alloy"
PLASTIC = "seat_iron"
WEB = "seat_webbing"
THREAD = "seat_thread"
RED = "seat_release"


def offset(p, axis, distance):
    return tuple(x + distance * y for x, y in zip(p, axis))


def frame(origin, axis):
    """Local X along the latch, Y across its slot, Z out of the case."""
    along = normal(axis)
    across = normal((-along[1], along[0], 0))
    above = cross(along, across)

    def point(x, y, z):
        return tuple(a + x * b + y * c + z * d for a, b, c, d in zip(origin, along, across, above))

    return point


def perimeter(length, width, radius):
    for j, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for k in range(3):
            a = (j + k / 2) * pi / 2
            yield (
                sx * (length / 2 - radius) + radius * cos(a),
                sy * (width / 2 - radius) + radius * sin(a),
            )


def casing(g, group, material, point, center, size, radius, opening=None):
    """Rounded housing or a punched plate. The slot has real interior walls."""
    x, y, z = center
    length, width, depth = size
    edge = min(radius / 2, depth / 4, 0.0016)
    sections = [(-depth / 2, edge), (-depth / 2 + edge, 0), (depth / 2 - edge, 0), (depth / 2, edge)]
    vertices, faces = [], []
    n = 12
    for level, inset in sections:
        outline = perimeter(length - 2 * inset, width - 2 * inset, radius - inset)
        vertices.extend(point(x + a, y + b, z + level) for a, b in outline)
    for h in range(3):
        for i in range(n):
            a, b = h * n + i, h * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    if opening:
        for level in (-depth / 2, depth / 2):
            vertices.extend(point(x + a, y + b, z + level) for a, b in perimeter(*opening))
        for a in range(n):
            b = (a + 1) % n
            faces.extend(
                (
                    (a, a + 4 * n, b + 4 * n, b),
                    (a + 3 * n, b + 3 * n, b + 5 * n, a + 5 * n),
                    (a + 4 * n, a + 5 * n, b + 5 * n, b + 4 * n),
                )
            )
    else:
        faces.extend((tuple(reversed(range(n))), tuple(range(3 * n, 4 * n))))
    g.mesh(group, material, vertices, faces)


def hardware(g):
    # The central bosses penetrate the pan. A through axle and two end
    # caps flank the exposed, rolled portion of the webbing.
    group = "Fixed"
    for x in (FEED[0], FOOT[0]):
        g.box(group, PLASTIC, (x, 0.119, -0.050), (0.051, 0.046, 0.108))
        g.box(group, METAL, (x, 0.119, 0.001), (0.061, 0.055, 0.007))

    def axle(a, b, r, mat, n=16):
        g.rod(group, mat, (FEED[0] + a, 0.119, 0.020), (FEED[0] + b, 0.119, 0.020), r, n)

    axle(-0.024, 0.024, 0.0215, WEB, 24)
    for sign in (-1, 1):
        axle(sign * 0.024, sign * 0.029, 0.0245, PLASTIC, 24)
        axle(sign * 0.029, sign * 0.032, 0.009, METAL, 6)
    # The inclined receiver has two lips separated by a true insertion
    # gap, a spring-release key and a rigid stalk down to its anchor.
    socket = frame(SOCKET, sub(FOOT, SOCKET))

    def part(mat, center, size, r):
        casing(g, group, mat, socket, center, size, r)

    part(WEB, (0.115, 0, 0), (0.118, 0.032, 0.018), 0.006)
    part(PLASTIC, (0.048, 0, 0), (0.049, 0.050, 0.029), 0.007)
    for sign in (-1, 1):
        part(PLASTIC, (0.013, 0, sign * 0.0085), (0.026, 0.050, 0.012), 0.004)
        part(PLASTIC, (0.013, sign * 0.019, 0), (0.026, 0.012, 0.006), 0.002)
    part(RED, (0.024, 0, 0.016), (0.035, 0.037, 0.007), 0.005)
    for i in range(3):
        x = 0.015 + i * 0.008
        g.rod(group, RED, socket(x, -0.013, 0.0194), socket(x, 0.013, 0.0194), 0.00075, 6)
    g.rod(group, METAL, socket(0.053, -0.026, 0), socket(0.053, 0.026, 0), 0.004, 12)


def tongue(g, group, point):
    # Die-cut steel blade, shoulder and overmoulded eye. A 22 mm blade
    # enters the receiver, with the shoulder stopping just short of it.
    casing(g, group, METAL, point, (0.008, 0, 0), (0.028, 0.022, 0.003), 0.0035, (0.011, 0.012, 0.002))
    casing(g, group, METAL, point, (-0.011, 0, 0), (0.016, 0.037, 0.003), 0.0035)
    casing(
        g, group, PLASTIC, point, (-0.028, 0, 0), (0.028, 0.056, 0.011), 0.004, (0.009, 0.047, 0.002)
    )

    # Fold around the rear bar of the eye, through its slot, and return
    # underneath. Both ends stay aligned with the tongue in either pose.
    path = [
        (STRAP_END, LOOP),
        (-0.031, LOOP),
        (-0.029, 0.006),
        (-0.028, 0.004),
        (-0.028, -0.004),
        (-0.029, -0.006),
        (-0.031, -LOOP),
        (-0.042, -LOOP),
    ]
    vertices, faces = [], []
    for i, (x, z) in enumerate(path):
        a = path[max(0, i - 1)]
        b = path[min(len(path) - 1, i + 1)]
        dx, _, dz = normal((b[0] - a[0], 0, b[1] - a[1]))
        for w, h in ((-0.0225, -0.0014), (0.0225, -0.0014), (0.0225, 0.0014), (-0.0225, 0.0014)):
            vertices.append(point(x - dz * h, w, z + dx * h))
        if i:
            for k in range(4):
                u, v = 4 * (i - 1) + k, 4 * (i - 1) + (k + 1) % 4
                faces.append((u, v, v + 4, u + 4))
    faces.extend(((3, 2, 1, 0), tuple(range(len(vertices) - 4, len(vertices)))))
    g.mesh(group, WEB, vertices, faces)


def bezier(points, steps):
    a, b, c, d = points
    for j in range(steps + 1):
        t = j / steps
        u = 1 - t
        yield tuple(
            u**3 * w + 3 * u * u * t * x + 3 * u * t * t * y + t**3 * z
            for w, x, y, z in zip(a, b, c, d)
        )


def webbing(g, group, path, twist):
    # Sweep a solid 45 mm woven band. Rotate the wide axis around the
    # tangent to wrap the pelvis, gradually returning flat at the slot.
    vertices, faces = [], []
    seams, stitches = [], []
    last = len(path) - 1
    for i, p in enumerate(path):
        t = normal(sub(path[min(i + 1, last)], path[max(i - 1, 0)]))
        side = normal((-t[1], t[0], 0))
        up = cross(t, side)
        a = twist * sin(pi * i / last) ** 2
        side = tuple(cos(a) * x + sin(a) * y for x, y in zip(side, up))
        up = cross(t, side)

        def point(y, z):
            return offset(offset(p, side, y), up, z)

        vertices.extend(
            point(y, z)
            for y, z in ((-0.0225, -0.0014), (0.0225, -0.0014), (0.0225, 0.0014), (-0.0225, 0.0014))
        )
        for y in (-0.019, 0.019):
            seams.extend((point(y - 0.00052, 0.00155), point(y + 0.00052, 0.00155)))
        if i:
            for k in range(4):
                u, v = 4 * (i - 1) + k, 4 * (i - 1) + (k + 1) % 4
                faces.append((u, v, v + 4, u + 4))
            for u in (4 * i - 4, 4 * i - 2):
                stitches.append((u, u + 4, u + 5, u + 1))
    faces.extend(((3, 2, 1, 0), tuple(range(last * 4, last * 4 + 4))))
    g.mesh(group, WEB, vertices, faces)
    g.mesh(group, THREAD, seams, stitches)


def unit(index):
    g = Geometry()
    hardware(g)
    # Stowed metal and plastic rest on the high, flat part of the seat
    # cushion. Slightly different laying angles avoid mechanical repetition.
    yaw = -0.10 - 0.041 * ((index * 3) % 5)
    tip = (0.071, -0.026 + 0.004 * (index % 4), LOOP + 0.0014)
    loose = frame(tip, (cos(yaw), sin(yaw), 0))
    tongue(g, "Open", loose)
    fold = (-0.085, 0.009, 0.00155)
    path = list(bezier((FEED, (-0.175, 0.051, 0.024), (-0.146, 0.026, 0.00155), fold), 16))
    path += list(
        bezier((fold, (-0.046, -0.002, 0.00155), loose(-0.056, 0, LOOP), loose(STRAP_END, 0, LOOP)), 16)
    )[1:]
    webbing(g, "Open", path, 0.005)

    latched = frame(SOCKET, sub(FOOT, SOCKET))
    tongue(g, "Closed", latched)
    lap = (0, -0.152, 0.141)
    path = list(bezier((FEED, (-0.175, 0.015, 0.033), (-0.198, -0.152, 0.141), lap), 22))
    path += list(
        bezier((lap, (0.125, -0.152, 0.141), latched(-0.098, 0, LOOP), latched(STRAP_END, 0, LOOP)), 20)
    )[1:]
    webbing(g, "Closed", path, 0.94)
    return g


def build(g):
    g.material(WEB, "#21212a", 0.88)
    g.material(PLASTIC, "#282d32", 0.32, 0.53)
    g.material(METAL, "#a4aeaf", 0.31, 0.67)
    g.material(RED, "#c92c29", 0.46)
    g.material(THREAD, "#737678", 0.73)
    index = 0
    for row, (y, places) in enumerate(zip(ROWS, PLACES)):
        facing = -1 if row == len(ROWS) - 1 else 1
        z = 0.826235 if row in (0, 4, 5) else 0.811
        for x in places:
            # Keep outer reels against the side of the bench, and mirror
            # the last row along Y for the rear-facing passengers.
            side = -1 if x > 0 else 1
            for (pose, material), (verts, faces) in unit(index).buffers.items():
                label = f"Restraint.{index:02}.{pose}"
                if side * facing < 0:
                    faces = [tuple(reversed(f)) for f in faces]
                g.mesh(
                    label, material, [(x + side * a, y + facing * b, z + c) for a, b, c in verts], faces
                )
            index += 1
