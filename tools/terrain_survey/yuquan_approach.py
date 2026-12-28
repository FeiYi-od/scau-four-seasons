# SPDX-License-Identifier: GPL-3.0-only
"""Rejoin the two original asphalt aprons of the Yuquan Road crossing.

The visible asphalt is sampled and signed here. The engine's half-metre
road refinement dips at the joint even between two correct dry grid nodes.
End each short contact strip on that same refined bed beyond the hollow.
"""

import json
from hashlib import sha256

import numpy as np
import shapely as sh
from grade_surface import Grade
from poyang_deck import normal
from review_plantings import planes
from street_clearance import constraints

SOURCE = "src/campus/terrain743/roads74.py#road"
PAGE = "50be594b8b6b083f"
ROAD = [121, 123, 119, 5]
# Shared asphalt corners in cm XZ, millimetre elevation and lift. Solve
# against the actual intersecting deck triangles. The south approach uses
# five corners and the north uses six, including the buried ends of faces
# extending beneath the slab. Outside vertices are never repositioned.
SOUTH = (
    (-44500, -19700, -1184, 10),
    (-44260, -19690, -1258, 96),
    (-44070, -20010, -1284, 38),
    (-43860, -19530, -1108, 8),
    (-43825, -19910, -1218, 16),
)
NORTH = (
    (-44270, -23720, -222, 44),
    (-44080, -23595, -266, 64),
    (-44030, -23575, -276, 44),
    (-43980, -23620, -278, 58),
    (-43850, -23600, -288, 68),
    (-43550, -23620, -248, 14),
)
SIGNED = {
    "855268106": "0d27c0f2880a7766f5139eae86294daba1967efed49dc184dd6a6526e18a4bd7",
    "188246586": "6f1b2aed35d8ee019011340a3a45b4c949a6c29a2c88a0f90189513a9212caf6",
}


def changes(site, key, points, selection, refs):
    road = points.copy()
    for x, z, old, shift in selection:
        match = np.max(abs(points - [x * 0.01, old * 0.001, z * 0.01]), axis=2) < 0.0001
        if not match.any():
            raise ValueError("Missing Yuquan asphalt corner")
        road[:, :, 1][match] += shift * 0.001
    changed = np.flatnonzero((road[:, :, 1] != points[:, :, 1]).any(1))
    rows = []
    signatures = []
    for j in changed:
        i, index = refs[j]
        face = int(site.ids[index])
        page, chunk, _, frag, _, _ = site.blocks[i]
        old, ink = site.sample(i, index)
        if int(site.faces[index]["face"]) != face or ink != ROAD:
            raise ValueError("Unpaired Yuquan asphalt")
        address = [page, chunk, frag, face]
        signatures.append([*address, old, ink])
        rows.append([*address, old, site.local(i, road[j]).ravel().tolist()])
    if sha256(json.dumps(sorted(signatures), separators=(",", ":")).encode()).hexdigest() != SIGNED[key]:
        raise ValueError("Changed Yuquan road surface")
    return road, rows


def strip(south, road, grade, deck):
    # The signed full-width ends span 9.20 x .60 m. Integer multiples of
    # (.46,.03) lie on their actual edges, including after cm packing.
    # At the north-east corner the pavement narrows. Stop at +6 there.
    x, z, distance, sign = (-441.5, -196.6, 5, 1) if south else (-439.1, -236.8, 3, -1)
    h = np.arange(-8, 9 if south else 7, 2)

    def row(t):
        return np.c_[x + 0.46 * h - 0.03 * sign * t, np.zeros(len(h)), z + 0.03 * h + 0.46 * sign * t]

    start, mid, last = row(0), row(2 if south else 1), row(distance)
    walk = sh.Polygon(np.stack([start[0], start[-1], last[-1], last[0]])[:, ::2])
    paving = sh.polygons(road[:, :, ::2])
    near = sh.intersects(paving, walk)
    if sh.area(walk.difference(sh.union_all(paving[near]))) > 1.0e-7:
        raise ValueError("Yuquan approach outside asphalt")
    # Interpolate the exact three centi-metre bearing points of the
    # contact sheet, including the shared centre. Do not duplicate it.
    span = np.unique(deck.reshape(-1, 3), axis=0)
    seam = span[abs(span[:, 2] - z) < 0.31]
    if len(seam) != 3 or np.max(abs(seam[:, 0] - [x - 4.6, x, x + 4.6])) > 0.0001:
        raise ValueError("Missing Yuquan approaches")
    start[:, 1] = np.interp(h, [-10, 0, 10], np.rint(seam[:, 1] * 100) * 0.01)
    last[:, 1] = grade(last)
    ii, j = sh.STRtree(paving).query(sh.points(mid[:, ::2]), predicate="intersects")
    mid[:, 1] = -np.inf
    np.maximum.at(mid[:, 1], ii, (planes(road)[j] * np.c_[mid[ii][:, ::2], np.ones(len(j))]).sum(1))
    if not np.isfinite(mid).all():
        raise ValueError("Yuquan asphalt hole")
    mid[:, 1] = np.maximum(mid[:, 1], grade(mid))
    pts = np.stack([start, mid, last])
    cells = np.stack([pts[:-1, :-1], pts[1:, :-1], pts[:-1, 1:], pts[1:, 1:]], axis=2)
    triangles = cells[:, :, [0, 1, 2, 2, 1, 3]].reshape(-1, 3, 3)
    if not south:
        triangles = triangles[:, ::-1].copy()
    contact = np.round(triangles, 2)
    n = np.cross(contact[:, 1] - contact[:, 0], contact[:, 2] - contact[:, 0])
    # roads74.road bounds the original drive gradient to 8.15 percent.
    if np.any(np.linalg.norm(n[:, ::2], axis=1) > n[:, 1] * 0.0815):
        raise ValueError("Steep Yuquan approach")
    _, gap, _ = constraints(road[near], contact)
    if not len(gap) or not np.isfinite(gap).all() or abs(gap).max() > 0.03:
        raise ValueError("Yuquan approach does not match the road " + str((gap.min(), gap.max())))
    return triangles


