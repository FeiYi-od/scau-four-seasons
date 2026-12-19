# SPDX-License-Identifier: GPL-3.0-only
"""Derived site geometry. Preprocessing with Python 3.10 and Shapely 2.1+.
Input polylines in metres from the diagram tagged 穗规划资源核实〔2024〕2638 号.
Keep the inner ring and its shared boundary with the campus drive unaltered."""

import json
import random
from math import hypot
from pathlib import Path

import shapely as sh
from shapely import LineString as Line
from shapely import Point, box
from shapely import Polygon as Poly
from shapely import union_all as U
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parent


def read(fn):
    return json.loads((ROOT / fn).read_text(encoding="utf-8-sig"))


L = read("lines.json")


def restore(v):
    return U([Poly([v["xy"][j] for j in f]) for f in v["faces"]])


S = {k: restore(v) for k, v in read("surfaces.json").items()}


def clean(g):
    return sh.set_precision(g.buffer(0), 0.001)


def parts(g):
    if g.is_empty:
        return
    if hasattr(g, "geoms"):
        for j in g.geoms:
            yield from parts(j)
    else:
        yield g


def shape(g):
    xy = []
    faces = []
    idx = {}
    for t in sh.constrained_delaunay_triangles(clean(g)).geoms:
        face = []
        for p in list(orient(t, 1).exterior.coords)[:3]:
            if p not in idx:
                idx[p] = len(xy)
                xy.append(p)
            face.append(idx[p])
        faces.append(face)
    return dict(xy=xy, faces=faces)


net = {"surface": {}, "lines": {}, "grooves": {}, "plants": {}}


def sheet(name, g):
    net["surface"][name] = shape(g)


def path(name, g, group="lines"):
    net[group][name] = [
        [[round(a, 4), round(b, 4)] for a, b in t.coords]
        for t in parts(g)
        if t.geom_type in ("LineString", "LinearRing") and t.length > 0.04
    ]


def seg(k):
    return Line(L[k])


def greens(k):
    return Poly(L[k]).buffer(0)


