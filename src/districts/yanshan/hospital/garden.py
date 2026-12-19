# SPDX-License-Identifier: GPL-3.0-only
# Loaded by build.py. YS-016 court. Rotation is relative to the 6-storey block.
# Plan controls in metres measured from the 2024 planning notice. Planting is illustrative.
import json
import math
import random
from math import cos, pi, sin, sqrt, tau

from mathutils import Vector

from hospital_scene import C8, C9, OUT, Batch, group, label

R = random.Random(3667)


def board():
    a = Batch(C8, "入口 · 墨石双语院名牌", 0.014)
    b = a.box
    bx, by = 0, 0
    before = set(group(C8).objects)
    b(bx, by, 0.485, 8.77, 0.694, 0.97, "granite")
    b(bx, by, 0.982, 8.82, 0.721, 0.059, "lapis")
    b(bx, by, 0.101, 8.98, 0.86, 0.20, "granite")
    for j in range(9):
        b(bx - 3.89 + j * 0.93, by, 1.41, 0.037, 0.053, 0.885, "bronze")
    # School emblems are represented by a simplified relief, not embedded artwork.
    x = bx - 3.64
    a.rod((x, by - 0.18, 1.608), (x, by + 0.143, 1.608), 0.554, "bronze", 48)
    a.rod((x, by - 0.195, 1.608), (x, by - 0.183, 1.608), 0.534, "pearl", 48)
    a.rod((x, by - 0.21, 1.608), (x, by - 0.198, 1.608), 0.438, "jade", 48)
    a.rod((x, by - 0.225, 1.608), (x, by - 0.215, 1.608), 0.421, "ivory", 48)
    for i in range(9):
        z = 1.44 + 0.028 * abs(i - 4)
        xx = x + (i - 4) * 0.068
        a.rod((xx, by - 0.242, z), (xx, by - 0.242, 1.921 - 0.048 * abs(i - 4)), 0.018, "jade", 6)
    for sg in (-1, 1):
        for j in range(3):
            a.rod(
                (x + sg * 0.27, by - 0.238, 1.47 - 0.042 * j),
                (x, by - 0.238, 1.33 - 0.04 * j),
                0.015,
                "jade",
                6,
            )
    a.build()
    for txt, z, w, h in [
        ("华南农业大学医院", 1.764, 6.71, 0.712),
        ("SOUTH CHINA AGRICULTURAL UNIVERSITY HOSPITAL", 1.176, 6.69, 0.209),
    ]:
        label(txt, bx + 0.408, by - 0.102, z, w, h, "bronze", 0.084, C8, "SITE_院名 · " + txt, 1.16)
        label(
            txt,
            bx + 0.408,
            by - 0.194,
            z,
            w * 0.999,
            h * 0.985,
            "edge",
            0.01,
            C8,
            "SITE_院名面板 · " + txt,
            1.16,
        )
    for ob in set(group(C8).objects) - before:
        ob.rotation_euler.z = -0.858
        ob.location = (-51.3, -30.32, 0.115)


