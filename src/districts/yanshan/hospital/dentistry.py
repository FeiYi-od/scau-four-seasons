# SPDX-License-Identifier: GPL-3.0-only
"""North hospital dental operatory, one repeatable furniture set, in metres.

Call after lobby.build(). Origin is the room centre on the finished floor,
patient looking toward -Y. All dimensions and equipment designs are inferred.
The reported chair count is applied by the caller. No clinical room plan is implied.
"""

from math import copysign, cos, pi, sin, tau

import bpy
from mathutils import Vector

import lobby


def _palette():
    for key, name, col, rough, metal in [
        ("dc", "牙椅 · 水绿色软包", 0x72C8C5, 0.45, 0),
        ("dcEdge", "牙椅 · 青灰滚边", 0x37787C, 0.47, 0),
        ("dcShell", "牙椅 · 象牙白外壳", 0xEFF2EE, 0.28, 0.07),
        ("dcCab", "牙椅 · 浅青柜面", 0xBFDEDA, 0.37, 0.035),
        ("dcWire", "牙椅 · 硅胶软管", 0xB8C7C8, 0.55, 0),
        ("dcScreen", "牙椅 · 影像显示底色", 0x163748, 0.26, 0.12),
    ]:
        if key not in lobby.M:
            lobby.M[key] = lobby.material(name, col, rough, metal)


def _skin(p, rows, material, reverse=False, closed=False):
    """Indexed mesh for upholstered profiles, ceramic surfaces and bent tubing."""
    n, m = len(rows[0]), len(rows)
    faces = []
    for i in range(m if closed else m - 1):
        a, b = i * n, ((i + 1) % m) * n
        for j in range(n):
            k = (j + 1) % n
            faces.append((a + j, a + k, b + k, b + j))
    if not closed:
        faces.extend((tuple(reversed(range(n))), tuple(range((m - 1) * n, m * n))))
    if reverse:
        faces = [tuple(reversed(f)) for f in faces]
    p.add([pt for row in rows for pt in row], faces, material)


def _tube(p, points, r, material="dcWire", steps=12, sides=6):
    """Cubic curve sweep. Transport the cross section without an abrupt twist."""
    a, b, c, d = map(Vector, points)
    rows = []
    u = None
    for i in range(steps + 1):
        t = i / steps
        s = 1 - t
        center = a * (s * s * s) + b * (3 * s * s * t) + c * (3 * s * t * t) + d * (t * t * t)
        w = ((b - a) * (s * s) + (c - b) * (2 * s * t) + (d - c) * (t * t)).normalized()
        u = w.orthogonal().normalized() if u is None else (u - w * w.dot(u)).normalized()
        v = w.cross(u)
        rows.append([center + (u * cos(j * tau / sides) + v * sin(j * tau / sides)) * r for j in range(sides)])
    _skin(p, rows, material)


def _lathe(p, x, y, profile, material, n=20, ratio=1):
    rings = [
        [(x + r * cos(j * tau / n), y + ratio * r * sin(j * tau / n), z) for j in range(n)] for r, z in profile
    ]
    _skin(p, rings, material)


def _cushion(p, profile, material, shape=0.63):
    # Cross sections: longitudinal position, centre height, half-width, half-thickness.
    def squircle(t):
        return copysign(abs(t) ** shape, t)

    rows = []
    for y, z, w, h in profile:
        rows.append([(w * squircle(cos(i * pi / 8)), y, z + h * squircle(sin(i * pi / 8))) for i in range(16)])
    _skin(p, rows, material, reverse=True)


