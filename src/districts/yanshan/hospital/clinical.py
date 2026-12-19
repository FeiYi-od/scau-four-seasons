# SPDX-License-Identifier: GPL-3.0-only
"""Interior v3. Coordinates are model metres. Measured references and
hypotheses are separated in README.md. No patient records or real transcripts."""

import math
import random
from math import cos, pi, sin, tau

import bpy
from mathutils import Matrix, Vector

import lobby as L

P = L.Part
F = [0, 0.30, 4.66, 8.81, 12.56, 16.25, 19.94]
views = {
    "hall": ["一层 · 挑空门厅", (0, -15.24, 1.675), (0, -6.53, 3.37), 16.9],
    "arrival": ["一层 · 入口左前方", (1.45, -15.19, 1.90), (-4.42, -8.89, 1.975), 15.45],
    "service": ["一层 · 左侧挂号收费", (-3.49, -13.08, 1.84), (-7.28, -13.33, 1.81), 21.25],
    "pharmacy": ["一层 · 正面取药窗口", (0.76, -1.71, 1.86), (0, 5.91, 1.905), 28.3],
    "nurse": ["导医台 · 护士站", (-22.998, 1.17, 1.607), (-18.832, 5.488, 1.569), 33.5],
    "triage": ["一层 · 分诊与候诊", (2.38, -10.63, 1.86), (-1.62, -3.24, 1.71), 22.6],
    "gallery": ["二层 · 门厅回廊", (-4.8, -5.81, 6.21), (1.12, -5.89, 5.87), 19.4],
    "radiology": ["CT 室 · 空间示意", (14.82, -0.3, 1.85), (12.1, 4.45, 1.42), 28],
    "experts": ["西侧楼 · 专家候诊区", (-46.93, -12.34, 1.64), (-46.41, -4.5, 1.61), 22.6],
    "dentist": ["口腔科 · 牙椅与诊疗灯", (14.94, 2.09, 6.28), (13.52, 5.33, 5.67), 18.9],
    "ent": ["二层 · 239 耳鼻喉诊室", (-26.06, 2.07, 6.16), (-23.2, 5.69, 5.84), 22],
    "passage": ["三层 · 西侧走廊", (-7.05, 0.27, 10.25), (-21.67, 0.12, 10.32), 22.8],
    "therapy": ["三层 · 针灸理疗", (-23.68, 2.107, 10.34), (-22.28, 5.207, 10.06), 21],
    "therapy_close": ["三层 · 床旁理疗灯", (-22.90, 2.867, 10.18), (-20.68, 3.897, 9.81), 37],
    "medicine": ["三层 · 309 中医诊室", (-13.6, 2.53, 10.34), (-17.32, 5.63, 10.04), 19.7],
    "clinic": ["四层 · 401 与 402 诊室", (-4.91, -0.74, 14.05), (-7.81, 1.62, 13.89), 18.5],
    "fifth": ["五层 · 中医特色诊疗区", (-0.65, -3.32, 17.78), (0.12, 2.05, 17.68), 21.5],
    "meeting": ["六层 · 601 会议室", (-8.63, 2.99, 21.49), (-23.01, 2.99, 21.35), 25],
}


def begin(fn, title):
    global f, z, col
    f = fn
    z = F[fn]
    col = L.COL = bpy.data.collections.new("内装 " + str(fn) + "F · " + title)
    bpy.context.scene.collection.children.link(col)
    col["空间依据"] = "校方公开照片及科室通知。尺寸和相对位置为推定。"


def done(p):
    if not p.faces:
        return
    o = p.finish()
    o.name = "IN%d_" % f + p.label
    return o


def name(t, x, y, h, w, d, k="green", a=0):
    o = L.word(t, x, y, h, w, d, k)
    if o:
        o.name = "IN%d_" % f + t
        o.rotation_euler.z = a
    return o


def light(x, y, H, w=3, d=2, W=118, c=(1, 0.949, 0.876), target=None):
    return L.lamp("漫射", (x, y, H), W, w, d, c, target)


def surround(p, x, y, w, d, Z, c="shell", ht=3.19):
    p.box(x, y, Z + ht / 2, w, d, ht, c)
    p.box(x, y, Z + 0.065, w + 0.012, d + 0.012, 0.13, "edge")
    p.box(x, y, Z + ht - 0.112, w + 0.017, d + 0.017, 0.092, "oak")


def tile(p, x, y, X, Y, Z, s=0.96):
    B = p.box
    B((x + X) / 2, (y + Y) / 2, Z - 0.019, X - x, Y - y, 0.038, "bone")
    for i in range(1, math.ceil((X - x) / s)):
        B(x + s * i, (y + Y) / 2, Z + 0.0004, 0.004, Y - y, 0.001, "sand")
    for i in range(1, math.ceil((Y - y) / s)):
        B((X + x) / 2, y + s * i, Z + 0.0004, X - x, 0.004, 0.001, "sand")


def ceiling(p, x, y, X, Y, h, grate=False):
    B = p.box
    w = X - x
    d = Y - y
    B((X + x) / 2, (Y + y) / 2, h + 0.057, w, d, 0.11, "pale")
    if grate:
        for j in range(int(w / 0.123)):
            B(x + 0.067 + 0.123 * j, (y + Y) / 2, h - 0.032, 0.075, d, 0.06, "char")
    else:
        for i in range(1, math.ceil(w / 0.6)):
            B(x + 0.6 * i, (y + Y) / 2, h - 0.003, 0.007, d, 0.008, "grey")
        for i in range(1, math.ceil(d / 0.6)):
            B((X + x) / 2, y + 0.6 * i, h - 0.003, w, 0.007, 0.008, "grey")


def cassette(p, x, y, h):
    B = p.box
    B(x, y, h - 0.049, 0.865, 0.865, 0.092, "white")
    B(x, y, h - 0.097, 0.735, 0.735, 0.022, "mesh")
    B(x, y, h - 0.103, 0.608, 0.608, 0.055, "shell")
    for i in range(11):
        B(x, y + (i - 5) * 0.044, h - 0.134, 0.426, 0.012, 0.007, "grey")
    B(x + 0.254, y + 0.252, h - 0.133, 0.039, 0.021, 0.012, "green")


def display(p, x, y, h, w=1.18, d=0.68, side=0):
    B = p.box
    for sy, k, q in [(0.04, "black", 1), (-0.003, "lcd", 0.938)]:
        B(x, y + sy, h, w * q, 0.056, d * q, k)
    B(x, y - 0.036, h + 0.33 * d, w * 0.94, 0.012, d * 0.24, "bg")
    for i in range(4):
        for j in range(3):
            B(
                x + (j - 1) * w * 0.302,
                y - 0.039,
                h + (0.096 - i * 0.144) * d,
                w * (0.134 if j else 0.216),
                0.012,
                0.035 * d,
                "ink",
            )


