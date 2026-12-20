# SPDX-License-Identifier: GPL-3.0-only
"""Huashan precinct. Metres, +Y into building."""

import random
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root))
import parts as L
from parts import Part as P
from parts import word

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
L.palette()
L.FACE = L.font()
rng = random.Random(1985)


def group(name):
    c = bpy.data.collections.new(name)
    S.collection.children.link(c)
    L.COL = c


def mat(k, c, r=0.48, m=0, e=0, noise=None):
    L.M[k] = L.material(k, c, r, m, e, noise)


for k, c in {
    "陶红": 0xAD5945,
    "绛": 0x934838,
    "陶缝": 0x753A32,
    "脊": 0x45766F,
    "瓦": 0x365A58,
    "檐": 0xEEE6D4,
    "阴影": 0x1D282D,
    "沥青": 0x595B5F,
    "路缘": 0xB6B4AE,
    "斑马": 0xECE9D7,
    "黄线": 0xF8C650,
    "石": 0xCEC7B9,
    "阶": 0xDEDAD1,
    "芝": 0x65803B,
    "藓": 0x495D30,
    "岸": 0x837C62,
    "林": 0x264D36,
    "树": 0x507537,
    "青": 0x789747,
    "禾": 0x9CAE53,
    "秋": 0xE5A639,
    "干": 0x65513D,
    "砖": 0xB0A497,
    "朱": 0x9D1D25,
    "砂": 0xDAC39B,
    "纸": 0xFFF1D2,
    "绢": 0xEFE8D7,
    "墨": 0x39302C,
    "靛": 0x223D67,
    "橙": 0xBE7236,
    "红棉": 0xD3321C,
    "花": 0xFB673B,
    "松": 0x335143,
    "木": 0x85533E,
    "桃": 0x62382E,
    "绒": 0x772731,
    "亚麻": 0xDFD2BF,
}.items():
    mat(k, c)
for k, c, c2, sc, b in [
    ("沥青", 0x686869, 0x404348, 64, 0.008),
    ("石", 0xDAD7CF, 0xAEA9A3, 12, 0.004),
    ("芝", 0x829541, 0x435928, 4, 0.04),
    ("路缘", 0xC7C2BB, 0xA49D94, 30, 0.005),
    ("干", 0x745F46, 0x40352A, 6, 0.015),
    ("炭岩", 0x545456, 0x27272A, 6, 0.0008),
    ("木", 0x996449, 0x6B402F, 2, 0.0007),
    ("砂", 0xF3D8AB, 0xD5B389, 5, 0.001),
]:
    mat(k, c, 0.28 if k == "炭岩" else 0.67, noise=(c2, (sc, sc, sc if k != "木" else 0.4), b))
for k, c, mortar in [("陶红", 0xA9664D, 0x714035), ("绛", 0x9E4E3E, 0x66372B)]:
    mat(k, c, 0.67)
    nt = L.M[k].node_tree
    n = nt.nodes.new
    lk = nt.links.new
    tc = n("ShaderNodeTexCoord")
    tc.location = (-960, 0)
    split = n("ShaderNodeSeparateXYZ")
    split.location = (-790, 0)
    lk(tc.outputs["Object"], split.inputs[0])
    a = n("ShaderNodeMath")
    a.operation = "ADD"
    a.location = (-630, 0)
    for i in (0, 1):
        lk(split.outputs[i], a.inputs[i])
    v = n("ShaderNodeCombineXYZ")
    v.location = (-480, 0)
    lk(a.outputs[0], v.inputs[0])
    lk(split.outputs[2], v.inputs[1])
    t = n("ShaderNodeTexBrick")
    t.location = (-320, 0)
    lk(v.outputs[0], t.inputs[0])
    for name, val in [
        ("Color1", L.rgb(c)),
        ("Color2", L.rgb(c - 0x180F0B)),
        ("Mortar", L.rgb(mortar)),
        ("Scale", 1.0),
        ("Mortar Size", 0.0035),
        ("Mortar Smooth", 0.16),
        ("Brick Width", 0.24),
        ("Row Height", 0.065),
    ]:
        t.inputs[name].default_value = val
    p = nt.nodes.get("Principled BSDF")
    p.location = (170, 250)
    b = n("ShaderNodeBump")
    b.location = (-50, -200)
    b.inputs["Strength"].default_value = 0.38
    b.inputs["Distance"].default_value = 0.003
    lk(t.outputs[0], p.inputs["Base Color"])
    lk(t.outputs[0], b.inputs["Height"])
    lk(b.outputs[0], p.inputs["Normal"])

import json
from math import atan2, tau, radians
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

out = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
repo = root.parents[3]
sys.path.insert(0, str(repo / "tools/gamekit"))
import huashan_colleges as college, huashan_dorms as dorm, huashan_sport as sport, huashan_south as south, huashan_north as north

geo = json.loads((repo / "src/campus/terrain74/inputs/geo/base.json").read_text("utf8"))
plan = json.loads((out / "plan.json").read_text("utf8"))
records = {r["id"]: r for r in geo["buildings"]}
mat("湖", 0x34726B, 0.16, 0.25, noise=(0x64928B, (2, 9, 3), 0.042))
mat("窗", 0x63797B, 0.17, 0.43)
mat("青石", 0x8FA19A, 0.57, noise=(0xB0B1A4, (12, 14, 11), 0.003))
mat("赤砖", 0x99583E, 0.68)
mat("黄铜", 0xC49A52, 0.26, 0.61)
mat("土", 0x654838, 0.89)
mat("杉", 0x472B20, 0.35, noise=(0x683E28, (23, 9, 1), 0.002))
mat("灰瓦", 0x384440, 0.42)


def seq(a, b, n):
    return [a + i * (b - a) / n for i in range(n + 1)]


def transform(x, y, a, z=0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, "Z")


def place(T):
    bpy.context.view_layer.update()
    for o in L.COL.objects:
        o.matrix_world = T @ o.matrix_world


def key(c):
    if c not in L.M:
        if c == college.BRICK:
            return "陶红"
        mat(c, int(c[1:], 16), 0.62)
    return c


class Adapter:
    def __init__(self, title, z=0, col=False):
        self.p = P(title, 0)
        self.z = z
        self.col = col
        self.barriers = []
        self.pads = dict.fromkeys(records, 0)
        self.colleges = []

    def ground(self, *args):
        return -self.z

    def step(self, *args):
        pass

    def mesh(self, vertices, faces, color):
        vertices = list(vertices)
        if self.col and color in (
            "#ab634d",
            "#a85e49",
            "#a7604b",
            "#ac664e",
            "#b26a52",
            "#985745",
            "#ac644a",
        ):
            # Omit individual brick faces over the open doorways.
            x, y, z = self.inv @ Vector(vertices[0])
            if (
                abs((self.inv @ (sum((Vector(v) for v in vertices), Vector()) / len(vertices))).x) < 1.08
                and (abs(abs(y) - 6.7) < 0.2)
                and z < self.first + 7.08
                and (z < self.first + 2.51 or z > self.first + 4.28)
            ):
                return
        self.p.add([(x, y, z + self.z) for x, y, z in vertices], faces, key(color))

    def box(self, center, size, color, yaw=0):
        w, d, h = size
        if self.col:
            if (
                d > 10
                and (h > 2.9 or w > 30)
                or color
                in {
                    "#352b26",
                    "#738775",
                    "#413e31",
                    "#43392d",
                    "#807261",
                    "#685743",
                    "#756252",
                    "#292622",
                    "#343c38",
                    "#6e6457",
                }
            ):
                return
        x, y, z = center
        self.p.box(x, y, z + self.z, w, d, h, key(color), (0, 0, yaw))

    def beam(self, a, b, width, height, color):
        u = Vector(a)
        v = Vector(b)
        c = (u + v) / 2
        self.p.box(
            c.x,
            c.y,
            c.z + self.z,
            (v - u).length,
            width,
            height,
            key(color),
            (v - u).to_track_quat("X", "Z").to_euler(),
        )

    def cylinder(self, center, radius, height, color, sides=12):
        x, y, z = center
        z += self.z
        self.p.bar((x, y, z - height / 2), (x, y, z + height / 2), radius, key(color), sides)