def _chair(finish):
    p = lobby.Part("液压升降座与联杆", 0)
    p.pad(0, -0.062, 0.021, 0.62, 1.12, 0.04, 0.175, "dcEdge")
    p.pad(0, -0.062, 0.051, 0.606, 1.10, 0.045, 0.17, "dcShell")
    p.pad(0, 0.105, 0.112, 0.498, 0.73, 0.104, 0.155, "dcShell")
    p.pad(0, 0.12, 0.169, 0.416, 0.622, 0.024, 0.117, "grey")
    for s in (-1, 1):
        x = 0.124 * s
        p.bar((x, 0.28, 0.17), (x, -0.23, 0.444), 0.068, "dcShell", 10)
        p.bar((x, 0.084, 0.168), (x, -0.35, 0.431), 0.029, "metal", 10)
        for y, z in [(0.28, 0.17), (-0.23, 0.444)]:
            p.bar((x - 0.077, y, z), (x + 0.077, y, z), 0.064, "white", 12)
            p.bar((x + s * 0.073, y, z), (x + s * 0.082, y, z), 0.04, "alu", 12)
    p.bar((0, -0.175, 0.132), (0, 0.03, 0.455), 0.069, "alu", 12)
    p.pad(0, -0.095, 0.459, 0.44, 0.586, 0.102, 0.093, "dcShell")
    p.bar((-0.329, 0.184, 0.563), (0.329, 0.184, 0.563), 0.069, "alu", 16)
    for s in (-1, 1):
        p.bar((s * 0.304, 0.184, 0.563), (s * 0.348, 0.092, 0.782), 0.026, "dcShell", 10)
        p.pad(0.348 * s, -0.089, 0.781, 0.076, 0.44, 0.046, 0.036, "dcShell")
        p.pad(0.348 * s, -0.089, 0.813, 0.073, 0.421, 0.025, 0.034, "dc")
        p.bar((s * 0.33, 0.184, 0.563), (s * 0.348, 0.184, 0.563), 0.052, "dcEdge", 12)
    finish(p)

    p = lobby.Part("水绿软包 · 脚托、靠背与头枕", 0)
    _cushion(
        p,
        [
            (-1.16, 0.352, 0.14, 0.017),
            (-1.13, 0.352, 0.202, 0.043),
            (-0.92, 0.38, 0.212, 0.052),
            (-0.55, 0.456, 0.245, 0.055),
            (-0.32, 0.531, 0.283, 0.073),
            (-0.087, 0.524, 0.293, 0.067),
            (0.13, 0.514, 0.287, 0.068),
            (0.227, 0.553, 0.237, 0.033),
        ],
        "dcShell",
    )
    _cushion(
        p,
        [
            (-1.164, 0.399, 0.153, 0.012),
            (-1.137, 0.403, 0.197, 0.039),
            (-0.99, 0.426, 0.203, 0.054),
            (-0.67, 0.488, 0.227, 0.064),
            (-0.41, 0.575, 0.26, 0.063),
            (-0.333, 0.596, 0.278, 0.067),
            (-0.251, 0.598, 0.285, 0.061),
            (-0.046, 0.582, 0.295, 0.065),
            (0.107, 0.58, 0.281, 0.063),
            (0.185, 0.60, 0.241, 0.038),
            (0.202, 0.615, 0.206, 0.013),
        ],
        "dc",
    )
    _cushion(
        p,
        [
            (-1.162, 0.432, 0.166, 0.018),
            (-1.11, 0.451, 0.198, 0.013),
            (-0.934, 0.48, 0.205, 0.009),
            (-0.917, 0.48, 0.2, 0.006),
        ],
        "dcEdge",
    )
    _cushion(
        p,
        [
            (0.14, 0.565, 0.213, 0.038),
            (0.232, 0.597, 0.244, 0.056),
            (0.439, 0.763, 0.248, 0.049),
            (0.653, 0.94, 0.21, 0.048),
            (0.698, 0.991, 0.144, 0.021),
        ],
        "dcShell",
    )
    _cushion(
        p,
        [
            (0.111, 0.626, 0.18, 0.019),
            (0.18, 0.664, 0.248, 0.063),
            (0.282, 0.743, 0.23, 0.074),
            (0.42, 0.835, 0.238, 0.068),
            (0.512, 0.918, 0.26, 0.061),
            (0.596, 0.984, 0.224, 0.064),
            (0.651, 1.021, 0.174, 0.047),
            (0.67, 1.038, 0.128, 0.016),
        ],
        "dc",
    )
    for s in (-1, 1):
        _tube(
            p,
            [
                (s * 0.244, 0.182, 0.657),
                (s * 0.20, 0.368, 0.818),
                (s * 0.30, 0.522, 0.952),
                (s * 0.171, 0.647, 1.023),
            ],
            0.0045,
            "dcEdge",
            12,
        )
    p.box(0, 0.716, 1.038, 0.095, 0.235, 0.023, "metal", (0.6, 0, 0))
    p.bar((-0.107, 0.779, 1.076), (0.107, 0.779, 1.076), 0.025, "alu", 10)
    p.pad(0, 0.809, 1.092, 0.281, 0.203, 0.041, 0.06, "dcShell", (0.52, 0, 0))
    _cushion(
        p,
        [
            (0.683, 1.083, 0.085, 0.012),
            (0.713, 1.097, 0.129, 0.039),
            (0.79, 1.14, 0.138, 0.04),
            (0.859, 1.184, 0.129, 0.043),
            (0.882, 1.195, 0.089, 0.01),
        ],
        "dc",
        0.79,
    )
    finish(p)


