# SPDX-License-Identifier: GPL-3.0-only
"""Digitized in a 1400 px crop of the public survey. Run in ordinary Python with Shapely >=2.1."""

import json
import math
from pathlib import Path

from shapely import LineString, Point, Polygon, box, union_all
from shapely import constrained_delaunay_triangles as cdt

R = Path(__file__).parent
a = math.atan2(18, 399)


def xy(pt):
    u, v = (pt[0] - 790) / 9.74, (465 - pt[1]) / 9.74
    return [round(u * math.cos(a) - v * math.sin(a), 4), round(u * math.sin(a) + v * math.cos(a), 4)]


def curve(pts, n=6):
    p = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(p) - 2):
        for j in range(n):
            t = j / n
            out.append(
                [
                    0.5
                    * (
                        2 * b
                        + (-a + c) * t
                        + (2 * a - 5 * b + 4 * c - d) * t * t
                        + (-a + 3 * b - 3 * c + d) * t**3
                    )
                    for a, b, c, d in zip(*p[i - 1 : i + 3])
                ]
            )
    return out + [pts[-1]]


def lane(pts, width):
    return LineString(curve(pts)).buffer(width / 2)


def roundoff(g, r):
    return g.buffer(r).buffer(-r).simplify(0.37)


def polys(g):
    return [g] if g.geom_type == "Polygon" else [i for i in g.geoms if i.geom_type == "Polygon"]


data = []


def mesh(name, g, z, mat, edge=None):
    g = g.simplify(0.36)
    faces = []
    sides = []
    for po in polys(g):
        for f in cdt(po).geoms:
            faces.append([xy(p) for p in list(f.exterior.coords)[:3]])
        if edge:
            for line in [po.exterior, *po.interiors]:
                sides.append(list(map(xy, line.coords)))
    data.append([name, z, mat, faces, sides, edge])


def strip(name, pts, width, z, k):
    mesh(name, lane(pts, width), z, k)


west = [
    (5, -610),
    (135, -233),
    (188, -26),
    (208, 247),
    (177, 494),
    (125, 737),
    (62, 944),
    (-3, 1057),
    (-95, 1160),
    (-138, 1266),
    (-173, 1418),
    (-188, 1840),
]
south = [(840, 1084), (801, 1174), (690, 1364), (569, 1601), (534, 1837)]
main = roundoff(
    union_all(
        [
            lane(west, 115),
            box(-19, 1026, 2290, 1138),
            lane(south, 92),
            lane([(1054, 1101), (1146, 1195), (1275, 1353), (1253, 1458), (1105, 1746)], 46),
        ]
    ),
    104,
)
# The SW taper and northeast bent drive follow existing edges, not planned red boundaries.
court = roundoff(
    union_all(
        [
            lane([(774, 1087), (774, 920), (775, 811)], 91),
            lane(
                [
                    (768, 811),
                    (577, 803),
                    (506, 795),
                    (445, 752),
                    (430, 695),
                    (442, 364),
                    (450, 253),
                    (490, 218),
                    (636, 219),
                    (868, 229),
                    (1026, 245),
                    (1093, 292),
                    (1117, 360),
                    (1101, 614),
                    (1080, 724),
                    (1045, 776),
                    (988, 818),
                    (872, 820),
                    (767, 811),
                ],
                42,
            ),
            lane([(1020, 242), (1153, 246), (1204, 277), (1221, 327), (1203, 386), (1160, 467)], 42),
            Polygon(
                [
                    (1126, 489),
                    (1190, 491),
                    (1170, 579),
                    (1128, 715),
                    (1053, 824),
                    (997, 844),
                    (906, 841),
                    (942, 820),
                    (1038, 757),
                    (1088, 630),
                ]
            ),
            Polygon([(705, 788), (728, 755), (857, 758), (875, 810), (860, 848), (818, 878), (730, 877)]),
            Polygon([(816, 1029), (900, 1030), (915, 958), (817, 955)]),
        ]
    ),
    24,
)
drive = roundoff(main.union(court), 19)
walk = main.buffer(31).union(court.buffer(9))
plaza = Polygon(
    [
        (474, 512),
        (1104, 538),
        (1087, 699),
        (1012, 748),
        (872, 747),
        (854, 815),
        (698, 808),
        (688, 733),
        (502, 728),
        (465, 685),
    ]
)
island = Polygon([(362, 831), (582, 923), (580, 951), (493, 950), (443, 944), (388, 916), (350, 875)])
walk = walk.union(plaza).union(island).union(box(814, 850, 922, 966))
pond = Polygon(
    curve(
        [
            (10, 1567),
            (160, 1400),
            (314, 1280),
            (421, 1239),
            (523, 1255),
            (633, 1335),
            (570, 1511),
            (479, 1619),
            (235, 1695),
            (66, 1626),
            (10, 1567),
        ]
    )
).buffer(0)
mesh("01 紫薇路 · 玉泉南路与院内环道", drive, 0.012, "沥青")
mesh("02 人行道 · 南广场", walk.difference(drive.buffer(2)), 0.122, "石", "路缘")
mesh("03 路缘石", drive.buffer(2.2).difference(drive), 0.131, "路缘", "路缘")
mesh("04 塘岸", pond.buffer(5), 0.047, "岸")
mesh("05 水面", pond, 0.061, "湖")
# curb cuts at both accessible paths and entrance
mesh("06 门前通铺", Polygon([(681, 730), (881, 734), (867, 799), (699, 790)]), 0.136, "石", "路缘")
for i, (start, end) in enumerate([(281, 718), (951, 2250)]):
    for v in [1033, 1131]:
        for j in range(start, end, 58):
            if v == 1131 and 1010 < j < 1200:
                continue
            mesh("边线", box(j, v, j + 47, v + 1.5), 0.018, "斑马")
mesh("中心线", box(230, 1081, 2210, 1082.5), 0.019, "黄线")
for u in [293, 942]:
    for j in range(10):
        mesh("过街", box(u, 1038 + j * 9.5, u + 37, 1043 + j * 9.5), 0.023, "斑马")
for j in range(8):
    mesh("过街", box(743 + 10 * j, 1170, 748 + 10 * j, 1203), 0.021, "斑马")
for pts in (west[:6], west[8:], south[2:]):
    strip("弯道中心线", pts, 1.46, 0.021, "黄线")
for j in range(7):
    mesh("慢行提示", box(734 + j * 12, 934, 740 + j * 12, 942), 0.023, "黄线")
# original and reconstructed edges for QA / alignment
extent = box(-540, -520, 2080, 1730)
assert drive.geom_type == "Polygon" and drive.is_valid
assert all(
    drive.covers(Point(*pt))
    for pt in [
        (740, 1000),
        (774, 1082),
        (680, 1370),
        (122, 737),
        (443, 380),
        (1110, 320),
        (1160, 467),
        (610, 806),
    ]
)
(R / "site.json").write_text(json.dumps(data, separators=(",", ":")))
print(len(data), "groups", len(drive.interiors), "islands", round(drive.area / 9.74**2), "sq m road")
