# SPDX-License-Identifier: GPL-3.0-only
"""Entrance signs, local metres. Visitor faces +Y.

00:02 and 00:04 show the gold letters and their ladder supports. 00:07–12
show the lower printed letters, food panels, opening hours and hotpot poster.
The two words use the same traced outlines at different scales. Food and lotus
details are original vector approximations. Phone numbers are omitted.
"""

from math import cos, hypot, sin, tau
from random import Random

import posters
from common import box, label, mat, mesh, rod
from mathutils import Vector
from mathutils.geometry import tessellate_polygon


def stroke(*nodes):
    """Pairs are endpoints. Quadruples are quadratic controls + endpoints."""
    points = [nodes[0]]
    for node in nodes[1:]:
        if len(node) == 2:
            points.append(node)
            continue
        x, z = points[-1]
        cx, cz, u, v = node
        count = min(
            10, max(4, round((hypot(cx - x, cz - z) + hypot(u - cx, v - cz)) / 5))
        )
        for i in range(1, count + 1):
            t = i / count
            s = 1 - t
            points.append(
                (
                    s * s * x + 2 * s * t * cx + t * t * u,
                    s * s * z + 2 * s * t * cz + t * t * v,
                )
            )
    if points[-1] == points[0]:
        points.pop()
    return points


# Local illustration plane, 1620 by 226 units. Each component may have
# counterforms. The rounded stroke ends are visible in both sets of letters.
HE = [
    [
        stroke(
            (584, 73),
            (589, 60, 605, 63),
            (624, 64, 629, 62),
            (634, 61, 632, 54),
            (630, 47, 640, 46),
            (651, 46, 652, 56),
            (652, 61, 655, 61),
            (688, 62),
            (692, 62, 691, 54),
            (689, 44, 702, 44),
            (711, 45, 713, 60),
            (745, 60),
            (752, 60, 753, 66),
            (754, 73, 746, 73),
            (714, 74),
            (710, 90, 701, 90),
            (694, 90, 693, 81),
            (693, 75, 689, 75),
            (655, 76),
            (650, 76, 650, 83),
            (649, 93, 639, 91),
            (633, 90, 632, 81),
            (632, 77, 626, 77),
            (602, 76, 590, 81),
            (581, 84, 584, 73),
        )
    ],
    [
        stroke(
            (561, 120),
            (563, 117, 571, 117),
            (605, 111, 628, 94),
            (636, 89, 633, 100),
            (626, 112, 625, 116),
            (625, 186),
            (625, 195, 614, 194),
            (606, 194, 606, 187),
            (605, 129),
            (584, 143, 574, 138),
            (562, 133, 561, 120),
        )
    ],
    [
        stroke(
            (636, 111),
            (640, 98, 652, 96),
            (782, 97),
            (772, 122, 758, 118),
            (738, 113),
            (740, 162),
            (741, 194, 708, 195),
            (682, 196, 671, 180),
            (668, 175, 676, 177),
            (718, 192, 718, 162),
            (718, 117),
            (717, 109, 709, 109),
            (655, 110, 641, 116),
            (632, 119, 636, 111),
        )
    ],
    [
        stroke(
            (645, 131),
            (641, 116, 660, 121),
            (681, 125, 695, 122),
            (706, 119, 708, 129),
            (706, 155),
            (705, 166, 696, 163),
            (677, 159, 657, 164),
            (647, 166, 647, 155),
            (645, 131),
        ),
        stroke(
            (662, 137),
            (664, 134, 669, 134),
            (688, 134),
            (694, 134, 692, 143),
            (692, 151, 685, 150),
            (668, 150),
            (662, 151, 662, 137),
        ),
    ],
]
YUAN = [
    [
        stroke(
            (885, 66),
            (883, 46, 901, 53),
            (908, 57, 922, 57),
            (1023, 56),
            (1035, 56, 1040, 54),
            (1062, 48, 1058, 69),
            (1055, 115, 1055, 173),
            (1055, 193, 1036, 186),
            (1029, 182, 1016, 182),
            (919, 182),
            (908, 182, 902, 186),
            (889, 193, 889, 176),
            (885, 66),
        ),
        stroke(
            (909, 79),
            (909, 69, 919, 69.7),
            (1024, 69.15),
            (1034, 69, 1035, 79),
            (1035, 155),
            (1035, 169, 1023, 168),
            (921, 168),
            (909, 169, 909, 157),
            (909, 79),
        ),
    ],
    [
        stroke(
            (930, 88),
            (935, 78, 945, 79),
            (1002, 79),
            (1011, 79, 1012, 84),
            (1012, 89, 1003, 89),
            (944, 91),
            (926, 95, 930, 88),
        )
    ],
    [
        stroke(
            (920, 114),
            (925, 101, 936, 102),
            (1012, 101),
            (1021, 102, 1022, 107),
            (1023, 113, 1015, 113.6),
            (988, 112.7),
            (982, 143, 1004, 144),
            (1018, 145, 1029, 133),
            (1033, 130, 1031, 140),
            (1024, 166, 1001, 164),
            (969, 162, 975, 113),
            (966, 114.1),
            (966, 151, 934, 158),
            (921, 161, 915, 153),
            (913, 148, 921, 148),
            (951, 143, 953, 118),
            (954, 110, 924, 117),
            (918, 119, 920, 114),
        )
    ],
]


