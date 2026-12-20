# SPDX-License-Identifier: GPL-3.0-only
"""六人间单元。局部 +Y 指向阳台，单位为米。只生成一套床架及四种家具朝向。"""

from math import pi, cos, sin, sqrt, radians

P = {
    "wall": "e7e6df",
    "white": "f0f1ec",
    "ivory": "dee3d9",
    "edge": "a4afa9",
    "floor": "d8d4c8",
    "bath": "ded9cc",
    "wet": "b7b0a1",
    "terrace": "a9aeaa",
    "pink": "b36b5c",
    "mosaic": "f2eee5",
    "tile": "eeeae0",
    "steel": "b4bfbe",
    "chrome": "cbd4d5",
    "trim": "677675",
    "dark": "313b42",
    "ink": "15232c",
    "blue": "75afd8",
    "blueIn": "3c789a",
    "chair": "2461a3",
    "heel": "647675",
    "desk": "c08d57",
    "ash": "dbc2a0",
    "pine": "ddb888",
    "pine2": "d1aa7c",
    "pine3": "e4bf93",
    "bronze": "938775",
    "tap": "b3a884",
    "mirror": "a4b9c1",
    "glass": "b6d0d5",
    "frost": "bdcfd0",
    "lamp": "fff7e3",
    "indicator": "83cbaa",
    "valve": "a23b31",
    "clay": "947465",
    "glue": "b5b6af",
    "meter": "c4a168",
    "hose": "aba9a3",
    "ceramic": "e6ded0",
    "cool": "a1c3c9",
    "cream": "dbd8cc",
    "split": "707b7b",
}
G = {}
origin = {}
angles = {}
uses = {}


def group(name, loc=(0, 0, 0), swing=0):
    global current
    current = G.setdefault(name, [])
    if name not in origin:
        origin[name] = loc
        if swing:
            angles[name] = swing


def geo(v, f, m, b=0, smooth=0):
    assert m in P
    current.append((v, f, m, b, smooth))