def rows(p, x, y, theta, N, Z, metal=False):
    def q(a, b, h):
        return (x + cos(theta) * a - sin(theta) * b, y + sin(theta) * a + cos(theta) * b, Z + h)

    def B(a, b, h, w, d, t, k, r=0):
        p.pad(*q(a, b, h), w, d, t, 0.036, k, (r, 0, theta))

    p.bar(q(-N * 0.31, 0, 0.32), q(N * 0.31, 0, 0.32), 0.043, "alu")
    for j in range(N):
        u = (j - (N - 1) / 2) * 0.627
        c = "chair" if metal else "blue"
        B(u, 0, 0.436, 0.572, 0.478, 0.054, c)
        B(u, -0.225, 0.692, 0.571, 0.476, 0.048, c, 1.36)
        for s in (-1, 1):
            p.bar(q(u + s * 0.17, -0.039, 0.354), q(u + s * 0.17, -0.304, 0.788), 0.017, "alu")
        if j % 3 == 0 or j == N - 1:
            p.bar(q(u, 0.03, 0.367), q(u, 0, 0.065), 0.043, "alu")
            p.bar(q(u, -0.289, 0.052), q(u, 0.283, 0.052), 0.043, "metal")
    for j in (0, N):
        a = (j - N / 2) * 0.627
        p.bar(q(a, 0, 0.32), q(a, -0.027, 0.61), 0.022, "alu")
        p.bar(q(a, -0.206, 0.61), q(a, 0.178, 0.61), 0.026, "metal")


def portal(p, x, y, Z, n, mirror=False):
    B = p.box
    for u in [-0.711, 0.711]:
        B(x + u, y, Z + 1.155, 0.112, 0.247, 2.31, "oak")
    B(x, y, Z + 2.324, 1.53, 0.248, 0.133, "oak")
    B(x, y, Z + 0.004, 1.42, 0.268, 0.009, "char")
    B(x, y, Z + 2.765, 1.54, 0.146, 0.75, "shell")
    # Door leaf inside the reveals, swung into the room.
    side = 1 if mirror else -1
    xx = x + 0.61 * side
    B(xx, y + 0.654, Z + 1.12, 0.062, 1.27, 2.23, "oak")
    B(xx, y + 0.633, Z + 0.382, 0.073, 0.86, 0.448, "edge")
    for i in range(12):
        B(xx, y + 0.633, Z + 0.187 + 0.033 * i, 0.084, 0.861, 0.015, "sand")
    B(xx, y + 1.11, Z + 1.012, 0.079, 0.109, 0.216, "alu")
    p.bar((xx - 0.092 * side, y + 1.11, Z + 1.04), (xx - 0.092 * side, y + 0.952, Z + 1.04), 0.017, "metal")
    dx = x - side * 1.22
    B(dx, y - 0.113, Z + 1.932, 0.708, 0.083, 0.323, "teal")
    B(dx, y - 0.151, Z + 1.931, 0.665, 0.019, 0.274, "green")
    name(n, dx, y - 0.171, Z + 1.932, min(0.61, 0.095 * len(n)), 0.114, "white")
    B(dx, y - 0.15, Z + 1.475, 0.27, 0.105, 0.386, "dark")
    B(dx, y - 0.209, Z + 1.49, 0.237, 0.022, 0.273, "lcd")
    B(dx, y - 0.224, Z + 1.52, 0.195, 0.009, 0.032, "bg")


def window(p, x, y, Z, w):
    B = p.box
    B(x, y, Z + 1.715, w, 0.06, 1.89, "char")
    for i in [-1, 1]:
        u = x + i * (w - 0.161) / 4
        B(u, y - 0.035, Z + 1.713, (w - 0.201) / 2, 0.031, 1.754, "sky")
        B(u, y - 0.072, Z + 2.13, (w - 0.094) / 2, 0.064, 0.073, "dark")
    B(x, y - 0.125, Z + 0.765, w + 0.096, 0.32, 0.061, "warm")
    for j in range(6):
        B(x - w * 0.5 + 0.13 + 0.062 * j, y - 0.218 - 0.031 * (j % 2), Z + 1.72, 0.094, 0.071, 2.11, "curtain")


def kiosk(p, x, y, Z):
    B = p.box
    p.pad(x, y, Z + 0.073, 0.895, 0.77, 0.127, 0.068, "edge")
    B(x, y, Z + 0.572, 0.851, 0.731, 1.054, "blue")
    for s in (-1, 1):
        B(x + 0.402 * s, y + 0.082, Z + 1.363, 0.088, 0.545, 0.777, "blue")
        B(x + s * 0.401, y - 0.198, Z + 1.28, 0.083, 0.284, 0.743, "blue", (-0.329, 0, 0))
    B(x, y + 0.245, Z + 1.491, 0.822, 0.247, 0.592, "blue")
    B(x, y + 0.128, Z + 1.79, 0.871, 0.161, 0.228, "blue")
    name("自 助 服 务", x, y + 0.038, Z + 1.786, 0.51, 0.083, "white")
    B(x, y - 0.093, Z + 1.309, 0.732, 0.12, 0.817, "white", (-0.365, 0, 0))
    B(x, y - 0.186, Z + 1.395, 0.559, 0.051, 0.394, "dark", (-0.365, 0, 0))
    B(x, y - 0.219, Z + 1.405, 0.507, 0.021, 0.337, "frost", (-0.365, 0, 0))
    B(x, y - 0.373, Z + 0.542, 0.725, 0.052, 1.016, "white")
    B(x + 0.085, y - 0.416, Z + 1.012, 0.389, 0.137, 0.067, "black")
    B(x - 0.183, y - 0.435, Z + 1.031, 0.109, 0.096, 0.099, "alu")
    B(x, y - 0.421, Z + 0.838, 0.396, 0.031, 0.056, "grey")
    for i in range(9):
        B(x + 0.217, y - 0.402, Z + 0.127 + 0.014 * i, 0.198, 0.01, 0.007, "grey")