def approaches(site, plan):
    i = site.index[PAGE, 9]
    if site.blocks[i][2:5] != [0, 5006, 785] or site.frames[i][4] != 0.002:
        raise ValueError("Changed Yuquan road page")
    span = site.rows(i)
    local = site.faces[span]
    active = (local["ink"] == ROAD).all(1) & (normal(local["p"]) > 1.0e-6)
    refs = [(i, j) for j in np.flatnonzero(active) + span.start]
    points = site.faces[[j for _, j in refs]]["p"].astype(float)
    f = site.meta["frame"]
    grid = site.grid.copy()
    for j, _, value in plan["coarse"]:
        grid[j] = value
    grade = Grade(site.capture, f, grid.reshape(f["rows"], f["cols"]))
    deck = plan["triangles"]
    parts = []
    for south, key, anchor, selection in [(True, "855268106", 311, SOUTH), (False, "188246586", 604, NORTH)]:
        road, edits = changes(site, key, points, selection, refs)
        _, clearance, _ = constraints(road, deck)
        if not len(clearance) or not np.isfinite(clearance).all() or clearance.min() < 0.009:
            raise ValueError("Asphalt intersects Yuquan deck")
        parts.append(
            {
                "host": plan["host"],
                "key": key,
                "source": SOURCE,
                "anchor": [PAGE, 9, 5006, anchor],
                "triangles": strip(south, road, grade, deck),
                "terrain": edits,
            }
        )
    return parts


# Paired half-edges in the WSP authoring capture. The generic ground join
# correctly excludes the changed faces above. Keep three original returns
# and close the two new gaps; do not skirt any other edge on the page.
EDGES = (
    (287, 1, ["f47ebf994c5be943", 5, 306, 1], 0),
    (310, 0, [PAGE, 11, 5799, 151], 1),
    (605, 0, [PAGE, 9, 5006, 540], 1),
    (606, 2, [PAGE, 9, 5006, 539], 0),
    (731, 1, [PAGE, 9, 5006, 547], 0),
)
NEIGHBOURS = "f187fbb139d279f72f966fd648e341c35acc8a9e965a36daff6be921881c2646"


def join(a, b, colour):
    """Close two opposing WSP edges on a millimetre lattice."""
    if not np.array_equal(a[:, ::2], b[::-1, ::2]):
        raise ValueError("Separated Yuquan boundary")
    delta = b[::-1, 1] - a[:, 1]
    if max(abs(delta)) > 50 or delta.prod() < 0 or not delta.any():
        raise ValueError("Changed Yuquan edge height")
    span = np.stack([a[0], b[1], a[1], b[0]])
    return [(span[index] * 0.001, colour) for i, index in enumerate(([0, 1, 2], [3, 2, 1])) if delta[i]]


def edge_panels(site, parts):
    faces = {item[3]: item[5] for part in parts for item in part["terrain"]}

    def mm(i, raw, edge):
        _, x, y, z, step, *_ = site.frames[i]
        xyz = (np.array(raw).reshape(3, 3) * step + [x, y, z])[[edge, (edge + 1) % 3]]
        return np.rint(xyz * 1000).astype(int)

    stamp = []
    south, north = [], []
    for face, corner, address, edge in EDGES:
        i, index = site.face(address)
        p, ink = site.sample(i, index)
        stamp.append([address, p, ink])
        a = mm(i, p, edge)
        b = mm(site.index[PAGE, 9], faces[face], corner)
        (south if face < 600 else north).extend(join(a, b, ink))
    if sha256(json.dumps(stamp, separators=(",", ":")).encode()).hexdigest() != NEIGHBOURS or (
        len(south),
        len(north),
    ) != (2, 4):
        raise ValueError("Changed Yuquan neighbours")
    return south, north


def crossing(site):
    import yuquan_deck

    plate = yuquan_deck.bridge(site)
    parts = approaches(site, plate)
    south, north = edge_panels(site, parts)
    # The southern joint uses a 1 mm asphalt return. Retain it on the
    # original precise page instead of rounding it off on the 2 mm slab.
    parts[0]["apronAnchor"] = [PAGE, 11, 5799, 151]
    parts[0]["apron"] = south
    plate["apron"].extend(north)
    return [plate, *parts]