def box(c, s, m, b=0, yaw=0):
    x, y, z = c
    a, h, d = [i * 0.5 for i in s]
    assert min(s) > 0, (c, s)
    u, v = cos(yaw), sin(yaw)
    pts = [
        (x + i * u - j * v, y + i * v + j * u, z + k)
        for k in (-d, d)
        for i, j in [(-a, -h), (a, -h), (a, h), (-a, h)]
    ]
    geo(
        pts,
        [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
        m,
        min(b, min(s) * 0.38),
    )


def slab(x, X, y, Y, z, Z, m, b=0):
    box(((x + X) / 2, (y + Y) / 2, (z + Z) / 2), (X - x, Y - y, Z - z), m, b)


def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def unit(a):
    l = sqrt(sum(x * x for x in a))
    return tuple(x / l for x in a)


def rod(a, b, r, m, n=10, r2=None):
    e = unit(sub(b, a))
    u = unit(cross(e, (0, 0, 1) if abs(e[2]) < 0.93 else (1, 0, 0)))
    v = cross(e, u)
    verts = [
        tuple(c[k] + rr * (u[k] * cos(i * 2 * pi / n) + v[k] * sin(i * 2 * pi / n)) for k in range(3))
        for c, rr in [(a, r), (b, r2 or r)]
        for i in range(n)
    ]
    faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    geo(verts, faces + [tuple(reversed(range(n))), tuple(range(n, n * 2))], m, 0, n)


def path(p, r, m, n=8):
    for a, b in zip(p, p[1:]):
        rod(a, b, r, m, n)


def arc(x, y, z, r, a, b, n=6, plane="yz"):
    vs = []
    for i in range(n + 1):
        t = radians(a + (b - a) * i / n)
        u = r * cos(t)
        v = r * sin(t)
        vs.append((x, y + u, z + v) if plane == "yz" else (x + u, y, z + v))
    return vs


def railx(x, y, z, w, h, r, m):
    # Continuous bent upper guard, tangential corner radii
    q = 0.069
    path(
        [(x, y, z)]
        + arc(x, y + q, z + h - q, q, 180, 90, 4)
        + arc(x, y + w - q, z + h - q, q, 90, 0, 4)
        + [(x, y + w, z)],
        r,
        m,
    )


def localbox(s, x, X, y, Y, z, Z, m, b=0):
    slab(*sorted((s * x, s * X)), y, Y, z, Z, m, b)


LADDER_RUN = 0.115
CEILING = 2.95
# 据现场描述，蚊帐架接近天花。暂按顶帽留 50 mm，横杆轴线低于顶帽 30 mm。
CANOPY_GAP = 0.05
CAP_TOP = CEILING - CANOPY_GAP
CANOPY_RAIL = CAP_TOP - 0.030
# Full outside width of the two end posts. Fitted furniture sits between
# end frames along Y, flush with both faces along X.
FRAME_NEAR = 0.69 - 0.023
FRAME_FAR = 1.567 + 0.023
FRAME_WIDTH = FRAME_FAR - FRAME_NEAR
FRAME_CENTRE = (FRAME_NEAR + FRAME_FAR) / 2
BAY_HALF = 1.015
END_PLANE = BAY_HALF - 0.060
STUDY_DEPTH = 1.584 - 0.977
LOCKER_DEPTH = 1.584 - 0.998


def joinery(s, i):
    sy = 2.36 + 2.03 * i
    key = ("L" if s < 0 else "R") + str(i + 1)
    first = s == 1 and i == 0
    a = (sy + BAY_HALF - 0.010 - FRAME_WIDTH, sy + BAY_HALF - 0.010)
    b = (sy + BAY_HALF + 0.010, sy + BAY_HALF + 0.010 + FRAME_WIDTH)
    (c0, c1), (d0, d1) = (a, b) if first else (b, a)
    dm = (d0 + d1) * 0.5
    cm = (c0 + c1) * 0.5
    # From the aisle, local right is +Y on the west row and -Y on the east row.
    # Keep the access and the safety rail independent of the desk/locker arrangement.
    ladder = sy + 2.03 - 0.256 if s < 0 else sy + 0.256
    start, end = (sy + 0.085, ladder - 0.251) if s < 0 else (ladder + 0.251, sy + 1.945)
    uses[key] = dict(start=sy, desk=[d0, d1], wardrobe=[c0, c1], ladder=ladder, guard=[start, end])

    def B(*args):
        localbox(s, *args)

    group(key + "_Bunk", (s * 1.13, sy, 0))
    for a in (sy + 0.031, sy + 1.999):
        for x in (0.69, 1.567):
            B(x - 0.023, x + 0.023, a - 0.023, a + 0.023, 0.018, 1.808, "ivory", 0.004)
            B(x - 0.025, x + 0.025, a - 0.025, a + 0.025, 0, 0.018, "heel", 0.002)
            B(x - 0.011, x + 0.011, a - 0.011, a + 0.011, 1.808, CAP_TOP - 0.022, "ivory", 0.002)
            B(x - 0.015, x + 0.015, a - 0.015, a + 0.015, CAP_TOP - 0.031, CAP_TOP, "edge", 0.0015)
            B(x - 0.025, x + 0.025, a - 0.025, a + 0.025, 1.771, 1.807, "ivory", 0.002)
        B(0.713, 1.544, a - 0.021, a + 0.021, 1.69, 1.797, "ivory", 0.003)
        for z in (1.906, 2.067, CANOPY_RAIL):
            rod((s * 0.701, a, z), (s * 1.556, a, z), 0.010 if z > 2.2 else 0.013, "ivory", 8)
    for x in (0.69, 1.567):
        B(x - 0.022, x + 0.022, sy + 0.054, sy + 1.976, 1.665, 1.798, "ivory", 0.0035)
        rod((s * x, sy + 0.042, CANOPY_RAIL), (s * x, sy + 1.988, CANOPY_RAIL), 0.009, "ivory", 8)
    for z in (1.687, 1.77):
        B(0.659, 0.668, sy + 0.064, sy + 1.966, z, z + 0.011, "white", 0.002)
    for j in range(5):
        t = sy + 0.20 + j * 0.407
        B(0.712, 1.545, t - 0.017, t + 0.017, 1.721, 1.757, "ivory", 0.002)
    for j in range(16):
        t = sy + 0.056 + j * 0.12
        B(
            0.713,
            1.544,
            t,
            t + 0.118,
            1.757,
            1.785,
            ("pine", "pine2", "pine", "pine3", "pine", "pine2")[j % 6],
            0.0018,
        )
    for t in (sy + 0.031, sy + 1.999):
        for z in (1.697, 1.764):
            rod((s * 0.667, t, z), (s * 0.660, t, z), 0.0065, "steel", 8)
    # Pattern in the powder-coated sheet is a dark enamel mark, not geometry holes.
    railx(0.69 * s, start, 1.798, end - start, 0.355, 0.014, "ivory")
    B(0.679, 0.701, start + 0.012, end - 0.012, 1.798, 1.985, "ivory", 0.003)
    B(0.676, 0.704, start + 0.014, end - 0.014, 1.966, 1.986, "white", 0.003)
    for t in (start + 0.39 * (end - start), start + 0.61 * (end - start)):
        B(0.68, 0.7, t - 0.009, t + 0.009, 1.985, 2.142, "ivory", 0.001)
    B(
        0.673,
        0.679,
        start + 0.39 * (end - start) - 0.01,
        start + 0.61 * (end - start) + 0.01,
        1.836,
        1.958,
        "white",
        0.002,
    )
    for j in range(15):
        f = (j + 0.5) / 15
        if 0.36 < f < 0.64:
            continue
        t = start + 0.035 + (end - start - 0.07) * f
        for z in (1.851, 1.919):
            # One small diamond per perforation, surface with outward normal
            v = [
                (s * 0.6788, t + dy, z + dz)
                for dy, dz in [(0, -0.008), (0.005, 0), (0, 0.008), (-0.005, 0)]
            ]
            geo(v, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], "trim")
    # The climbing rails pitch towards the bunk. Each tread remains horizontal.
    foot = 0.647 - LADDER_RUN

    def run(z):
        return foot + LADDER_RUN * (z - 0.024) / 1.90

    group(key + "_Ladder", (s * foot, ladder, 0))
    for t in (ladder - 0.17, ladder + 0.17):
        rod((s * foot, t, 0.024), (s * 0.647, t, 1.924), 0.017, "ivory", 10)
        rod((s * foot, t, 0), (s * foot, t, 0.024), 0.022, "heel", 10)
        rod((s * 0.647, t, 1.924), (s * 0.647, t, 2.045), 0.017, "ivory", 10)
        path(
            arc(0.705 * s, t, 2.045, 0.058, 180 if s == 1 else 0, 0 if s == 1 else 180, 7, "xz"),
            0.017,
            "ivory",
            10,
        )
        rod((s * 0.763, t, 2.045), (s * 0.763, t, 1.802), 0.013, "ivory", 8)
        B(0.749, 0.777, t - 0.015, t + 0.015, 1.785, 1.839, "blue", 0.002)
        B(run(1.70) + 0.012, 0.668, t - 0.014, t + 0.014, 1.68, 1.721, "ivory", 0.002)
        rod((s * run(1.70), t, 1.70), (s * (run(1.70) - 0.022), t, 1.70), 0.007, "steel", 8)
    for j in range(5):
        z = 0.31 + 0.321 * j
        x = run(z)
        B(x - 0.065, x + 0.022, ladder - 0.156, ladder + 0.156, z - 0.023, z + 0.005, "ivory", 0.004)
        B(x - 0.053, x + 0.005, ladder - 0.143, ladder + 0.143, z + 0.005, z + 0.008, "cream", 0.001)
        for t in (ladder - 0.17, ladder + 0.17):
            rod((s * (x - 0.014), t, z - 0.008), (s * (x - 0.02), t, z - 0.008), 0.006, "steel", 8)
    group(key + "_Locker", (s * (1.584 - LOCKER_DEPTH / 2), cm, 0))
    B(1.024, 1.584, c0 + 0.018, c1 - 0.018, 0.064, 1.632, "edge")
    B(1.04, 1.57, c0 + 0.016, c1 - 0.016, 0, 0.045, "trim", 0.002)
    for z in (0.045, 1.203, 1.632):
        B(0.998, 1.584, c0, c1, z, z + 0.019, "ivory", 0.002)
    for t in [c0, c1 - 0.018]:
        B(0.999, 1.584, t, t + 0.018, 0.063, 1.633, "ivory", 0.002)
    for z, Z in ((0.066, 1.201), (1.224, 1.630)):
        for a, b, sgn in [(c0 + 0.02, cm - 0.002, -1), (cm + 0.002, c1 - 0.02, 1)]:
            B(1.00, 1.024, a, b, z, Z, "blue", 0.003)
            t = cm + sgn * 0.024
            h = (z + Z) / 2 + 0.038
            B(0.997, 1.0, t - 0.009, t + 0.009, h - 0.069, h + 0.069, "blueIn", 0.001)
            B(
                0.992,
                0.997,
                t + 0.004 * sgn - 0.003,
                t + 0.004 * sgn + 0.003,
                h - 0.065,
                h + 0.065,
                "blue",
                0.001,
            )
        rod(
            (s * 1.0, cm - 0.021, (z + Z) / 2 - 0.083),
            (s * 0.991, cm - 0.021, (z + Z) / 2 - 0.083),
            0.013,
            "chrome",
        )
        rod(
            (s * 0.991, cm - 0.021, (z + Z) / 2 - 0.083),
            (s * 0.989, cm - 0.021, (z + Z) / 2 - 0.083),
            0.005,
            "dark",
            8,
        )
    group(key + "_Study", (s * (1.584 - STUDY_DEPTH / 2), dm, 0))
    for t in (d0 + 0.028, d1 - 0.028):
        for x in (1.031, 1.551):
            B(x - 0.017, x + 0.017, t - 0.014, t + 0.014, 0.016, 0.73, "ivory", 0.002)
            B(x - 0.019, x + 0.019, t - 0.016, t + 0.016, 0, 0.016, "heel", 0.002)
        B(1.048, 1.534, t - 0.012, t + 0.012, 0.088, 0.113, "ivory", 0.002)
    B(1.532, 1.561, d0 + 0.042, d1 - 0.042, 0.177, 0.213, "ivory", 0.002)
    B(0.977, 1.584, d0, d1, 0.73, 0.76, "desk", 0.006)
    B(0.979, 0.985, d0 + 0.003, d1 - 0.003, 0.724, 0.73, "clay", 0.001)
    B(1.003, 1.53, d0 + 0.042, d1 - 0.042, 0.587, 0.607, "ivory", 0.002)
    B(1.023, 1.515, d0 + 0.042, d1 - 0.042, 0.607, 0.73, "edge")
    for t in [d0 + 0.064, dm - 0.009, d1 - 0.082]:
        B(0.998, 1.023, t, t + 0.018, 0.607, 0.73, "ivory")
    for a, b in ((d0 + 0.085, dm - 0.012), (dm + 0.012, d1 - 0.085)):
        t = (a + b) / 2
        B(1.002, 1.023, a, b, 0.61, 0.727, "blue", 0.002)
        B(0.999, 1.002, t - 0.076, t + 0.076, 0.667, 0.693, "blueIn", 0.001)
        B(0.994, 0.999, t - 0.08, t + 0.08, 0.658, 0.67, "blue", 0.001)
    # Open bookcase and a blank outlet panel
    for a in (d0 + 0.020, d1 - 0.038):
        B(1.337, 1.582, a, a + 0.018, 0.76, 1.664, "ivory", 0.0025)
    B(1.57, 1.582, d0 + 0.038, d1 - 0.038, 0.76, 1.664, "cream")
    for z in (1.186, 1.426, 1.646):
        B(1.337, 1.57, d0 + 0.038, d1 - 0.038, z, z + 0.018, "ivory", 0.002)
    for z, Z in [(1.204, 1.426), (1.444, 1.646)]:
        B(1.338, 1.57, dm - 0.009, dm + 0.009, z, Z, "ivory", 0.001)
    t = dm + 0.288
    B(1.556, 1.57, t - 0.061, t + 0.061, 0.867, 0.943, "white", 0.003)
    for j in (-1, 1):
        for d in (-1, 1):
            B(
                1.555,
                1.556,
                t + 0.028 * j + 0.008 * d - 0.002,
                t + 0.028 * j + 0.008 * d + 0.002,
                0.893,
                0.906,
                "trim",
            )
    # Blue institutional chair tucked in, raised back with open ventilation slots
    cy = dm
    group(key + "_Chair", (s * 0.989, cy, 0))
    for t in (cy - 0.184, cy + 0.184):
        for x, q in [(0.851, 0.802), (1.156, 1.192)]:
            rod((s * q, t, 0.024), (s * x, t, 0.425), 0.012, "steel", 8)
            rod((s * q, t, 0), (s * q, t, 0.024), 0.014, "heel", 8)
        rod((s * 0.835, t, 0.418), (s * 1.17, t, 0.418), 0.012, "steel", 8)
        rod((s * 0.841, t, 0.412), (s * 0.801, t, 0.811), 0.011, "steel", 8)
        rod((s * 0.813, t, 0.428), (s * 0.775, t, 0.813), 0.010, "ivory", 8)
    for x in (0.835, 1.17):
        rod((s * x, cy - 0.18, 0.416), (s * x, cy + 0.18, 0.416), 0.011, "steel", 8)
    B(0.851, 1.188, cy - 0.206, cy + 0.206, 0.43, 0.463, "chair", 0.012)
    B(1.188, 1.221, cy - 0.206, cy + 0.206, 0.426, 0.459, "chair", 0.01)
    for j in range(4):
        z = 0.534 + 0.073 * j
        x = 0.827 - (z - 0.52) * 0.1
        B(x - 0.016, x + 0.007, cy - 0.203, cy + 0.203, z, z + 0.057, "chair", 0.009)
        if j < 3:
            for yd in (-0.18, 0.18):
                B(
                    x - 0.014,
                    x + 0.003,
                    cy + yd - 0.018,
                    cy + yd + 0.018,
                    z + 0.057,
                    z + 0.073,
                    "chair",
                    0.003,
                )
    # crossbar between legs
    rod((s * 0.826, cy - 0.175, 0.217), (s * 0.826, cy + 0.175, 0.217), 0.009, "steel", 8)