def atrium():
    begin(1, "挑空门厅与分诊")
    p = P("门厅 · 纵向中轴", 0)
    B = p.box
    tile(p, -7.54, -15.38, 7.54, 8.89, z, 1.2)
    for s in (-1, 1):
        if s < 0:
            # The entrance-side return has a real aperture for the two counters.
            B(-7.51, -13.33, z + 5.04, 0.138, 4.11, 4.64, "shell")
            for dy in [-1.934, 1.934]:
                B(-7.51, -13.33 + dy, z + 1.36, 0.15, 0.245, 2.72, "shell")
        else:
            surround(p, s * 7.51, -13.33, 0.138, 4.11, z, ht=7.36)
        surround(p, s * 7.51, -9.562, 0.14, 3.46, z + 3.45, ht=3.91)
        surround(p, s * 7.51, -0.92, 0.14, 13.84, z, ht=3.465)
        B(s * 7.40, -13.24, z + 3.56, 0.076, 4.21, 0.076, "oak")
        B(s * 7.22, -9.55, z + 0.003, 0.134, 3.492, 0.006, "band")
        x = s * 3.9
        B(x, -7.42, 4.019, 1.016, 1.596, 7.48, "shell")
        for i in range(4):
            B(x, -8.227, 1.846 + 1.564 * i, 1.02, 0.012, 0.011, "sand")
        B(x + s * 0.311, -8.234, 4.01, 0.082, 0.042, 7.38, "aqua")
        B(x, -7.42, 7.662, 1.048, 1.619, 0.185, "bronze")
        B(x, -7.42, 0.384, 1.049, 1.631, 0.167, "edge")
        kiosk(p, x + 0.237 * s, -8.74, z)
    B(0, -7.915, 4.191, 14.96, 0.251, 1.282, "shell")
    for i in range(15):
        B(-7 + i, -8.049, 4.19, 0.989, 0.016, 1.278, "pale")
    B(0, -8.064, 4.013, 14.76, 0.021, 0.179, "mesh")
    for i in range(367):
        B(-7.32 + i * 0.04, -8.085, 4.013, 0.019, 0.026, 0.18, "alu")
    B(0, -8.067, 4.017, 14.76, 0.046, 0.021, "alu")
    for i in range(16):
        x = -7.4 + (i + 0.5) * 0.925
        B(x, -7.761, 5.381, 0.909, 0.028, 1.128, "glazing")
        B(x - 0.462, -7.761, 5.392, 0.034, 0.052, 1.131, "dark")
    B(0, -7.761, 5.98, 14.9, 0.089, 0.081, "dark")
    B(0, -7.764, 4.822, 14.88, 0.131, 0.044, "alu")
    # Double-height lightwell, layered cove.
    B(0, -11.579, 8.004, 14.95, 7.62, 0.163, "warm")
    for s in (-1, 1):
        B(6.987 * s, -11.45, 7.74, 0.968, 7.85, 0.259, "white")
        B(6.556 * s, -11.45, 7.92, 0.13, 7.81, 0.055, "led")
    for y in (-14.86, -8.205):
        B(0, y, 7.736, 14, 0.965, 0.243, "pale")
        B(0, y + (0.434 if y < -12 else -0.434), 7.932, 13.9, 0.114, 0.042, "led")
        for i in range(-5, 6):
            p.bar((i * 1.255, y, 7.595), (i * 1.255, y, 7.62), 0.063, "light")
    ceiling(p, -7.46, -7.88, 7.44, 5.96, 3.736, True)
    for x in (-6.65, -4.59, -2.53, -0.47, 1.59, 3.65, 5.71):
        for j in range(5):
            B(x, -6.522 + 2.721 * j, 3.662, 0.152, 2.283, 0.042, "light")
    for y in [-7.46, -0.62, 4.93]:
        B(0, y, 3.671, 14.74, 0.135, 0.067, "led")
    for x in [-5.86, 3.04]:
        for y in [-5.36, 1.89]:
            cassette(p, x, y, 3.704)
    for x in [-4.54, 2.89]:
        for y in [-5.1, 0.61, 4.33]:
            light(x, y, 3.48, 4.04, 2.56, 146)
    light(0, -12.06, 7.54, 10, 4, 655)
    light(2, -14.85, 3.65, 6.75, 2.6, 415, (0.83, 0.94, 1), (0, -7, 1.62))
    done(p)
    p = P("分诊岛 · 实体字与自助机", 0.003)
    B = p.box
    B(-2.161, -4.125, z + 0.082, 2.369, 5.021, 0.16, "alu")
    p.pad(-2.178, -4.18, z + 0.624, 2.586, 5.284, 0.924, 0.158, "warm")
    p.pad(-2.17, -4.18, z + 1.096, 2.623, 5.313, 0.071, 0.164, "pale")
    B(-2.24, -3.99, z + 1.13, 1.527, 4.36, 0.035, "oak")
    name("分诊台", -2.121, -6.835, 1.013, 0.812, 0.252)
    for yy in [-2.72, -4.62]:
        B(-1.76, yy, 1.589, 0.126, 0.166, 0.354, "alu")
        B(-1.76, yy, 1.822, 0.094, 0.68, 0.473, "char")
        B(-1.813, yy, 1.822, 0.018, 0.596, 0.385, "bg")
        B(-2.161, yy, 1.461, 0.192, 0.465, 0.039, "black")
    B(-2.994, -8.108, 1.026, 0.429, 0.461, 1.457, "white")
    B(-2.994, -8.127, 1.736, 0.438, 0.13, 0.652, "pale", (-0.29, 0, 0))
    B(-2.994, -8.22, 1.766, 0.353, 0.029, 0.471, "bg", (-0.29, 0, 0))
    B(5.11, -8.44, 1.246, 0.693, 0.592, 1.885, "pale")
    # Chassis of the second workstation is behind the curved island.
    for yy in (-2.72, -4.62):
        B(-1.76, yy, 1.448, 0.324, 0.296, 0.027, "alu")
    for x in [-0.74, 0.74]:
        p.bar((x, -6.233, 3.287), (x, -6.233, 3.685), 0.013, "alu")
    B(0, -6.233, 3.015, 2.35, 0.174, 0.449, "teal")
    B(0.23, -6.335, 3.033, 1.887, 0.042, 0.355, "oak")
    name("1F", -0.941, -6.334, 3.013, 0.245, 0.163, "white")
    name("门诊服务", 0.209, -6.363, 3.039, 0.824, 0.134, "edge")
    display(p, 2.76, -3.592, 2.76, 1.024, 0.656)
    p.bar((2.76, -3.56, 3.07), (2.76, -3.56, 3.66), 0.021, "alu")
    for x in [4, 6.72]:
        for y in [-4.625, -0.901, 2.824]:
            rows(p, x, y, -pi / 2, 5, z, True)
    # Main entrance looks north along the local Y axis. Keep the centre clear.
    for side in [-1, 1]:
        surround(p, side * 5.44, 6.08, 4.12, 0.171, z, ht=3.41)
    B(0, 6.08, z + 3.066, 6.76, 0.171, 0.692, "shell")
    public_counter(-7.28, -13.33, 3.62, True)
    public_counter(0, 5.90, 6.76, False)
    # Large LED wall. Original decor is reconstructed with geometry.
    B(-7.33, -3.96, 2.015, 0.148, 6.852, 2.201, "char")
    B(-7.248, -3.96, 2.015, 0.031, 6.695, 2.041, "blossom")
    r = random.Random(831)
    for i in range(24):
        u = -2.8 - 0.225 * i
        h = 1.226 + 0.057 * i
        if u < -7:
            break
        p.bar((-7.21, u, h), (-7.21, u - 0.251, h + 0.057), 0.045 - i * 0.0014, "treewood")
        for j in range(8):
            Y = u + r.uniform(-0.29, 0.34)
            H = h + r.uniform(-0.57, 0.37)
            if H < 1.13:
                continue
            for a in range(5):
                y = Y + 0.056 * cos(a * 1.257)
                zz = H + 0.056 * sin(a * 1.257)
                p.bar((-7.212, y, zz), (-7.184, y, zz), 0.059, r.choice(["petals", "rose", "rose"]), 8)
    done(p)