def amenities():
    a = Batch(C9, "南院 · 路灯、提示牌和入口花池")
    for i, (x, y) in enumerate(
        [
            (-48.4, -21.7),
            (-32.5, -25.6),
            (-26.4, -38.1),
            (-15.1, -26.8),
            (-7.5, -26.3),
            (7.5, -26.3),
            (14.9, -26.8),
            (31.3, -26.8),
            (35, -35.6),
            (45.3, -21.01),
        ]
    ):
        sg = 1 if i % 2 else -1
        a.box(x, y, 0.175, 0.31, 0.31, 0.35, "lapis")
        a.box(x, y, 1.96, 0.136, 0.115, 3.86, "vent")
        a.box(x + 0.416 * sg, y, 3.89, 0.966, 0.181, 0.122, "vent")
        a.box(x + 0.442 * sg, y, 3.823, 0.679, 0.12, 0.018, "led")
    for x in (-19.78, -7.81, 7.81, 19.78, 27.32):
        a.box(x, -17.02, 0.52, 5.86, 1.26, 0.48, "stone1")
        a.box(x, -17.02, 0.769, 5.739, 1.16, 0.035, "trunk")
        for i in range(19):
            p = (x - 2.63 + i * 0.285, -17.3 + R.random() * 0.54, 0.78)
            for j in range(10):
                t = tau * j / 10
                h = R.uniform(0.2, 0.54)
                l = R.uniform(0.11, 0.41)
                blade(
                    a,
                    p,
                    (p[0] + l * cos(t), p[1] + l * sin(t), p[2] + h),
                    0.086,
                    R.choice(["leaf", "fern", "jade"]),
                )
    for x in [-27.31, -3.92, 3.92, 27.31]:
        a.box(x, -21.472, 0.543, 0.65, 0.45, 0.91, "grill")
        a.box(x, -21.476, 1.031, 0.68, 0.47, 0.081, "steel")
        for j in (-1, 1):
            a.box(x + j * 0.146, -21.702, 0.883, 0.25, 0.018, 0.125, "black")
            a.box(x + j * 0.146, -21.702, 0.633, 0.147, 0.017, 0.042, "white")
    a.build()


def blade(a, p, q, w, c):
    p = Vector(p)
    q = Vector(q)
    d = q - p
    u = Vector((-d.y, d.x, 0)).normalized() * w
    mid = p + d * 0.54
    mid.z += 0.045
    a.quad(p, mid - u, q, mid + u, c)


net = json.loads((OUT / "network.json").read_text(encoding="utf8"))


def build():
    import north_gate
    import road_scene

    road_scene.build()
    north_gate.build()
    board()
    amenities()
    scatter()
    understory()


def lump(a, p, rx, ry, rz, k, n=7, m=4, noise=0.17):
    x, y, z = p
    vs = [(x, y, z - rz)]
    for j in range(1, m):
        f = pi * j / m
        for i in range(n):
            t = tau * (i + j * 0.25) / n
            q = sin(f) * R.uniform(1 - noise, 1 + noise)
            vs.append(
                (
                    x + rx * q * cos(t),
                    y + ry * q * sin(t),
                    z - rz * cos(f) + R.uniform(-noise, noise) * rz * 0.46,
                )
            )
    top = len(vs)
    vs.append((x, y, z + rz))
    fs = []
    for i in range(n):
        u = 1 + i
        v = 1 + (i + 1) % n
        fs.append((0, v, u))
        for j in range(1, m - 1):
            fs.append((u, v, v + n, u + n))
            u += n
            v += n
        fs.append((u, v, top))
    a.add(vs, fs, k)


def palm(seed):
    a = Batch(C9, "棕榈 · 叶轴与羽片 " + str(seed))
    H = 5.91
    for j in range(31):
        z = H * j / 31
        a.rod(
            (0, 0, z - 0.062),
            (0, 0, z + H / 31),
            0.185 + 0.111 * math.exp(-z * 2) + 0.017 * sin(z * 2.8),
            "trunk" if j % 3 else "bark",
            10,
            0.16 + 0.077 * math.exp(-z * 2),
        )
    for i in range(24):
        ang = i * 2.399 + R.uniform(-0.15, 0.15)
        d = Vector((cos(ang), sin(ang), 0))
        lat = Vector((-d.y, d.x, 0))
        up = Vector((0, 0, 1))
        L = (1.1 + 2.21 * sin(i / 24 * 2.04)) * R.uniform(0.87, 1.05)
        slope = 2.53 - i * 0.19

        def P(t):
            return d * L * t + up * (H + t * slope + 3.58 * t * (1 - t))

        for j in range(8):
            a.rod(P(j / 8), P((j + 1) / 8), 0.038 - j * 0.004, "stem", 5, 0.033 - j * 0.004)
        c = R.choice(
            ["leaf", "fern", "moss", "stem", "lime"] if i < 14 else ["fern", "leaf", "turn", "jade", "moss"]
        )
        for j in range(21):
            t = 0.08 + j * 0.043
            for sg in [-1, 1]:
                v = R.uniform(0.6, 0.84) * sin(pi * t) ** 0.70
                p = P(t)
                q = P(t + 0.044)
                tip = p + d * (0.44 * v + 0.14) + lat * v * sg - up * (v * 0.67 + R.uniform(0.02, 0.14))
                a.add(
                    [tuple(p), tuple(q), tuple(tip)],
                    [(0, 1, 2) if sg > 0 else (0, 2, 1)],
                    c if R.random() < 0.83 else "leaf",
                )
    return a.build()