class Frontage:
    def site(self, ident, name, anchor, pad):
        self.adapter = Adapter(name)

    def box(self, name, *args, **kw):
        self.adapter.box(*args, **kw)

    def beam(self, name, *args):
        self.adapter.beam(*args)

    def mesh(self, name, *args):
        self.adapter.mesh(*args)

    def cylinder(self, name, a, b, r, paint, sides=8):
        self.adapter.p.bar(a, b, r, key(paint), sides)


def fabric():
    import runpy

    group("教一、教二与木材实践基地沿街细部")
    facades = runpy.run_path(str(root.parent / "model.py"))
    for detail in ("_teach1", "_teach2", "_wood"):
        f = Frontage()
        facades[detail](f)
        if detail in ("_teach1", "_teach2"):
            is_first = detail == "_teach1"
            ends = (
                ((-774.216, 177.842), (-854.958, 180.124))
                if is_first
                else ((-1193.923, 171.707), (-1124.895, 176.436))
            )
            face = facades["_Frame"](f, *ends)
            bays = 19 if is_first else 17
            step = (face.length - 0.65) / bays
            for bay in range(bays):
                u = 0.325 + (bay + 0.5) * step
                for floor in range(5 if is_first else 2):
                    portal = (is_first and bay == 9) or (not is_first and bay in (8, 9))
                    z = (2.313 if is_first else 2.371) + floor * 3.83
                    if floor == 0 and portal:
                        face.box("入口", u, 0.18, 1.723, 3.48, 0.044, 3.44, "#39454a")
                        for sign in [-1, 1]:
                            face.box("门梃", u + sign * 0.046, 0.258, 1.38, 0.076, 0.094, 2.76, "#785344")
                            face.box("门把手", u + sign * 0.18, 0.333, 1.13, 0.034, 0.085, 0.58, "#cbb99b")
                    else:
                        face.box(
                            "窗玻璃",
                            u,
                            0.164,
                            z,
                            3.28,
                            0.036,
                            2.306,
                            ("#495960", "#637780", "#3e5056")[(bay + floor) % 3],
                        )
        f.adapter.p.finish()
    for module, title, z in [
        (sport, "运动场 · 双泳池及球场", -sport.LEVEL),
        (north, "北侧院落", 0),
        (south, "农业工程与机械工程组团", 0),
    ]:
        group(title)
        m = Adapter(title, z)
        if module is north:
            for rec in geo["buildings"]:
                if rec["id"] in north.IDS and rec["id"] != 614119144:
                    north.courtyard(m, rec)
        else:
            module.build(m, geo)
        m.p.finish()
        print(title, len(m.p.vertices), flush=True)
    group("学生宿舍 · 西湖两岸")
    for n, i in dorm.BLOCKS.items():
        m = Adapter("宿舍组团 " + str(n))
        dorm._block(
            m,
            n,
            records[i]["xy"],
            dict(base=0, floorsHint=int(records[i]["tags"].get("building:levels", 6))),
            {},
        )
        m.p.finish()
    # Supplementary context follows the source rings, including courtyard holes.
    group("教学与生活配楼 · 估算立面")
    known = set(dorm.IDS + north.IDS + south.IDS + sport.IDS + list(college.IDS))
    for i in plan["blocks"]:
        if i in known or i == 613986275:
            continue
        r = records[i]
        p = P(r["name"] or str(i), 0)
        count = int(
            r["tags"].get(
                "building:levels",
                {317102401: 3, 362332924: 5, 875393863: 2, 614119192: 5, 693341416: 3}.get(i, 4),
            )
        )
        height = 3.83 if i in (362332924, 371878330, 614119192) else 3.3
        h = height * count
        rings = [[Vector((x, y, h)) for x, y in ring[:-1]] for ring in [r["xy"]] + r["holes"]]
        fs = tessellate_polygon(rings)
        points = sum(rings, [])
        p.add(points, fs, "砖")
        for ring in rings:
            for a, b in zip(ring, ring[1:] + ring[:1]):
                d = (a - b).length
                if d < 0.01:
                    continue
                t = atan2(b.y - a.y, b.x - a.x)
                rot = (0, 0, t)

                def box(u, z, w, D, H, k):
                    v = a.lerp(b, u / d)
                    p.box(v.x, v.y, z, w, D, H, k, rot)

                box(
                    d / 2,
                    h / 2 - 0.12,
                    d + 0.04,
                    0.28,
                    h + 0.25,
                    "陶红" if i in [875393863, 362332924, 614119192] else "砂",
                )
                box(d / 2, h + 0.17, d + 0.14, 0.42, 0.38, "檐")
                if d < 2.2:
                    continue
                n = max(1, round(d / 3.52))
                for j in range(count):
                    if (
                        (i == 614119192 and d > 80)
                        or (i == 362332924 and d > 68 and j < 2)
                        or (i == 371878330 and d > 42 and a.y < 193 and j < 2)
                    ):
                        continue
                    box(d / 2, height * j + 0.35, d + 0.02, 0.39, 0.24, "石")
                    for v in range(n):
                        u = (v + 0.5) * d / n
                        w = d / n * 0.64
                        box(u, j * height + 1.81, w, 0.31, 1.65, "窗" if rng.random() < 0.75 else "阴影")
                        box(u, j * height + 0.95, w + 0.15, 0.47, 0.09, "檐")
                        box(u, j * height + 1.81, 0.09, 0.35, 1.67, "石")
        p.finish()


group("地表 · 西湖、淮河路和华山路")
p = P("路网及西湖", 0)
p.box(-1140, 230, -7.39, 3000, 3000, 2.1, "芝")
for k, z, tris in plan["layers"]:
    for tri in tris:
        p.add([(x, y, z) for x, y in tri], [(0, 1, 2)], k)
for x, y, t in plan["paint"]:
    p.box(x, y, -0.079, 1.8, 0.108, 0.009, "斑马", (0, 0, t))
for x, y, t in plan["islands"]:
    if 359 < y < 414:
        continue
    p.box(x, y, 0.24, 3.79, 0.77, 0.59, "树", (0, 0, t))