def public_counter(x, y, w, registration):
    """Local +Y enters the staff space. Two payment windows face the
    atrium from the left wall. The pharmacy faces the entrance axis."""
    angle = pi / 2 if registration else 0
    n = 2 if registration else 3  # Pharmacy count is a display assumption.
    title = "挂号收费" if registration else "取药窗口"
    depth = 3.13 if registration else 2.85
    half = w * 0.5
    span = w / n

    def world(u, v, h):
        return (x + u * cos(angle) - v * sin(angle), y + u * sin(angle) + v * cos(angle), z + h)

    def label(body, u, v, h, s, t, mat):
        return name(body, *world(u, v, h), s, t, mat, angle)

    def place(p):
        ob = done(p)
        ob.location = (x, y, z)
        ob.rotation_euler.z = angle
        return ob

    # Recessed back office and double-sided casework, behind real openings.
    p = P(title + " · 隔墙与内柜", 0.0015)
    B = p.box
    for a in [-1, 1]:
        B(a * (half + 0.078), depth * 0.5, 1.708, 0.156, depth + 0.025, 3.416, "shell")
        B(a * (half + 0.078), -0.029, 1.365, 0.16, 0.164, 2.73, "sand")
        B(a * (half + 0.078), -0.112, 0.07, 0.162, 0.02, 0.14, "edge")
    B(0, depth, 1.702, w + 0.312, 0.128, 3.404, "shell")
    B(0, depth * 0.5, 3.245, w, depth, 0.106, "pale")
    B(0, depth - 0.302, 0.435, w - 0.04, 0.474, 0.87, "sand")
    B(0, depth - 0.349, 0.877, w - 0.018, 0.592, 0.044, "warm")
    B(0, depth - 0.102, 1.565, w - 0.043, 0.065, 1.34, "pale")
    for i in range(n * 3):
        u = -half + (i + 0.5) * span / 3
        B(u, depth - 0.548, 0.464, span / 3 - 0.017, 0.027, 0.758, "pale")
        B(u, depth - 0.571, 0.762, 0.193, 0.023, 0.021, "alu")
        if registration:
            B(u, depth - 0.229, 1.928, span / 3 - 0.016, 0.332, 0.872, "teal")
            B(u, depth - 0.398, 1.563, 0.13, 0.024, 0.021, "metal")
    if not registration:
        # Small unbranded cartons on staggered shelves.
        rng = random.Random(347)
        for i in range(n * 2 + 1):
            B(-half + i * span / 2, depth - 0.296, 1.564, 0.026, 0.358, 1.335, "warm")
        for j in range(5):
            h = 0.922 + j * 0.292
            B(0, depth - 0.274, h, w - 0.036, 0.397, 0.029, "pale")
            B(0, depth - 0.476, h, 0.995 * w, 0.018, 0.032, "teal")
            for i in range(n * 2):
                for k in range(5):
                    if rng.random() < 0.105:
                        continue
                    a = -half + (i + (k + 0.5) / 5) * span / 2
                    tint = rng.choice(["teal", "aqua", "bg", "gold", "grey", "cushion"])
                    for l in range(rng.choice([1, 2, 2, 3])):
                        c = h + 0.051 + l * 0.069
                        B(a, depth - 0.358, c, 0.183, 0.184, 0.066, "white")
                        B(a - 0.055, depth - 0.451, c, 0.046, 0.008, 0.061, tint)
                        B(a + 0.024, depth - 0.451, c + 0.012, 0.071, 0.007, 0.011, "grey")
    for i in range(n):
        u = -half + (i + 0.5) * span
        B(u, 1.378, 3.175, span * 0.59, 0.244, 0.035, "light")
        light(*world(u, 1.422, 3.016), 1.39, 1.12, 51)
    place(p)
    # Stone counter with kick plate, individual oak panels and brushed metal trim.
    p = P(title + " · 台面与门楣", 0.002)
    B = p.box
    B(0, 0.058, 0.073, w, 0.508, 0.146, "alu")
    B(0, 0.034, 0.572, w, 0.559, 0.876, "oak")
    B(0, -0.253, 0.985, w, 0.023, 0.029, "alu")
    B(0, -0.117, 1.045, w + 0.078, 0.818, 0.07, "warm")
    B(0, -0.524, 1.023, w + 0.062, 0.015, 0.018, "sand")
    B(0, 0.61, 0.793, w, 0.717, 0.054, "warm")
    B(0, 0.188, 2.753, w, 0.494, 0.18, "shell")
    B(0, 0, 2.501, w + 0.08, 0.313, 0.441, "dark")
    B(0, -0.161, 2.296, w - 0.019, 0.013, 0.018, "alu")
    B(0, -0.078, 2.271, w - 0.12, 0.061, 0.017, "led")
    label(title, 0, -0.171, 2.504, 1.19 if registration else 1.51, 0.238 if registration else 0.273, "gold")
    for i in range(n + 1):
        u = -half + i * span
        B(u, 0, 1.683, 0.069, 0.128, 1.208, "dark")
        if i < n:
            B(u + span / 2, -0.246, 0.56, 0.009, 0.012, 0.819, "band")
        if 0 < i < n:
            B(u, -0.249, 0.562, 0.019, 0.014, 0.823, "edge")
    place(p)
    for i in range(n):
        u = -half + (i + 0.5) * span
        p = P(title + " · " + str(i + 1).zfill(2) + " 号位", 0.0015)
        B = p.box
        # Split the glass around the pass-through rather than sealing the sill.
        B(u, 0, 1.811, span - 0.07, 0.021, 0.936, "glazing")
        for s in [-1, 1]:
            B(u + s * (span - 0.07 + 0.61) / 4, 0, 1.21, (span - 0.07 - 0.61) / 2, 0.021, 0.26, "glazing")
            B(u + s * 0.307, 0, 1.209, 0.018, 0.03, 0.258, "alu")
        B(u, 0, 1.344, 0.636, 0.034, 0.018, "alu")
        B(u, 0, 1.875, span - 0.044, 0.073, 0.048, "dark")
        B(u, -0.038, 2.076, 0.369, 0.061, 0.267, "green")
        label(str(i + 1).zfill(2), u, -0.078, 2.077, 0.192, 0.128, "white")
        B(u, -0.162, 1.084, 0.54, 0.257, 0.008, "metal")
        B(u, -0.164, 1.09, 0.492, 0.209, 0.007, "frost")
        # Staff display, cashier speaker, desk stand and handover equipment.
        B(u + 0.414, 0.641, 0.846, 0.21, 0.215, 0.04, "black")
        B(u + 0.414, 0.586, 1.11, 0.078, 0.064, 0.53, "alu")
        B(u + 0.414, 0.54, 1.319, 0.487, 0.077, 0.345, "char")
        B(u + 0.414, 0.494, 1.322, 0.258, 0.038, 0.153, "dark")
        B(u + 0.414, 0.99, 0.841, 0.433, 0.15, 0.04, "dark")
        p.bar((u - 0.393, -0.037, 1.526), (u - 0.393, 0.024, 1.526), 0.079, "metal", 24)
        for j in range(4):
            B(u - 0.393, -0.04, 1.499 + j * 0.018, 0.081, 0.012, 0.006, "char")
        if registration:
            B(u - 0.584, -0.298, 1.122, 0.204, 0.202, 0.074, "black")
            B(u - 0.584, -0.271, 1.249, 0.188, 0.081, 0.244, "char", (-0.36, 0, 0))
            B(u - 0.584, -0.314, 1.268, 0.155, 0.016, 0.155, "lcd", (-0.36, 0, 0))
            B(u - 0.584, -0.331, 1.231, 0.104, 0.017, 0.029, "bg", (-0.36, 0, 0))
            B(u + 0.593, -0.291, 1.122, 0.241, 0.193, 0.081, "pale")
            B(u + 0.593, -0.292, 1.165, 0.178, 0.119, 0.012, "green")
            B(u + 0.595, -0.393, 1.127, 0.171, 0.013, 0.015, "char")
        else:
            p.pad(u - 0.651, -0.228, 1.112, 0.398, 0.32, 0.063, 0.022, "aqua")
            B(u - 0.651, -0.228, 1.15, 0.325, 0.27, 0.019, "pale")
        # Flush queue marks align to each opening, clear of the cross aisle.
        B(u, -1.581, 0.003, span * 0.72, 0.071, 0.004, "teal")
        for s in [-1, 1]:
            p.pad(u + s * 0.106, -1.812, 0.003, 0.081, 0.179, 0.004, 0.039, "teal")
            p.pad(u + s * 0.106, -1.946, 0.003, 0.072, 0.058, 0.004, 0.023, "teal")
        ob = place(p)
        ob["职能"] = title
        ob["窗口序号"] = i + 1
    light(*world(0, -2.086, 3.113), 2.41, 1.32, 76, target=world(0, 0, 1.561))