def canopy(seed, far=False):
    a = Batch(C9, "常绿乔木 · 枝叶 " + str(seed))
    a.rod((0, 0, -0.12), (0.11, -0.12, 3.30), 0.189, "trunk", 9, 0.103)
    tone = R.choice(
        [["fern", "moss", "turn", "jade"], ["turn", "jade", "leaf", "fern"], ["moss", "fern", "lime", "leaf"]]
    )
    for i in range(12):
        u = i * 2.401 + seed * 0.2
        d = Vector((cos(u), sin(u), 0))
        h = 3.35 + 0.289 * i
        v = d * (2.06 - i * 0.106) + Vector((0, 0, h))
        knee = d * 0.83 + Vector((0, 0, h * 0.65))
        a.rod((0.09, -0.11, min(3.07, h * 0.51)), knee, 0.097, "trunk", 6, 0.065)
        a.rod(knee, v, 0.066, "trunk", 6, 0.023)
        for t in range(4 if far else 6):
            c = R.choice(tone)
            center = v + Vector((R.uniform(-1.04, 1.04), R.uniform(-1.04, 1.04), R.uniform(-0.71, 0.75)))
            lump(
                a,
                center,
                1.29 if far else 1.06,
                1.18 if far else 0.92,
                0.98 if far else 0.79,
                c,
                6 if far else 7,
                3 if far else 5,
                0.23,
            )
            for j in range(3 if far else 34):
                ang = R.random() * tau
                r = R.uniform(0.79, 1.28)
                x, y, z = center
                origin = Vector((x + r * cos(ang), y + r * sin(ang), z + R.uniform(-0.43, 0.72)))
                tip = origin + Vector((0.37 * cos(ang), 0.37 * sin(ang), R.uniform(-0.21, 0.32)))
                blade(a, origin, tip, 0.155, R.choice([c, "leaf", "moss", "fern"]))
    return a.build()


