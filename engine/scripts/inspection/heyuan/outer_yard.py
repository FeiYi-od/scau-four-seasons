# SPDX-License-Identifier: GPL-3.0-only
"""West curtain wall, service yard and detached access path, video 10:25–13:45.

The footprint fixes the ends of each bay. Intermediate curvature, roof spans
and ground levels are estimates. All offsets below are in metres, positive
outward (to the left when walking clockwise around the west elevation).
"""

import itertools
from collections import defaultdict
from math import ceil, cos, sin, tau
from random import Random

from common import glass, group, mat, mesh
from mathutils import Vector

WEST = [
    (-17.8, 0),
    (-20.2, 6.9),
    (-26, 9.3),
    (-30, 16.2),
    (-27.6, 23.9),
    (-21.1, 28.1),
    (-21.6, 35.9),
    (-30.2, 36.1),
    (-32.2, 55.5),
    (-40.8, 55.1),
    (-31.9, 75.2),
]
LEVELS = (0, 4.8, 9.6)
UP = Vector((0, 0, 1))


def tiled_wall():
    """Small square ceramic facing from 12:55, with recessed pale grout."""
    surface = mat("海青马赛克", "#8aa8a8", 0.64, 0, 0.18)
    nodes = surface.node_tree.nodes
    if nodes.get("外墙砖缝"):
        return surface
    new = nodes.new
    link = surface.node_tree.links.new
    xyz = new("ShaderNodeSeparateXYZ")
    link(new("ShaderNodeNewGeometry").outputs["Position"], xyz.inputs[0])
    project = new("ShaderNodeMath")
    project.operation = "ADD"
    link(xyz.outputs[0], project.inputs[0])
    link(xyz.outputs[1], project.inputs[1])
    plane = new("ShaderNodeCombineXYZ")
    link(project.outputs[0], plane.inputs[0])
    link(xyz.outputs[2], plane.inputs[1])
    tiles = new("ShaderNodeTexBrick")
    tiles.name = "外墙砖缝"
    tiles.offset = 0
    tiles.inputs["Scale"].default_value = 1
    tiles.inputs["Mortar Size"].default_value = 0.0013
    tiles.inputs["Mortar Smooth"].default_value = 0.08
    tiles.inputs["Brick Width"].default_value = 0.08
    tiles.inputs["Row Height"].default_value = 0.08
    link(plane.outputs[0], tiles.inputs["Vector"])
    p = nodes.get("Principled BSDF")
    mix = new("ShaderNodeMixRGB")
    mix.inputs[2].default_value = (0.36, 0.49, 0.49, 1)
    link(tiles.outputs["Fac"], mix.inputs[0])
    link(p.inputs["Base Color"].links[0].from_socket, mix.inputs[1])
    link(mix.outputs[0], p.inputs["Base Color"])
    bump = new("ShaderNodeBump")
    bump.invert = True
    bump.inputs["Distance"].default_value = 0.0012
    bump.inputs["Strength"].default_value = 0.24
    link(tiles.outputs["Fac"], bump.inputs["Height"])
    link(p.inputs["Normal"].links[0].from_socket, bump.inputs["Normal"])
    link(bump.outputs[0], p.inputs["Normal"])
    return surface


def palette():
    return {
        "tile": tiled_wall(),
        "joint": mat("外墙分缝", "#728d8f", 0.82),
        "skirt": mat("暖砂抹灰", "#c78e65", 0.89, 0, 0.3),
        "white": mat("象牙白挂板", "#dddeda", 0.46, 0.16, 0.12),
        "metal": mat("灰银包板", "#c5cbcc", 0.35, 0.51, 0.072),
        "mullion": mat("氧化铝压条", "#818383", 0.39, 0.64, 0.09),
        "dark": mat("幕墙阴角", "#262d34", 0.33, 0.43),
        "glass": glass("弧厅灰蓝中空玻璃", "#324451", 0.57, 0.094),
        "clear": glass("办公窗深茶玻璃", "#3c393a", 0.45, 0.133),
        "blue": glass("楼梯窗绿玻璃", "#809891", 0.38, 0.2),
        "stone": mat("灰黄挡土墙", "#939083", 0.88, 0, 0.38),
        "road": mat("旧水泥甬道", "#77746d", 0.91, 0, 0.46),
        "curb": mat("路侧混凝土", "#aeaaa1", 0.8, 0, 0.27),
        "grass": mat("林下缓坡", "#717044", 0.93, 0, 0.6),
        "leaf": mat("坡脚灌丛", "#647b2e", 0.86, 0, 0.19),
        "tip": mat("新叶", "#899834", 0.79),
        "pole": mat("浅绿铁架", "#84a08b", 0.55, 0.43, 0.29),
        "wire": mat("旧钢丝网", "#565a55", 0.5, 0.54, 0.32),
        "rust": mat("锈红檩条", "#7a5141", 0.72, 0.36, 0.35),
        "roof": mat("瓦楞板", "#95a5ac", 0.49, 0.48, 0.19),
        "red": mat("棚下红柜", "#ad3041", 0.45, 0.17, 0.07),
        "mint": mat("薄荷绿烤漆", "#a9d4ba", 0.28, 0.27),
        "cream": mat("珍珠白烤漆", "#e8e6db", 0.31, 0.25),
        "tyre": mat("车轮橡胶", "#242326", 0.76, 0.04, 0.07),
        "saddle": mat("咖色鞍座", "#a7794b", 0.73, 0.05, 0.12),
    }