def _assistant(finish):
    p = lobby.Part("冲洗台 · 瓷盂、杯座与双管", 0)
    p.bar((-0.12, 0.15, 0.254), (-0.514, 0.15, 0.254), 0.051, "metal", 12)
    p.pad(-0.576, 0.16, 0.488, 0.294, 0.497, 0.571, 0.119, "dcShell")
    p.pad(-0.576, 0.16, 0.676, 0.307, 0.505, 0.021, 0.117, "dcEdge")
    p.pad(-0.592, 0.13, 0.777, 0.35, 0.581, 0.062, 0.116, "dcShell")
    _lathe(
        p,
        -0.56,
        0.012,
        [
            (0.053, 0.799),
            (0.076, 0.819),
            (0.134, 0.872),
            (0.151, 0.919),
            (0.151, 0.93),
            (0.142, 0.937),
            (0.134, 0.919),
            (0.12, 0.886),
            (0.065, 0.849),
            (0.025, 0.844),
        ],
        "white",
        24,
        0.93,
    )
    p.bar((-0.56, 0.012, 0.843), (-0.56, 0.012, 0.848), 0.027, "metal", 12)
    p.bar((-0.56, 0.012, 0.847), (-0.56, 0.012, 0.85), 0.015, "char", 12)
    _tube(
        p,
        [(-0.57, 0.162, 0.809), (-0.57, 0.167, 1.104), (-0.57, 0.059, 1.034), (-0.57, 0.059, 0.977)],
        0.009,
        "metal",
        11,
    )
    p.bar((-0.565, 0.279, 0.81), (-0.565, 0.279, 0.821), 0.064, "alu", 16)
    p.bar((-0.565, 0.279, 0.82), (-0.565, 0.279, 0.91), 0.029, "dcCab", 14, 0.039)
    _tube(
        p,
        [(-0.63, 0.307, 0.81), (-0.64, 0.307, 1.073), (-0.568, 0.29, 1.06), (-0.568, 0.29, 0.964)],
        0.007,
        "metal",
        10,
    )
    p.pad(-0.794, 0.216, 0.766, 0.119, 0.211, 0.064, 0.036, "white")
    for i in range(2):
        y = 0.174 + i * 0.081
        _tube(
            p,
            [(-0.673, y, 0.563), (-0.829, y, 0.008), (-0.951, y, 0.173), (-0.813, y, 0.731)],
            0.011,
            "dcWire",
            14,
        )
        p.bar((-0.813, y, 0.725), (-0.79, y, 0.885), 0.017, "dcShell", 8, 0.012)
        p.bar((-0.79, y, 0.878), (-0.769, y, 0.967), 0.007, "metal", 7)
    finish(p)