def signed(poly):
    return sum(x * v - z * u for (x, z), (u, v) in zip(poly, poly[1:] + poly[:1]))


def inset(poly, d):
    def normal(x, z):
        length = hypot(x, z)
        return -z / length, x / length

    result = []
    for i, (x, z) in enumerate(poly):
        a, b = poly[i - 1]
        c, e = poly[(i + 1) % len(poly)]
        nx, nz = normal(x - a, z - b)
        mx, mz = normal(c - x, e - z)
        scale = d / max(0.7, 1 + nx * mx + nz * mz)
        result.append((x + scale * (nx + mx), z + scale * (nz + mz)))
    return result


def triangles(loops):
    points = [point for loop in loops for point in loop]
    faces = tessellate_polygon([[Vector(p) for p in loop] for loop in loops])
    return [
        tuple(f) if signed([points[i] for i in f]) > 0 else tuple(reversed(f))
        for f in faces
    ]


def letter(name, group, center, sx, sz, y, finish, rim=None):
    """Rounded metal fronts in section, or two layers of ink on the fascia."""
    x0, z0 = center
    for paths in group:
        loops = []
        for i, path in enumerate(paths):
            loop = [(x0 + sx * x, z0 - sz * z) for x, z in path]
            if (signed(loop) < 0) == (i == 0):
                loop.reverse()
            loops.append(loop)
        if rim:
            for offset, depth, paint in [(-0.022, y, rim), (0, y - 0.001, finish)]:
                layers = [inset(loop, offset) for loop in loops]
                mesh(
                    name,
                    [(x, depth, z) for layer in layers for x, z in layer],
                    triangles(layers),
                    paint,
                )
            continue
        verts, faces = [], []
        count = sum(map(len, loops))
        for layer, (shrink, depth) in enumerate(
            (
                (0.007, -0.061),
                (0.003, -0.059),
                (0.0008, -0.055),
                (0, -0.05),
                (0, 0.054),
                (0.003, 0.061),
            )
        ):
            rings = [inset(loop, shrink) for loop in loops]
            if layer == 0:
                faces.extend(triangles(rings))
            for ring in rings:
                base = len(verts)
                if layer:
                    for a in range(len(ring)):
                        b = base + (a + 1) % len(ring)
                        faces.append((b - count, base + a - count, base + a, b))
                verts.extend((x, y + depth, z) for x, z in ring)
        faces.extend(
            tuple(index + count * layer for index in reversed(f))
            for f in triangles(rings)
        )
        mesh(name, verts, faces, finish)


# The panels are built as ink layers of batched geometry, not video textures.
INK = "35262a"
WINE = "512d34"
CHILI = "8c2532"
PEPPER = "c04548"
FIRE = "d88a47"
GOLD = "e9c787"
BLUSH = "f1c5bc"
WHITE = "f6f3e9"
LOTUS = "d8849f"
FOREST = "183f37"
LEAF = "3f7150"
NEW = "9cab61"
POOL = "90b9ad"
JADE = "669085"