class Parts:
    """Batch repeated fittings before allocating Blender objects."""

    def __init__(self, title, surfaces):
        group(title)
        self.surfaces = surfaces
        self.data = defaultdict(lambda: ([], [], []))

    def add(self, key, points, faces, smooth=0):
        v, f, s = self.data[key]
        n = len(v)
        s.extend(range(len(f), len(f) + smooth))
        v.extend(points)
        f.extend(tuple(n + i for i in face) for face in faces)

    def face(self, key, *points):
        self.add(key, points, [tuple(range(len(points)))])

    def tube(self, key, p, q, radius, sides=8):
        p, q = Vector(p), Vector(q)
        axis = (q - p).normalized()
        u = axis.orthogonal().normalized() * radius
        w = axis.cross(u)
        circle = [
            u * cos(tau * i / sides) + w * sin(tau * i / sides) for i in range(sides)
        ]
        faces = [
            (i, (i + 1) % sides, (i + 1) % sides + sides, i + sides)
            for i in range(sides)
        ]
        faces.extend([tuple(reversed(range(sides))), tuple(range(sides, 2 * sides))])
        self.add(key, [c + r for c in (p, q) for r in circle], faces, sides)

    def finish(self, prefix):
        for key, (vertices, faces, smooth) in self.data.items():
            surface = self.surfaces[key]
            item = mesh(prefix + " · " + surface.name, vertices, faces, surface)
            for i in smooth:
                item.data.polygons[i].use_smooth = True


class Bay:
    def __init__(self, parts, start, end):
        self.parts = parts
        self.start = Vector((*start, 0))
        d = Vector((*end, 0)) - self.start
        self.length = d.length
        self.u = d.normalized()
        self.v = UP.cross(self.u)

    def pt(self, x, y, z):
        return self.start + self.u * x + self.v * y + UP * z

    def block(self, key, a, b, depth, thickness, bottom, top):
        v = [
            self.pt(x, depth + y, z)
            for z in (bottom, top)
            for x, y in (
                (a, -thickness / 2),
                (b, -thickness / 2),
                (b, thickness / 2),
                (a, thickness / 2),
            )
        ]
        self.parts.add(
            key,
            v,
            [
                (0, 3, 2, 1),
                (4, 5, 6, 7),
                (0, 1, 5, 4),
                (1, 2, 6, 5),
                (2, 3, 7, 6),
                (3, 0, 4, 7),
            ],
        )

    def rod(self, key, p, q, radius, sides=8):
        self.parts.tube(key, self.pt(*p), self.pt(*q), radius, sides)

    def column(self, x, y, top=17.65, bottom=-0.22, radius=0.41):
        self.rod("metal", (x, y, bottom), (x, y, top), radius, 40)
        for i in range(1, ceil(top / 1.25)):
            z = 1.25 * i
            self.rod("dark", (x, y, z - 0.009), (x, y, z + 0.009), radius + 0.002, 36)
        for sign in (-1, 1):
            self.rod(
                "mullion",
                (x, y + sign * radius, bottom),
                (x, y + sign * radius, top),
                0.009,
            )
        self.rod(
            "stone", (x, y, bottom - 0.14), (x, y, bottom + 0.09), radius + 0.046, 24
        )

    def wall(self, a, b, bottom=0, top=14.42):
        self.block("tile", a, b, -0.05, 0.26, bottom, top)
        for i in range(1, ceil((top - bottom) / 0.32)):
            z = bottom + i * 0.32
            self.block("joint", a, b, 0.081, 0.004, z - 0.004, z + 0.004)

    def window(self, a, b, lo, hi, count, bars=False):
        self.block("clear", a, b, -0.045, 0.019, lo, hi)
        for k in range(count + 1):
            x = a + (b - a) * k / count
            self.block("dark", x - 0.033, x + 0.033, -0.032, 0.137, lo, hi)
        for z in (lo, hi - 0.71, hi):
            self.block("dark", a, b, -0.024, 0.139, z - 0.031, z + 0.031)
        self.block("tile", a - 0.025, b + 0.025, 0.051, 0.315, lo - 0.10, lo - 0.025)
        if bars:
            for i in range(ceil((b - a) / 0.117)):
                x = a + 0.04 + i * 0.117
                self.rod("metal", (x, 0.113, lo), (x, 0.113, hi), 0.008, 6)
            for z in (lo + 0.14, (lo + hi) / 2, hi - 0.14):
                self.block("metal", a, b, 0.113, 0.033, z - 0.018, z + 0.018)

    def condenser(self, x, z, y=0.11):
        for u in (x - 0.324, x + 0.324):
            self.block("mullion", u - 0.028, u + 0.028, y + 0.225, 0.47, z - 0.076, z)
            self.rod("mullion", (u, y, z - 0.33), (u, y + 0.4, z - 0.04), 0.023)
        self.block("white", x - 0.426, x + 0.426, y + 0.18, 0.36, z, z + 0.68)
        p = x - 0.074
        for key, offset, radius in (
            ("mullion", 0.367, 0.279),
            ("dark", 0.374, 0.248),
            ("mullion", 0.381, 0.068),
        ):
            self.rod(
                key,
                (p, y + offset - 0.01, z + 0.34),
                (p, y + offset, z + 0.34),
                radius,
                24,
            )
        for i in range(-5, 6):
            w = (0.25**2 - (i * 0.043) ** 2) ** 0.5
            self.block(
                "metal",
                p - w,
                p + w,
                y + 0.387,
                0.012,
                z + 0.333 + i * 0.043,
                z + 0.347 + i * 0.043,
            )
        self.block("mullion", x + 0.274, x + 0.4, y + 0.363, 0.012, z + 0.48, z + 0.53)
        self.rod(
            "dark", (x + 0.4, y + 0.2, z + 0.096), (x + 0.53, y - 0.13, z - 0.064), 0.02
        )