def _instruments(finish):
    p = lobby.Part("器械盘 · 悬臂、操控面板与四联手柄", 0)
    # Right swinging arm connects to the hydraulic base, clear of the patient's knees.
    p.bar((0.11, 0.01, 0.269), (0.47, 0.093, 0.269), 0.043, "metal", 12)
    p.bar((0.47, 0.093, 0.247), (0.47, 0.093, 0.867), 0.041, "dcShell", 14)
    p.bar((0.47, 0.093, 0.808), (0.688, -0.397, 0.808), 0.039, "dcShell", 10)
    p.bar((0.688, -0.397, 0.768), (0.688, -0.397, 0.963), 0.047, "alu", 12)
    p.pad(0.659, -0.405, 0.948, 0.482, 0.363, 0.082, 0.052, "dcShell")
    p.pad(0.659, -0.405, 0.99, 0.493, 0.372, 0.017, 0.051, "dcEdge")
    p.pad(0.659, -0.405, 1.006, 0.505, 0.377, 0.023, 0.049, "white")
    p.pad(0.604, -0.403, 1.026, 0.311, 0.221, 0.018, 0.015, "metal")
    p.pad(0.604, -0.403, 1.034, 0.29, 0.201, 0.009, 0.012, "dcCab")
    for i in range(3):
        y = -0.457 + i * 0.053
        p.bar((0.485, y, 1.045), (0.649, y, 1.045), 0.0048, "metal", 7)
        p.bar((0.649, y, 1.045), (0.687, y - 0.011, 1.055), 0.0028, "metal", 6)
        p.bar((0.687, y - 0.011, 1.055), (0.69, y - 0.011, 1.06), 0.012 if i == 0 else 0.003, "metal", 8)
    p.box(0.834, -0.428, 1.022, 0.114, 0.239, 0.021, "dcScreen")
    p.box(0.834, -0.375, 1.034, 0.091, 0.10, 0.004, "lcd")
    for i in range(3):
        for j in range(3):
            x = 0.805 + i * 0.029
            y = -0.451 - j * 0.031
            p.bar((x, y, 1.034), (x, y, 1.038), 0.009, "dc" if j < 2 else "gold", 8)
    p.pad(0.656, -0.207, 0.947, 0.309, 0.079, 0.046, 0.026, "dcShell")
    for i in range(4):
        x = 0.551 + i * 0.067
        p.bar((x, -0.204, 0.909), (x, -0.16, 1.039), 0.015, "alu", 9, 0.012)
        p.bar((x, -0.199, 0.921), (x, -0.167, 1.016), 0.017, "white", 9, 0.014)
        p.bar((x, -0.172, 1.002), (x, -0.168, 1.015), 0.015, ["green", "blue", "gold", "red"][i], 9)
        p.bar((x, -0.16, 1.035), (x, -0.149, 1.084), 0.007, "metal", 8)
        p.bar((x, -0.149, 1.084), (x, -0.129, 1.079), 0.007, "metal", 8, 0.009)
        p.bar((x, -0.208, 0.882), (x, -0.204, 0.914), 0.009, "dcEdge", 8)
        _tube(
            p,
            [
                (x, -0.208, 0.885),
                (x, -0.147, 0.187 - i * 0.036),
                (x, -0.592, 0.169 - i * 0.036),
                (x, -0.496, 0.91),
            ],
            0.0072,
            "dcWire",
            18,
        )
    for x in (0.464, 0.854):
        _tube(
            p,
            [(x, -0.56, 0.968), (x, -0.718, 0.962), (x, -0.713, 0.89), (x, -0.551, 0.909)],
            0.012,
            "metal",
            10,
        )
    finish(p)

    p = lobby.Part("脚踏控制与地面线束", 0)
    x = 0.59
    _lathe(p, x, 0.49, [(0.117, 0.006), (0.117, 0.023), (0.114, 0.038), (0.084, 0.057)], "dcShell", 20, 0.91)
    p.bar((x, 0.49, 0.002), (x, 0.49, 0.011), 0.113, "dark", 20)
    p.pad(x, 0.495, 0.063, 0.129, 0.123, 0.018, 0.029, "mesh", (0.078, 0, 0))
    for i in range(5):
        p.box(x, 0.464 + i * 0.015, 0.073 + 0.0012 * i, 0.10, 0.004, 0.004, "grey")
    for s in (-1, 1):
        p.bar((x + s * 0.085, 0.49, 0.038), (x + s * 0.085, 0.49, 0.053), 0.013, "dcEdge", 8)
    _tube(
        p,
        [(0.211, 0.453, 0.026), (0.311, 0.66, 0.009), (0.465, 0.289, 0.011), (0.573, 0.406, 0.021)],
        0.0067,
        "dark",
        13,
    )
    finish(p)