def booth(p, x, y, w, t, Z, n=3):
    B = p.box
    B(x, y, Z + 0.538, w, 0.49, 1.076, "oak")
    B(x, y - 0.162, Z + 1.062, w + 0.077, 0.744, 0.073, "warm")
    B(x, y, Z + 2.562, w, 0.255, 0.478, "dark")
    name(t, x, y - 0.138, Z + 2.551, min(w * 0.63, len(t) * 0.294), 0.229, "gold")
    for i in range(n):
        a = x - w / 2 + (i + 0.5) * w / n
        B(a, y, Z + 1.819, w / n, 0.048, 1.487, "glazing")
        B(a, y + 0.127, Z + 1.479, 0.671, 0.071, 0.419, "char")
        B(a, y - 0.019, Z + 1.397, 0.476, 0.025, 0.129, "alu")
        B(a, y - 0.078, Z + 1.814, w / n, 0.057, 0.055, "dark")
        B(a, y - 0.094, Z + 2.088, 0.288, 0.079, 0.257, "teal")
        name("0" + str(i + 1), a, y - 0.144, Z + 2.086, 0.148, 0.104, "pale")
        B(a - 0.611, y - 0.399, Z + 1.199, 0.161, 0.126, 0.187, "black", (-0.364, 0, 0))
        B(a - 0.611, y - 0.474, Z + 1.24, 0.143, 0.018, 0.092, "lcd", (-0.364, 0, 0))
    for i in range(n + 1):
        B(x - w * 0.5 + i * w / n, y - 0.091, Z + 1.687, 0.08, 0.17, 1.757, "dark")
        B(x - w * 0.5 + i * w / n, y - 0.183, Z + 0.521, 0.019, 0.153, 0.996, "edge")


def first_wings():
    begin(1, "一层门诊走廊与窗口")
    p = P("两翼走廊 · 嵌带石材、候诊与急诊", 0.0009)
    B = p.box
    for sg in (-1, 1):
        x = sg * 21.19
        x0 = x - 13.65
        x1 = x + 13.65
        tile(p, x0, -15.24, x1, -3.45, z)
        if sg < 0:
            tile(p, x0, -3.45, -23.7, 8.74, z)
            tile(p, -10.7, -3.45, x1, 8.74, z)
        else:
            tile(p, x0, -3.45, x1, 8.74, z)
        ceiling(p, x0, -15.2, x1, -3.45, 3.747)
        for i in range(9):
            u = x0 + 1.55 + 3.02 * i
            B(u, -9.599, 3.73, 0.12, 2.756, 0.039, "light")
            B(u, -13.47, 3.73, 0.491, 1.19, 0.039, "light")
            B(u, -5.6, 3.73, 0.491, 1.19, 0.039, "light")
        for i in range(5):
            u = x0 + 2.84 + 5.44 * i
            light(u, -9.495, 3.56, 4.3, 2.43, 123)
            light(u, -13.05, 3.54, 3.8, 2.03, 82)
        for y in [-11.366, -7.953]:
            B(x, y, z + 0.002, 27.36, 0.144, 0.004, "band")
        for u in (11.16, 19, 26.8, 34.55):
            B(sg * u, -11.6, z + 1.7, 0.62, 0.625, 3.4, "pale")
            B(sg * u, -11.6, z + 0.071, 0.661, 0.655, 0.143, "band")
        surround(p, sg * 34.913, -3.25, 0.147, 23.95, z, ht=3.5)
        for u in ([10.05] if sg > 0 else []) + [sg * 22.49, sg * 30.91]:
            rows(p, u, -13.26, 0, 5, z, True)
    # East corridor has no duplicate registration or dispensing counters.
    surround(p, 15.754, -7.401, 16.39, 0.156, z, ht=3.48)
    for j in range(1, 14):
        B(7.559 + 1.17 * j, -7.481, z + 1.543, 0.008, 0.005, 2.817, "sand")
    surround(p, 28.86, -7.76, 6.74, 0.15, z, ht=3.46)
    booth(p, 28.912, -7.908, 5.81, "预防接种门诊", z, 2)
    surround(p, -29.36, -7.49, 10.63, 0.142, z, ht=3.44)
    booth(p, -29.6, -7.656, 7.16, "急诊", z, 2)
    for x in [-9.01, -24.71]:
        surround(p, x, -1.69, 0.164, 12.3, z, ht=3.42)
    for x in [-21, -16, -12]:
        light(x, -5.611, 3.552, 3.54, 2.591, 143)
        B(x, -5.666, 3.689, 1.009, 0.143, 0.034, "light")
    for x in [-18.69, -15.71]:
        p.bar((x, -6.8, 3.10), (x, -6.8, 3.676), 0.02, "alu")
    B(-17.2, -6.8, 2.99, 3.399, 0.162, 0.321, "teal")
    name("候诊区  ·  护士站", -17.2, -6.889, 2.991, 1.75, 0.186, "white")
    done(p)