def curved_hall(parts):
    # The break points are shared with the main polygon. Each outward bow
    # has a matching slab sliver and an opaque rim over the slab edge.
    for a, b in itertools.pairwise(WEST[2:6]):
        base = Bay(parts, a, b)
        points = []
        for i in range(7):
            t = i / 6
            points.append(base.pt(t * base.length, 2.48 * t * (1 - t), 0))
        for z in (*LEVELS, 14.4):
            for i in range(1, 6):
                parts.face("white", *(points[j] + z * UP for j in (0, i + 1, i)))
        for i, (p, q) in enumerate(itertools.pairwise(points)):
            bay = Bay(parts, p.xy, q.xy)
            w = bay.length
            f = bay.block
            f("skirt", -0.015, w + 0.015, -0.07, 0.22, -1.58, -0.19)
            f("tile", -0.016, w + 0.016, 0.002, 0.29, -0.19, 0.42)
            f("metal", -0.032, w + 0.032, 0.005, 0.34, 14.06, 14.78)
            # Thin caps outside the actual joints. The glass is split at
            # every transom so one open sash can tilt out of the grid.
            f("mullion", -0.032, 0.032, 0.067, 0.147, 0.37, 14.1)
            for k, z in enumerate(LEVELS):
                f("dark", 0, w, -0.111, 0.085, z + 4.35, z + 4.78)
                levels = (
                    z + (0.42 if not k else 0),
                    z + 1.11,
                    z + 2.31,
                    z + 3.5,
                    z + 4.8,
                )
                for j, (lo, hi) in enumerate(itertools.pairwise(levels)):
                    f("mullion", 0, w, 0.068, 0.112, lo - 0.023, lo + 0.023)
                    if j == 1 and (i + 2 * k) % 5 == 0:
                        for u in (0.045, w - 0.045):
                            bay.rod("metal", (u, 0.324, lo), (u, 0.07, hi), 0.026)
                        f("metal", 0, w, 0.324, 0.065, lo, lo + 0.053)
                        parts.face(
                            "glass",
                            bay.pt(0.04, 0.324, lo),
                            bay.pt(0.04, 0.07, hi),
                            bay.pt(w - 0.04, 0.07, hi),
                            bay.pt(w - 0.04, 0.324, lo),
                        )
                    else:
                        parts.face(
                            "glass",
                            bay.pt(0, 0.035, lo),
                            bay.pt(0, 0.035, hi),
                            bay.pt(w, 0.035, hi),
                            bay.pt(w, 0.035, lo),
                        )


def west_return(parts):
    stair = Bay(parts, *WEST[:2])
    L = stair.length
    f = stair.block
    f("tile", 0, L, 0, 0.25, -1.61, 0.46)
    f("metal", 0, L, 0, 0.35, 14.27, 14.92)
    f("blue", 0, L, 0, 0.02, 0.46, 14.27)
    for x in (0, L / 2, L):
        f("white", x - 0.145, x + 0.145, 0.016, 0.36, 0.38, 14.3)
    for i in range(6):
        z = 0.48 + i * 2.32
        f("metal", 0, L, 0.02, 0.2, z, z + 0.14)
        for x in (0, L / 2):
            for t in (0, 1):
                stair.rod(
                    "metal",
                    (x, 0.12, z + 0.14 + t * 2.11),
                    (x + L / 2, 0.12, z + 2.25 - t * 2.11),
                    0.029,
                )
            f("metal", x, x + L / 2, 0.085, 0.113, z + 1.164, z + 1.24)
    for x in (0.5, L - 0.54):
        stair.column(x, 1.08, bottom=-1.35)
    f("metal", -0.36, L + 0.44, 0.66, 2.05, 17.44, 17.68)
    for x in (0.43, L / 2, L - 0.43):
        f("white", x - 0.115, x + 0.115, 0.52, 2.03, 14.23, 17.45)
    side = Bay(parts, *WEST[1:3])
    L = side.length
    side.wall(0, L, -1.53, 14.77)
    side.block("metal", 0, L, 0, 0.39, 14.66, 14.82)
    side.column(0.38, 0.44, bottom=-1.47)
    for i in range(6):
        for x in (L - 1.78, L - 0.73):
            side.condenser(x, 0.44 + i * 1.34)
    for x in (L - 2.33, L - 0.13):
        side.rod("metal", (x, 0.21, -0.98), (x, 0.21, 11.8), 0.037)
    curved_hall(parts)
    end = Bay(parts, *WEST[5:7])
    L = end.length
    end.column(0.46, 0.68, bottom=-1.22)
    end.wall(0, 0.83, -1.32)
    end.wall(L - 0.81, L, -1.32)
    for z in LEVELS:
        end.wall(0.83, L - 0.81, z - 0.28, z + 0.91)
        end.window(0.83, L - 0.81, z + 0.91, z + 3.99, 7, z == 0)
        end.wall(0.83, L - 0.81, z + 3.99, z + 4.54)
        if z:
            for x in (1.54, 2.59, 3.64, 5.27, 6.32):
                end.condenser(x, z + 1.06)
    end.block("metal", 0, L, 0, 0.45, 14.06, 14.62)
    end.block("stone", 0.83, L - 0.81, -0.04, 0.25, -1.48, -0.28)