def scatter():
    def clones(proto, seq):
        for j, (x, y, sc) in enumerate(seq):
            o = proto if j == 0 else proto.copy()
            if j:
                group(C9).objects.link(o)
            o.location = (x, y, -0.051)
            o.rotation_euler.z = R.random() * tau
            o.scale = (sc, sc, sc * R.uniform(0.94, 1.074))

    ps = net["plants"]["palms"]
    for j in range(3):
        clones(palm(j), ps[j::3])
    trees = net["plants"]["trees"]
    close = [p for p in trees if -81 < p[0] < 63 and -59 < p[1] < 36]
    far = [p for p in trees if p not in close]
    for j in range(3):
        clones(canopy(j), close[j::3])
    for j in range(5):
        clones(canopy(j + 3, True), far[j::5])
    a = Batch(C9, "落客岛 · 景石与庭前绿篱")
    lump(a, (-0.29, -32.20, 1.19), 1.98, 1.16, 1.179, "shadow", 18, 10, 0.12)
    lump(a, (1.06, -31.79, 0.696), 1.18, 0.85, 0.718, "plinth", 8, 5, 0.21)
    for x, y, h in [(-2.19, -32.8, 1.67), (2.29, -31.7, 1.38), (-1.9, -31.14, 1.27)]:
        a.rod((x, y, 0.18), (x + 0.14, y, h), 0.081, "trunk")
        for j in range(7):
            t = j * 2.4
            p = (x + cos(t) * 0.55, y + sin(t) * 0.56, h - 0.88 + j * 0.19)
            a.rod((x, y, p[2] - 0.24), p, 0.045, "trunk", 6)
            lump(a, p, 0.635, 0.556, 0.324, R.choice(["fern", "turn", "jade"]), 10, 6)
            for jj in range(90):
                th = R.random() * tau
                rd = R.uniform(0.56, 1)
                pt = (p[0] + 0.62 * rd * cos(th), p[1] + 0.55 * rd * sin(th), p[2] + 0.287 * sqrt(1 - rd * rd))
                blade(
                    a,
                    pt,
                    (pt[0] + cos(th) * 0.16, pt[1] + sin(th) * 0.16, pt[2] + R.uniform(0.02, 0.108)),
                    0.055,
                    R.choice(["fern", "turn", "leaf", "jade"]),
                )
    for j in range(73):
        t = tau * j / 73
        x, y = 3.18 * cos(t), -32.16 + 1.77 * sin(t)
        lump(a, (x, y, 0.41), 0.369, 0.321, 0.307, "fern", 5, 3)
        for i in range(7):
            u = x + R.uniform(-0.21, 0.21)
            v = y + R.uniform(-0.19, 0.19)
            lump(
                a,
                (u, v, R.uniform(0.54, 0.78)),
                0.078,
                0.078,
                0.07,
                R.choice(["pink", "petal", "pink", "chalk"]),
                4,
                2,
            )
    a.build()
    a = Batch(C9, "林下地被 · 观赏草及岭南景石")
    for x, y, r in net["plants"]["bush"]:
        lump(
            a, (x, y, r * 0.28), r, r * 0.8, 0.65 * r, R.choice(["fern", "leaf", "jade", "turn", "moss"]), 8, 4
        )
    for x, y, r in net["plants"]["pebble"]:
        lump(a, (x, y, 0.1), r, r * 0.88, r * 0.63, R.choice(["plinth", "shadow", "ochre"]), 8, 4)
    for x, y, r in net["plants"]["grass"]:
        for j in range(22):
            p = x + R.uniform(-r, r), y + R.uniform(-r, r), -0.045
            blade(
                a,
                p,
                (p[0] + R.uniform(-0.23, 0.23), p[1] + R.uniform(-0.23, 0.23), R.uniform(0.11, 0.39)),
                0.031,
                R.choice(["moss", "fern", "leaf", "lime"]),
            )
    a.build()


