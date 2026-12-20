# SPDX-License-Identifier: GPL-3.0-only
"""Precompute the district plan using Shapely >=2.1 outside Blender."""

import json, random, sys
from math import atan2
from pathlib import Path
import shapely as sh
from shapely import Polygon, LineString, Point, box

root = Path(__file__).resolve().parents[4]
g = json.loads((root / "src/campus/terrain74/inputs/geo/base.json").read_text("utf8"))
clip = box(-1520, -142, -764, 602)
rng = random.Random(1936)


def inside(r):
    return clip.contains(Point(r["center"]))


def poly(r):
    return Polygon(r["xy"], r.get("holes", [])).buffer(0)


lake = next(poly(r) for r in g["water"] if r["id"] == 613986283)
garden = next(poly(r) for r in g["land"] if r["id"] == 875393864)
blocks = {r["id"]: poly(r) for r in g["buildings"] if inside(r)}
roads = []
lines = []
walk = []
lights = []
trees = []
layers = []
for r in g["roads"]:
    l = LineString(r["xy"]).intersection(clip)
    if l.is_empty:
        continue
    width = r["width_m"]
    if width < 3.4:
        walk.append(l.buffer(width / 2, quad_segs=6))
        continue
    roads.append(l.buffer(width / 2, quad_segs=8))
    lines.append((l, width))
for pts, w in [
    (
        [
            (-1270, 64),
            (-1272, 45),
            (-1286, 29),
            (-1286, 9),
            (-1275, 6),
            (-1252, 5),
            (-1243, -5),
            (-1240, -32),
        ],
        1.4,
    ),
    ([(-1286, 14), (-1294, -18), (-1287, -34), (-1240, -32), (-1171, -36)], 1.05),
    ([(-1271, 41), (-1252, 32), (-1249, 16), (-1252, 5)], 1.05),
    ([(-1275, 6), (-1274, 11)], 1.9),
    ([(-1208, 53), (-1185, 53), (-1114, 60), (-1089, 62)], 3.4),
    ([(-1146, -3), (-1149, 56), (-1154, 116)], 2.25),
    ([(-1337, 224), (-1331, 198), (-1350, 188), (-1368, 186)], 1.45),
    ([(-1060, 380), (-1056, 361), (-1043, 347)], 1.35),
    ([(-1030, 284), (-1030, 290), (-990, 291), (-984, 281)], 1.25),
    ([(-1030, 293), (-1043, 301)], 1.3),
]:
    walk.append(LineString(pts).buffer(w))
road = sh.union_all(roads)
occupied = sh.union_all(list(blocks.values()))
pools = box(-1432, 130, -1369, 200)
sport = sh.union_all([poly(r) for r in g["sport"] if inside(r)] + [pools, box(-1440, 204, -1336, 376)])
apron = sh.union_all(
    [b.buffer(1.8, join_style=2) for b in blocks.values()]
    + [box(-1204, 28, -1094, 85), box(-1284, 7, -1263, 34), box(-1435, 127, -1365, 205)]
)
wood = sh.union_all(walk + [road.buffer(1.85), lake.buffer(3.4).difference(lake.buffer(1.3))])
from shapely.affinity import rotate

pits = sh.union_all(
    [
        rotate(box(x - a, y - b, x + a, y + b), t, origin=(x, y))
        for x, y, a, b, t in [
            (-1184.286, 53.326, 18.15, 9.2, 94.266),
            (-1113.754, 59.706, 16.55, 8.85, -85.723),
        ]
    ]
)
pits = sh.union_all([pits, box(-1085.8, 377.58, -1041.5, 391.4)])


def layer(k, z, geom):
    geom = geom.difference(pits)
    geom = sh.set_precision(geom.intersection(clip), 0.006)
    triangles = []
    for t in sh.constrained_delaunay_triangles(geom).geoms:
        a, b, c = list(t.exterior.coords)[:3]
        if t.area > 0.00005:
            triangles.append([a, b, c] if t.exterior.is_ccw else [a, c, b])
    layers.append([k, z, triangles])


layer("芝", -0.118, clip)
layer("沥青", -0.086, road)
layer("路缘", -0.028, road.buffer(0.24).difference(road))
layer("砖", -0.046, wood.difference(road).difference(lake))
layer("石", -0.067, apron.difference(road).difference(lake))
layer("岸", -0.031, lake.buffer(0.55).difference(lake))
layer("湖", -0.09, lake)
layer("藓", -0.101, garden)
islands = []
paint = []
for l, w in lines:
    for s in sh.get_parts(l):
        for i in range(2, int(s.length) - 1, 7):
            a = s.interpolate(i)
            b = s.interpolate(i + 1.75)
            t = atan2(b.y - a.y, b.x - a.x)
            if w >= 6 and road.boundary.distance(a) < w * 0.58:
                paint.append([a.x, a.y, t])
            if i % 35 == 2:
                q = sh.Point(
                    a.x - (b.y - a.y) / 1.75 * (w * 0.5 + 1.4), a.y + (b.x - a.x) / 1.75 * (w * 0.5 + 1.4)
                )
                if (
                    not occupied.intersects(q)
                    and road.distance(q) > 1
                    and sport.distance(q) > 1
                    and lake.distance(q) > 1
                ):
                    lights.append([q.x, q.y, t])
# Small residuals at the divided Huashan Road are planted, retaining both road traces.
for r in g["roads"]:
    if r["id"] in (613986269, 871201137):
        l = LineString(r["xy"])
        for i in range(0, int(l.length), 5):
            a = l.interpolate(i)
            b = l.interpolate(i + 1)
            t = atan2(b.y - a.y, b.x - a.x)
            q = sh.Point(a.x - (b.y - a.y) * 2.7, a.y + (b.x - a.x) * 2.7)
            if road.distance(q) > 0.48:
                islands.append([q.x, q.y, t])
exclude = sh.union_all(
    [
        road.buffer(3),
        wood.buffer(1.65),
        apron.buffer(1.2),
        sport.buffer(2),
        lake,
        box(-1290, -10, -1250, 40),
        box(-1192, 20, -1105, 94),
    ]
)
sh.prepare(exclude)
for x in range(-1600, -700, 9):
    for y in range(-224, 684, 9):
        a = x + rng.uniform(-3, 3)
        b = y + rng.uniform(-3, 3)
        if rng.random() > (0.6 if clip.contains(Point(a, b)) else 0.86) or sh.contains_xy(exclude, a, b):
            continue
        trees.append([round(a, 2), round(b, 2), round(rng.uniform(0.61, 1.31), 2)])
out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
(out / "plan.json").write_text(
    json.dumps(
        dict(layers=layers, paint=paint, trees=trees, lights=lights, islands=islands, blocks=list(blocks)),
        ensure_ascii=False,
    ),
    "utf8",
)
print(len(lines), len(blocks), len(trees), len(lights), len(islands))