class Print:
    """Batch planar colours per board, with sub-mm spacing between passes."""

    def __init__(self, name, left, top, face, width, height, w, h):
        self.name = name
        self.left, self.top, self.face = left, top, face
        self.sx, self.sz = width / w, height / h
        self.rng = Random(10)
        self.layers = {}

    def point(self, x, z, level):
        return (
            self.left + x * self.sx,
            self.face - level * 0.00036,
            self.top - z * self.sz,
        )

    def polygon(self, colour, layer, points, convex=True):
        verts, faces = self.layers.setdefault(colour, ([], []))
        if signed(points) > 0:
            points = list(reversed(points))
        base = len(verts)
        # Give overprinted pigments distinct depths even in the same pass.
        pass_id = layer + list(self.layers).index(colour) / 24
        verts.extend(self.point(x, z, pass_id) for x, z in points)
        if convex:
            faces.append(tuple(range(base, len(verts))))
        else:
            for tri in triangles([[(x, -z) for x, z in points]]):
                faces.append(tuple(base + i for i in tri))

    def oval(self, colour, layer, x, z, w, h, a=0, n=20):
        pts = []
        for i in range(n):
            t = tau * i / n
            u, v = w * cos(t), h * sin(t)
            pts.append((x + u * cos(a) - v * sin(a), z + v * cos(a) + u * sin(a)))
        self.polygon(colour, layer, pts)

    def line(self, colour, layer, x, z, u, v, w):
        d = w * 0.5 / hypot(u - x, v - z)
        a, b = (v - z) * d, (x - u) * d
        self.polygon(
            colour,
            layer,
            [(x + a, z + b), (u + a, v + b), (u - a, v - b), (x - a, z - b)],
        )

    def draw(self):
        for colour, (verts, faces) in self.layers.items():
            mesh(self.name, verts, faces, mat("印色 · " + colour, colour, 0.62))


def plate(p, x, z, r, layer, menu):
    """Small illustrations on the two sides of the lotus banner and the poster."""
    p.oval(INK, layer, x + 2, z + 4, r, r * 0.59)
    p.oval(WHITE if menu != 1 else WINE, layer + 1, x, z, r, r * 0.59)
    p.oval(
        [FOREST, INK, WINE, WINE, INK, CHILI][menu], layer + 2, x, z, r * 0.85, r * 0.51
    )
    palette = (
        (LEAF, FOREST, NEW, WHITE),
        (LEAF, GOLD, PEPPER, BLUSH),
        (CHILI, PEPPER, INK, FIRE),
        (WINE, FIRE, GOLD, CHILI),
        (WINE, INK, GOLD, NEW),
        (CHILI, PEPPER, WINE, LEAF),
    )[menu]
    for i in range(25):
        a = i * 2.4
        d = r * 0.72 * (i / 25) ** 0.5
        u, v = x + cos(a) * d, z + 0.57 * sin(a) * d
        mark = p.rng.choice(palette)
        p.oval(mark, layer + 3 + i % 4, u, v, r * 0.16, r * 0.086, a + 0.5, 8)
        p.oval(
            WHITE if i % 3 == 0 else GOLD,
            layer + 7,
            u - 1,
            v - 2,
            r * 0.057,
            r * 0.017,
            a + 0.5,
            6,
        )
    if menu in (2, 5):
        for i in range(-2, 3):
            p.oval(CHILI, layer + 8, x + i * r * 0.21, z, r * 0.1, r * 0.4, -0.48, 10)
            p.line(
                PEPPER,
                layer + 9,
                x + i * r * 0.21 - r * 0.16,
                z - r * 0.24,
                x + i * r * 0.21 + r * 0.01,
                z + r * 0.12,
                r * 0.065,
            )