def _lamp(finish):
    p = lobby.Part("检查灯 · 双节悬臂和双列灯珠", 0)
    p.bar((-0.698, 0.337, 0.722), (-0.698, 0.337, 1.852), 0.032, "metal", 16)
    p.bar((-0.698, 0.337, 0.755), (-0.698, 0.337, 1.626), 0.043, "dcShell", 16)
    p.bar((-0.698, 0.337, 1.608), (-0.698, 0.337, 1.635), 0.045, "dcEdge", 16)
    joints = [(-0.698, 0.337, 1.834), (-0.59, 1.115, 2.038), (0.012, 0.843, 1.901)]
    for i, (a, b) in enumerate(zip(joints, joints[1:])):
        p.bar(a, b, 0.036 if i == 0 else 0.032, "dcShell", 10)
        u, v = Vector(a), Vector(b)
        lift = Vector((0, 0, 0.037))
        p.bar(u + lift, v + lift, 0.009, "alu", 8)
        p.bar(u + lift, u.lerp(v, 0.49) + lift, 0.014, "white", 8)
    for x, y, z in joints:
        p.bar((x - 0.052, y, z), (x + 0.052, y, z), 0.053, "dcShell", 14)
        p.bar((x - 0.055, y, z), (x + 0.055, y, z), 0.031, "alu", 14)
    p.bar((0.012, 0.843, 1.909), (0.012, 0.843, 1.771), 0.019, "metal", 12)
    p.bar((0.012, 0.843, 1.778), (0.012, 0.727, 1.73), 0.024, "dcShell", 12)
    r = (0.34, 0, 0)
    p.pad(0.012, 0.727, 1.724, 0.337, 0.171, 0.069, 0.064, "dcShell", r)
    p.pad(0.012, 0.742, 1.69, 0.317, 0.153, 0.019, 0.055, "dcEdge", r)
    for s in (-1, 1):
        x = 0.012 + s * 0.083
        p.pad(x, 0.748, 1.676, 0.118, 0.097, 0.019, 0.031, "metal", r)
        for j in [-1, 0, 1]:
            u = x + j * 0.032
            p.bar((u, 0.756, 1.659), (u, 0.749, 1.679), 0.014, "light", 10)
        for v in (-1, 1):
            p.bar(
                (0.012 + s * 0.14, 0.735 + v * 0.05, 1.714 + v * 0.018),
                (0.012 + s * 0.205, 0.735 + v * 0.05, 1.714 + v * 0.018),
                0.011,
                "alu",
                8,
            )
        px = 0.012 + s * 0.205
        p.bar((px, 0.668, 1.69), (px, 0.803, 1.738), 0.015, "dcShell", 10)
    finish(p)


def _monitor(finish):
    p = lobby.Part("侧置显示器 · 支架与示意画面", 0)
    p.bar((-0.698, 0.337, 1.233), (-0.698, 0.337, 1.292), 0.052, "alu", 12)
    p.bar((-0.698, 0.337, 1.266), (-0.953, 0.484, 1.36), 0.025, "metal", 10)
    p.bar((-0.953, 0.484, 1.36), (-0.868, 0.163, 1.424), 0.023, "dcShell", 10)
    x, y, z = -0.868, 0.132, 1.421
    p.pad(x, y, z, 0.479, 0.296, 0.042, 0.025, "dcScreen", (pi / 2, 0, 0))
    p.box(x, y - 0.021, z, 0.448, 0.258, 0.005, "ink")
    p.box(x, y - 0.026, z + 0.108, 0.445, 0.034, 0.006, "dc")
    p.box(x - 0.142, y - 0.03, z + 0.108, 0.113, 0.006, 0.008, "white")
    for i in range(3):
        p.box(x + 0.144 + 0.025 * i, y - 0.03, z + 0.108, 0.012, 0.006, 0.011, "white")
    p.box(x + 0.058, y - 0.026, z - 0.018, 0.005, 0.004, 0.19, "frost")
    # Flat graphic of a molar. No patient images or legible records.
    outline = [
        (-0.062, 0.049),
        (-0.034, 0.049),
        (-0.013, 0.04),
        (0.013, 0.047),
        (0.042, 0.05),
        (0.06, 0.035),
        (0.061, 0.001),
        (0.041, -0.037),
        (0.031, -0.088),
        (0.017, -0.098),
        (0.004, -0.06),
        (-0.011, -0.044),
        (-0.021, -0.05),
        (-0.032, -0.093),
        (-0.045, -0.097),
        (-0.053, -0.049),
        (-0.068, -0.012),
        (-0.074, 0.026),
    ]
    for a, b in zip(outline, outline[1:] + outline[:1]):
        p.bar(
            (x - 0.079 + a[0], y - 0.029, z + a[1]), (x - 0.079 + b[0], y - 0.029, z + b[1]), 0.0033, "lcd", 5
        )
    for j, width in enumerate((0.105, 0.078, 0.122, 0.064, 0.083, 0.115, 0.097)):
        p.box(
            x + 0.076 + width / 2,
            y - 0.028,
            z + 0.059 - j * 0.024,
            width,
            0.005,
            0.006,
            "lcd" if j % 3 else "white",
        )
    p.box(x + 0.146, y - 0.03, z - 0.137, 0.018, 0.005, 0.003, "dc")
    _tube(
        p,
        [(-0.858, 0.17, 1.38), (-0.841, 0.228, 1.085), (-0.746, 0.155, 1.101), (-0.706, 0.312, 1.29)],
        0.006,
        "dark",
        14,
    )
    finish(p)