for x, y, t in plan["lights"]:
    a = (x + 0.96 * sin(t), y - 0.96 * cos(t), 5.12)
    p.bar((x, y, -0.15), (x, y, 4.8), 0.093, "dark", 8, 0.052)
    p.bar((x, y, 4.59), a, 0.046, "dark", 7)
    p.box(*a, 0.36, 0.78, 0.12, "dark", (0, 0, t))
    p.box(*a[:2], 5.052, 0.29, 0.6, 0.035, "绢", (0, 0, t))
p.finish()
import details

details.surfaces(mat)
details.lake(group, place, transform, geo)
details.stadium(group, place, transform, sport.TRACK)
group("两馆前庭 · 估算绿化及石凳")
p = P("花圃及坐凳", 0)
for i in (-1, 1):
    for j in (-1, 1):
        cx = -1149 + 13 * i
        cy = 56.5 + 16 * j + i
        p.pad(cx, cy, 0.103, 16.33, 18, 0.346, 0.84, "青石")
        p.pad(cx, cy, 0.326, 15.78, 17.42, 0.144, 0.71, "藓")
        for s in [-1, 1]:
            p.box(cx + 6.8 * s, cy, 0.586, 0.86, 15.9, 0.42, "树")
            p.box(cx, cy + 7.87 * s, 0.586, 14.52, 0.91, 0.42, "树")
        for x in [-4.86, 4.86]:
            for y in [-5.8, 5.8]:
                plan["trees"].append((cx + x, cy + y, 1.14))
        for x in [-3, 3]:
            y = cy - 9.81 * j
            for a in [-0.79, 0.79]:
                p.box(cx + x + a, y, 0.126, 0.252, 0.57, 0.454, "青石")
            for b in [-0.2, 0, 0.2]:
                p.box(cx + x, y + b, 0.382, 2.162, 0.179, 0.064, "木")
p.finish()
fabric()


def woodland():
    group("林冠 · 榕樟与花木")

    def canopy(p, c, r, k):
        # small angular sprays with a darker interior
        c = Vector(c)

        def unit():
            a = rng.uniform(0, tau)
            b = rng.uniform(-1, 1)
            v = (1 - b * b) ** 0.5
            return Vector((v * cos(a), v * sin(a), b))

        close = int(p.label[-1]) >= 4
        for i in range(235 if close else 12):
            u = unit()
            a = c + u * r * rng.uniform(0.38, 1.13)
            m = rng.choice([k, k, "青", "树"] if k != "秋" else ["秋", "秋", "禾"])
            for spray in range(2):
                v = unit() * (r * (rng.uniform(0.063, 0.138) if close else rng.uniform(0.11, 0.28)))
                w = unit() * (r * (rng.uniform(0.032, 0.094) if close else rng.uniform(0.08, 0.2)))
                b = a + 0.16 * r * unit()
                p.add([b - v, b + w, b + v, b - w + Vector((0, 0, 0.075))], [(0, 1, 2), (2, 3, 0)], m)
        ring = [
            c + Vector((cos(t) * r * 0.63, sin(t) * r * 0.63, rng.uniform(-0.23, 0.22) * r))
            for t in seq(0, tau, 7)[:-1]
        ]
        p.add(
            ring + [c + Vector((0, 0, r * 0.59)), c - Vector((0, 0, r * 0.6))],
            [(i, (i + 1) % 7, 7) for i in range(7)] + [((i + 1) % 7, i, 8) for i in range(7)],
            k,
        )

    def sapling(j):
        p = P("榕樟树形 " + str(j), 0)
        p.bar((0, 0, 0), (0.22, 0.07, 4.8), 0.21, "干", 9, 0.076)
        for i in range(9):
            t = i * 2.4 + j
            a = Vector((0.14, 0.04, 2.25 + i * 0.24))
            r = (2.1 - i * 0.147) * rng.uniform(0.7, 1.3)
            c = Vector((r * cos(t), r * sin(t), 4.2 + i * 0.43))
            b = a.lerp(c, 0.63) - Vector((0, 0, 0.43))
            p.bar(a, b, 0.106, "干", 7, 0.058)
            p.bar(b, c, 0.064, "干", 6, 0.019)
            for t2 in [t - 0.7, t + 0.7]:
                h = c + Vector((cos(t2) * 0.83, sin(t2) * 0.83, 0.16))
                p.bar(b, h, 0.043, "干", 6, 0.012)
                canopy(
                    p,
                    h,
                    rng.uniform(1.12, 1.73),
                    "秋"
                    if j == 3
                    else rng.choice(["林", "树", "树", "青"] if i < 6 else ["青", "禾", "树"]),
                )
        return p.finish()

    variants = [sapling(i) for i in range(7)]

    def plant(x, y, s, j):
        o = variants[j].copy()
        L.COL.objects.link(o)
        o.location = (x, y, -0.125)
        o.scale = (s, s, s)
        o.rotation_euler.z = rng.uniform(0, tau)

    for x, y, s in plan["trees"]:
        variant = rng.choice([0, 1, 1, 2, 2, 2, 0, 3])
        if (
            (-1465 < x < -1426 and 246 < y < 344)
            or (-1185 < x < -1155 and 289 < y < 332)
            or (-1038 < x < -983 and 375 < y < 408)
            or (-1020 < x < -913 and 167 < y < 230)
        ):
            rng.uniform(0, tau)
            continue
        plant(x, y, s, variant)
    for x, y, s in [
        (-1171.44, 324.975, 0.696),
        (-1157, 339, 1.26),
        (-1183, 337, 1.16),
        (-1193, 337, 1.35),
        (-1144, 341, 1.31),
        (-1027, 391.92, 1.197),
        (-1014.56, 390.02, 1.24),
        (-1019.61, 398.51, 1.19),
        (-1009, 383.037, 1.44),
        (-1003, 375.34, 1.46),
        (-1025, 404.4, 1.613),
        (-1013, 180.2, 1.02),
        (-945, 187, 1.28),
        (-969, 230, 1.28),
        (-971, 181, 0.91),
        (-1017.8, 218.2, 1.02),
    ]:
        plant(x, y, s, rng.choice([4, 5, 6]))
    for x in [-1199, -1191, -1182, -1175, -1165, -1155, -1144, -1133]:
        plant(x, 342, 1.16, rng.choice([4, 5]))
    for x in range(-1182, -1140, 8):
        plant(x, 407, 1.53, 6)
    for y in range(250, 341, 10):
        plant(-1334, y, 0.80, rng.choice([4, 5]))
    for j, (x, y, s) in enumerate(
        [
            (-1286, 4, 1.27),
            (-1261, 6, 1.26),
            (-1286, 19, 1.76),
            (-1261, 24, 1.6),
            (-1260, 12, 1.38),
            (-1290, -3, 1.45),
            (-1260, -9, 1.67),
            (-1278, 35, 1.45),
        ]
    ):
        plant(x, y, s, 4 + j % 3)
    for o in variants:
        bpy.data.objects.remove(o, do_unlink=True)