def fascia(red, cream):
    board = mat("餐牌 · 象牙白", "e4ebe1", 0.45, noise=0.035)
    box("横幅 · 荷塘", (0, -0.0855, 3.44), (6.4, 0.029, 0.94), board, 0.003)
    if posters.place("fascia", (0, -0.1008, 3.44), 6.397, 0.938):
        return
    p = Print("横幅 · 荷塘与餐食", -3.2, 3.91, -0.1, 6.4, 0.94, 1620, 226)
    for i, color in enumerate([POOL, JADE, LEAF, FOREST]):
        shore = [
            (x, 139 + i * 16 + 7 * sin(x * 0.022 + i) + 4 * sin(x * 0.057))
            for x in range(0, 1621, 15)
        ]
        p.polygon(color, i + 1, shore + [(1620, 226), (0, 226)], False)
    for i in range(54):
        x = p.rng.uniform(32, 1580)
        p.oval(
            p.rng.choice([POOL, JADE, FOREST, LEAF]),
            5 + i % 3,
            x,
            p.rng.uniform(169, 217),
            p.rng.uniform(9, 31),
            p.rng.uniform(2, 9),
            0.04,
            12,
        )
    for x, z, size in [
        (525, 166, 0.55),
        (782, 150, 1),
        (827, 124, 0.72),
        (879, 149, 0.92),
        (1094, 163, 1.15),
        (1190, 149, 0.93),
    ]:
        p.line(FOREST, 8, x, z, x + 2, 222, 3 * size)
        p.oval(FOREST, 9, x + 14, z + 21, 28 * size, 8 * size, -0.35)
        for i in range(-2, 3):
            p.oval(
                [WINE, LOTUS, BLUSH][2 - abs(i)],
                12 - abs(i),
                x + i * 9 * size,
                z - 7 * size,
                5 * size,
                15 * size,
                0.45 * i,
                12,
            )
    for x, z, a in [
        (54, 28, 0.42),
        (118, 54, -0.36),
        (506, 61, 0.55),
        (813, 58, 0.12),
        (1133, 65, 0.39),
        (1525, 171, 0.07),
    ]:
        for side in (-1, 1):
            p.oval(INK, 7, x + side * 12, z - 4, 14, 2.1, a - 0.34 * side, 12)
            p.oval(FOREST, 8, x + side * 9, z + 1, 11, 1.8, a + 0.21 * side, 12)
        p.oval(INK, 8, x, z, 4, 3)
        p.line(INK, 8, x, z, x + sin(a) * 27, z + cos(a) * 27, 2)
    for menu, (x, z, layer, bg) in enumerate(
        [
            (118, 141, 9, POOL),
            (260, 92, 11, JADE),
            (387, 151, 21, WHITE),
            (1276, 86, 11, GOLD),
            (1391, 163, 21, WHITE),
            (1524, 93, 9, INK),
        ]
    ):
        p.polygon(
            bg,
            layer,
            [(x - 78, z - 54), (x + 78, z - 54), (x + 78, z + 54), (x - 78, z + 54)],
        )
        plate(p, x, z, 75, layer + 1, menu)
    p.draw()
    for group in (HE, YUAN):
        letter("横幅 · 荷园描边", group, (-3.2, 3.91), p.sx, p.sz, -0.112, red, cream)


def gold_relief():
    gold = mat("荷园 · 镜金", "ffc651", 0.213, 0.86, glow=0.07)
    rail = mat("字架 · 镀锌", "b7b8ac", 0.38, 0.59)
    for group, x, u, v, w, h in (
        (HE, -1.47, 671, 120, 221, 151),
        (YUAN, 1.47, 972, 120, 174, 137),
    ):
        sx = (1.32 if group is HE else 1.06) / w
        sz = 1.02 / h
        letter(
            "荷园 · 立体镀金字", group, (x - u * sx, 6.82 + v * sz), sx, sz, 0.09, gold
        )
        for dx in (-0.48, 0.48):
            box("挂字竖档", (x + dx, 0.167, 6.82), (0.024, 0.032, 1.03), rail, 0.002)
            for z in (6.15, 7.09):
                rod("挂耳", (x + dx, 0.183, z), (x + dx, 0.296, z), 0.012, rail, 12)
        for z in (6.15, 6.48, 6.83, 7.09):
            box("挂字横档", (x, 0.167, z), (0.936, 0.032, 0.022), rail, 0.002)


