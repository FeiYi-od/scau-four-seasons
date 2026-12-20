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


def mesh(name, g, z, mat, edge=None, grade=False):
    g = g.simplify(0.36)
    faces = []
    sides = []
    for po in polys(g):
        for f in cdt(po).geoms:
            points = list(f.exterior.coords)[:3]
            if grade:
                faces.append(
                    [
                        xy(p)
                        + [round(0.025 + 0.097 * min(1, max(0, (drive.distance(Point(p)) - 2) / 13)), 4)]
                        for p in points
                    ]
                )
            else:
                faces.append([xy(p) for p in points])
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
    (206, 255),
    (173, 494),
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
    69,
)
# The SW taper and northeast bent drive follow existing edges, not planned red boundaries.
court = roundoff(
    union_all(
        [
            lane([(774, 1087), (774, 920), (775, 811)], 91),
            lane(
                [
                    (769, 813),
                    (552, 801),
                    (489, 786),
                    (438, 744),
                    (429, 685),
                    (442, 373),
                    (451, 252),
                    (486, 218),
                    (642, 219),
                    (874, 229),
                    (1026, 245),
                    (1093, 292),
                    (1113, 360),
                    (1108, 614),
                    (1083, 722),
                    (1041, 782),
                    (983, 821),
                    (872, 820),
                    (767, 811),
                ],
                42,
            ),
            lane([(1026, 245), (1153, 246), (1204, 277), (1221, 327), (1203, 386), (1166, 462)], 42),
            Polygon(
                [
                    (1125, 505),
                    (1187, 507),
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
    3,
)
drive = main.union(court).union(roundoff(main.union(court), 19).intersection(box(654, 894, 997, 1088)))
# The northeast descent stops at a transverse wall and has no outlet to the eastern lane.
divider = Polygon([(1134, 458), (1182, 482), (1192, 486), (1190, 506), (1128, 504)])
drive = drive.difference(divider)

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
walk = walk.union(plaza).union(box(814, 850, 922, 966)).difference(island)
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
ped = walk.difference(drive.buffer(2))
cuts = union_all(
    [box(682, 735, 872, 877), box(277, 998, 337, 1167), box(935, 998, 986, 1169), box(683, 1166, 886, 1211)]
)
cross = cuts.difference(box(640, 730, 918, 888))
ramps = ped.intersection(cross).intersection(drive.buffer(15))
mesh("02 人行道 · 南广场", ped.difference(ramps), 0.122, "石", "路缘")
mesh("02b 过街缓坡", ramps, 0.122, "石", grade=True)
mesh("03 路缘石", drive.buffer(2).difference(drive).difference(cuts), 0.127, "路缘", "路缘")
mesh("03b 低路缘", drive.buffer(2).difference(drive).intersection(cuts), 0.025, "路缘", "路缘")
mesh("03c 东北端墙", divider, 0.86, "路缘", "石")
mesh("03d 西南绿岛", island, 0.105, "芝", "路缘")
mesh("04 塘岸", pond.buffer(5), 0.047, "岸")
mesh("05 水面", pond, 0.061, "湖")
# curb cuts at both accessible paths and entrance
mesh(
    "06 门前通铺",
    Polygon([(680, 729), (882, 737), (867, 778), (697, 776)]).difference(drive),
    0.133,
    "石",
    "路缘",
)
mesh("07 门前齐平过车铺面", box(698, 755, 862, 874).intersection(drive), 0.016, "石")
for i, (start, end) in enumerate([(281, 718), (951, 2250)]):
    for v in [1033, 1131]:
        for j in range(start, end, 58):
            if (
                (v == 1131 and (j + 47 > 681 and j < 913 or j + 47 > 1000 and j < 1217))
                or (j < 982 and j + 47 > 933)
                or (j < 339 and j + 47 > 287)
            ):
                continue
            mesh("边线", box(j, v, j + 47, v + 1.5), 0.018, "斑马")
for x1, x2 in [(341, 692), (990, 1043), (1208, 2210)]:
    mesh("中心线", box(x1, 1081, x2, 1082.5), 0.019, "黄线")
for u in [293, 942]:
    for j in range(10):
        mesh("过街", box(u, 1038 + j * 9.5, u + 37, 1043 + j * 9.5), 0.023, "斑马")
for j in range(8):
    mesh("过街", box(743 + 10 * j, 1170, 748 + 10 * j, 1203), 0.021, "斑马")
for pts in (west[:6], west[8:], south[2:]):
    strip("弯道中心线", pts, 1.46, 0.021, "黄线")
# No transverse yellow bars visible at the security gate.
# original and reconstructed edges for QA / alignment
extent = box(-540, -520, 2080, 1730)
assert drive.geom_type == "Polygon" and drive.is_valid and len(drive.interiors) == 1
assert not drive.intersects(Point(1157, 487))
assert all(
    drive.covers(Point(*pt))
    for pt in [
        (740, 1000),
        (774, 1082),
        (680, 1370),
        (122, 737),
        (443, 380),
        (1110, 320),
        (1164, 451),
        (610, 806),
    ]
)
(R / "site.json").write_text(json.dumps(data, separators=(",", ":")))
print(len(data), "groups", len(drive.interiors), "islands", round(drive.area / 9.74**2), "sq m road")