def wall(p, x1, x2, y, z, h, k="shell", doors=(), side=False, th=0.16):
    def box(x, d, b, w, t, H, m):
        if w < 0.001 or H < 0.001:
            return
        if side:
            p.box(y + d, x, b + H / 2, t, w, H, m)
        else:
            p.box(x, y + d, b + H / 2, w, t, H, m)

    def panel(a, b):
        box((a + b) / 2, 0, z, b - a, th, h, k)
        box((a + b) / 2, 0, z, b - a, th + 0.021, 0.135, "band")

    edge = x1
    for x, w in sorted(doors):
        a = x - w / 2
        b = x + w / 2
        assert edge <= a and b <= x2, (x1, x2, doors)
        panel(edge, a)
        edge = b
        H = min(h - 0.12, 2.4)
        box(x, 0, z + H, w, th, h - H, k)
        for u in (a, b):
            box(u, 0, z, 0.095, th + 0.072, H, "杉")
        box(x, 0, z + H - 0.055, w + 0.12, th + 0.072, 0.11, "杉")
        if w < 1.8:
            box(a + 0.081, 0.44, z, 0.054, 0.86, H - 0.08, "木")
            box(a + 0.13, 0.79, z + 0.93, 0.12, 0.058, 0.08, "黄铜")
    panel(edge, x2)


def window(p, x, y, z, w, h, n=3, rows=4, side=False):
    def B(u, v, d, W, D, H, k):
        if side:
            p.box(y + v, x + u, z + d, D, W, H, k)
        else:
            p.box(x + u, y + v, z + d, W, D, H, k)

    B(0, 0, h / 2, w, 0.05, h, "窗")
    for a in (-1, 1):
        B(0, a * 0.042, h / 2, w + 0.16, 0.045, h + 0.16, "杉")
        B(0, a * 0.069, h / 2, w, 0.024, h, "窗")
        for b in seq(-w / 2, w / 2, n):
            B(b, a * 0.102, h / 2, 0.048, 0.066, h + 0.052, "杉")
        for b in seq(0, h, rows):
            B(0, a * 0.102, b, w, 0.066, 0.045, "杉")
        B(0, a * 0.081, -0.123, w + 0.28, 0.28, 0.088, "石")


def desk(p, x, y, z, pc=True):
    p.box(x, y, z + 0.745, 1.38, 0.74, 0.062, "oak")
    for u in (-0.61, 0.61):
        p.box(x + u, y, z + 0.35, 0.046, 0.63, 0.7, "杉")
    p.box(x, y + 0.25, z + 0.54, 1.25, 0.045, 0.32, "木")
    p.box(x + 0.37, y, z + 0.586, 0.41, 0.58, 0.25, "sand")
    p.box(x + 0.37, y - 0.3, z + 0.58, 0.12, 0.032, 0.027, "黄铜")
    p.box(x - 0.1, y - 0.65, z + 0.447, 0.48, 0.47, 0.075, "green")
    p.box(x - 0.1, y - 0.86, z + 0.72, 0.49, 0.058, 0.43, "木")
    for u in (-0.3, 0.1):
        for v in (-0.45, -0.83):
            p.box(x + u, y + v, z + 0.21, 0.037, 0.037, 0.42, "杉")
    if pc:
        p.box(x - 0.17, y + 0.14, z + 1.096, 0.56, 0.06, 0.36, "dark")
        p.box(x - 0.17, y + 0.107, z + 1.096, 0.515, 0.012, 0.317, "ink")
        p.box(x - 0.17, y + 0.14, z + 0.882, 0.08, 0.06, 0.23, "dark")
        p.box(x - 0.17, y + 0.14, z + 0.796, 0.3, 0.18, 0.032, "alu")
        p.box(x - 0.17, y - 0.173, z + 0.793, 0.439, 0.14, 0.026, "dark")
    for i, k in enumerate(["朱", "纸", "靛", "绢"]):
        p.box(x + 0.438, y - 0.065, z + 0.789 + i * 0.023, 0.184, 0.26, 0.023, k, (0, 0, 0.03 * i))


def shelf(p, x, y, z, w=1.42, books=True):
    p.box(x, y + 0.159, z + 1.08, w, 0.038, 2.16, "杉")
    for u in [-1, 1]:
        p.box(x + u * w / 2, y, z + 1.08, 0.046, 0.39, 2.16, "木")
    for i in range(7):
        p.box(x, y, z + 0.086 + i * 0.34, w, 0.38, 0.033, "木")
        if i == 6 or not books:
            continue
        for j in range(int((w - 0.1) / 0.076)):
            h = rng.uniform(0.21, 0.3)
            p.box(
                x - w / 2 + 0.08 + j * 0.076,
                y,
                z + 0.107 + i * 0.34 + h / 2,
                0.069,
                0.252,
                h,
                rng.choice(["林", "砂", "朱", "桃", "绢", "靛", "亚麻"]),
            )


def stairs(p, x, y, z, H, width, run, axis=0):
    # The first flight ascends towards the back of the stair well.
    def pt(a, b, h):
        return (x + a, y + b, z + h) if not axis else (x - b, y + a, z + h)

    def bx(a, b, h, w, d, t, k):
        p.box(*pt(a, b, h), *((w, d) if not axis else (d, w)), t, k)

    n = round(H / 0.335)
    for side in (-1, 1):
        c = side * width * 0.25
        for i in range(n):
            u = i if side < 0 else n - 1 - i
            h = (i + 1 + (side > 0) * n) * H / (2 * n)
            b = run * (u + 0.5) / n
            bx(c, b, h - 0.126, width * 0.484, run / n + 0.013, 0.25, "青石")
            bx(c, b, h - 0.017, width * 0.49, run / n + 0.046, 0.034, "阶")
            if i % 2 == 0:
                p.bar(pt(side * 0.055, b, h), pt(side * 0.055, b, h + 0.91), 0.021, "dark", 7)
        p.bar(
            pt(side * 0.055, 0, (0 if side < 0 else H) + 0.97),
            pt(side * 0.055, run, H / 2 + 0.97),
            0.046,
            "杉",
        )
    bx(0, run + 0.526, H / 2 - 0.1, width, 1.06, 0.2, "石")


LY = transform(-1274, 10, -0.142, 0.70)