def service_windows(parts):
    # Recess in front of the loading side (12:30, 13:45). In particular the
    # barred window and the white double doors are different openings.
    short = Bay(parts, *WEST[6:8])
    short.wall(0, short.length, -1.53)
    for x in (0.63, 1.1, short.length - 0.44):
        short.rod("metal", (x, 0.21, -0.18), (x, 0.21, 14.49), 0.053)
        for z in range(1, 14, 2):
            short.block("mullion", x - 0.083, x + 0.083, 0.179, 0.196, z, z + 0.051)
    for z in (1.05, 1.36, 1.67, 1.98):
        short.block("mullion", 1.5, 4.8, 0.5, 0.81, z, z + 0.106)
    for i in range(12):
        short.block(
            "dark", 1.65, 4.62, 0.92, 0.035, 0.94 + i * 0.106, 0.985 + i * 0.106
        )
    s = Bay(parts, *WEST[7:9])
    f = s.block
    L = s.length
    f("stone", 0, L, -0.056, 0.25, -1.59, -0.145)
    s.wall(0, 0.54, -0.17)
    for a, b in ((0.54, 3.65), (5.8, 8.21)):
        for z in LEVELS:
            s.wall(a, b, z - 0.18, z + 0.88)
            s.window(a, b, z + 0.88, z + 3.82, 4 if a < 1 else 3, z == 0)
            s.wall(a, b, z + 3.82, z + 4.65)
            if z:
                n = 3 if a < 1 else 2
                for i in range(n):
                    s.condenser(a + (i + 0.5) * (b - a) / n, z + 1)
    for a, b in ((3.65, 5.8), (8.21, 11.96), (18.14, L)):
        s.wall(a, b, -0.18)
    for z in LEVELS[1:]:
        s.wall(11.96, 18.14, z - 0.17, z + 0.63)
        s.window(11.96, 18.14, z + 0.63, z + 4.03, 6)
        s.wall(11.96, 18.14, z + 4.03, z + 4.66)
    for i in range(6):
        x = 12.44 + i * 1.042
        f("white", x - 0.062, x + 0.062, 0.212, 0.442, 3.17, 14.57)
    s.wall(11.96, 13.87, -0.14, 4.62)
    s.wall(16.13, 18.14, -0.14, 4.62)
    s.window(13.87, 16.13, 2.42, 3.85, 3)
    s.wall(13.87, 16.13, 3.85, 4.64)
    for x in (13.87, 16.13):
        f("white", x - 0.051, x + 0.051, -0.017, 0.288, -0.04, 2.435)
        # The camera sees both leaves swung outward alongside the wall.
        sign = -1 if x < 15 else 1
        door = Bay(parts, s.pt(x, 0.103, 0).xy, s.pt(x + sign * 1.048, 0.454, 0).xy)
        door.block("white", 0, 1.097, 0, 0.058, 0.03, 2.39)
        door.block("metal", 0.01, 1.09, 0, 0.063, 0.058, 0.214)
        for h in (0.2, 1.16, 2.17):
            door.rod("mullion", (0, 0, h), (0, 0, h + 0.142), 0.021)
        for d in (-0.075, 0.075):
            door.rod("mullion", (0.937, d, 0.84), (0.937, d, 1.24), 0.015)
            for h in (0.871, 1.208):
                door.rod("mullion", (0.937, 0, h), (0.937, d, h), 0.012)
    f("white", 13.81, 16.19, 0, 0.239, 2.365, 2.45)
    f("metal", 0, L, 0, 0.4, 14.19, 14.65)
    f("metal", 3.67, 5.78, 0.025, 0.199, 0.012, 14.34)
    for x in (3.53, 5.86, 8.3):
        s.rod("metal", (x, 0.22, 0.17), (x, 0.22, 14.53), 0.046)
    f("metal", 0.12, 3.92, 0.65, 1.42, 2.53, 2.64)
    for z in (0.34, 0.85, 1.36):
        f("metal", 1.56, 2.58, 0.81, 0.89, z, z + 0.443)
        for k in range(5):
            f(
                "dark",
                1.61,
                2.53,
                1.262,
                0.031,
                z + 0.04 + k * 0.073,
                z + 0.069 + k * 0.073,
            )
    # Safety camera brackets on the service wall.
    for x in (8.53, 18.41):
        s.rod("metal", (x, 0, 3.93), (x, 0.53, 3.93), 0.024)
        s.rod("white", (x, 0.52, 3.99), (x - 0.132, 0.67, 3.88), 0.076, 12)
        s.rod("dark", (x - 0.132, 0.67, 3.88), (x - 0.149, 0.695, 3.867), 0.058, 12)
    return s


def fence(parts, p, q, base=-0.019, top=2.14):
    """Clip both diagonals of a diamond mesh to the frame, including gates."""
    b = Bay(parts, p, q)
    w, h = b.length, top - base
    for i in range(ceil(w / 2.3) + 1):
        x = w * i / ceil(w / 2.3)
        b.rod("pole", (x, 0, base), (x, 0, top), 0.026)
    for z in (base + 0.062, top - 0.03):
        b.rod("rust", (0, 0, z), (w, 0, z), 0.022)
    for sign in (-1, 1):
        for i in range(-int(h / 0.112), ceil(w / 0.112)):
            off = i * 0.112
            lo, hi = max(0, -off), min(h, w - off)
            if hi - lo < 0.016:
                continue

            def point(z, d, off=off, sign=sign):
                return b.pt(
                    off + z + d, sign * 0.002, base + (z if sign > 0 else h - z)
                )

            parts.face(
                "wire", point(lo, 0), point(hi, 0), point(hi, 0.0045), point(lo, 0.0045)
            )


