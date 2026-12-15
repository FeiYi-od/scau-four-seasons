# SPDX-License-Identifier: GPL-3.0-only
"""教学楼构件。除 hinges 外，将对象追加到 forms.G 批次，最后一起 commit()。

包括灯具、投影机、插座、窗帘、线缆、扶手、笔记本和水杯。
hinges 直接生成门铰与门扇，返回可独立旋转的门铰空物体。
"""

import math
from math import sin, cos, tau, degrees
from .forms import V, M, Z, G, empty


def fluorescent(g, at, w=0.6, d=1.2, count=3, n=9, on="strip"):
    x, y, z = at
    g.box((x, y, z), (w, d, 0.041), "metalwhite")
    g.box((x, y, z - 0.024), (w - 0.021, d - 0.017, 0.013), "alu")
    for i in range(count):
        a = x + w * ((i + 0.5) / count - 0.5)
        g.tube((a, y - d * 0.5 + 0.035, z - 0.047), (a, y + d * 0.5 - 0.035, z - 0.047), 0.014, on, 8)
        g.box((a, y, z - 0.033), (w / count * 0.46, d - 0.069, 0.01), "ivory")
    for j in range(n + 1):
        g.box((x, y + d * (j / n - 0.5) * 0.974, z - 0.062), (w - 0.01, 0.010, 0.047), "alu")
    for i in range(count + 1):
        g.box((x + w * (i / count - 0.5) * 0.96, y, z - 0.057), (0.016, d - 0.021, 0.059), "metalwhite")


def plug(g, x, y, z, dx=0.087, m="milk"):
    g.box((x, y, z), (dx, 0.012, 0.086), m)
    if dx > 0.065:
        for xo, zo, a in [
            (-0.0105, -0.018, -0.48),
            (0.0105, -0.018, 0.48),
            (0.0, -0.004, 0),
            (-0.009, 0.023, 0),
            (0.009, 0.023, 0),
        ]:
            g.box((x + xo, y - 0.0067, z + zo), (0.0037, 0.0023, 0.0109), "sash", M.Rotation(a, 3, "Y"))


def projector(g, p):
    x, y, z = p
    g.pill((x, y, z), (0.533, 0.43, 0.153), 0.037, "ivory")
    for a in (-0.193, 0.195):
        for d in (-0.125, 0.125):
            g.box((x + a, y + d, z + 0.081), (0.068, 0.052, 0.014), "graphite")
    for r, w, m in [
        (0.074, 0.053, "ink"),
        (0.064, 0.061, "black"),
        (0.052, 0.064, "darkled"),
        (0.046, 0.065, "cyan"),
    ]:
        g.tube((x - 0.13, y + 0.196, z), (x - 0.13, y + 0.196 + w, z), r, m, 36)
    for a in (-0.234, 0.234):
        for j in range(8):
            g.box((x + a, y - 0.03, z - 0.048 + 0.013 * j), (0.069, 0.252, 0.007), "mic")
    for j in range(34):
        g.box((x - 0.017 + 0.007 * j, y - 0.215, z - 0.01), (0.0035, 0.0033, 0.086), "graphite")
    g.tube((x + 0.093, y - 0.218, z + 0.051), (x + 0.093, y - 0.223, z + 0.051), 0.006, "greenled")


def curtain(
    g, origin, horiz, normal, length, height, bottom=0, freq=0.123, full=0.042, m="curtain", seed=0
):
    from random import Random

    r = Random(seed)
    n = max(30, int(length / freq * 7))
    yshift = r.uniform(0, 2)
    rows = []
    for j in range(12):
        v = j / 11.0
        p = []
        for i in range(n + 1):
            u = i / n * length
            k = tau * u / freq
            w = (
                full
                * (
                    sin(k + 0.81 * sin(k * 0.219 + yshift) + v * 0.7)
                    + 0.239 * sin(k * 2.04 + 0.52 + v)
                    + 0.24 * sin(k * 0.21 + v * 1.75)
                )
                + full * 0.71 * (v - 1) * sin(u * 2.4 + v)
                + 0.018 * sin(1.8 * u + v * 2.2)
            )
            p.append(
                tuple(
                    V(origin)
                    + V(horiz) * (u - 0.036 * (1 - v) ** 2 * sin(u * 1.3))
                    + V(normal) * w
                    + Z * (bottom + v * height + (1 - v) * (0.017 * sin(u * 4.16) + 0.006 * sin(k)))
                )
            )
        rows.append(p)
    g.sweep(rows, m, False, False, True)


def cable(g, pts, r=0.003, m="rubber"):
    g.path(pts, r, m, 6)