def fitted(k, nook):
    # nook=1: desk on viewer's left. nook=2 mirrors furniture only.
    # Local +X for the east row (and -X for the west) is the desk back.
    key = k[:2]
    if isinstance(nook, dict):
        nook = nook.get(key, 0)
    if not nook or key not in uses:
        return origin[k], 0
    item = k[3:]
    if item not in ("Study", "Chair", "Locker"):
        return origin[k], 0
    s = -1 if key[0] == "L" else 1
    # 3,4 keep desk and locker parallel to the wall, ordered as seen from the aisle.
    if nook in (3, 4):
        side = 1 if nook == 3 else -1
        x, _, z = origin[k]
        offset = (FRAME_WIDTH / 2 + 0.010) * (-1 if item == "Locker" else 1)
        return (x, uses[key]["start"] + BAY_HALF + s * side * offset, z), 0
    side = -1 if nook == 2 else 1
    offset = {
        "Study": END_PLANE - STUDY_DEPTH / 2,
        "Locker": -END_PLANE + LOCKER_DEPTH / 2,
        "Chair": END_PLANE - STUDY_DEPTH - 0.164,
    }[item]
    pos = (s * FRAME_CENTRE, uses[key]["start"] + BAY_HALF + s * side * offset, 0)
    return pos, side * (-90 if item == "Locker" else 90)