def liyin():
    group("LY1 首层 · 前廊与后院")
    p = P("清水砖墙 / 五级踏步与三开间", 0.006)
    p.box(0, 5.73, -0.416, 9.49, 11.5, 0.815, "陶红")
    p.box(0, 5.74, -0.05, 9.48, 11.48, 0.1, "石")
    for i in range(5):
        p.box(0, -0.21 - i * 0.319, -0.09 - 0.157 * i, 2.94, 0.346, 0.18, "青石")
        p.box(0, -0.366 - i * 0.319, -0.029 - 0.157 * i, 2.97, 0.056, 0.042, "阶")
    for i, x in enumerate([-4.5, -1.5, 1.5, 4.5]):
        p.box(x, 0.18, 1.79, 0.46, 0.44, 3.6, "陶红")
        for z, w, h in [(0.22, 0.54, 0.44), (0.496, 0.5, 0.102), (3.466, 0.565, 0.156)]:
            p.box(x, 0.18, z, w, w, h, "绛")
    for s in (-1, 1):
        p.box(s * 3, 0.164, 0.1, 2.68, 0.32, 0.21, "陶红")
        for x in seq(1.88, 4.12, 10):
            for a, b, c, d in [
                (0.2, 0.28, 0.083, 0.062),
                (0.28, 0.42, 0.061, 0.033),
                (0.42, 0.53, 0.033, 0.064),
                (0.53, 0.61, 0.064, 0.068),
            ]:
                p.bar((s * x, 0.17, a), (s * x, 0.17, b), c, "青石", 10, d)
        p.box(3 * s, 0.17, 0.665, 2.71, 0.248, 0.106, "青石")
    p.box(0, 0.18, 3.806, 9.47, 0.454, 0.9, "陶红")
    p.box(0, -0.088, 3.391, 9.61, 0.127, 0.113, "绛")
    p.box(0, -0.142, 3.456, 3.49, 0.154, 0.138, "石")
    for x in seq(-4.2, 4.2, 12):
        p.box(x, 1.18, 3.73, 0.112, 1.96, 0.14, "杉")
    p.box(0, 1.19, 3.858, 9.4, 1.98, 0.13, "绢")
    for x in [-4.59, 4.59]:
        wall(p, 2, 11.36, x, 0, 4.4, "陶红", side=True, th=0.28)
        for y in [3.71, 6.8, 9.86]:
            window(p, y, x - 0.146, 1.01, 1.37, 1.89, side=True)
            window(p, y, x + 0.146, 1.01, 1.37, 1.89, side=True)
    wall(p, -4.735, 4.735, 2.13, 0, 4.4, "陶红", [(0, 1.94)], th=0.27)
    wall(p, -4.735, 4.735, 11.28, 0, 4.4, "陶红", [(0.24, 1.23)], th=0.27)
    for s in (-1, 1):
        for y in [1.969, 2.286, 11.125, 11.44]:
            window(p, s * 2.95, y, 0.898, 1.68, 2.034, 4)
        p.box(s * 0.872, 2.65, 1.152, 0.082, 1, 2.28, "杉")
        for z in [0.52, 1.62]:
            p.box(s * 0.819, 2.65, z, 0.038, 0.724, 0.77, "木")
        p.box(s * 0.785, 2.92, 1, 0.077, 0.127, 0.052, "黄铜")
    window(p, 0, 1.966, 2.526, 1.82, 0.573, 5, 1)
    L.lamp("廊下反光", (0, 1.04, 3.46), 103, 5, 1)
    wall(p, 2.26, 8.49, -0.81, 0.0, 4.4, doors=[(3.71, 1.03), (7.36, 1)], side=True)
    wall(p, -4.51, -0.81, 5.77, 0, 4.4)
    wall(p, -4.51, -0.81, 8.46, 0, 4.4)
    wall(p, 2.26, 11.12, 0.89, 0, 4.4, doors=[(3.98, 1.28), (9.84, 1.17)], side=True)
    stairs(p, -0.39, 9.845, 0, 4.56, 2.42, 2.93, 1)
    for x, y in [(-2.79, 4.11), (-2.9, 7.36), (2.74, 5.4), (2.74, 8.73)]:
        desk(p, x, y, 0, False)
    for x in [1.77, 3.42]:
        shelf(p, x, 10.871, 0)
    for i in range(8):
        p.box(2.67, 2.7 + i * 1.12, 3.982, 3.68, 0.125, 0.22, "木")
    for x in [-2.85, 2.74]:
        for y in [4.1, 7.17, 9.84]:
            p.bar((x, y, 4.41), (x, y, 3.44), 0.015, "杉")
            p.bar((x, y, 3.36), (x, y, 3.52), 0.222, "纸", 16, 0.087)
            L.lamp("老楼吊灯", (x, y, 3.33), 105, 1.76)
    L.lamp("穿堂", (0, 6.1, 3.92), 190, 1.65, 6)
    p.finish()
    p = P("后院 · 围墙、杂物间和水房")
    p.box(0, 14.89, -0.56, 9.34, 6.99, 0.56, "青石")
    for s in [-1, 1]:
        p.box(4.57 * s, 14.84, 1.021, 0.24, 6.86, 2.61, "陶红")
    for j in range(3):
        x = (j - 1) * 3.05
        wall(p, x - 1.52, x + 1.52, 15.79, -0.28, 2.8, "陶红", [(x, 0.92)])
        if j:
            p.box(x - 1.52, 17.04, 1.12, 0.136, 2.48, 2.8, "石")
    p.box(0, 18.24, 1.12, 9.39, 0.241, 2.8, "陶红")
    p.box(0, 17.06, 2.615, 9.74, 3.08, 0.184, "绛")
    p.box(0.24, 11.63, -0.18, 1.46, 0.43, 0.24, "阶")
    p.finish()
    place(LY)
    group("LY2 二层 · 露台、楼梯间与侧室")
    p = P("二层 / 折线外墙", 0.005)
    p.box(0, 4.18, 4.48, 9.48, 8.36, 0.16, "石")
    p.box(2.19, 9.91, 4.48, 5.1, 3.12, 0.16, "石")
    p.box(-4.602, 9.91, 4.48, 0.26, 3.12, 0.16, "石")
    p.box(0, 1.02, 4.088, 9.48, 2.03, 0.73, "陶红")
    p.box(2.033, 4.225, 4.065, 5.33, 4.4, 0.73, "陶红")
    for x, a, b in [(-4.61, 2, 11.42), (-0.674, 2, 8.35), (4.61, 6.49, 11.42)]:
        wall(p, a, b, x, 4.56, 2.25, "陶红", [(5.34, 0.97)] if x == -0.674 else (), True, 0.235)
    wall(p, -4.74, -0.56, 2.14, 4.56, 2.25, "陶红", th=0.26)
    wall(p, -0.68, 4.73, 6.54, 4.56, 2.25, "陶红", [(0.51, 1)], th=0.24)
    wall(p, -4.73, 4.73, 11.31, 4.56, 2.25, "陶红", th=0.23)
    wall(p, -4.49, -0.76, 5.42, 4.56, 2.25, doors=[(-1.4, 0.92)])
    wall(p, 6.59, 11.21, 0.82, 4.56, 2.25, side=True, doors=[(8.02, 0.92)])
    window(p, -2.663, 1.97, 4.662, 1.46, 1.69, 2)
    window(p, 2.59, 6.39, 4.82, 0.87, 1.5, 2)
    for y in [3.48, 6.97, 9.77]:
        window(p, y, -4.76, 5.05, 1.11, 1.35, 2, 3, True)
    for x in [-2.45, 2.58]:
        window(p, x, 11.461, 5.02, 1.2, 1.32, 2, 3)
    desk(p, 2.98, 9.15, 4.56, False)
    stairs(p, 0.04, 9.83, 4.56, 2.39, 2.36, 2.27, 1)
    for x, y, w, d in [(0, 0.16, 9.47, 0.29), (4.59, 3.26, 0.28, 6.4), (-4.59, 1.1, 0.27, 2)]:
        p.box(x, y, 4.811, w, d, 0.852, "陶红")
        p.box(x, y, 5.269, w + 0.085, d + 0.085, 0.073, "石")
    p.finish()
    place(LY)
    group("LY3 三层 · 方塔与屋面")
    p = P("三层 / 砖砌女儿墙", 0.005)
    for x, y, w, d in [
        (-2.65, 5.22, 4.21, 6.46),
        (2, 7.47, 5.46, 2.03),
        (2.37, 9.97, 4.73, 2.97),
        (-4.12, 9.92, 1.22, 3.06),
    ]:
        p.box(x, y, 6.875, w, d, 0.15, "石")
    for x, y, w, d in [
        (-2.65, 2.13, 4.08, 0.26),
        (-2.65, 6.02, 4.08, 0.26),
        (-4.59, 4.07, 0.27, 4.02),
        (-0.705, 4.07, 0.27, 4.02),
    ]:
        if x == -0.705:
            wall(p, 2.03, 6.085, x, 6.95, 2.28, "陶红", [(4.11, 0.86)], True, 0.27)
        else:
            p.box(x, y, 8.09, w, d, 2.28, "陶红")
        p.box(x, y, 9.29, w + 0.114, d + 0.114, 0.21, "绛")
        p.box(x, y, 9.423, w + 0.155, d + 0.155, 0.063, "阶")
    for x in [-3.72, -2.65, -1.58]:
        window(p, x, 1.957, 7.964, 0.659, 1.079, 2, 3)
    for y in [2.92, 4.07, 5.22]:
        window(p, y, -4.764, 7.964, 0.649, 1.08, 2, 3, True)
    for x, y, w, d in [
        (2, 6.57, 5.4, 0.24),
        (4.6, 9, 0.23, 4.95),
        (0, 11.34, 9.48, 0.24),
        (-4.59, 8.74, 0.23, 5.38),
    ]:
        p.box(x, y, 7.47, w, d, 1.04, "陶红")
        p.box(x, y, 8.024, w + 0.085, d + 0.085, 0.075, "石")
    p.box(-2.64, 4.08, 9.283, 4.27, 4.28, 0.12, "石")
    p.finish()
    place(LY)
    group("ALT 修缮方案 · 攒尖顶")
    p = P("建议书第359页 / 攒尖瓦顶", 0)
    for j in range(4):

        def hip(t, u):
            r = (1 - t) * 3
            a = j * pi / 2
            return (
                -2.65 + r * (u * cos(a) + sin(a)),
                4.08 + r * (u * sin(a) - cos(a)),
                9.486 + 2.436 * t**1.47 + 0.46 * u**6 * (1 - t) ** 4,
            )

        for a, b in zip(seq(0, 1, 9), seq(0, 1, 9)[1:]):
            for i in range(34):
                u = i / 17 - 1
                v = (i + 1) / 17 - 1
                p.add(
                    [hip(a, u), hip(a, v), hip(b, v), hip(b, u)],
                    [(0, 1, 2, 3)] if b < 1 else [(0, 1, 2)],
                    "灰瓦",
                )
                p.bar(hip(a, u), hip(b, u), 0.087 if i == 0 else 0.035, "瓦", 8)
                if not a:
                    p.bar(hip(a, u), hip(a, v), 0.119, "木")
    p.bar((-2.65, 4.08, 11.839), (-2.65, 4.08, 12.211), 0.185, "青石", 16, 0.094)
    p.finish()
    place(LY)
    L.COL.hide_viewport = True
    L.COL.hide_render = True