def seat(p, x, y, ang, col="fabric"):
    def Q(dx, dy, h):
        return (x + cos(ang) * dx - sin(ang) * dy, y + sin(ang) * dx + cos(ang) * dy, h)

    for a in (-0.267, 0.267):
        for b in (-0.25, 0.25):
            p.bar(Q(a, b, 0.172), Q(a * 0.79, b * 0.73, 0.534), 0.035, "oak", 8, 0.045)
    for j in range(3):
        p.pad(*Q(0, 0, 0.434 + j * 0.041), 0.836, 0.72, 0.215, 0.164, col, (0, 0, ang))
    for s in [-1, 1]:
        p.pad(*Q(s * 0.329, -0.019, 0.695), 0.171, 0.698, 0.329, 0.081, col, (0, 0, ang))
    p.pad(*Q(0, -0.278, 0.784), 0.809, 0.186, 0.544, 0.087, col, (-0.11, 0, ang))
    p.pad(*Q(0.035, -0.1, 0.758), 0.459, 0.137, 0.397, 0.066, "cushion", (-0.241, 0.071, ang))


def experts():
    begin(1, "西侧 · 专家门诊候诊")
    global z
    z = 0.18
    p = P("西附楼 · 候诊家具与浅蓝诊室门", 0.002)
    B = p.box
    tile(p, -53.78, -15.844, -44.21, 8.92, z, 1.331)
    ceiling(p, -53.78, -15.844, -44.21, 8.92, 3.296)
    surround(p, -48.212, 6.85, 8.008, 0.17, z)
    surround(p, -44.354, -3.66, 0.105, 22, z)
    for i, y in enumerate([-10.66, -6.82, -2.98, 0.86, 4.7]):
        B(-44.44, y, 1.854, 0.05, 2.951, 1.973, "dark")
        B(-44.49, y, 1.915, 0.05, 2.829, 1.803, "sky")
        B(-44.524, y, 1.915, 0.039, 0.073, 1.819, "dark")
        B(-44.553, y, 2.34, 0.039, 2.898, 0.069, "dark")
        B(-44.587, y, 0.91, 0.342, 3.154, 0.071, "warm")
        u = -46.62
        B(u, y, 3.25, 0.643, 0.669, 0.081, "light")
        B(u, y + 0.952, 3.136, 1.331, 0.037, 0.061, "white")
        for sx in [-0.64, 0.64]:
            p.bar((u + sx, y + 0.952, 3.12), (u + sx, y + 0.952, 3.285), 0.018, "alu")
        light(-45.113, y, 2.514, 2.63, 1.08, 89, (0.8, 0.91, 1), (-47.6, y, 0.42))
        light(u, y, 3.127, 2.991, 2.026, 92)
        if i in (0, 2, 4):
            seat(p, -45.308, y - 1.127, 0)
            seat(p, -45.308, y + 1.127, pi)
            for j in range(3):
                t = tau * j / 3
                p.bar(
                    (-45.275 + 0.32 * cos(t), y + 0.34 * sin(t), z),
                    (-45.275 + 0.205 * cos(t), y + 0.186 * sin(t), 0.752),
                    0.026,
                    "oak",
                    9,
                    0.045,
                )
            p.pad(-45.275, y, 0.773, 1.026, 0.626, 0.065, 0.31, "warm")
            p.bar((-45.275, y, 0.814), (-45.275, y, 0.919), 0.046, "pale", 12, 0.069)
            for j in range(8):
                p.bar(
                    (-45.275, y, 0.909),
                    (-45.275 + 0.096 * cos(j), y + 0.096 * sin(j), 1 + 0.039 * cos(j)),
                    0.029,
                    "fern",
                    5,
                    0.009,
                )
    for j in range(4):
        y = -9.729 + j * 4.733
        surround(p, -48.687, y, 0.169, 4.73, z)
        if j > 0:
            B(-48.559, y, 1.303, 0.112, 1.467, 2.322, "edge")
            for ss in (-1, 1):
                v = y + 0.342 * ss
                B(-48.487, v, 1.304, 0.067, 0.675, 2.203, "aqua")
                B(-48.44, v, 1.692, 0.037, 0.244, 0.816, "grey")
                B(-48.433, v, 1.06, 0.066, 0.665, 0.163, "metal")
            B(-48.576, y + 1.057, 1.978, 0.104, 0.491, 0.25, "teal")
            name("诊室 0" + str(j), -48.508, y + 1.057, 1.978, 0.401, 0.093, "white", pi / 2)
        else:
            B(-48.581, y, 2.21, 0.187, 1.586, 0.891, "black")
            B(-48.47, y, 2.21, 0.063, 1.509, 0.796, "lcd")
            for j1 in range(3):
                B(-48.427, y + (j1 - 1) * 0.49, 2.54, 0.035, 0.46, 0.088, "bg")
                for j2 in range(7):
                    B(-48.425, y + (j1 - 1) * 0.49, 2.382 - j2 * 0.073, 0.035, 0.368, 0.014, "white")
            p.pad(-48.019, y + 0.68, 0.598, 0.783, 1.583, 0.319, 0.116, "sand")
            p.pad(-48.353, y + 0.68, 0.815, 0.192, 1.601, 0.754, 0.085, "sand")
    for s in (-1, 1):
        B(-46.43 + s * 0.422, 6.714, 1.306, 0.833, 0.079, 2.231, "grey")
        B(-46.43 + s * 0.422, 6.655, 1.715, 0.297, 0.069, 0.72, "dark")
    done(p)