def world_point(k, p, nook):
    u, v, w = sub(p, origin[k])
    (x, y, z), a = fitted(k, nook)
    if a == 90:
        u, v = -v, u
    if a == -90:
        u, v = v, -u
    return x + u, y + v, z + w


def overhead():
    group("LightFittings")
    for y in (3.602, 6.868):
        box((0, y, 2.926), (0.148, 1.235, 0.048), "white", 0.007)
        for x in (-0.038, 0.038):
            rod((x, y - 0.574, 2.881), (x, y + 0.574, 2.881), 0.0145, "lamp", 10)
            for d in (-0.595, 0.595):
                box((x, y + d, 2.884), (0.036, 0.042, 0.036), "ivory", 0.003)
    group("AirConditioner")
    slab(-0.417, 0.417, 8.211, 8.45, 2.596, 2.87, "white", 0.042)
    slab(-0.385, 0.385, 8.207, 8.224, 2.62, 2.669, "trim", 0.004)
    slab(-0.375, 0.375, 8.198, 8.208, 2.626, 2.649, "ivory", 0.002)
    slab(-0.374, 0.374, 8.2, 8.217, 2.732, 2.738, "edge", 0.001)
    slab(0.279, 0.315, 8.207, 8.212, 2.71, 2.72, "indicator", 0.001)
    # 管线绕开靠阳台的上铺立杆。
    path(
        [(-0.417, 8.393, 2.681), (-0.725, 8.369, 2.648), (-1.376, 8.369, 2.54), (-1.462, 8.45, 2.532)],
        0.026,
        "cream",
    )


SHELF_DEPTH = 0.86
WET_END = 1.34
SEPARATOR = 0.06
NICHE = (0.58, 1.60, WET_END + SEPARATOR, 2.30)
SHELF_Y = (NICHE[2] + NICHE[3]) / 2