liyin()


def college_floor(chem, i, a, d, outer, yfront, yback, z, H, T):
    name = "原农林化学馆" if chem else "原农学馆"
    group(("C2" if chem else "C3") + str(i) + " " + name + " / " + str(i) + " 层")
    p = P(name + " · 墙体与分间 " + str(i), 0)
    rear = d if chem else yback
    start = rear - 5.18
    if i == 4:
        a -= 1.65
        d -= 1.71
        rear = 9.25 if chem else 6.7
        start = rear - 5.18
    if i == 1:
        p.box(0, 0, z - 0.104, 2 * a, 2 * d, 0.208, "石")
    else:
        for s in [-1, 1]:
            p.box(s * (a + 1.52) / 2, 0, z - 0.102, a - 1.52, 2 * d, 0.204, "石")
        p.box(0, (start - d) / 2, z - 0.102, 3.04, d + start, 0.204, "石")
        if d > rear:
            p.box(0, (d + rear) / 2, z - 0.102, 3.04, d - rear, 0.204, "石")
    if i < 4:
        for s in (-1, 1):
            wall(p, -d, d, s * (a - 0.155), z, H, "陶红", side=True, th=0.29)
            for y in (-4.13, 0, 4.13):
                window(
                    p,
                    y,
                    s * (a - 0.305),
                    z + 0.93,
                    1.49 if not y else 2.56,
                    1.66 if i == 1 else 2.47,
                    3,
                    4,
                    True,
                )
        for s in (-1, 1):
            inset = i > 1 and (s < 0 or not chem)
            y = (yfront if s < 0 else yback) if inset else d
            wall(p, -outer, outer, s * (y - 0.15), z, H, "陶红", [(0, 2.04)] if inset else (), th=0.28)
            for t in [-1, 1]:
                u = t * (outer + a) / 2
                p.box(u, s * (d - 0.15), z + H / 2, a - outer, 0.287, H, "陶红")
                if inset:
                    p.box(t * (outer + 0.124), s * (y + d) / 2, z + H / 2, 0.248, d - y, H, "陶红")
                for x in [u, t * (8.7 if chem else 8.95), t * (4.3 if chem else 4.6)]:
                    window(
                        p, x, s * ((d if x == u else y) - 0.304), z + 0.9, 2.31, 1.63 if i == 1 else 2.51
                    )
        stairs(p, 0, start, z, H, 2.99, 3.926)
        for t in [-1, 1]:
            wall(p, start - 0.18, rear - 0.21, t * 1.604, z, H, side=True)
    else:
        for s in [-1, 1]:
            p.box(s * (a - 0.105), 0, z + 0.522, 0.21, 2 * d, 1.044, "木")
            for x in [4, 8, 12]:
                p.box(s * x, 0, z + 1.92, 0.18, 8.94, 0.18, "木")
                for y in [-4.28, 4.28]:
                    p.box(s * x, y, z + 0.96, 0.175, 0.175, 1.92, "木")
            wall(p, -4.48, 1.32, s * 1.78, z, 2.15, doors=[(-1.5, 1.21)], side=True)
            for x in [4.5, 7.44, 10.38]:
                for y in [-2.34, 2.33]:
                    desk(p, s * x, y, z)
        wall(p, -1.78, 1.78, -3.47, z, 2.15, doors=[(0, 1)])
        p.finish()
        place(T)
        return
    # Transverse corridor. Wing offices open into the shared hall.
    for sign in [-1, 1]:
        for t in [-1, 1]:
            end = d if i == 1 or (sign == 1 and chem) else yfront
            if chem:
                cuts = [1.97, 6.72, 10.7, a - 0.28]
                if i == 1 and t > 0:
                    cuts = [1.97, 6.72, a - 0.28]
                if i == 1 and t < 0:
                    cuts = [1.97, 6.72, 10.7, a - 0.28]
                if i == 2 and sign == 1 and t > 0:
                    cuts = [1.97, 6.72, a - 0.28]
                if i == 3 and sign == 1 and t > 0:
                    cuts = [1.97, 6.72, a - 0.28]
            else:
                cuts = (
                    [2.07, 11.6, a - 0.28]
                    if i != 1
                    else ([2.07, a - 0.28] if sign > 0 else [2.07, 5.86, a - 0.28])
                )
            for j, (lo, hi) in enumerate(zip(cuts, cuts[1:])):
                left, right = sorted((lo * t, hi * t))
                wall(p, left, right, sign * 0.99, z, H, doors=[(t * (lo + 0.87), 1.04)])
                if lo > 2.1:
                    wall(p, *sorted((sign * 1.03, sign * (end - 0.18))), t * lo, z, H, side=True)
                elif sign < 0:
                    wall(p, -end + 0.214, -0.99, lo * t, z, H, side=True, doors=[(-3.23, 1.06)])
                x = (lo + hi) / 2 * t
                if i == 1 and not chem and (sign > 0 or lo > 5):
                    for xx in seq(lo + 1.71, hi - 1.36, 6 if sign > 0 else 4):
                        for dy in (2.96, 5.14, 7.32):
                            p.box(t * xx, sign * dy, z + 0.946, 0.54, 2, 1.89, "sand")
                            for row in range(5):
                                p.box(t * xx, sign * dy, z + 0.17 + 0.35 * row, 0.598, 1.996, 0.04, "木")
                                for v in range(6):
                                    p.box(
                                        t * xx,
                                        sign * dy - 0.79 + 0.31 * v,
                                        z + 0.309 + 0.35 * row,
                                        0.583,
                                        0.285,
                                        0.249,
                                        rng.choice(["砂", "纸", "绢", "林"]),
                                    )
                elif chem and i == 1 and sign > 0 and t < 0 and lo < 6:
                    for xx in [-5.8, -4.59, -3.38]:
                        p.box(xx, 7.58, z + 0.971, 0.076, 2.72, 1.94, "pale")
                        p.box(xx + 0.566, 8.17, z + 0.291, 0.537, 0.68, 0.49, "white")
                elif chem and hi - lo > 8:
                    p.pad(x, sign * 5.04, z + 0.781, 5.4, 1.84, 0.113, 0.72, "木")
                    for u in [-2, -0.74, 0.74, 2]:
                        p.box(x + u, sign * 5.04, z + 0.381, 0.156, 1.21, 0.762, "杉")
                        for side in [-1, 1]:
                            p.box(x + u, sign * 5.04 + side * 1.23, z + 0.25, 0.588, 0.545, 0.5, "green")
                            p.box(x + u, sign * 5.04 + side * 1.49, z + 0.629, 0.61, 0.1, 0.67, "林")
                    p.box(x, sign * 8.81, z + 1.793, 3.44, 0.046, 1.824, "black")
                else:
                    for xx in [x] if hi - lo < 5 else seq(lo + 1.33, hi - 1.22, 3 if hi - lo > 8 else 1):
                        for yy in [3.29, 5.42]:
                            desk(p, xx if hi - lo < 5 else xx * t, sign * yy, z, i != 1)
                    if end > 8 or lo > 11:
                        shelf(p, x, sign * (d - 0.687), z, 1.68, False)
                p.box(x, sign * 3.98, z + H - 0.309, 1.22, 0.24, 0.066, "light")
                if hi - lo > 5:
                    L.lamp("办公室", (x, sign * 4.17, z + H - 0.38), 240, 3, 3)
    for x in range(-15, 16, 3):
        p.box(x, 0, z + H - 0.273, 0.35, 1.23, 0.05, "light")
        if x % 6 == 0:
            L.lamp("内廊", (x, 0, z + H - 0.35), 141, 3, 1.38)
    for side in [-1, 1]:
        p.box(0, side * 0.724, z + 0.008, a * 2 - 0.68, 0.056, 0.011, "band")
    for x in range(-15, 16):
        p.box(x, 0, z + 0.004, 0.012, 1.43, 0.008, "edge")
    p.finish()
    place(T)