def railing(parts, p, q):
    p, q = Vector(p), Vector(q)
    length = (q - p).length
    n = ceil(length / 1.54)
    for i in range(n + 1):
        a = p.lerp(q, i / n)
        parts.tube("white", a, a + UP * 1.127, 0.028, 10)
        parts.tube("mullion", a, a + UP * 0.058, 0.063, 12)
    for z in (0.242, 0.443, 0.66, 0.866, 1.13):
        parts.tube("white", p + UP * z, q + UP * z, 0.048 if z > 1 else 0.017, 10)


def shelter(s):
    # At 13:20 the side mesh gate folds against the wall. Keep the clear
    # central passage from the uncovered concrete apron to the doorway.
    p = s.parts
    end = s.length - 0.16
    start = 7.17

    def fence_at(x, y, u, v):
        fence(p, s.pt(x, y, 0).xy, s.pt(u, v, 0).xy)

    fence_at(start, 3.11, start, 5.45)
    fence_at(start, 0.22, start + 2.24, 0.24)
    fence_at(start, 5.45, end - 2.38, 5.45)
    fence_at(end, 5.45, end, 0.17)
    for z in (0.22, 0.49, 0.76, 1.03, 1.3, 1.57, 1.84):
        s.block("rust", start - 0.022, start + 0.022, 4.26, 2.17, z, z + 0.027)
    for z in (0.25, 1.95):
        s.rod("mullion", (start, 0.22, z), (start, 0.22, z + 0.08), 0.042)
    s.block("pole", start - 0.099, start + 0.099, 3.09, 0.034, 1.14, 1.19)

    # Corrugated sheet with a slight crown fall towards the outer drip edge.
    def roof(x, y, step=0):
        return s.pt(x, y, 3.39 - 0.125 * y + step)

    pitch = (end - start + 0.76) / 77
    profile = [(0, 0), (0.26, 0.037), (0.57, 0.037), (0.79, 0), (1, 0)]
    for k in range(77):
        x = start - 0.38 + pitch * k
        for (u, h), (v, g) in itertools.pairwise(profile):
            a, b = x + u * pitch, x + v * pitch
            p.face(
                "roof",
                roof(a, 0.03, h),
                roof(b, 0.03, g),
                roof(b, 5.85, g),
                roof(a, 5.85, h),
            )
            p.face(
                "roof",
                roof(a, 5.85, h),
                roof(b, 5.85, g),
                roof(b, 5.85, -0.025),
                roof(a, 5.85, -0.025),
            )
    for i in range(9):
        y = 0.18 + i * 0.693
        z = 3.39 - 0.125 * y
        s.block("wire", start - 0.19, end + 0.14, y, 0.045, z - 0.061, z - 0.003)
    # Offset two posts around the actual door opening and both swung leaves.
    for i, x in enumerate((start, 9.475, 11.42, 12.65, 17.34, end)):
        for y in (0.21, 5.45):
            z = 3.39 - 0.125 * y - 0.085
            s.rod("wire", (x, y, -0.019), (x, y, z), 0.038)
            s.rod(
                "wire", (x, y, z - 0.62), (x, y + (0.62 if y < 1 else -0.62), z), 0.017
            )
            s.block("mullion", x - 0.071, x + 0.071, y, 0.148, -0.019, 0.026)
        p.tube("rust", roof(x, 0.07, -0.089), roof(x, 5.79, -0.089), 0.043)
        if i % 2:
            s.rod("wire", (x, 2.4, 2.81), (x, 2.4, 3.065), 0.01)
            s.rod("white", (x - 0.47, 2.4, 2.78), (x + 0.47, 2.4, 2.78), 0.031)
    for u in (9.66, 10.23):
        s.block("dark", u - 0.034, u + 0.034, 0.344, 0.41, -0.018, 0.069)
    s.block("red", 9.59, 10.31, 0.344, 0.49, 0.063, 0.79)
    s.block("mullion", 9.56, 10.34, 0.344, 0.51, 0.79, 0.827)
    s.block("dark", 9.85, 10.05, 0.591, 0.008, 0.635, 0.686)
    for i in range(3):
        x = 7.59 + i * 0.56
        for a, b in (
            ((x - 0.204, 0.317, 1.75), (x, 0.317, 1.86)),
            ((x, 0.317, 1.86), (x + 0.204, 0.317, 1.75)),
            ((x + 0.204, 0.317, 1.75), (x - 0.204, 0.317, 1.75)),
            ((x, 0.317, 1.86), (x, 0.27, 1.935)),
        ):
            s.rod("metal", a, b, 0.0045, 5)