def rect(x, y, w, h):
    return box(x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def smooth(g, r):
    return g.buffer(-r).buffer(r)


def extended(g, xy, r=0.95):
    return g.union(Line(xy).buffer(r, join_style=1))


footprint = Poly([(-139, 64), (105, 64), (105, -97), (-33, -97), (-64, -60), (-139, 20)])
ring = S["ring"]
# Round short aprons at the two north openings. The diagram stops here.
aprons = U(
    [smooth(box(x, y - 3, x + w, y + 1.8), 1.28) for x, y, w in [(-4.76, 42.17, 9.29), (80.76, 45.17, 6.02)]]
)
ring = clean(ring.union(aprons))
gate1 = (-118.81, 27.15)
gate2 = (-110.09, 32.05)
wall = [gate1, (-117.19, 23.06), (-43.12, -60.05), (-21.58, -90.23), (-16.77, -97)]
# Keep the real mouth (~9 m) shared with the inner road. Widen on the inside
# of the turn toward the gate. The campus drive continues beyond the crop.
outer = Poly(
    [
        gate2,
        (-107.1, 27.44),
        (-105.3, 25.48),
        (-103.5, 24.29),
        (-102.6, 23.78),
        (-101.6, 23.04),
        (-100.16, 21.18),
        (-98.8, 18.98),
    ]
    + L["sw_ext"][14:]
    + [L["s_outer"][-1]]
    + L["s_ext"]
    + [(-0.94, -97)]
    + wall[::-1]
    + [(-139.6, 64), (-128.05, 64)]
).buffer(0)
outer = clean(outer.intersection(footprint).difference(ring))
drive = clean(U([ring, outer]))
assert drive.geom_type == "Polygon"
sheet("road", ring)
sheet("campus", outer)
sheet("land", footprint)
path("wall", Line(wall))
path("gateWing", Line([gate2, (-104.4, 35.24), (-98.5, 38.4), (-94.5, 39.4)]))
# Both covered crossings on the east side are open under the beams.
islands = U([S["mid_" + i] for i in ("s", "sw", "w", "n")])
sheet("islands", islands)
path("islands", islands.boundary)
cycles = clean(
    U(
        [
            Poly([L["sw_to_w"][-1]] + L["w_bike"] + [L["w_to_s"][0]]),
            Poly([L["n_east"][-1]] + L["e_bike"] + [(42.65, 17.39)]),
        ]
    ).difference(drive)
)
garage = box(-72.865, 14.242, -44.33, 21.31).difference(ring)
sheet("bikes", cycles)
sheet("ramp", garage)
# Courtyard paving follows the recesses and ambulance apron.
front = Poly(
    [(-54.02, -15.86), (-54.02, -17.0), (-52.8, -19.5), (-49.7, -24.47)]
    + L["w_to_s"][2:]
    + L["s_ambulance"]
    + L["s_drop"]
    + L["s_bays"]
    + L["s_east"]
    + [
        (36.7, 9.5),
        (35.1, 9.5),
        (35.1, -15.22),
        (-35.2, -15.22),
        (-35.2, 10.05),
        (-44.1, 10.05),
        (-44.1, -15.9),
    ]
).buffer(0)
front = clean(front.difference(drive))
sheet("court", front)
rear = Poly(
    [(-50.18, 9.01)]
    + L["n_garden_w"][::-1]
    + [(-14.4, 30.81), (-11.3, 18.43), (-10, 18.43), (-10, 20.4), (-8.5, 21.55), (7.25, 21.55), (11.95, 23.4)]
    + L["n_garden_e"][23:]
    + L["n_garden_e"][:21]
    + L["n_inner_e"]
    + [(36.7, 9.0)]
).buffer(0)
rear = clean(
    rear.difference(U([drive, front, garage, greens("n_rear_w"), greens("n_rear_e"), greens("n_garden_e")]))
)
east = U(
    [
        box(42.58, -20.32, 48.328, -15.9),
        box(42.6, -17.52, 53.69, -15.51),
        box(51.9, -15.85, 53.69, -5.5),
        box(52.0, -6.86, 60, -5.5),
        box(42.55, -16.01, 44.04, 10.75),
        box(42.55, 9.06, 64.36, 10.83),
    ]
)
east = clean(east.difference(U([drive, front, cycles, S["walk_e"]])))
sheet("equipment", east)
# Close the SE path at the frame. Do not drive it across the lawn.
paths = U(
    [
        S["walk_s"],
        S["walk_sw"],
        S["walk_e"],
        Poly([(-10.591, -85.804), (-6.327, -84.525), (4.26, -97), (-0.94, -97)]),
    ]
)
paths = extended(
    paths,
    [
        (17.2, -73.02),
        (16.27, -76.4),
        (15.08, -77.5),
        (12, -78.66),
        (9.4, -79.75),
        (7.05, -81.42),
        (4.53, -84.6),
        (-1.55, -92.1),
    ],
    1.094,
)
paths = clean(paths.difference(U([drive, east, cycles])))
sheet("walks", paths)
sheet("rear", rear)
# Stone sets in the photo have darker bands at the bays.
bands = U(
    [
        box(i - w / 2, -30, i + w / 2, -20.35)
        for i, w in [
            (-52, 1),
            (-48.2, 0.55),
            (-36, 1.5),
            (-27, 0.47),
            (-21.55, 1.8),
            (-17.3, 1.8),
            (-13.52, 0.75),
            (-6.2, 0.75),
            (6.2, 0.75),
            (13.52, 0.75),
            (17.3, 1.84),
            (21.55, 1.84),
            (27, 0.47),
            (36, 1.5),
        ]
    ]
)
sheet("bands", front.intersection(bands))


# All cuts are clipped back to the paved area.
def grid(key, g, step, d):
    x, y, X, Y = g.bounds
    h = g.buffer(-0.045)
    lines = [Line([(i * step, y - 1), (i * step, Y + 1)]) for i in range(int(x / step) - 1, int(X / step) + 2)]
    lines += [Line([(x - 1, i * d), (X + 1, i * d)]) for i in range(int(y / d) - 1, int(Y / d) + 2)]
    path(
        key,
        sh.MultiLineString([t for e in lines for t in parts(e.intersection(h)) if t.geom_type == "LineString"]),
        "grooves",
    )


grid("court", front, 0.885, 0.592)
grid("walks", paths, 0.68, 0.48)
grid("back", rear, 1.13, 0.84)
grid("east", east, 0.9, 0.7)
# Kerbs are interrupted at the SW throat, garage, cycle entrances, crossing
# ramps and the two short north aprons. The island boundaries are separate.
gaps = U(
    [
        cycles.buffer(0.12),
        garage.buffer(0.07),
        islands.buffer(0.09),
        rect(-12.96, -29.31, 3.7, 1.1),
        rect(12.96, -29.31, 3.7, 1.1),
        rect(-12.96, -35.28, 3.7, 1),
        rect(12.96, -35.28, 3.7, 1),
        box(-32, -30, 27, -24),
        box(-56, -28, -43, -16),
        box(-72, 25, -17, 31),
        box(12, 24, 28, 31),
        box(52, 25, 82, 31),
        box(-15, 16, 12, 23),
        box(-16, 17, -10, 31),
        box(83.9, 30.5, 87.1, 33.7),
    ]
)
kerb = ring.boundary.difference(U([gaps, outer.buffer(0.1)]))
path("curb", kerb)
path(
    "outerCurb",
    outer.boundary.difference(U([ring.buffer(0.2), footprint.boundary.buffer(0.1), Line(wall).buffer(0.45)])),
)
path(
    "walkCurb",
    paths.boundary.difference(
        U([drive.buffer(0.1), footprint.boundary.buffer(0.1), cycles.buffer(0.05), east.buffer(0.05)])
    ),
)
path("cycles", cycles.boundary.difference(drive.buffer(0.12)))
path("rear", rear.boundary.difference(U([drive.buffer(0.07), box(-60, 8.5, 38, 9.6), front.buffer(0.12)])))
# Narrow continuous white edge paint visible along the western drive.
white = ring.buffer(-0.225, quad_segs=4).boundary.intersection(
    U([box(-84, -50, -31, 14), box(-31, -42, 44, -21), box(35, -23, 45, 9)])
)
white = white.difference(
    U(
        [
            cycles.buffer(0.37),
            Line([L["s_outer"][-1], L["sw_ext"][-1]]).buffer(0.62),
            box(-31.5, -30.11, -14.91, -24),
            box(14.95, -30.11, 26.94, -24),
            rect(0, -32.4, 8.9, 5.5),
        ]
    )
)
path("white", white)
path("islePaint", S["mid_s"].buffer(0.18).boundary)
# Bike and vehicle zones, gutter stone on quiet edges.
sheet("gutters", ring.difference(ring.buffer(-0.152)).difference(gaps).difference(outer.buffer(0.1)))
sheet(
    "campusEdge",
    outer.difference(outer.buffer(-0.4)).difference(U([ring.buffer(0.25), footprint.boundary.buffer(0.65)])),
)
sheet("campusWalk", drive.intersection(Line(wall).buffer(1.27)))

# Outside the long splitter is a paved pedestrian strip. The west edge
# outside the cadastral drawing is a contextual interpolation.
side = Poly(
    [(-102.6, 23.78), (-101.6, 23.04), (-100.16, 21.18), (-98.8, 18.98)]
    + L["sw_ext"][14:]
    + L["island_w"][:3][::-1]
    + [
        (-69.899, -10.874),
        (-76.659, -2.997),
        (-91.095, 13.644),
        (-93.707, 17.238),
        (-94.523, 19.02),
        (-95.59, 25.87),
        (-94.64, 30.6),
        (-93.9, 33.8),
        (-94.56, 39.36),
        (-98.5, 38.4),
        (-104.4, 35.24),
        gate2,
        (-107.1, 27.44),
        (-105.3, 25.48),
        (-103.5, 24.29),
    ]
).buffer(0)
side = clean(side.difference(U([drive, islands])))
sheet("westwalk", side)
path("westwalk", side.boundary.difference(U([drive.buffer(0.13), islands.buffer(0.17)])))
grid("westwalk", side, 0.91, 0.63)
# Tree centres and ground tufts exclude the paths and asphalt by construction.
avoid = U(
    [
        drive,
        paths,
        side,
        islands,
        cycles,
        garage,
        front,
        east,
        rear,
        box(-54.8, -16.7, 62.85, 9.57),
        box(-4.5, -45, 4.5, -39),
        Line(wall).buffer(0.58),
        box(-112, 29, -94, 40),
    ]
)
safe = footprint.buffer(-0.79).difference(avoid.buffer(0.69))
sh.prepare(safe)
rng = random.Random(36372)
rd = rng.uniform


def put(seq, x, y, sc):
    if safe.contains(Point(x, y)):
        seq.append([round(x, 3), round(y, 3), round(sc, 3)])


trees = []
palms = []
bush = []
grass = []
pebble = []
for x, y in [
    (-35, -47.65),
    (-31.1, -43.9),
    (-26.5, -40.2),
    (-23.9, -38.35),
    (-19.2, -37.8),
    (-11.2, -37.9),
    (9.7, -38.2),
    (15.8, -37.8),
    (22.5, -37.8),
    (26.8, -38.04),
    (35.2, -35.69),
]:
    put(palms, x, y, rd(0.82, 1.09))
for y in (42, 49, 57.5, 62):
    for x in range(-128, 104, 6):
        put(trees, x + rd(-1.8, 1.8), y + rd(-1.8, 1.8), rd(1.13, 2.28) if y > 43 else rd(0.83, 1.35))
for x, y in [
    (-51, 11),
    (-32, 15),
    (-25, 21),
    (-19, 20),
    (-17, 12),
    (-3, 13),
    (16, 12.5),
    (21, 21),
    (31, 21),
    (-74, 3),
    (-74, 21),
    (-83, 31),
    (-90, 27.2),
    (47, -29),
    (37, -41),
    (41, -34),
    (49, -22),
    (54, -17),
    (68, 9),
    (-91, 20),
    (-89, 12),
    (-86, 5),
    (-78, 1),
    (-73, -6),
    (-74, -19),
    (-23.6, -48),
    (-16.2, -55),
    (11.6, -53),
    (15, -55),
    (27, -54),
]:
    put(trees, x, y, rd(0.58, 1.11))
for i in range(485):
    x = rd(-139, 104)
    y = rd(-96, 40)
    if x < 45 and y < -32 and x > -0.897 * y - 78:
        continue
    if x < 45 and x > -88 and y > -31:
        continue
    if any(hypot(x - u, y - v) < 5.2 for u, v, _ in trees):
        continue
    put(trees, x, y, rd(0.73, 1.76) if x > 55 or y > 16 else rd(0.48, 1.16))
for i in range(935):
    x = rd(-138, 105)
    y = rd(-96, 61)
    if -8 < x < 5 and y < -34:
        continue
    put(bush, x, y, rd(0.4, 1.14))
for i in range(421):
    x = rd(-48, 45)
    y = rd(-91, -35)
    if i % 11 == 0:
        put(pebble, x, y, rd(0.3, 0.9))
    else:
        put(grass, x, y, rd(0.37, 0.78))
net["plants"] = dict(trees=trees, palms=palms, bush=bush, grass=grass, pebble=pebble)
assert ring.intersection(outer).length > 8.99
assert ring.contains(Line([(39.64, -21), (39.64, 23)]).buffer(1.28))
assert ring.disjoint(box(-42, -17, -37, 11))
assert not any(drive.intersection(q).area > 0.03 for q in (front, rear, paths, cycles, side))
if __name__ == "__main__":
    (ROOT / "out").mkdir(exist_ok=True)
    (ROOT / "out" / "network.json").write_text(json.dumps(net, separators=(",", ":")), encoding="utf8")
    print(
        "Inner asphalt m2",
        round(ring.area, 2),
        "connection m",
        round(ring.intersection(outer).length, 3),
        "trees",
        len(trees),
        "palms",
        len(palms),
    )