def _stool(finish):
    p = lobby.Part("医师椅 · 五星脚与腰靠", 0)
    x, y = 0.664, 1.171
    for j in range(5):
        dx, dy = cos(tau * j / 5), sin(tau * j / 5)
        u, v = x + 0.249 * dx, y + 0.249 * dy
        p.bar((x, y, 0.135), (u, v, 0.083), 0.026, "metal", 8, 0.018)
        p.bar((u, v, 0.086), (u, v, 0.037), 0.014, "alu", 8)

        def wheelpos(r):
            return (u - r * dy, v + r * dx, 0.033)

        for s in (-1, 1):
            p.bar(wheelpos(0.005 * s), wheelpos(0.023 * s), 0.032, "dark", 10)
            p.bar(wheelpos(0.022 * s), wheelpos(0.024 * s), 0.018, "grey", 10)
    _lathe(
        p,
        x,
        y,
        [(0.049, 0.085), (0.049, 0.158), (0.034, 0.175), (0.034, 0.309), (0.025, 0.317), (0.025, 0.508)],
        "metal",
        14,
    )
    _lathe(p, x, y, [(0.067, 0.451), (0.157, 0.476), (0.186, 0.511), (0.186, 0.532)], "dcShell", 22)
    _lathe(
        p,
        x,
        y,
        [(0.17, 0.525), (0.189, 0.533), (0.196, 0.559), (0.187, 0.59), (0.16, 0.604), (0.087, 0.61)],
        "dc",
        24,
    )
    p.bar((x, y + 0.064, 0.475), (x, y + 0.195, 0.491), 0.016, "alu", 10)
    p.bar((x, y + 0.195, 0.491), (x, y + 0.224, 0.769), 0.019, "metal", 10)
    p.pad(x, y + 0.222, 0.77, 0.328, 0.175, 0.036, 0.051, "dcShell", (1.46, 0, 0))
    p.pad(x, y + 0.194, 0.769, 0.318, 0.166, 0.039, 0.05, "dc", (1.46, 0, 0))
    p.bar((x, y, 0.466), (x - 0.214, y, 0.439), 0.008, "metal", 8)
    p.pad(x - 0.212, y, 0.434, 0.069, 0.037, 0.014, 0.013, "dark")
    finish(p)