def understory():
    a = Batch(C9, "岛上景观 · 修剪乔木、花境、支撑")
    # Low multi-stem sculpted tree and two dwarf palms on the SW splitter.
    for i, (x, y, h, r) in enumerate(
        [
            (-36.5, -35.71, 4.75, 0.84),
            (-57.5, -23.1, 3.4, 0.65),
            (-63.1, -16.35, 3.3, 0.66),
            (-5.97, 26.09, 2.36, 0.48),
            (3.77, 26.03, 2.03, 0.47),
        ]
    ):
        a.rod((x, y, 0.065), (x + 0.08, y, h), 0.116, "trunk", 10, 0.062)
        for j in range(9):
            u = j * 2.4
            z = h - (j / 8) * h * 0.56
            arm = (j / 10 + 0.1) * r
            q = (x + cos(u) * arm, y + sin(u) * arm, z)
            a.rod((x, y, z - 0.56), q, 0.056, "trunk", 6, 0.021)
            for k in range(4):
                xx = q[0] + R.uniform(-0.29, 0.29)
                yy = q[1] + R.uniform(-0.29, 0.29)
                lump(
                    a,
                    (xx, yy, z + 0.095),
                    r * 0.73,
                    r * 0.7,
                    r * 0.51,
                    R.choice(["turn", "fern", "jade", "leaf"]),
                    10,
                    6,
                )
    for x, y, h in [(-34.29, -35.67, 1.04), (-35.18, -37.41, 1.45), (-45.44, -37.18, 0.81)]:
        a.rod((x, y, 0.11), (x, y, h), 0.143, "trunk", 9, 0.123)
        for j in range(24):
            t = j * 2.3997
            f = Vector((cos(t), sin(t), 0))
            d = Vector((-sin(t), cos(t), 0))

            def axis(u):
                return Vector((x, y, h + 1.39 * u - 1.244 * u * u + 0.85 * u * cos(0.28 * j))) + u * f * (
                    0.4 + 0.036 * j
                )

            for k in range(12):
                u = k / 12
                p = axis(u)
                v = axis(u + 0.085)
                a.rod(p, v, 0.013, "stem", 4)
                for sg in (-1, 1):
                    blade(
                        a,
                        p,
                        v + 0.27 * f + 0.31 * sg * sin(pi * u) * d + Vector((0, 0, -0.18)),
                        0.063,
                        R.choice(["leaf", "lime", "fern", "moss"]),
                    )
    for j in range(169):
        x = -67.2 + 23.0 * j / 169
        y = -30.6 - 1.161 * (x + 51)
        off = R.choice([-0.944, 0.931]) + R.uniform(-0.19, 0.19)
        x += 0.756 * off
        y += 0.654 * off
        if x < -66.8 or x > -44.8:
            continue
        lump(
            a,
            (x, y, R.uniform(0.198, 0.316)),
            0.294,
            0.272,
            R.uniform(0.14, 0.351),
            R.choice(["fern", "leaf", "turn", "ochreLeaf", "moss"]),
            7,
            4,
        )
        for n in range(6):
            lump(
                a,
                (x + R.uniform(-0.155, 0.155), y + R.uniform(-0.125, 0.125), R.uniform(0.399, 0.544)),
                0.064,
                0.061,
                0.058,
                R.choice(["mark", "yellow", "lime", "ochreLeaf"]),
                5,
                2,
            )
    for j in range(47):
        x = -6.01 + j * 0.218
        for y in [25.62, 26.41]:
            if abs(x + 5.94) < 0.52 or abs(x - 3.75) < 0.56:
                continue
            lump(
                a,
                (x, y, 0.29),
                0.476,
                0.38,
                R.uniform(0.29, 0.52),
                R.choice(["turn", "jade", "fern", "leaf"]),
                6,
                4,
            )
    for x, y, r in [
        (-25, -47, 3.08),
        (-12, -44.71, 2.36),
        (11, -45, 2.66),
        (21, -49, 2.13),
        (5, -51, 1.76),
        (45, -37, 1.71),
        (-25.5, 23.34, 1.91),
        (23, 17.7, 1.39),
        (-49.4, 23.41, 1.8),
    ]:
        for i in range(88):
            t = R.random() * tau
            rd = R.random() ** 0.5
            xx = x + cos(t) * r * rd
            yy = y + 0.6 * sin(t) * r * rd
            lump(a, (xx, yy, 0.092), 0.284, 0.29, 0.215, R.choice(["ochreLeaf", "leaf", "lime", "moss"]), 6, 3)
            for j in range(5):
                px = xx + R.uniform(-0.24, 0.24)
                py = yy + R.uniform(-0.24, 0.24)
                lump(
                    a,
                    (px, py, R.uniform(0.215, 0.339)),
                    0.054,
                    0.067,
                    0.049,
                    R.choice(["mark", "yellow", "petal" if y > 0 else "light"]),
                    4,
                    2,
                )
    for x, y, sc in net["plants"]["trees"]:
        if not -70 < y < -38 or x < -32 or x > 41:
            continue
        for j in range(3):
            t = tau * j / 3 + 0.32
            a.rod(
                (x + cos(t) * 0.98, y + sin(t) * 0.98, -0.03),
                (x + 0.086 * cos(t), y + 0.086 * sin(t), 2.165 * sc),
                0.043,
                "bark",
                6,
            )
        a.rod((x, y, 1.922 * sc), (x, y, 2.12 * sc), 0.241 * sc, "grill", 9)
    a.build()
