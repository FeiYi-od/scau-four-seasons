# SPDX-License-Identifier: GPL-3.0-only
"""Refit the stone ribbon beside Yanshan residence 9, way 884012024.0.

The 27 m chord of face 80 runs 178 mm above the surveyed walk. The stone
and asphalt rims themselves follow the slope. Keep both, including the
small exposed end faces. This pass runs after the ordinary edge welds and
before packing them. It does not move a vertex on either neighbour.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from claims import reservations
from entrance_bake import Passage
from game_relief import ENGINE
from grade_breaks import crossing_errors, internal_errors
from grade_surface import Grade
from ground_edges import commands
from stair_paving import ASPHALT, CONCRETE
from survey import read

SIGNS = ENGINE / "src/content/roadOpenings.json"
HOST = ("cf5a2af8654481d1", 1)
WEST = ("ebc531eed754f266", 13)
# Fragment, original size, pre-fan size, original join stamp and the
# ordered source edges. Only the first row includes the replaced face.
RIMS = {
    HOST: (1, 455, 457, 1362771301, (80, 105, 104, 102, 101, 100, 99)),
    WEST: (11653, 190, 200, 702714970, (96, 95)),
    ("d2d8490dca668d91", 44): (1782, 18, 18, 78910257, (10, 11, 12, 13)),
    ("3e6549362686ab13", 0): (0, 20, 20, 1450122820, (8, 9, 10, 11)),
    ("3e6549362686ab13", 15): (1206, 23, 23, 631405556, (0, 1)),
}
SUPPORT = "81f61a9bc1cef1f2e96267b417cd168a4a995b05e08cec082cd85a346481cd95"
SOURCE = "db73387a40ce59ba6722f76692b14e35254f78a26ccbdde9d45a63e2792a37df"


def chain(edges):
    if not np.array_equal(edges[:-1, 1], edges[1:, 0]) or np.any(edges[:, 0, 0] >= edges[:, 1, 0]):
        raise ValueError("disconnected Yanshan curb")
    return np.vstack((edges[:, 0], edges[-1, 1]))


def strip(north, south):
    """Walk the two parent chains in their native 2 mm course. Start at
    the three vertical returns at the west point, finish at the 8 mm lip
    of the next stone. Splitting that straight side preserves pick pairs.
    """
    if len(north) != 11 or len(south) != 9 or not np.array_equal(north[[0, -1], ::2], south[[0, -1], ::2]):
        raise ValueError("unbounded Yanshan curb")
    a, b = north, south
    panels = [[a[0], b[0], a[1]], [a[1], b[0], b[1]], [a[1], b[1], a[2]]]
    i, j = 2, 1
    while i < 10 or j < 7:
        if j == 7 or (i < 10 and abs(a[i + 1, 0] - b[j, 0]) < abs(b[j + 1, 0] - a[i, 0])):
            panels.append([a[i], b[j], a[i + 1]])
            i += 1
        else:
            panels.append([a[i], b[j], b[j + 1]])
            j += 1
    mid = (a[-1] + b[-1]) // 2
    panels.extend([[b[7], b[8], mid], [b[7], mid, a[10]]])
    p = np.asarray(panels)
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    top, sides = n[3:-2], n[[0, 1, 2, -2, -1]]
    if (
        np.any(top[:, 1] <= 0)
        or np.any(np.hypot(top[:, 0], top[:, 2]) > 0.11 * top[:, 1])
        or np.any(sides[:, 1])
        or np.any(sides[:, 2] <= 0)
    ):
        raise ValueError("folded Yanshan curb")
    return p


def verify(p, parent, neighbours, grade):
    """The changed area is exactly the two open pockets less the old
    double-covered asphalt. The support is affine between 0.5 m breaks.
    """
    panels = sh.polygons(p[3:-2, :, ::2])
    new = sh.union_all(panels)
    old = sh.Polygon(parent[:, ::2])
    adjacent = sh.union_all(sh.polygons(neighbours[:, :, ::2]))
    if (
        not isinstance(new, sh.Polygon)
        or not new.is_valid
        or new.interiors
        or new.intersection(adjacent).area
        or (old - new - adjacent).area
        or sh.area(panels).sum() != new.area
        or sorted(sh.area(sh.get_parts(new - old))) != [56250, 285000]
        or (old - new).area != 213750
    ):
        raise ValueError("wrong Yanshan road footprint")

    # grade_breaks uses 2 m; evaluate in 4x space to include the road subgrid.
    def sample(xyz):
        return grade(xyz / 4) * 4

    t = p / 125
    peak = (
        max(
            abs(sample(t) - t[:, :, 1]).max(),
            crossing_errors(t, sample).max(),
            internal_errors(t[3:-2], sample).max(),
        )
        / 4
    )
    if not np.isfinite(peak) or peak > 0.010:
        raise ValueError("distant Yanshan road support")
    return round(float(peak) * 1000, 4)


def deltas(values, stride):
    a = np.asarray(values, dtype=np.int64).reshape(-1, stride)
    return dict(zip(np.cumsum(a[:, 0]) - 1, a[:, 1:]))


def bind(site, k, moves, sides):
    """Re-encode with the ordinary joiner, including all earlier commands."""
    ids = np.arange(site.start[k], site.start[k + 1])
    owner = np.full(len(ids), k)

    def encode(rows):
        if not rows:
            return 0, []
        return commands(
            np.array(list(rows)), np.array(list(rows.values())), ids, owner, site.ids, site.frames, site.faces
        )[k]

    a, shifts = encode(moves)
    b, joins = encode(sides)
    return [(65537 * a + b) & 0xFFFFFFFF, shifts, joins]


def bake(site, spec):
    blocks = {tuple(row[:2]): row for row in spec["groundEdges"] if tuple(row[:2]) in RIMS}
    taken = {tuple(row[:2]) for row in spec["fans"]}
    taken.update((b["page"], b["chunk"]) for b in spec["entries"]["blocks"])
    region = sh.box(-12, -628.3, 24, -627.9)
    if (
        blocks.keys() != RIMS.keys()
        or taken.intersection(RIMS)
        or any(
            region.intersects(sh.box(*c["bounds"])) or any(p in c["pages"] for p, _ in RIMS)
            for c in reservations()
        )
    ):
        raise ValueError("occupied Yanshan curb")
    colours = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 3, 4))
    digest = sha256()
    edges, pending = {}, []
    for key, (fragment, n, before, stamp, faces) in RIMS.items():
        row = blocks[key]
        k = site.index[key]
        band = int(key not in (HOST, WEST))
        scale = 1 if band else 4 if key == HOST else 2
        frame = site.frames[k]
        if (
            row[2:6] != [fragment, n, before, stamp]
            or site.blocks[k][2:5] != [band, fragment, n]
            or frame[4:] != [scale / 2000, before, False]
            or not np.array_equal(site.ids[site.rows(k)], np.arange(before))
        ):
            raise ValueError("changed Yanshan curb block")
        moves, sides = deltas(row[6], 2), deltas(row[7], 3)
        if bind(site, k, moves, sides) != row[5:]:
            raise ValueError("changed Yanshan join commands")
        for i in faces:
            _, at = site.face((*key, fragment, i))
            paint = CONCRETE if band or i == 80 else ASPHALT
            p = np.rint(site.faces[at]["p"].astype(float) * 2000).astype("<i4")
            digest.update(p.tobytes())
            if site.faces[at]["ink"].tolist() != paint or not np.all(colours[at] == paint) or 3 * i in sides:
                raise ValueError("protected Yanshan curb edge")
            for j in range(3):
                if 3 * i + j in moves:
                    if i == 80:
                        raise ValueError("changed Yanshan stone parent")
                    p[j, 1] += scale * moves[3 * i + j][0]
            edges[key, i] = p.astype(np.int64)
            if band:
                # The detail rim is four times finer. Let the original stone
                # own the last 0..1.5 mm down to the nearest lower L0 tick.
                lip = -(p[:2, 1] % 4)
                if np.any(lip):
                    sides[3 * i] = lip
        if band:
            pending.append((row, bind(site, k, moves, sides)))
    if digest.hexdigest() != SOURCE:
        raise ValueError("changed Yanshan curb source")
    parent = edges.pop((HOST, 80))
    road = chain(np.array([edges[key, i][1::-1] for key in (WEST, HOST) for i in RIMS[key][4] if i != 80]))
    walk = chain(np.array([p[:2] for (key, i), p in edges.items() if key not in (HOST, WEST)]))
    if np.any(road % 4) or np.any(walk[:, ::2] % 4) or np.any(parent % 4):
        raise ValueError("incompatible Yanshan curb lattice")
    panels = strip(walk // 4, road // 4)
    frame = site.meta["frame"]
    grade = Grade(site.capture, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    # Include every supporting half-metre vertex around the two openings.
    x, z = np.meshgrid(np.arange(-24, 49), [-1257, -1256, -1255])
    bed = grade(np.stack((x, x * 0, z), axis=-1) * 0.5)
    if sha256(np.rint(bed * 10000).astype("<i4").tobytes()).hexdigest() != SUPPORT:
        raise ValueError("changed Yanshan walk support")
    peak = verify(panels, parent // 4, np.array(list(edges.values())) / 4, grade)
    k = site.index[HOST]
    old = site.local(k, parent / 2000).ravel().tolist()
    patch = site.local(k, panels / 500).ravel().tolist()
    stamp = 2166136261
    for value in [*CONCRETE, *old, *patch]:
        stamp = ((stamp ^ value) * 16777619) & 0xFFFFFFFF
    fan = [*blocks[HOST][:5], len(panels) - 1, [], [[80, old, patch]]]
    return fan, [[*fan[:4], [[80, 0, stamp]]]], pending, blocks[HOST], peak


def fit(mesh, spec):
    fan, marks, pending, host, peak = bake(Passage(mesh), spec)
    if marks != read(SIGNS):
        raise ValueError("unverified Yanshan curb")
    count = sum((len(values[2]) - len(row[7])) // 3 for row, values in pending)
    for row, values in pending:
        row[5:] = values
    spec["fans"].append(fan)
    host[4] += fan[5]
    return {
        "way": "884012024.0",
        "parent": 80,
        "added": fan[5],
        "returns": count,
        "sealed": 1.365,
        "overlapRemoved": 0.855,
        "peakMm": peak,
    }