def office(p, x, Y, Z, kind):
    B = p.box
    # Patient workstation and stainless computer stand.
    B(x - 0.825, Y + 0.334, Z + 0.741, 1.679, 0.843, 0.065, "oak")
    for dx in [-1.584, -0.06]:
        B(x + dx, Y + 0.334, Z + 0.376, 0.042, 0.799, 0.724, "oak")
        B(x + dx, Y + 0.334, Z + 0.039, 0.061, 0.798, 0.078, "alu")
    B(x - 0.82, Y + 0.021, Z + 0.404, 1.5, 0.049, 0.562, "pale")
    B(x - 0.99, Y + 0.342, Z + 0.789, 0.34, 0.195, 0.026, "dark")
    B(x - 0.99, Y + 0.342, Z + 0.924, 0.066, 0.056, 0.285, "alu")
    B(x - 0.99, Y + 0.312, Z + 1.182, 0.627, 0.077, 0.44, "black")
    B(x - 0.99, Y + 0.268, Z + 1.182, 0.25, 0.025, 0.135, "dark")
    B(x - 0.617, Y + 0.604, Z + 0.799, 0.421, 0.189, 0.03, "black")
    for i in range(3):
        B(x - 1.348, Y + 0.147 + i * 0.154, Z + 0.791, 0.19, 0.031, 0.024, "grey")
    B(x - 0.244, Y + 0.132, Z + 0.778, 0.208, 0.314, 0.008, "white")
    for j in range(9):
        B(x - 0.244, Y + 0.049 + j * 0.021, Z + 0.784, 0.152, 0.005, 0.005, "alu")
    # Exam couch, cushions, paper roll and primary care task lamp.
    p.pad(x + 2.214, Y + 0.42, Z + 0.658, 1.025, 2.08, 0.192, 0.084, "white")
    p.pad(x + 2.214, Y + 1.079, Z + 0.808, 0.671, 0.357, 0.142, 0.13, "curtain")
    for a in [-0.442, 0.442]:
        for b in [-0.72, 0.72]:
            p.bar(
                (x + 2.214 + a, Y + 0.42 + b, Z + 0.039),
                (x + 2.214 + a, Y + 0.42 + b, Z + 0.572),
                0.031,
                "metal",
            )
            B(x + 2.214 + a, Y + 0.42 + b, Z + 0.042, 0.108, 0.086, 0.084, "dark")
        B(x + 2.214 + a, Y + 0.42, Z + 0.447, 0.054, 1.845, 0.051, "alu")
    p.bar((x + 1.33, Y + 1.379, Z + 0.065), (x + 1.33, Y + 1.379, Z + 1.78), 0.022, "alu")
    p.bar((x + 1.33, Y + 1.379, Z + 1.78), (x + 1.915, Y + 1.035, Z + 1.936), 0.022, "alu")
    p.bar((x + 1.915, Y + 1.035, Z + 1.935), (x + 1.929, Y + 1.025, Z + 1.801), 0.053, "white", 18, 0.143)
    for i in range(2):
        xx = x - 0.575 + i * 0.153
        yy = Y + (-0.611 if not i else 1.118)
        for a in [-0.215, 0.215]:
            for b in [-0.207, 0.207]:
                p.bar((xx + a, yy + b, Z + 0.016), (xx + a * 0.72, yy + b * 0.85, Z + 0.433), 0.025, "oak", 7)
        p.pad(xx, yy, Z + 0.451, 0.539, 0.47, 0.074, 0.064, "blue" if i else "oak")
        B(xx, yy + (0.205 if i else -0.205), Z + 0.7, 0.524, 0.044, 0.48, "mesh" if i else "oak")
    for j in range(6):
        xx = x - 3.41 + 0.534 * j
        B(xx, Y + 2.93, Z + 0.412, 0.534, 0.578, 0.803, "sand")
        B(xx, Y + 2.614, Z + 0.442, 0.53, 0.038, 0.725, "oak")
        B(xx, Y + 2.571, Z + 0.692, 0.114, 0.038, 0.016, "metal")
    B(x - 2.071, Y + 2.869, Z + 0.85, 3.288, 0.69, 0.081, "pale")
    B(x - 2.891, Y + 2.782, Z + 0.914, 0.755, 0.439, 0.061, "alu")
    p.bar((x - 2.891, Y + 2.911, Z + 0.924), (x - 2.891, Y + 2.911, Z + 1.217), 0.018, "metal")
    p.bar((x - 2.891, Y + 2.911, Z + 1.217), (x - 2.891, Y + 2.738, Z + 1.217), 0.018, "metal")
    if kind == "耳鼻喉":
        p.pad(x + 0.76, Y + 1.41, Z + 0.71, 0.935, 0.593, 1.363, 0.057, "white")
        display(p, x + 0.76, Y + 1.021, Z + 1.782, 0.798, 0.504)
        for j in range(4):
            u = x + 0.475 + j * 0.18
            p.bar((u, Y + 1.022, Z + 0.824), (u, Y + 0.873, Z + 1.256), 0.026, "metal")
            p.bar((u, Y + 0.873, Z + 1.256), (u + 0.074, Y + 0.862, Z + 1.311), 0.046, "black")
    if kind == "中医":
        B(x - 3.56, Y - 0.35, Z + 1.516, 0.335, 3.291, 2.68, "oak")
        for i in range(9):
            for j in range(8):
                cy = Y - 1.792 + 0.352 * i
                cz = Z + 0.376 + 0.319 * j
                B(x - 3.372, cy, cz, 0.066, 0.345, 0.303, "treewood")
                B(x - 3.335, cy, cz, 0.021, 0.101, 0.058, "gold")
                p.bar((x - 3.324, cy, cz - 0.075), (x - 3.29, cy, cz - 0.075), 0.015, "metal")