def hotpot(gold, dark):
    # 00:09–10. Copper chimney pot, overhead dishes and the small round seal.
    x = -3.81
    box("火锅海报", (x, -0.092, 2.8), (1.184, 0.024, 2.36), dark, 0.003)
    if "dining9" in posters.loaded:
        posters.place("hotpot", (x, -0.105, 2.80), 1.178, 2.35)
        # Keep the headline separate from the illustration, even in close-ups.
        label(
            "火锅海报 · 文案", "陪你一起", (x, -0.109, 3.84), 0.435, 0.10, gold, 0.0008
        )
        label(
            "火锅海报 · 文案",
            "大快朵颐的日子",
            (x, -0.109, 3.686),
            0.805,
            0.116,
            gold,
            0.0008,
        )
        seal = Print("火锅海报 · 印章", x - 0.592, 3.98, -0.107, 1.184, 2.36, 500, 1000)
        seal.oval(GOLD, 1, 73, 678, 58, 58)
        seal.oval(WHITE, 2, 73, 678, 53, 53)
        seal.draw()
        for s, v in [("麻辣", 660), ("鲜香", 697)]:
            label("火锅海报 · 印章", s, seal.point(73, v, 6), 0.15, 0.068, dark, 0.0008)
        return
    # A second camera sees the lower right behind the door curtain.
    print_area = ((x, -0.1049, 2.847), 1.178, 2.260)
    if posters.place("hotpot", *print_area, section=(0, 0, 1, 0.592)):
        posters.place("hotpot", *print_area, section=(0, 0.592, 0.72, 1))
        posters.place("hotpot_side", *print_area, section=(0.72, 0.592, 1, 1))
        return
    p = Print("火锅海报 · 铜锅与配菜", x - 0.592, 3.98, -0.104, 1.184, 2.36, 500, 1000)
    top = [(i, 200 + 30 * cos((i + 12) * 0.048)) for i in range(0, 501, 5)]
    base = [(i, 670 + 14 * sin(i * 0.06)) for i in range(500, -1, -5)]
    p.polygon(WHITE, 1, top + base, False)
    for i in (50, 166, 324, 447):
        p.line(WINE, 2, i, 212, i, 374, 3)
    p.line(WINE, 2, 0, 369, 500, 369, 3)
    for t in range(24):
        a = tau * t / 24
        p.line(
            FIRE,
            2,
            443 + 21 * cos(a),
            60 + 21 * sin(a),
            443 + 44 * cos(a),
            60 + 44 * sin(a),
            1.4,
        )
    for i in range(3):
        p.polygon(
            GOLD,
            2,
            [(33, 24 + i * 20), (57, 48 + i * 20), (33, 72 + i * 20), (9, 48 + i * 20)],
        )
        p.polygon(
            WINE,
            3,
            [
                (33, 30 + i * 20),
                (51, 48 + i * 20),
                (33, 66 + i * 20),
                (15, 48 + i * 20),
            ],
        )
    p.oval(INK, 4, 220, 616, 135, 44)
    plate(p, 423, 489, 71, 4, 3)
    p.polygon(CHILI, 6, [(139, 598), (162, 416), (275, 416), (305, 598)])
    p.oval(CHILI, 7, 219, 598, 86, 28)
    p.polygon(FIRE, 8, [(152, 585), (170, 414), (200, 421), (183, 590)])
    p.polygon(WINE, 8, [(221, 604), (214, 414), (244, 422), (264, 602)])
    for i, c in enumerate([INK, CHILI, FIRE, PEPPER, WINE]):
        p.oval(c, 9 + i, 219, 420 - 7 * i, 161 + 3 * i, 106 - 10 * i)
    p.oval(GOLD, 14, 219, 403, 186, 58)
    p.oval(INK, 15, 219, 405, 179, 50)
    p.oval(FIRE, 16, 219, 413, 169, 38)
    p.polygon(INK, 17, [(184, 278), (254, 278), (305, 422), (133, 422)])
    p.oval(INK, 18, 219, 422, 86, 15)
    p.polygon(WINE, 18, [(190, 280), (199, 280), (175, 422), (151, 417)])
    p.oval(JADE, 19, 219, 277, 35, 7)
    p.oval(INK, 20, 219, 278, 30, 5)
    for i in range(8):
        p.oval(PEPPER, 20 + i, 150 + i * 18, 640 + i * 4, 44, 20, -0.44)
        p.oval(BLUSH, 21 + i, 151 + i * 18, 635 + i * 4, 41, 4, -0.44)
    for i, (u, v, r) in enumerate(
        [(91, 874, 74), (243, 789, 76), (363, 884, 93), (469, 771, 30)]
    ):
        plate(p, u, v, r, 3, (5, 3, 0, 2)[i])
    p.oval(GOLD, 30, 77, 693, 67, 67)
    p.oval(WHITE, 31, 82, 690, 60, 60)
    p.draw()
    for s, v, w, h in [
        ("陪你一起", 57, 0.47, 0.102),
        ("大快朵颐的日子", 125, 0.84, 0.101),
    ]:
        label("火锅海报 · 文案", s, p.point(250, v, 35), w, h, gold, 0.0008)
    for s, v in [("麻辣", 668), ("鲜香", 715)]:
        label("火锅海报 · 印章", s, p.point(79, v, 35), 0.179, 0.08, dark, 0.0008)