def _cabinets(finish):
    p = lobby.Part("后柜 · 浅木框、抽屉与吊柜", 0)
    box = p.box
    box(0, 2.783, 0.055, 3.21, 0.457, 0.11, "alu")
    box(0, 2.773, 0.467, 3.30, 0.535, 0.732, "oak")
    box(0, 2.749, 0.862, 3.338, 0.612, 0.059, "warm")
    box(0, 3.024, 0.965, 3.303, 0.043, 0.153, "warm")
    for j in range(6):
        x = (j - 2.5) * 0.546
        drawers = 3 if j in (2, 3, 4) else 1
        for k in range(drawers):
            h = 0.705 / drawers
            z = 0.109 + h * (k + 0.5)
            box(x, 2.488, z, 0.539, 0.037, h - 0.007, "dcCab" if drawers == 3 and k == 2 else "pale")
            box(x, 2.46, z + h / 2 - 0.043, 0.158, 0.018, 0.014, "metal")
        if j not in (1,):
            box(x, 2.883, 1.857, 0.541, 0.32, 0.671, "oak")
            box(x, 2.705, 1.858, 0.531, 0.04, 0.651, "dcCab" if j in (0, 5) else "pale")
            box(x, 2.676, 1.598, 0.136, 0.024, 0.014, "alu")
            box(x, 2.781, 1.518, 0.458, 0.035, 0.01, "led")
        else:
            for zz in (1.514, 1.85, 2.184):
                box(x, 2.886, zz, 0.552, 0.309, 0.024, "oak")
            for i in range(4):
                box(x - 0.196 + i * 0.127, 2.844, 1.613, 0.112, 0.154, 0.17, "white" if i % 2 else "dcCab")
                box(x - 0.196 + i * 0.127, 2.762, 1.615, 0.102, 0.011, 0.038, "teal" if i % 2 else "frost")
    finish(p)

    p = lobby.Part("洗手盆、抽取式纸巾与器械盒", 0)
    x, y = -0.846, 2.708
    _lathe(
        p,
        x,
        y,
        [
            (0.164, 0.89),
            (0.217, 0.92),
            (0.233, 0.970),
            (0.228, 0.991),
            (0.217, 0.991),
            (0.206, 0.949),
            (0.153, 0.919),
            (0.025, 0.909),
        ],
        "white",
        22,
        0.746,
    )
    p.bar((x, y, 0.91), (x, y, 0.914), 0.024, "metal", 12)
    _tube(p, [(x, 2.938, 0.89), (x, 2.938, 1.23), (x, 2.732, 1.201), (x, 2.735, 1.099)], 0.016, "metal", 14, 8)
    p.bar((x, 2.938, 0.89), (x, 2.938, 0.941), 0.029, "alu", 10)
    p.bar((x, 2.938, 0.921), (x + 0.094, 2.91, 0.967), 0.009, "metal", 8)
    for i, c in enumerate(("dcCab", "white", "dcCab")):
        xx = -1.48 + i * 0.132
        _lathe(p, xx, 2.768, [(0.044, 0.891), (0.045, 1.022), (0.037, 1.041), (0.016, 1.048)], c, 10)
        p.bar((xx, 2.768, 1.048), (xx, 2.768, 1.086), 0.011, "metal", 8)
        p.box(xx, 2.739, 1.086, 0.025, 0.08, 0.013, "white")
        p.box(xx, 2.724, 0.969, 0.052, 0.008, 0.05, "teal")
    p.pad(-0.244, 2.843, 0.952, 0.254, 0.155, 0.119, 0.021, "dcCab")
    p.box(-0.244, 2.847, 1.012, 0.154, 0.044, 0.006, "dark")
    for i in range(3):
        p.box(-0.244, 2.837 + i * 0.012, 1.036, 0.131, 0.003, 0.059, "white", ((i - 1) * 0.248, 0, 0))
    for j in range(3):
        p.pad(0.335, 2.784, 0.924 + j * 0.071, 0.435, 0.28, 0.052, 0.021, "frost")
        p.pad(0.335, 2.784, 0.955 + j * 0.071, 0.444, 0.286, 0.012, 0.023, "metal")
        p.box(0.335, 2.635, 0.923 + j * 0.071, 0.092, 0.017, 0.02, "white")
    p.pad(1.128, 2.769, 1.044, 0.621, 0.413, 0.303, 0.042, "dcShell")
    p.box(1.128, 2.558, 1.05, 0.582, 0.016, 0.239, "grey")
    p.box(1.035, 2.547, 1.05, 0.355, 0.017, 0.179, "dark")
    p.box(1.352, 2.547, 1.078, 0.088, 0.022, 0.059, "lcd")
    for j in range(3):
        p.bar((1.319 + 0.033 * j, 2.55, 1.009), (1.319 + 0.033 * j, 2.53, 1.009), 0.009, "dcEdge", 8)
    finish(p)


def build(x, y, z):
    """Return newly created unparented mesh objects, all at (x,y,z).

    Mesh coordinates stay local to the chair. Copies can share each mesh datablock
    and need only a new object location. No floor, camera, light or shell is created.
    """
    old_collection = lobby.COL
    _palette()
    collection = bpy.data.collections.new("口腔科 · 单椅诊疗单元")
    bpy.context.scene.collection.children.link(collection)
    collection["说明"] = "诊疗椅、柜体及器械为展示性推定。以牙椅中线为原点，头枕朝局部正 Y。"
    created = []

    def finish(part):
        obj = part.finish()
        obj.name = "口腔科 / " + part.label
        obj.data.name = obj.name
        obj.location += Vector((x, y, z))
        created.append(obj)

    try:
        lobby.COL = collection
        for fn in (_chair, _assistant, _instruments, _lamp, _monitor, _stool, _cabinets):
            fn(finish)
    finally:
        lobby.COL = old_collection
    assert sum(len(obj.data.polygons) for obj in created) < 18000
    return created