Ts = []
for j, (ident, angle) in enumerate(zip(college.IDS, (94.266, -85.723))):
    x, y = records[ident]["center"]
    t = radians(angle)
    T = transform(x, y, t)
    Ts.append(T)
    group(("C2" if not j else "C3") + "X 外立面 · 屋架与檐廊")
    m = Adapter("外檐、石阶和瓦面", 0.69, True)
    m.steps = []
    m.inv = T.inverted()
    m.first = 1.95 + 0.33 * j
    college._college(college.Frame(m, x, y, t), j == 0)
    m.p.finish()
    a, d, outer, front = (18.2, 9.25, 10.7, 6.75) if j == 0 else (16.6, 8.9, 11.6, 6.7)
    base = 2.64 + 0.33 * j
    for i, (z, h) in enumerate([(base - 3.3, 3.3), (base, 4.3), (base + 4.3, 4.2), (base + 8.5, 3.3)], 1):
        college_floor(j == 0, i, a, d, outer, front, front, z, h, T)

group("标本园 · 示意种植")
p = P("栽培圃 · 砖砌池边与植物牌", 0)
for x, y in [
    (-1283, -11),
    (-1276, -11),
    (-1269, -11),
    (-1262, -11),
    (-1283, -20),
    (-1276, -20),
    (-1269, -20),
    (-1262, -20),
    (-1256, 15),
    (-1256, 24),
]:
    p.box(x, y, 0.034, 5.54, 6.32, 0.33, "绛")
    p.box(x, y, 0.212, 5.27, 6.05, 0.133, "土")
    for u in [-2, -1, 0, 1, 2]:
        for v in [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]:
            h = rng.uniform(0.43, 1.12)
            p.bar((x + u, y + v, 0.26), (x + u, y + v, h), 0.021, "干", 6)
            for a in range(7):
                t = 2.39 * a
                c = Vector((x + u, y + v, h - a * 0.026))
                b = c + Vector((0.37 * cos(t), 0.37 * sin(t), 0.134))
                mid = (b + c) / 2
                d = Vector((-0.129 * sin(t), 0.129 * cos(t), 0.036))
                p.add(
                    [c, mid + d, b, mid - d], [(0, 1, 2), (0, 2, 3)], rng.choice(["树", "禾", "林", "fern"])
                )
    p.bar((x, y - 3.42, -0.13), (x, y - 3.42, 1), 0.026, "dark")
    p.box(x, y - 3.43, 0.966, 0.673, 0.036, 0.327, "green")
    for i in range(4):
        p.box(x - 0.086, y - 3.452, 0.897 + 0.047 * i, 0.301, 0.012, 0.013, "纸")
for x in [-1272.42, -1267.58]:
    p.box(x, 57, 1.45, 0.57, 0.62, 3.09, "陶红")
    p.box(x, 57, 3.082, 0.732, 0.72, 0.17, "阶")
p.box(-1270, 57, 2.897, 4.811, 0.37, 0.616, "绛")

p.finish()
group("运动场 · 道次和看台细节")
p = P("看台 · 扶杆与踏步", 0)
for k in range(8):
    for y in [-10.5, -5.1, 0, 5.1, 10.5]:
        x = -1426.91 + 2.84 - k * 0.676
        p.box(x - 0.17, y + 165.5, k * 0.412 + 0.094, 0.346, 0.868, 0.236, "阶")
        p.box(x - 0.03, y + 165.5, k * 0.412 + 0.221, 0.049, 0.842, 0.02, "砂")
