# SPDX-License-Identifier: GPL-3.0-only
"""Separate the covered bed of Engineering 33 from the walking surface.

At 165 m one step of a 24-bit depth buffer at the campus camera's 55 mm
near plane is about 29.5 mm. Work on the original 2 mm turf lattice.
Keep all corners touching exposed soil and every non-turf material fixed.
"""
from collections import defaultdict
from hashlib import sha256

import numpy as np
import paving_profiles
import paving_soil
import shapely as sh
from lawn_faces import SCALE, Lawn
from rim_geometry import Unbound
from songshan_lawn import TURF, moves
from stair_paving import contact_cells
from survey import read

KEY = ("47e72438f3984a44", 11)
FRAGMENT = 9370
PROFILE = "a021cf185c6280092baa2d8b5e15da78acd11899036362d8a7173c3733ece85c"
WEST = "a90c1d484ed46f7daf4e86db8acd2905177bf85a2943bd6ededde50349486927"
PARENTS = "d1cbd90bc545fa15687720aa985d0031d689af9603f9c45e297f89d7627a9cec"
FITTED = "df8869c9b415099108fd33ff60a28b73dd7fb30fb04dc41ba062b0fd95758b95"
UNITS = 500
DEPTH = 0.032


def western_edge(shape, west_line):
    """A signed filled shoulder may share an edge but not area with #21 or #551."""
    points = np.asarray(west_line)
    if (
        points.shape != (7, 2)
        or points.dtype.kind != "i"
        or np.max(np.abs(points)) >= 2**30
        or sha256(points.astype("<i4").tobytes()).hexdigest() != WEST
    ):
        raise Unbound("changed Engineering 33 west return")
    strip = sh.Polygon(points.astype("i8") * (SCALE // 1000))
    if not strip.is_valid or not shape.touches(strip) or shape.boundary.intersection(strip).length <= 0:
        raise Unbound("detached or doubled Engineering 33 west return")
    return shape.union(strip)


def footprint(site, spec, west_line):
    # The signed profile is executed at seal, after the ground-edge pass.
    # Replay its source Y adjustments here, before accepting the footprint.
    (row,) = (r for r in read(paving_profiles.CATALOGUE) if r["site"] == "engineering-33")
    keys = [(p, k, i) for p, k, faces in row["blocks"] for i in faces]
    tape = paving_profiles.inventory(site.capture, keys)
    lookup = {tag: i for i, tag in enumerate(keys)}
    owners = {k[:2] for k in keys}
    for page, chunk, _, _, _, _, shifts, _ in spec["groundEdges"]:
        if (page, chunk) not in owners:
            continue
        step = round(site.frames[site.index[page, chunk]][4] * SCALE)
        for corner, shift in moves(shifts, 2):
            i = lookup.get((page, chunk, corner // 3))
            if i is not None:
                tape.p[i, corner % 3, 1] += step * shift
    if row["sha256"] != PROFILE or paving_profiles.ledger(tape, range(len(keys))) != PROFILE:
        raise Unbound("changed Engineering 33 paving")
    tops = tape.p[:, :, ::2]
    if np.any(paving_profiles.normal(tops) <= 0):
        raise Unbound("inverted Engineering 33 paving")
    # Keep the old 491/492 underneath. Neither original face authorises
    # a new drop, only the footprint of the current contiguous upper path.
    shape = western_edge(sh.union_all(sh.polygons(tops)), west_line)
    zone = shape.intersection(sh.box(*(np.asarray(row["box"]) * SCALE)))
    if any(p in tape.reserved for p, _ in owners) or len(tape.zones.query(zone, predicate="intersects")):
        raise Unbound("reserved Engineering 33 lawn")
    if sh.intersects_xy(zone, *(site.forest[:, [0, 2]] * SCALE).T).any():
        raise Unbound("tree station in Engineering 33 lawn")
    tape.check(tape.p.reshape(-1, 3))
    return zone


def lower(soil, grass, zone, grade):
    """Resolve only complete closed rings underneath the measured tops.

    All input triangles use signed integer world coordinates at 500/m.
    Protect the entire triangle if even a sliver of it is exposed. Ring
    continuity is checked in XYZ so overlapping levels cannot be welded.
    """
    xy = soil[:, :, ::2] * (SCALE // UNITS)
    candidates = grass & (paving_profiles.normal(xy) > 0)
    covered = np.zeros(len(soil), dtype=bool)
    covered[candidates] = sh.covers(zone, sh.polygons(xy[candidates]))
    if not covered.any():
        raise Unbound("missing covered turf")
    # Paving profiles rise to (or above) the dry bed at their stations.
    # Use that same continuous survey for the hidden layer, independent
    # of any later subdivision of the top or addition of vertical returns.
    # The outer cell around the input prevents the projection's query box
    # from being mistaken for a real verge. Cover is checked separately.
    source = soil[covered]
    metres = source / UNITS
    margin = np.array([.5, 0, .5])
    cells = contact_cells(grade, np.vstack((metres - margin, metres + margin)))
    cells[:, :, 1] -= DEPTH - paving_soil.CLEARANCE
    proposal = paving_soil.prepare(cells, source, grade, UNITS).solve()
    held = set(map(tuple, xy[~covered].reshape(-1, 2)))
    rings = defaultdict(list)
    for tri in source:
        for j, p in enumerate(tri):
            rings[tuple(p)].append((tuple(tri[j - 1]), tuple(tri[(j + 1) % 3])))
    changes = {}
    for p, q in zip(source.reshape(-1, 3), proposal.reshape(-1, 3), strict=True):
        if p[1] == q[1] or tuple(p[::2] * (SCALE // UNITS)) in held:
            continue
        key = tuple(p)
        if key not in changes:
            # A balanced pair of disjoint loops is still a non-manifold
            # vertex. Consume one circuit, rejecting lost or doubled edges.
            chain = dict(rings[key])
            start = cursor = rings[key][0][0]
            if len(chain) < 3 or len(chain) != len(rings[key]):
                raise Unbound("open Engineering 33 turf ring")
            while cursor in chain:
                cursor = chain.pop(cursor)
            if cursor != start or chain:
                raise Unbound("open Engineering 33 turf ring")
        if changes.setdefault(key, q[1]) != q[1] or q[1] >= p[1]:
            raise Unbound("inconsistent Engineering 33 station")
    result = soil.copy()
    for v in result.reshape(-1, 3):
        v[1] = changes.get(tuple(v), v[1])
    moved = np.any(result != soil, axis=(1, 2))
    if np.any(moved & ~covered):
        raise Unbound("exposed turf would move")
    if changes:
        stations = np.array(list(changes)) / UNITS
        clearance = grade(stations) - np.array(list(changes.values())) / UNITS
        if clearance.min() < DEPTH - 1e-8 or clearance.max() > .040 + 1e-8:
            raise Unbound("Engineering 33 turf exceeds bedding depth")
    return result, moved, len(changes)


def fit(site, spec, grade, west_line):
    zone = footprint(site, spec, west_line)
    slot = site.index[KEY]
    span = site.rows(slot)
    frame = site.frames[slot]
    if frame[4] != 1 / UNITS:
        raise Unbound("changed Engineering 33 lattice")
    rows = site.faces[span]
    soil = np.rint(rows["p"].astype(float) * UNITS).astype("i8")
    grass = np.all(rows["ink"] == TURF, axis=1)
    after, moved, count = lower(soil, grass, zone, grade)
    ids = site.ids[span][moved].astype(int)
    stamp = sha256(np.c_[ids, after[moved].reshape(-1, 9)].astype("<i4").tobytes()).hexdigest()
    if stamp != FITTED:
        raise Unbound("changed Engineering 33 controls")
    lawn = Lawn(site, spec, KEY, (FRAGMENT, ids.tolist(), (), PARENTS))
    for face, tri in zip(ids, after[moved], strict=True):
        lawn.panels[int(face)] = tri[None] * (SCALE // UNITS)
    if lawn.finish(None):
        raise Unbound("unexpected Engineering 33 split")
    lawn.commit(spec)
    return {"corners": count, "parents": len(ids), "added": 0}