def rear(parts):
    # 12:05/12:55: high open frame, strips of overhead slab, deep metal
    # fins in front of the windows, and a louvred service return.
    b = Bay(parts, *WEST[8:10])
    L = b.length
    b.wall(0, L, -1.28)
    b.block("dark", 0.96, 3.39, 0.104, 0.1, 0.06, 13.58)
    for k in range(125):
        z = 0.18 + k * 0.106
        b.block("mullion", 1.01, 3.34, 0.234, 0.226, z, z + 0.032)
    for x in (1, 2.18, 3.37):
        b.block("metal", x - 0.023, x + 0.023, 0.209, 0.244, 0.08, 13.59)
    for x in (0.7, L - 0.52):
        b.column(x, 1.14, bottom=-0.41)
    b.block("metal", -0.62, L + 1.04, 1.05, 3.96, 17.41, 17.71)
    long = Bay(parts, *WEST[9:])
    L = long.length
    f = long.block
    f("stone", 0, L, -0.06, 0.29, -1.6, 0.38)
    for i in range(9):
        a, b = i * L / 9, (i + 1) * L / 9
        for z in LEVELS:
            long.wall(a, b, z - 0.17, z + 0.58)
            long.window(a + 0.09, b - 0.09, z + 0.58, z + 3.98, 3)
            long.wall(a, b, z + 3.98, z + 4.64)
            f("dark", a - 0.12, a + 0.106, -0.01, 0.195, z + 0.55, z + 4.04)
            f("metal", a - 0.146, a + 0.146, 0.173, 0.46, z + 0.04, z + 4.76)
            f("mullion", a + 0.803, b - 0.8, 0.094, 0.086, z + 1.82, z + 1.874)
        if i % 2 == 0:
            long.column(a + 0.24, 2.34, bottom=-0.15)
            f("white", a + 0.065, a + 0.415, 1.19, 4.48, 17.12, 17.41)
        f("white", a, b, 1.12, 4.53, 17.41, 17.55)
        f("metal", a, b, 3.36, 0.14, 17.39, 17.69)
    f("white", 0, L, 0, 0.35, 14.15, 14.77)
    f("metal", L - 0.17, L + 0.17, 0.16, 0.46, -0.035, 14.55)
    long.column(L - 0.46, 2.34, bottom=-0.15)
    for z in (14.85, 15.12, 15.39, 15.66):
        f("rust", 0, L, 0, 0.1, z, z + 0.15)
    for i in range(13):
        u = L * i / 12
        f("white", u - 0.036, u + 0.036, 0, 0.153, 14.7, 15.83)
    f("stone", 0, L, 1.98, 4.17, -1.54, -0.14)
    f("curb", 0, L, 1.98, 4.21, -0.145, -0.015)
    railing(parts, long.pt(0.16, 3.972, 0), long.pt(L - 0.24, 3.972, 0))
    railing(parts, long.pt(L - 0.24, 3.972, 0), long.pt(L - 0.24, 0.1, 0))
    return long