def entrance():
    group("EntryShell")
    for s in (-1, 1):
        # Both service windows face the access gallery.
        a, b, h, H = (0.718, 1.35, 1.857, 2.448) if s < 0 else (0.807, 1.323, 1.818, 2.32)
        for x, X, z, Z in [(0.47, a, 0, 2.56), (b, 1.6, 0, 2.56), (a, b, 0, h), (a, b, H, 2.56)]:
            localbox(s, x, X, -0.20, 0, z, Z, "wall")
        localbox(s, 0.58, 1.60, 2.3, 2.36, 0, 2.32, "wall")
        off = 0.166 if s < 0 else 0
        for a, b in [(0, 0.14 + off), (0.80 + off, NICHE[2] if s > 0 else 2.30)]:
            localbox(s, 0.58, 0.67, a, b, 0, 2.95, "wall")
        localbox(s, 0.58, 0.67, 0.14 + off, 0.8 + off, 2.02, 2.95, "wall")
        localbox(s, 0.67, 1.60, WET_END, NICHE[2], 0, 2.95, "wall")
    # Leave the unknown space behind the flush return sealed in section views.
    slab(-1.60, -0.67, NICHE[2], 2.30, 2.89, 2.95, "edge")
    # Open storage recess x=.58 to 1.60. The side wall is the only rear enclosure.
    slab(-1.60, 1.60, -0.2, 0, 2.56, 2.95, "wall")
    slab(-1.60, 1.60, 2.30, 2.36, 2.32, 2.95, "wall")
    group("EntryFloor")
    slab(-1.6, 1.6, -0.2, 0, -0.12, 0, "edge")
    slab(-0.67, 0.67, 0, 2.36, -0.12, 0, "floor")
    for s in [-1, 1]:
        localbox(s, 0.67, 1.60, WET_END, 2.36, -0.12, 0, "floor")
    slab(-1.60, -0.67, 0, WET_END, -0.12, 0, "wet")
    for x, X, y, Y in [
        (0.67, 0.858, 0, WET_END),
        (1.326, 1.60, 0, WET_END),
        (0.858, 1.326, 0, 0.289),
        (0.858, 1.326, 0.902, WET_END),
    ]:
        slab(x, X, y, Y, -0.12, 0, "wet")
    group("EntryFrame")
    for s in [-1, 1]:
        localbox(s, 0.423, 0.47, -0.119, 0.008, 0, 2.56, "bronze", 0.002)
        off = 0.166 if s < 0 else 0
        localbox(s, 0.57, 0.58, 0, 0.105 + off, 0, 0.07, "edge")
        localbox(s, 0.57, 0.58, 0.835 + off, NICHE[2] if s > 0 else 2.3, 0, 0.07, "edge")
        localbox(s, 0.67, 0.68, 0, 0.134 + off, 0, 1.80, "bath")
        localbox(s, 0.67, 0.68, 0.806 + off, WET_END, 0, 1.80, "bath")
        if s > 0:
            localbox(s, 0.67, 0.68, 0.14, 0.80, 1.986, 2.02, "bath")
        localbox(s, 0.68, 1.59, 0, 0.01, 0, 1.8, "bath")
    for z in (2.12, 2.504):
        slab(-0.423, 0.423, -0.119, 0.008, z, z + 0.056, "bronze", 0.002)
    slab(-0.423, 0.423, -0.09, -0.081, 2.176, 2.504, "frost")
    for j in (2.22, 2.34, 2.46):
        rod((-0.423, -0.016, j), (0.423, -0.016, j), 0.008, "steel")
    slab(-0.425, 0.425, -0.12, 0.011, 0, 0.012, "trim", 0.001)
    for z in (0.221, 1.025, 1.816):
        rod((-0.417, -0.104, z), (-0.417, -0.104, z + 0.083), 0.004, "bronze")
        slab(-0.423, -0.420, -0.109, -0.099, z, z + 0.083, "bronze")

    group("BathFrame")
    for y in (0.306, 0.938):
        slab(-0.68, -0.56, y, y + 0.028, 0, 2.02, "cream", 0.002)
    slab(-0.68, -0.56, 0.334, 0.938, 1.981, 2.02, "cream", 0.003)
    for z in (0.226, 1.61):
        rod((-0.661, 0.934, z), (-0.661, 0.934, z + 0.09), 0.004, "steel", 10)
        slab(-0.674, -0.662, 0.937, 0.938, z, z + 0.09, "steel")
    slab(-0.58, -0.567, 0.05, 0.242, 1.146, 1.234, "cream", 0.003)
    for y in (0.077, 0.122, 0.183, 0.213):
        slab(-0.567, -0.556, y - 0.012, y + 0.012, 1.187, 1.214, "ivory", 0.002)
    group("BathDoor", (-0.661, 0.934, 0.019), -80)
    for z in (0.226, 1.61):
        slab(-0.661, -0.653, 0.904, 0.930, z, z + 0.09, "steel", 0.0006)
    slab(-0.653, -0.620, 0.337, 0.930, 0.019, 1.977, "cream", 0.002)
    for a, b in [(-0.619, -0.615), (-0.658, -0.654)]:
        for t in (0.336, 0.887):
            slab(a - 0.001, b + 0.001, t, t + 0.042, 0.02, 1.974, "ivory", 0.001)
        for z in (0.04, 0.856, 1.911):
            slab(a - 0.001, b + 0.001, 0.378, 0.887, z, z + 0.061, "ivory", 0.001)
        for y in (0.46, 0.568, 0.676, 0.784):
            for z, Z in ((0.101, 0.856), (0.917, 1.911)):
                slab(a - 0.001, b + 0.001, y, y + 0.0019, z, Z, "edge")
    path(
        [(-0.62, 0.354, 0.902), (-0.591, 0.354, 0.914), (-0.59, 0.354, 0.975), (-0.62, 0.354, 0.99)],
        0.004,
        "chrome",
    )
    for s in (1,):
        group("WCDoor")
        B = lambda x, X, *args: localbox(s, x, X, *args)
        for yy in (0.14, 0.772):
            B(0.57, 0.681, yy, yy + 0.028, 0, 2.02, "cream", 0.002)
        B(0.57, 0.681, 0.168, 0.772, 1.98, 2.02, "cream", 0.002)
        B(0.612, 0.644, 0.169, 0.771, 0.015, 1.979, "cream", 0.003)
        for y in (0.261, 0.367, 0.473, 0.579, 0.685):
            B(0.61, 0.612, y, y + 0.002, 0.032, 1.96, "edge")
        y = 0.708 if s < 0 else 0.232
        B(0.60, 0.61, y - 0.022, y + 0.022, 0.889, 1.026, "steel", 0.002)
        rod((s * 0.555, y, 0.984), (s * 0.60, y, 0.984), 0.011, "steel")
        rod((s * 0.555, y, 0.984), (s * 0.555, y + s * 0.095, 0.984), 0.011, "steel")
        B(0.576, 0.58, 0.856, 0.942, 1.251, 1.344, "white")
        B(0.572, 0.576, 0.876, 0.922, 1.266, 1.33, "ivory")
    group("EntryShelves", (1.56 - SHELF_DEPTH / 2, SHELF_Y, 0))
    # The rack can be moved or removed without exposing a sealed cavity.
    # Its depth is estimated from the shadow and visible rails in the reference.
    x0 = 1.56 - SHELF_DEPTH
    x1 = 1.56
    y0 = SHELF_Y - 0.386
    y1 = SHELF_Y + 0.386
    for x in (x0 + 0.014, x1 - 0.014):
        for y in (y0 + 0.014, y1 - 0.014):
            box((x, y, 1.026), (0.028, 0.028, 2.012), "ivory", 0.0016)
            box((x, y, 0.01), (0.034, 0.034, 0.020), "heel", 0.001)
            for z in (0.068, 0.454, 1.115, 1.987):
                rod((x - 0.014, y, z), (x - 0.017, y, z), 0.004, "steel", 6)
    for z in (0.071, 0.454, 1.115, 1.987):
        for y in (y0, y1 - 0.028):
            slab(x0 + 0.028, x1 - 0.028, y, y + 0.028, z - 0.017, z + 0.017, "ivory", 0.002)
        for x in (x0, x1 - 0.028):
            slab(x, x + 0.028, y0 + 0.028, y1 - 0.028, z - 0.017, z + 0.017, "ivory", 0.002)
        # Folded metal slats span the shelf, drawing the eye to the full depth.
        for j in range(12):
            step = (x1 - x0 - 0.056) / 12
            a = x0 + 0.028 + j * step
            slab(a + 0.002, a + step - 0.002, y0 + 0.028, y1 - 0.028, z + 0.005, z + 0.017, "ivory", 0.0015)
    rod((x0 + 0.112, y0 + 0.028, 1.915), (x0 + 0.112, y1 - 0.028, 1.915), 0.009, "steel")
    for y in (y0 + 0.026, y1 - 0.026):
        rod((x0 + 0.112, y, 1.909), (x0 + 0.112, y, 1.97), 0.005, "steel")