def handrail(g, a, q, m="ss", h=0.93):
    a, q = V(a), V(q)
    n = max(2, math.ceil((a - q).length / 1.38))
    for i in range(n + 1):
        p = a.lerp(q, i / n)
        g.tube(p - 0.07 * Z, p + Z * h, 0.021, m)
        g.tube(p - 0.015 * Z, p + 0.028 * Z, 0.057, m)
    for x in (0.18, 0.52, h):
        g.tube(a + Z * x, q + Z * x, 0.027 if x == h else 0.013, m, 12)


def pad(g, p, angle=0, m="paper", size=0.18, h=0.006):
    x, y, z = p
    ax = V((cos(angle), sin(angle), 0))
    ay = Z.cross(ax)
    g.box((x, y, z + h / 2), (size, size * 1.39, h), m, angle)
    for j in range(11):
        o = V((x, y, z + h + 0.00023)) + ax * (-size * 0.50) + ay * (size * (j * 0.116 - 0.58))
        g.tube(o - ax * 0.006, o + ax * 0.008, 0.00138, "sash", 5)
    for j in range(14):
        g.box(
            V((x, y, z + h + 0.00014)) + ay * (size * (j * 0.0701 - 0.55)),
            (size * 0.834, 0.00043, 0.00021),
            "#8ea592",
            angle,
        )


def cup(g, p, main="teal"):
    x, y, z = p

    def profile(rows, c):
        g.profile(x, y, [(z + a, r) for a, r in rows], c, 36)

    profile(
        [(0, 0.03), (0.005, 0.033), (0.009, 0.034), (0.183, 0.034), (0.19, 0.033), (0.199, 0.0305)], main
    )
    profile([(0.193, 0.031), (0.201, 0.032)], "ss")
    profile([(0.202, 0.032), (0.206, 0.033), (0.228, 0.033), (0.23, 0.031)], main)
    profile([(0.200, 0.0318), (0.202, 0.0321)], "rubber")
    for j in range(32):
        p = V((x + 0.0331 * cos(tau * j / 32), y + 0.0331 * sin(tau * j / 32), z + 0.207))
        g.tube(p, p + Z * 0.019, 0.00054, main, 5)


def placard(g, p, sz, m="blueink"):
    x, y, z = p
    w, h = sz
    g.box((x, y, z), (w, 0.018, h), "ss")
    g.box((x, y - 0.011, z), (w - 0.009, 0.007, h - 0.008), m)


def hinges(col, name, T, w, h, openang, sign=1, glass=True, door="redwood"):
    # local X points from pivot towards latch at rest; rotation is directly editable.
    pivot = empty(col, name + " · 门铰", T @ M.Rotation(openang, 4, "Z"))
    pivot["初始打开角度"] = round(degrees(openang), 2)
    g = G(col, name + " · 门扇", T @ M.Rotation(openang, 4, "Z"))
    x = sign * w / 2
    if glass:
        g.box((x, 0, h / 2), (w - 0.088, 0.014, h - 0.196), "glass")
        for x2 in (0.023 * sign, (w - 0.023) * sign):
            g.slab(x2, 0, 0.046, 0.066, 0, h, "sash")
        for z, H in ((0.083, 0.166), (h - 0.039, 0.078), (1.05, 0.058)):
            g.box((x, 0, z), (w - 0.092, 0.063, H), "sash")
        for z in [0.92, 1.11]:
            g.box((x, 0, z), (w - 0.092, 0.016, 0.022), "alu")
    else:
        g.box((x, 0, h / 2), (w, 0.049, h), door)
        for z1, z2 in ((0.21, 0.85), (1.13, h - 0.19)):
            for d in (-1, 1):
                g.box((x, d * 0.026, (z1 + z2) / 2), (w - 0.23, 0.007, z2 - z1), "walnut")
                g.box((x, d * 0.030, (z1 + z2) / 2), (w - 0.285, 0.008, z2 - z1 - 0.044), door)
    for i in (-1, 1):
        x1 = sign * (w - 0.101)
        if glass:
            for z in (0.82, 1.33):
                g.tube((x1, 0, z), (x1, i * 0.095, z), 0.014, "ss")
            g.tube((x1, i * 0.095, 0.78), (x1, i * 0.095, 1.37), 0.016, "ss")
        else:
            g.tube((x1, 0, 0.98), (x1, i * 0.084, 0.98), 0.019, "ss")
            g.tube((x1, i * 0.085, 0.98), (x1 - sign * 0.124, i * 0.085, 0.98), 0.014, "ss")
    for z in (0.2, h * 0.55, h - 0.2):
        g.tube((0, 0, z - 0.068), (0, 0, z + 0.068), 0.016, "ss", 12)
    o = g.commit(0.0014)
    o.parent = pivot
    o.matrix_basis = M.Identity(4)
    return pivot