def pavement(parts, service, rear_bay):
    service.block("stone", 0, service.length, 2.79, 5.76, -1.59, -0.156)
    service.block("road", 0, service.length, 2.79, 5.76, -0.156, -0.019)
    for i in range(7):
        u = 0.16 + i * 2.83
        service.block("stone", u, u + 0.011, 2.77, 5.58, -0.022, -0.0175)
    # Narrow link into the opening beside the corrugated roof. A handrail
    # follows the *outer* edge only, leaving the footbridge clear.
    a = service.pt(service.length - 2.49, 5.649, -0.018)
    b = service.pt(service.length, 5.649, -0.018)
    c = rear_bay.pt(0, 0.04, -0.018)
    d = rear_bay.pt(0, 4.069, -0.018)
    e = Vector((-42.96, 51.91, -0.018))
    parts.face("road", a, b, c, d, e)
    left, right = e.lerp(a, 0.36), e.lerp(a, 0.79)
    for p, q in ((d, e), (e, left), (right, a)):
        parts.face("stone", p, p - UP * 1.47, q - UP * 1.47, q)
        railing(parts, p, q)
    parts.face("stone", left, left - UP * 1.46, right - UP * 1.46, right)
    # Curved narrow access path. The central apron sits below the round
    # dining room and rises only outside the drain on the west.
    spine = [
        (-22.2, 2.8),
        (-26, 2.8),
        (-28.8, 2.8),
        (-28.8, 5.2),
        (-29.45, 7.15),
        (-31.25, 9.77),
        (-32.81, 12.84),
        (-33.54, 16.1),
        (-33.33, 19.32),
        (-32.44, 22.49),
        (-30.98, 25.12),
        (-30.4, 26.8),
        (-30.44, 28.04),
        (-31.02, 29.10),
        (-32.71, 30.29),
        (-35.31, 31.39),
        (-37.27, 32.63),
        (-38.32, 34.21),
        (-39.26, 37.36),
        (-39.54, 41.19),
        (-39.55, 45.16),
        (-39.72, 48.69),
        (-39.79, 51.06),
        (-39.8, 52.2),
    ]
    rows = []
    rng = Random(712)
    # Interpolate the bend, keeping the first square turn and end landing
    # straight. The 2.15 m clear route uses the local curve normal.
    guide = [Vector(xy) for xy in spine]
    path = []
    for k, (a, b) in enumerate(itertools.pairwise(guide)):
        steps = 4 if 3 <= k < 17 else 1
        p0 = guide[max(k - 1, 0)]
        p3 = guide[min(k + 2, len(guide) - 1)]
        for sub in range(steps):
            t = sub / steps
            path.append(
                (
                    k + t,
                    a
                    + (b - p0) * (0.5 * t)
                    + (2 * p0 - 5 * a + 4 * b - p3) * (0.5 * t * t)
                    + (-p0 + 3 * a - 3 * b + p3) * (0.5 * t * t * t),
                )
            )
    path.append((len(guide) - 1, guide[-1]))
    for ix, (i, xy) in enumerate(path):
        z = -1.019 + 0.112 * cos(0.322 * i)
        if i > 17:
            z0 = -1.019 + 0.112 * cos(0.322 * 17)
            z = z0 + min(1, (xy[1] - 34.21) / 17.99) * (-0.018 - z0)
        center = Vector((*xy, z))
        lo, hi = max(ix - 1, 0), min(ix + 1, len(path) - 1)
        tangent = Vector((*path[hi][1] - path[lo][1], 0))
        n = UP.cross(tangent.normalized())
        end = Vector((-45, xy[1], 1.184)) if i >= 3 else center + n * 7.03 + UP * 2.14
        if i == 2:
            end = Vector((-45, -4, 1.184))
            n *= 1.38
        interior = center - n * 4.42 - UP * 0.13
        if i < 3:
            interior = Vector((xy[0], 9.49, -1.28))
        if i >= 18:
            interior = Vector((-34.98, xy[1], -1.26))
        rows.append(
            [
                interior,
                center - n * 1.075,
                center + n * 1.075,
                center + n * 1.075 + UP * 0.068,
                center + n * 1.211 + UP * 0.068,
                center + n * 1.211 - UP * 0.104,
                center + n * 1.438 - UP * 0.104,
                center + n * 1.438 + UP * 0.087,
                center + n * 1.531 + UP * 0.087,
                end,
            ]
        )
    rows[-1][1] = right
    rows[-1][2] = left

    def skirt(a, b):
        def floor(v):
            return Vector((v.x, v.y, -1.65))

        parts.face("grass", a, b, floor(b), floor(a))

    for row in (rows[0], rows[-1]):
        for k in (0, 1, 4, 5, 7, 8):
            if (row[k].xy - row[k + 1].xy).length > 0.02:
                skirt(row[k], row[k + 1])
    for i, (r, s) in enumerate(itertools.pairwise(rows)):
        skirt(r[9], s[9])
        skirt(r[0], s[0])
        segment = path[i][0]
        if segment >= 18:
            for k in (1, 2):
                railing(parts, r[k], s[k])
        for k, key in enumerate(
            ("grass", "road", "curb", "curb", "stone", "dark", "stone", "curb", "grass")
        ):
            parts.face(key, r[k], s[k], s[k + 1], r[k + 1])
        if 4 < segment < 12:
            u = rng.uniform(0.1, 0.9)
            tip = r[1].lerp(s[1], u).lerp(r[0].lerp(s[0], u), rng.uniform(0.21, 0.39))
            shrub(parts, tip - UP * 0.035, rng, 0.21)
        for j in range(13):
            t = rng.uniform(0.05, 0.94)
            u = rng.random()
            point = r[8].lerp(s[8], u).lerp(r[9].lerp(s[9], u), t)
            key = "leaf" if j % 3 else "tip"
            parts.face(
                key,
                point + Vector((-0.049, 0, 0.016)),
                point + Vector((0.049, 0, 0.016)),
                point + Vector((0.04, 0.068, rng.uniform(0.08, 0.17))),
            )
    # Earth base visible down the grille and beneath the raised slab.
    parts.face(
        "grass",
        (-44.94, -2.9, -1.529),
        (-17.3, -2.9, -1.529),
        (-17.3, 55.32, -1.529),
        (-44.94, 55.32, -1.529),
    )
    parts.face(
        "grass",
        (-32.74, 25.0, -1.32),
        (-20.67, 26.58, -1.315),
        (-20.4, 36.17, -1.21),
        (-32.14, 36.39, -1.28),
    )
    for i in range(43):
        tip = Vector((rng.uniform(-29.52, -22.3), rng.uniform(29.36, 35.48), -1.31))
        shrub(parts, tip, rng, rng.uniform(0.18, 0.45))
    for i in (8, 17, 19, 39, 42, 53, 61):
        base = rows[i][8].lerp(rows[i][9], 0.29)
        shrub(parts, base - UP * 0.15, rng, 0.72)


def shrub(parts, base, rng, size):
    for i in range(25):
        t = rng.random() * tau
        n = Vector((cos(t), sin(t), 0))
        side = UP.cross(n) * size * 0.13
        middle = (
            base + (UP * rng.uniform(0.26, 0.68) + n * rng.uniform(0.12, 0.59)) * size
        )
        end = middle + (UP * rng.uniform(0.18, 0.42) + n * 0.38) * size
        parts.face("leaf", base, middle - side, end, middle + UP * size * 0.16)
        parts.face(
            "tip" if i % 3 else "leaf",
            base,
            middle + UP * size * 0.16,
            end,
            middle + side,
        )