def hallways(k, seq):
    begin(k, {2: "二层 · 耳鼻喉和口腔展示", 3: "三层 · 中医及针灸理疗", 4: "四层 · 皮肤诊室"}[k])
    p = P("候诊走廊 · 穿孔铝板与线灯", 0)
    B = p.box
    h = z + 3.166
    tile(p, -34.98, -7.83 if k == 2 else -8.52, 34.94, 8.81, z)
    ceiling(p, -34.906, -1.575, 34.908, 1.603, h)
    if k == 2:
        ceiling(p, -7.459, -7.861, 7.482, -1.539, h)
        for j in range(9):
            B((j - 4) * 1.603, -4.72, h - 0.025, 0.111, 6.12, 0.035, "light")
        for i in [-4.86, 0, 4.86]:
            light(i, -4.665, h - 0.158, 4.58, 3.5, 185)
        for a in (-2.86, 2.89):
            rows(p, a, -2.74, pi, 5, z, True)
        for sg in (-1, 1):
            u = sg * 7.36
            B(u, -4.583, z + 1.76, 0.145, 1.72, 0.823, "oak")
            B(u - sg * 0.063, -4.583, z + 1.76, 0.082, 1.646, 0.749, "teal")
            name("2F  门诊候诊区", u - sg * 0.114, -4.583, z + 1.76, 1.244, 0.162, "white", -sg * pi / 2)
        for s in (-1, 1):
            surround(p, s * 7.492, -4.66, 0.145, 6.252, z)
        B(0, -7.481, z + 0.004, 14.899, 0.111, 0.008, "band")
    for j in range(28):
        x = -33.35 + j * 2.47
        B(x, 0, h - 0.037, 0.109, 2.686, 0.052, "light")
        if j % 2 == 0:
            light(x, 0.15, h - 0.159, 4.199, 1.773, 133)
    for s in [-1, 1]:
        B(s * 34.943, 0, z + 1.631, 0.153, 3.31, 3.26, "shell")
        for j in range(2):
            B(s * 34.858, -0.47 + j * 0.94, z + 1.115, 0.08, 0.939, 2.23, "aqua")
    for j in range(-4, 5):
        x = j * 7.8
        if not (j == 0 and k == 2):
            surround(p, x, -1.563, 7.801, 0.146, z)
            B(x, -1.461, z + 0.912, 7.78, 0.076, 0.146, "pale")
            B(x, -1.404, z + 0.92, 7.78, 0.054, 0.082, "blue")
            B(x, -1.389, z + 0.138, 7.79, 0.043, 0.041, "metal")
            if j % 2:
                rows(p, x, -1.031, 0, 5, z, True)
            else:
                B(x, -1.477, z + 1.842, 1.091, 0.073, 0.817, "oak")
                B(x, -1.423, z + 1.842, 1.032, 0.056, 0.739, "white")
                B(x, -1.381, z + 2.051, 0.944, 0.052, 0.179, "teal")
                for t in range(6):
                    B(x, -1.38, z + 1.892 - 0.061 * t, 0.808, 0.056, 0.015, "frost")
        if j % 2 == 0:
            for d in [-0.946, 0.946]:
                p.bar((x + d, 0, h - 0.031), (x + d, 0, h - 0.351), 0.014, "alu")
            B(x, 0, h - 0.515, 0.157, 2.39, 0.367, "teal")
            for sg in [-1, 1]:
                name(str(k) + "F", x + 0.089 * sg, -0.894 * sg, h - 0.514, 0.28, 0.154, "white", sg * pi / 2)
                name(
                    {2: "门诊诊区", 3: "中医  ·  理疗", 4: "皮肤科"}[k],
                    x + 0.089 * sg,
                    0.116 * sg,
                    h - 0.514,
                    0.962,
                    0.145,
                    "white",
                    sg * pi / 2,
                )
    if k == 3:
        # Slotted panels above the central strip of the corridor.
        for i in range(571):
            B(-34.8 + i * 0.122, 0.01, h - 0.014, 0.021, 2.479, 0.019, "grey")
    for x, w, n in seq:
        if not n:
            surround(p, x, 1.597, w, 0.151, z)
            continue
        left = x - w * 0.5
        right = x + w * 0.5
        twin = n == "皮肤科"
        if twin:
            parts = [(left, x - 1.655), (x - 0.16, x + 0.16), (x + 1.655, right)]
            portal(p, x - 0.911, 1.62, z, "皮肤诊室2  402", True)
            portal(p, x + 0.911, 1.62, z, "皮肤诊室1  401")
            for sg in (-1, 1):
                B(x + sg * 2.891, 1.517, z + 0.871, 2.303, 0.12, 0.191, "pale")
                B(x + sg * 2.891, 1.447, z + 0.871, 2.171, 0.038, 0.101, "blue")
                B(x + sg * 2.749, 1.497, z + 1.715, 0.61, 0.13, 0.839, "oak")
                B(x + sg * 2.749, 1.416, z + 1.714, 0.582, 0.044, 0.806, "white")
                for i in range(12):
                    B(x + sg * 2.738, 1.384, z + 1.97 - i * 0.049, 0.441, 0.024, 0.013, "frost")
            display(p, x - 3.44, 0.909, z + 1.72, 0.95, 0.619)
            B(x - 3.44, 0.958, z + 0.732, 0.095, 0.072, 1.433, "black")
            B(x - 3.44, 0.885, z + 0.052, 0.895, 0.54, 0.101, "black")
        else:
            parts = [(left, x - 0.722), (x + 0.722, right)]
            portal(p, x, 1.62, z, n)
        for a, b in parts:
            surround(p, (a + b) / 2, 1.62, b - a, 0.154, z)
        for u in (left + 0.044, right - 0.044):
            surround(p, u, 5.206, 0.087, 7.14, z)
        surround(p, x, 8.758, w, 0.132, z)
        Y = 5.111
        if "口腔" not in n:
            window(p, x, 8.666, z, w * 0.746)
        ceiling(p, left, 1.696, right, 8.712, h)
        for a in [-1, 1]:
            B(x + a * w * 0.268, Y, h - 0.023, 0.43, 2.34, 0.037, "light")
        cassette(p, x, Y, h)
        light(x, Y, h - 0.213, w * 0.703, 4.71, 214 if w > 5 else 123)
        light(x, 8.24, z + 1.969, w * 0.643, 1.454, 92 if w > 5 else 57, (0.811, 0.924, 1), (x, 4, z + 0.845))
        if "239" in n:
            office(p, x, Y, z, "耳鼻喉")
        if "309" in n:
            office(p, x, Y, z, "中医")
        if twin:
            B(x, 5.17, z + 1.58, 0.146, 7.18, 3.16, "shell")
            for sg in [-1, 1]:
                xx = x + 1.96 * sg
                B(xx, 5.18, z + 0.731, 1.604, 0.752, 0.074, "oak")
                for a in [-0.734, 0.734]:
                    B(xx + a, 5.18, z + 0.361, 0.047, 0.742, 0.701, "oak")
                B(xx, 5.684, z + 0.867, 0.099, 0.11, 0.266, "alu")
                B(xx, 5.49, z + 1.143, 0.604, 0.078, 0.439, "black")
                B(xx - 0.455, 4.169, z + 0.27, 0.409, 0.399, 0.521, "blue")
                for i in range(22):
                    B(
                        xx + 1.281 * sg,
                        6.86 + i * 0.067,
                        z + 1.405,
                        0.091 + (0.11 if i % 2 else 0),
                        0.078,
                        2.711,
                        "curtain",
                    )
    done(p)


def add_room(c, k, xyz, angle=0):
    mat = Matrix.Translation(Vector(xyz)) @ Matrix.Rotation(angle, 4, "Z")
    bpy.context.view_layer.update()
    for ob in tuple(c.objects):
        if not ob.parent:
            ob.matrix_world = mat @ ob.matrix_world
        ob.name = "IN%d_" % k + ob.name


def assemble():
    for k, hue, r, emit in [
        ("chair", 0xC7CFCF, 0.36, 0),
        ("aqua", 0x91D3D0, 0.42, 0),
        ("bronze", 0x857253, 0.28, 0),
        ("curtain", 0x94C4DB, 0.77, 0),
        ("sky", 0xAACBDC, 0.33, 1.31),
        ("petals", 0xF7749C, 0.57, 0.641),
        ("rose", 0xC63752, 0.407, 0.607),
        ("blossom", 0xF6B6C8, 0.37, 0.992),
        ("treewood", 0x78503F, 0.53, 0),
        ("fabric", 0x2199A9, 0.691, 0),
        ("cushion", 0xCAD849, 0.641, 0),
    ]:
        L.M[k] = L.material(k, hue, r, emit=emit)
    m = L.M["glazing"] = L.material("回廊玻璃", 0x8DAFAE, 0.152, 0.155)
    m.diffuse_color = (*m.diffuse_color[:3], 0.227)
    m.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.227
    m.surface_render_method = "DITHERED"
    atrium()
    first_wings()
    experts()
    hallways(
        2,
        [(i * 7.8, 7.8, "耳鼻喉 239" if i == -3 else "") for i in (-4, -3, -2, -1, 0)]
        + [(5.85 + j * 3.9, 3.9, "口腔 " + str(j + 1).zfill(2)) for j in range(7)]
        + [(33.15, 3.9, "")],
    )
    hallways(3, [(i * 7.8, 7.8, {-3: "针灸理疗", -2: "中医 309"}.get(i, "")) for i in range(-4, 5)])
    hallways(4, [(i * 7.8, 7.8, "皮肤科" if i == -1 else "") for i in range(-4, 5)])
    import dentistry

    chairs = dentistry.build(5.85, 5.122, F[2])
    for ob in chairs:
        ob.name = "IN2_" + ob.name
        for j in range(1, 7):
            clone = ob.copy()
            ob.users_collection[0].objects.link(clone)
            clone.location.x += 3.9 * j
    import therapy

    add_room(therapy.build(), 3, (-23.4, 1.717, F[3]))
    import meeting

    add_room(meeting.build(), 6, (-5.51, 3.03, F[6]), pi / 2)
    import fifth
    import radiology

    add_room(fifth.build(), 5, (0, -4, F[5]))
    add_room(radiology.build(), 1, (12.3, -1.4, F[1] + 0.011))