def plumbing():
    shower()
    group("WC")
    slab(1.59, 1.6, 0, WET_END, 0, 1.8, "bath")
    slab(0.68, 1.59, WET_END - 0.01, WET_END, 0, 1.8, "bath")
    for x in (0.807, 1.292):
        slab(x, x + 0.031, -0.119, -0.051, 1.818, 2.32, "cream")
    for z in (1.818, 2.289):
        slab(0.838, 1.292, -0.119, -0.051, z, z + 0.031, "cream")
    slab(0.838, 1.292, -0.119, -0.112, 1.849, 2.289, "frost")
    for x in (0.915, 1.065, 1.215):
        rod((x, -0.049, 1.849), (x, -0.049, 2.289), 0.009, "steel")
    slab(0.923, 1.261, 0.01, 0.168, 0.487, 0.766, "white", 0.028)
    slab(0.92, 1.264, 0.01, 0.173, 0.766, 0.789, "white", 0.009)
    rod((1.092, 0.091, 0.789), (1.092, 0.091, 0.799), 0.024, "blueIn", 16)
    rod((1.092, 0.091, 0), (1.092, 0.091, 0.487), 0.022, "white")
    rod((1.478, 0.136, 0), (1.478, 0.136, 2.95), 0.056, "cream", 20)
    for z in (0.035, 0.49, 0.67, 1.17, 2.2):
        rod((1.478, 0.136, z), (1.478, 0.136, z + 0.04), 0.064, "ceramic" if z > 0.04 else "dark", 20)
    rod((1.478, 0.136, 0.58), (1.478, 0.225, 0.58), 0.036, "ivory", 16)
    rod((1.478, 0.225, 0.58), (1.478, 0.239, 0.58), 0.038, "ceramic", 8)
    for h in (0.33, 1.48):
        rod((1.51, 1.217, h), (1.59, 1.217, h), 0.009, "steel")
        rod((1.51, 1.217, h - 0.011), (1.51, 1.217, h + 0.011), 0.03, "trim", 16)
    rod((1.51, 1.217, 0), (1.51, 1.217, 1.80), 0.027, "dark")
    rod((1.51, 1.217, 0.614), (1.51, 0.49, 0.614), 0.014, "dark")
    rod((1.51, 0.662, 0.614), (1.51, 0.754, 0.614), 0.039, "dark")
    rod((1.51, 0.902, 0.614), (1.51, 0.902, 0.675), 0.008, "chrome")
    rod((1.51, 0.902, 0.675), (1.51, 0.902, 0.687), 0.035, "valve", 12)
    path(
        [
            (1.51, 0.49, 0.614),
            (1.51, 0.49, 0.179),
            (1.51, 0.242, 0.179),
            (1.373, 0.242, 0.179),
            (1.373, 0.099, 0.179),
            (1.286, 0.099, 0.179),
            (1.286, 0.099, 0.566),
            (1.261, 0.099, 0.566),
        ],
        0.011,
        "chair",
        10,
    )
    for z in (0.266, 0.32):
        rod((1.51, 0.49, z), (1.51, 0.49, z + 0.022), 0.017, "steel")
    slab(1.49, 1.59, 0.62, 0.797, 0.856, 0.927, "cool", 0.012)
    # Ceramic deck follows the drain bowl. The floor has a through opening.
    ring = []
    n = 32
    ff = []
    for j, (dx, dy, z) in enumerate(
        (
            (0.3065, 0.234, 0.0002),
            (0.257, 0.126, 0.001),
            (0.231, 0.111, -0.017),
            (0.182, 0.083, -0.078),
            (0.055, 0.043, -0.105),
        )
    ):
        for i in range(n):
            t = 2 * pi * i / n
            f = max(abs(cos(t)), abs(sin(t))) if j == 0 else 1
            ring.append((1.092 + dy * sin(t) / f, 0.5955 - dx * cos(t) / f + (0.058 if j == 4 else 0), z))
            if j:
                a = n * (j - 1) + i
                b = n * (j - 1) + (i + 1) % n
                ff.append((a, b, b + n, a + n))
    geo(ring, ff, "white")
    rod((1.092, 0.6535, -0.111), (1.092, 0.6535, -0.105), 0.058, "trim", 16)
    for s in [-1, 1]:
        for j in range(15):
            box((1.092 + s * 0.18, 0.392 + j * 0.029, 0.003), (0.069, 0.009, 0.006), "tile", 0.002)


def color(m):
    h = P[m]
    v = [int(h[j : j + 2], 16) / 255 for j in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in v)