def moped(b, paint, tan_seat):
    """Simple parked silhouettes from 12:05/13:20, no traffic runtime."""

    def skin(key, sections):
        ring = 10
        v = []
        for x, width, lo, hi in sections:
            for i in range(ring):
                a = tau * i / ring
                v.append(
                    b.pt(x, width * cos(a), (lo + hi) / 2 + (hi - lo) * 0.5 * sin(a))
                )
        faces = [
            (
                j * ring + i,
                j * ring + (i + 1) % ring,
                (j + 1) * ring + (i + 1) % ring,
                (j + 1) * ring + i,
            )
            for j in range(len(sections) - 1)
            for i in range(ring)
        ]
        cap = (len(sections) - 1) * ring
        b.parts.add(
            key,
            v,
            faces + [tuple(reversed(range(ring))), tuple(range(cap, cap + ring))],
            len(faces),
        )

    for x in (-0.57, 0.582):
        for a, d, r, key in (
            (-0.061, 0.061, 0.232, "tyre"),
            (-0.064, 0.064, 0.159, "metal"),
            (-0.068, 0.068, 0.119, "mullion"),
            (-0.081, 0.081, 0.059, "dark"),
        ):
            b.rod(key, (x, a, 0.214), (x, d, 0.214), r, 14)
    skin(
        paint,
        [
            (-0.877, 0.052, 0.391, 0.506),
            (-0.784, 0.167, 0.36, 0.611),
            (-0.5, 0.211, 0.37, 0.658),
            (-0.19, 0.196, 0.218, 0.648),
            (-0.061, 0.152, 0.216, 0.531),
        ],
    )
    b.block(paint, -0.22, 0.393, 0, 0.321, 0.137, 0.202)
    b.block("tyre", -0.111, 0.388, 0, 0.275, 0.202, 0.212)
    skin(
        "saddle" if tan_seat else "tyre",
        [
            (-0.78, 0.11, 0.61, 0.712),
            (-0.691, 0.187, 0.604, 0.739),
            (-0.343, 0.182, 0.613, 0.727),
            (-0.127, 0.169, 0.601, 0.707),
            (-0.063, 0.095, 0.588, 0.683),
        ],
    )
    skin(
        paint,
        [
            (0.27, 0.143, 0.147, 0.21),
            (0.354, 0.202, 0.142, 0.84),
            (0.466, 0.217, 0.27, 0.899),
            (0.557, 0.138, 0.493, 0.824),
            (0.582, 0.064, 0.59, 0.791),
        ],
    )
    skin(
        paint,
        [
            (0.388, 0.065, 0.345, 0.469),
            (0.55, 0.112, 0.418, 0.506),
            (0.696, 0.103, 0.4, 0.493),
            (0.804, 0.043, 0.33, 0.389),
        ],
    )
    skin(
        paint,
        [
            (0.298, 0.081, 0.885, 1.013),
            (0.416, 0.158, 0.853, 1.078),
            (0.536, 0.107, 0.884, 1.056),
        ],
    )
    for side in (-1, 1):
        b.rod(
            "mullion", (0.386, 0.105 * side, 0.77), (0.582, 0.104 * side, 0.214), 0.026
        )
        b.rod(
            "mullion", (-0.18, 0.095 * side, 0.239), (-0.57, 0.096 * side, 0.214), 0.049
        )
        b.rod("dark", (0.4, 0, 0.97), (0.343, 0.323 * side, 0.975), 0.019)
        b.rod("tyre", (0.367, 0.229 * side, 0.975), (0.343, 0.327 * side, 0.975), 0.026)
        b.rod("dark", (0.36, 0.182 * side, 1), (0.37, 0.266 * side, 1.171), 0.008, 6)
        b.rod(
            "dark",
            (0.378, 0.266 * side, 1.188),
            (0.338, 0.266 * side, 1.188),
            0.055,
            10,
        )
        b.rod(
            "metal",
            (0.338, 0.266 * side, 1.188),
            (0.33, 0.266 * side, 1.188),
            0.046,
            10,
        )
        b.rod(
            "mullion",
            (-0.731, 0.146 * side, 0.557),
            (-0.865, 0.146 * side, 0.671),
            0.012,
        )
    b.rod("mullion", (-0.865, -0.146, 0.671), (-0.865, 0.146, 0.671), 0.012)
    b.rod("dark", (0.531, 0, 0.97), (0.563, 0, 0.97), 0.075, 14)
    b.rod("white", (0.564, 0, 0.97), (0.57, 0, 0.97), 0.06, 14)
    b.block("red", -0.881, -0.835, 0, 0.167, 0.435, 0.501)
    b.rod("dark", (-0.281, 0.097, 0.206), (-0.299, 0.243, -0.017), 0.013)


def parked(parts, s):
    # Two rows, with an unobstructed line to the doors at u=15.
    bays = [
        (2.1, 3.7, 1.28, "cream"),
        (3.29, 3.4, 1.23, "mint"),
        (5.6, 4.27, 1.09, "dark"),
        (8.31, 4.24, 1.68, "cream"),
        (9.35, 4.24, 1.7, "mint"),
        (10.45, 4.24, 1.75, "dark"),
        (12.01, 4.24, 1.79, "red"),
        (13.1, 4.24, 1.31, "mint"),
        (14.22, 4.24, 1.06, "dark"),
        (15.38, 4.24, 1.52, "red"),
        (11.31, 1.27, -1.31, "cream"),
        (12.42, 1.27, -1.41, "mint"),
        (17.22, 1.27, -1.53, "dark"),
        (18.32, 1.27, -1.4, "cream"),
    ]
    for i, (x, y, angle, key) in enumerate(bays):
        ray = s.u * cos(angle) + s.v * sin(angle)
        c = s.pt(x, y, 0)
        moped(Bay(parts, c.xy, (c + ray).xy), key, i % 3 == 0)


def build():
    shared = palette()
    outer = Parts("61  |  采光圆厅与西翼钢架", shared)
    west_return(outer)
    outer.finish("荷园西侧")
    back = Parts("62  |  设备窗、双扇门与架空挑檐", shared)
    s = service_windows(back)
    r = rear(back)
    back.finish("后勤外墙")
    shed = Parts("63  |  停车棚与通道", shared)
    s.parts = shed
    shelter(s)
    shed.finish("后场车棚")
    land = Parts("64  |  甬道、排水明沟与坡地", shared)
    s.parts = land
    pavement(land, s, r)
    land.finish("西侧步道")
    bikes = Parts("65  |  棚下及场边停放车辆", shared)
    parked(bikes, s)
    bikes.finish("静态电动车")