for y in [154.42, 176.58]:
    for k in range(8):
        x = -1426.91 + 2.51 - k * 0.676
        p.bar((x, y, (k + 1) * 0.412), (x, y, (k + 1) * 0.412 + 0.83), 0.029, "metal")
    p.bar((-1424.4, y, 1.242), (-1429.132, y, 4.126), 0.04, "metal")
p.finish()
for s in [-1, 1]:
    for i in range(6):
        x, y, z = sport.Frame(None, *sport.TRACK).p((37.9 + i) * s, s * 23.28)
        o = word(str(i + 1), x, y, 0.063, 0.59, 1.22, "斑马")
        o.rotation_euler = (0, 0, sport.TRACK[2] + (pi if s < 0 else 0))
import runpy

# Reuse the native 12/13 architecture module in a dedicated collection.
details.activity(group, place, transform, geo, desk, wall)
details.residences(group, place, transform, geo)
pair = runpy.run_path(str(root.parent / "dorm_12_13/architecture.py"))
pairT = transform(-1106.41, 377.46, 0.004, 0.125) @ Matrix.Diagonal((0.924, 0.878, 1, 1))
bpy.context.view_layer.update()
discard = []
for i, o in enumerate(pair["coll"].all_objects):
    if o.type == "MESH" and (
        # The standalone courtyard uses four distant scenery blocks. In the
        # district they cross West Lake, campus roads and mapped buildings.
        "远景配景" in o.name
        or o.data.name.startswith(("共享_地脚螺栓", "共享_地被"))
        or (o.data.name.startswith("共享_细枝") and i % 9)
    ):
        discard.append(o)
    elif not o.parent:
        if "场地_广场_" in o.name and o.type == "MESH":
            # Limit the standalone car park apron to the road edge.
            for v in o.data.vertices:
                if v.co.x > 89:
                    v.co.x = 89 + (v.co.x - 89) * 0.468
            import bmesh

            bm = bmesh.new()
            bm.from_mesh(o.data)
            bm.transform(pairT)
            # The west edge of the divided road bends back across the apron.
            for pt, normal in [
                ((-1009.29, 383.018, 0), (1, 0.226, 0)),
                ((-1011.38, 383.018, 0), (1, 0.59, 0)),
                ((-1021.72, 402.189, 0), (1, 1.534, 0)),
            ]:
                cut = bmesh.ops.bisect_plane(
                    bm,
                    geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                    plane_co=pt,
                    plane_no=normal,
                    clear_outer=True,
                    dist=0.0001,
                )
                edges = [
                    e
                    for e in cut["geom_cut"]
                    if isinstance(e, bmesh.types.BMEdge) and e.is_valid and e.is_boundary
                ]
                if edges:
                    bmesh.ops.holes_fill(bm, edges=edges, sides=0)
            bm.transform(pairT.inverted())
            bm.to_mesh(o.data)
            bm.free()
        o.matrix_world = pairT @ o.matrix_world
        for md in o.modifiers:
            if md.type == "BEVEL":
                md.show_render = False
                md.show_viewport = False
bpy.data.batch_remove(discard)
woodland()
import scene

views = {}


def cam(k, eye, to, lens=34, T=None):
    def convert(pt):
        return list(T @ Vector(pt)) if T is not None else list(pt)

    views[k] = (convert(eye), convert(to), lens, 0)


cam("li", (-0.8, -19.48, 4.12), (0, 3.1, 4.91), 35, LY)
cam("porch", (-3.64, -7.44, 1.46), (0, 0.4, 2.07), 30, LY)
cam("proposal", (6, -18, 10), (-0.62, 3.9, 5.45), 32, LY)
cam("study", (1.52, 4.38, 1.483), (2.91, 8.94, 1.54), 22, LY)
cam("garden", (-1316, -41, 53), (-1270, 10, 2), 29)
cam("pair", (-1142, -45, 69), (-1149, 56, 3), 31)
cam("chem", (0.2, -35, 5.2), (0, 0, 7.64), 25, Ts[0])
cam("agro", (-0.2, -35, 5.4), (0, 0, 7.76), 25, Ts[1])
cam("hall", (0, -5.7, 4.23), (-0.1, 3, 4.33), 23, Ts[0])
cam("office", (2.84, -1.43, 4.47), (8.71, -4, 4.42), 23, Ts[1])
cam("track", (-1494, 101, 174), (-1397, 246, 0), 28)
cam("pool", (-1358, 105, 61), (-1400, 165, 1), 29)
cam("court", (59.1, 1.88, 1.65), (70, 10.42, 4), 22, pairT)
cam("west", (-1140, 185, 161), (-1050, 361, 0), 27)
cam("lake", (-1346, 401, 82), (-1163, 303, 0), 32)
cam("north", (-1227, 360, 161), (-1057, 502, 0), 30)
cam("south", (-1496, -191, 145), (-1316, -8, 0), 30)
cam("teach1", (-811.1, 166.4, 2.1), (-814.58, 179, 4.38), 24)
cam("teach2", (-1159.5, 190, 2.96), (-1179, 173.25, 4.24), 32)
cam("wood", (-1157, 176.4, 3), (-1167, 192, 4.5), 26)
cam("campus", (-1180, -277, 841), (-1146, 210, 0), 32)
for ident, T in zip(["LY", "C2", "C3"], [LY] + Ts):
    for i in range(1, 4 if ident == "LY" else 5):
        cam(
            ident + str(i),
            (2, -8, 29) if ident == "LY" else (0.1, -18, 51),
            (0, 8, 2.2 * i) if ident == "LY" else (0, 0, 3 * i),
            27 if ident == "LY" else 30,
            T,
        )
cam("activity", (-960.4, 151, 19), (-978, 204, 5), 24)
cam("rear", (-996.3, 237.2, 2.08), (-990, 212, 5.53), 20)
cam("fair", (-978.92, 200.48, 3.56), (-1007, 200.48, 3.23), 23)
cam("AC1", (-987, 177, 54), (-995, 200, 3), 27)
cam("career", (-963.26, 207.61, 2.27), (-961.1, 217, 2.13), 21)
cam("talk", (-967.07, 207.5, 2.27), (-972.2, 216.6, 1.95), 21)
cam("plaza", (-1004.5, 388.82, 1.98), (-1029.45, 397.51, 3.76), 29)
cam("balcony", (-1169.1, 285.73, 13.9), (-1171.7, 328.5, 7.41), 23)
cam("bridge", (-1171.36, 371.14, 8.014), (-1225.84, 352.83, 1.94), 50)
cam("stands", (-1358, 286, 9.38), (-1440, 295, 4.89), 32)
cam("fieldback", (-1375, 242, 40), (-1441, 295, 4), 32)
cam("nightlake", (-1150.44, 381.18, 8.97), (-1224.3, 354.29, 3.65), 71)
cam("nightdorm", (-1167.32, 284.1, 15.716), (-1171.1, 331, 7.63), 21.8)
scene.build(L, group, S, out, views)