def shower():
    group("Shower")
    slab(-1.6, -1.59, 0, WET_END, 0, 1.80, "bath")
    slab(-1.59, -0.68, 1.33, 1.34, 0, 1.8, "bath")
    # Shallow tiled return facing the open door.
    slab(-1.59, -1.50, 0.01, 0.754, 0, 1.80, "bath")
    slab(-1.60, -1.50, 0, 0.754, 1.80, 2.95, "wall")
    slab(-1.60, -1.50, 0.754, 1.34, 2.54, 2.95, "wall")
    # Build the front wall assembly in local coordinates looking toward the gallery.
    start = len(current)
    slab(-1.59, -1.526, 0.695, 0.83, 0.00, 1.8, "bath")
    slab(-1.6, -1.526, 0.695, 0.83, 1.8, 2.95, "wall")
    # High window set into the external return. Keep the sill clear.
    for y in (0.126, 0.818):
        slab(-1.713, -1.644, y, y + 0.031, 1.857, 2.448, "ivory", 0.002)
    for z in (1.857, 2.417):
        slab(-1.713, -1.644, 0.157, 0.818, z, z + 0.031, "ivory", 0.002)
    slab(-1.71, -1.705, 0.157, 0.818, 1.888, 2.417, "frost")
    slab(-1.714, -1.553, 0.126, 0.849, 1.842, 1.857, "white", 0.002)
    for y in (0.379, 0.580):
        slab(-1.64, -1.619, y, y + 0.016, 1.857, 2.448, "ivory", 0.001)
    for z in (2.11, 2.424):
        slab(-1.64, -1.619, 0.395, 0.58, z, z + 0.016, "ivory", 0.001)
    for y in (0.157, 0.596):
        slab(-1.654, -1.621, y, y + 0.222, 2.337, 2.35, "ivory", 0.001)
    for i in range(start + 2, len(current)):
        v, *tail = current[i]
        current[i] = ([(xx, 0.048 + (yy - 0.126) * (0.632 / 0.723), zz) for xx, yy, zz in v], *tail)
    slab(-1.590, -1.584, 0.156, 0.585, 1.18, 1.702, "steel", 0.002)
    slab(-1.584, -1.580, 0.158, 0.583, 1.182, 1.700, "mirror", 0.001)
    # Soil pipe, cleanout and offset branch.
    x, y = -1.409, 0.741
    for a, b, r, m in [
        (0, 0.081, 0.074, "dark"),
        (0.081, 0.101, 0.065, "trim"),
        (0.101, 2.95, 0.054, "cream"),
    ]:
        rod((x, y, a), (x, y, b), r, m, 24)
    for z, h, r in [
        (0.46, 0.18, 0.058),
        (0.45, 0.026, 0.063),
        (0.627, 0.026, 0.063),
        (2.384, 0.039, 0.063),
        (2.42, 0.16, 0.058),
    ]:
        rod((x, y, z), (x, y, z + h), r, "ceramic", 24)
    for a, b, R, n in [(0.045, 0.086, 0.04, 18), (0.086, 0.094, 0.044, 24), (0.094, 0.107, 0.037, 8)]:
        rod((x + a, y - 0.27 * a, 0.542), (x + b, y - 0.27 * b, 0.542), R, "ceramic", n)
    for z in (1.36, 2.225):
        rod((x, y, z), (x, y, z + 0.018), 0.058, "white", 20)
        rod((-1.526, y, z + 0.009), (x - 0.057, y, z + 0.009), 0.006, "steel")
    path(
        [(x, y, 2.514), (-1.29, y, 2.538), (-1.115, y, 2.773), (-1.04, y, 2.798), (-0.26, y, 2.798)],
        0.035,
        "cream",
        18,
    )
    rod((-1.065, y, 2.79), (-1, y, 2.798), 0.041, "white", 16)
    rod((-0.819, y, 2.798), (-0.819, y, 2.95), 0.036, "ivory", 16)
    # Slotted round drain in the corner.
    x, y = -1.211, 0.714
    rod((x, y, 0), (x, y, 0.002), 0.051, "steel", 32)
    rod((x, y, 0.002), (x, y, 0.0025), 0.041, "ink", 32)
    for i in range(-2, 3):
        u = 0.015 * i
        box((x + u, y, 0.003), (0.0065, 2 * sqrt(0.042**2 - u**2), 0.001), "steel")
    # Meter body under the mirror with inspection lens and display.
    x, z = -1.532, 0.977
    path([(x, 0.091, z), (x, 0.533, z), (x, 0.578, z + 0.039), (x, 0.695, z + 0.039)], 0.014, "ivory", 14)
    for y, m in [
        (0.193, "white"),
        (0.246, "steel"),
        (0.491, "steel"),
        (0.521, "white"),
        (0.594, "steel"),
        (0.675, "steel"),
    ]:
        h = z + 0.039 * (y > 0.56)
        rod((x, y - 0.018, h), (x, y + 0.018, h), 0.019, m, 8)
    box((x, 0.367, z + 0.012), (0.11, 0.202, 0.12), "meter", 0.023)
    box((x, 0.367, z - 0.049), (0.11, 0.201, 0.018), "ink", 0.006)
    rod((x, 0.4, z + 0.072), (x, 0.4, z + 0.085), 0.045, "meter", 24)
    rod((x, 0.4, z + 0.085), (x, 0.4, z + 0.087), 0.036, "steel", 24)
    rod((x, 0.4, z + 0.087), (x, 0.4, z + 0.088), 0.031, "cream", 24)
    rod((x, 0.4, z + 0.088), (x + 0.012, 0.414, z + 0.088), 0.0015, "dark", 6)
    box((x, 0.308, z + 0.073), (0.052, 0.037, 0.003), "trim", 0.001)
    box((x, 0.308, z + 0.075), (0.045, 0.027, 0.002), "edge")
    rod((x, 0.633, z + 0.039), (x + 0.03, 0.633, z + 0.039), 0.009, "chrome")
    rod((x + 0.03, 0.633, z + 0.039), (x + 0.04, 0.633, z + 0.039), 0.013, "valve", 10)
    # Two supplies and low tap.
    path([(x, 0.091, z), (-1.472, 0.091, z)], 0.015, "steel", 12)
    path([(-1.448, 0.089, 0.968), (-1.448, 0.089, 0.163), (-1.445, 0.356, 0.163)], 0.013, "cream", 12)
    path(
        [(-1.445, 0.356, 0.163), (-1.386, 0.356, 0.163), (-1.366, 0.356, 0.15), (-1.366, 0.356, 0.129)],
        0.011,
        "chrome",
        12,
    )
    rod((-1.413, 0.356, 0.163), (-1.413, 0.356, 0.197), 0.009, "chrome")
    rod((-1.413, 0.333, 0.199), (-1.413, 0.379, 0.199), 0.005, "steel")
    for h in (0.33, 0.816):
        rod((-1.448, 0.01, h), (-1.448, 0.089, h), 0.008, "ivory")
    # Wall-mounted hand shower and mixer on left wall.
    x = -1.453
    for a, b, r, m in [
        (0.01, 0.022, 0.055, "steel"),
        (0.022, 0.068, 0.025, "steel"),
        (0.068, 0.127, 0.039, "chrome"),
        (0.127, 0.158, 0.031, "steel"),
    ]:
        rod((x, a, z), (x, b, z), r, m, 22)
    path(
        [(x, 0.15, z), (x, 0.166, z + 0.013), (x, 0.174, z - 0.005), (x, 0.193, z - 0.069)], 0.009, "chrome"
    )
    rod((x, 0.077, 0.996), (x, 0.077, 1.028), 0.013, "chrome")
    slab(x - 0.032, x + 0.032, 0.01, 0.074, 1.565, 1.634, "chair", 0.007)
    rod((x, 0.049, 1.575), (x, 0.096, 1.612), 0.012, "steel")
    rod((x, 0.055, 1.574), (x, 0.116, 1.622), 0.022, "chair", 14)
    path(
        [(x, 0.091, 1.606), (x, 0.129, 1.64), (x, 0.195, 1.671), (x, 0.254, 1.679), (x, 0.29, 1.672)],
        0.016,
        "white",
        16,
    )
    rod((x, 0.292, 1.65), (x, 0.292, 1.673), 0.048, "ivory", 22, 0.033)
    rod((x, 0.292, 1.647), (x, 0.292, 1.65), 0.047, "dark", 24)
    rod((x, 0.292, 1.64), (x, 0.292, 1.647), 0.043, "white", 22)
    for i in range(12):
        a = i * pi / 6
        rod(
            (x + 0.032 * cos(a), 0.292 + 0.032 * sin(a), 1.637),
            (x + 0.032 * cos(a), 0.292 + 0.032 * sin(a), 1.64),
            0.002,
            "trim",
            6,
        )

    # Flex hose, hanging free of the mixer and riser.
    def cubic(a, b, c, d, n):
        return [
            tuple(
                (1 - t) ** 3 * v + 3 * t * (1 - t) ** 2 * w + 3 * t * t * (1 - t) * u + t**3 * f
                for v, w, u, f in zip(a, b, c, d)
            )
            for t in (i / n for i in range(n + 1))
        ]

    hose = cubic((x, 0.077, 1.028), (x, 0.077, 1.263), (-1.332, 0.226, 1.032), (-1.351, 0.227, 0.382), 18)
    hose += cubic(hose[-1], (-1.354, 0.224, 0.194), (-1.386, 0.119, 0.213), (-1.385, 0.115, 0.391), 14)[1:]
    hose += cubic(hose[-1], (-1.387, 0.109, 0.872), (-1.338, 0.04, 1.397), (x, 0.051, 1.573), 18)[1:]
    path(hose, 0.009, "steel", 12)
    for i in range(0, len(hose) - 1):
        a, b = hose[i : i + 2]
        rod(a, tuple(u + (v - u) * 0.115 for u, v in zip(a, b)), 0.0095, "hose", 12)
    for i in range(start, len(current)):
        vs, *tail = current[i]
        current[i] = ([(-0.67 - v, 1.60 + u, z) for u, v, z in vs], *tail)
    # Wall opposite shower, three fixed sets of hooks.
    slab(-1.437, -0.765, 1.316, 1.34, 1.971, 2.034, "white", 0.004)
    for i in range(10):
        a = -1.404 + i * 0.067
        rod((a, 1.316, 2.005), (a, 1.304, 2.005), 0.018, "ceramic", 14)
        path([(a, 1.304, 2.005), (a, 1.299, 1.964), (a, 1.278, 1.958), (a, 1.272, 1.976)], 0.0035, "chrome")
    for a in (-1.324, -1.014):
        rod((a, 1.33, 1.693), (a, 1.3, 1.693), 0.032, "dark", 16)
        slab(a - 0.01, a + 0.01, 1.299, 1.313, 1.635, 1.692, "dark", 0.002)
    slab(-1.334, -1.004, 1.291, 1.317, 1.613, 1.64, "dark", 0.003)
    for i in range(5):
        a = -1.316 + i * 0.074
        path([(a, 1.31, 1.615), (a, 1.3, 1.592), (a, 1.275, 1.596), (a, 1.272, 1.608)], 0.004, "ink")
    slab(-0.898, -0.787, 1.323, 1.33, 1.652, 1.678, "steel", 0.002)
    for a in (-0.876, -0.808):
        path([(a, 1.323, 1.665), (a, 1.322, 1.638), (a, 1.296, 1.638), (a, 1.292, 1.65)], 0.0035, "chrome")


def build():
    G.clear()
    origin.clear()
    angles.clear()
    uses.clear()
    overhead()
    entrance()
    plumbing()
    joinery(-1, 0)