def schedule(cream, yellow, wine):
    x = 3.81
    box("荷园 · 营业时间牌", (x, -0.092, 2.8), (1.184, 0.024, 2.36), wine, 0.003)
    p = Print("荷园 · 营业牌图形", x - 0.592, 3.98, -0.104, 1.184, 2.36, 400, 800)
    if not posters.place("hours", (x, -0.1049, 3.051), 1.178, 1.852):
        p.oval(WHITE, 1, 200, 138, 81, 81, n=56)
        p.oval(FOREST, 2, 196, 114, 37, 35, n=32)
        p.oval(WHITE, 3, 199, 115, 37, 34, n=32)
        for i in range(-2, 3):
            p.oval(JADE, 4, 188 + i * 6, 138, 3.3, 10, 0.42 * i)
        p.draw()
        green = mat("餐厅标识墨色", FOREST)
        for s, v, w, h in [
            ("荷 园", 114, 0.122, 0.046),
            ("荷园食堂", 166, 0.196, 0.044),
            ("HE YUAN CANTEEN", 187, 0.261, 0.019),
        ]:
            label("荷园 · 圆标", s, p.point(200, v, 7), w, h, green, 0.0007)
        for s, v, w in [("营 业 时 间", 285, 0.68), ("监督服务电话", 586, 0.86)]:
            label("营业时间牌 · 标题", s, p.point(200, v, 4), w, 0.128, yellow, 0.001)
        hours = (
            "早餐  06:30~09:30",
            "中餐  11:00~13:00",
            "晚餐  17:00~19:00",
            "宵夜  19:00~21:50",
        )
        for i, text in enumerate(hours):
            label(
                "营业时段",
                text,
                p.point(200, 351 + i * 47, 4),
                0.839,
                0.078,
                cream,
                0.001,
            )
    for i, role in enumerate(("经理电话", "主管电话")):
        label(
            "监督服务", role, p.point(87, 651 + i * 47, 4), 0.328, 0.074, cream, 0.001
        )
        # Preserve the visual spacing of each line without real phone digits.
        label(
            "隐去号码",
            "••• •••• ••••",
            p.point(255, 651 + i * 47, 4),
            0.514,
            0.031,
            cream,
            0.001,
        )

    z = 1.32
    box("禁烟标志", (x, -0.082, z), (0.285, 0.004, 0.132), cream, 0.002)
    box("禁烟红底", (x + 0.055, -0.085, z), (0.163, 0.002, 0.116), wine)
    label("禁烟文字", "禁止吸烟", (x + 0.055, -0.087, z), 0.14, 0.041, cream, 0.0009)
    circle = [
        (x - 0.081 + 0.044 * cos(tau * i / 24), -0.085, z + 0.044 * sin(tau * i / 24))
        for i in range(24)
    ]
    for a, b in zip(circle, circle[1:] + circle[:1]):
        rod("禁烟边线", a, b, 0.004, wine, 6)
    rod("禁烟横线", circle[9], circle[21], 0.004, wine, 8)
    rod(
        "禁烟烟支",
        (x - 0.109, -0.086, z - 0.007),
        (x - 0.053, -0.086, z - 0.007),
        0.004,
        wine,
        8,
    )


def build():
    cream = mat("标牌 · 白墨", WHITE)
    wine = mat("标牌 · 酒红", "731832", 0.53, noise=0.022)
    fascia(mat("标牌 · 荷红", "b31b39"), cream)
    gold_relief()
    hotpot(mat("标牌 · 浅金", GOLD), mat("标牌 · 深棕", "452a33"))
    schedule(cream, mat("标牌 · 黄墨", "ffdc21"), wine)
