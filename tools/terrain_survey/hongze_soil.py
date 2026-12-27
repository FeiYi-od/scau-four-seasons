# SPDX-License-Identifier: GPL-3.0-only
"""Hongze Road 18. Clear the asphalt and both stone bands beside the west stair."""
from hashlib import sha256

import numpy as np
import shapely as sh
import paving_profiles as profiles
from claims import reservations
from hongze_slope import FACES as TREE, KEY
from lawn_faces import Lawn, SCALE
from paving_soil import prepare, top
from review_plantings import planes
from rim_geometry import Unbound
from scipy.spatial import Delaunay
from songshan_lawn import TURF
from stair_paving import contact_cells
from survey import read

SITE = "hongze-18"
TOP = "c9b70c81a81a5de6fe5c42c82d1fc06a4e1e74117808935b4448264c7582bb2f"
SOURCES = {
    ("5ffa82621921b0f3", 12): (3161, "c9ea24e5ff2720b2a6eb30b2c2da6b3806cab9f0cbf856da7333d334244585b6"),
    KEY: (0, "6033d9efd3afabfb8318d885d3969f9d40634b2bc8627e235892ce14576302d6"),
}
PAIRS = ((211, 220), (1049, 1052))


def fit(tape, indices):
    # A pre-fan reconstruction must agree with the later rim stage. Only
    # sign the actual top, so a new triangulation of the lips is harmless.
    deck = top(tape, indices)
    if sha256(np.rint(deck * SCALE).astype("<i4").tobytes()).hexdigest() != TOP:
        raise Unbound("changed Hongze paving top")
    return deck


def paving(site):
    [work] = [s for s in read(profiles.CATALOGUE) if s["site"] == SITE]
    keys = [(p, k, i) for p, k, faces in work["blocks"] for i in faces]
    tape = profiles.inventory(site.capture, keys)
    ids = np.arange(len(keys))
    if profiles.ledger(tape, ids) != work["sha256"]:
        raise Unbound("changed Hongze paving source")
    profiles.patches(tape, ids, work["box"])
    return fit(tape, ids)


def owners(site, spec, deck, grade):
    # Include every copy of a covered station, even when its other incident
    # triangle already had clearance. Never move one fan independently.
    rows = []
    for key in SOURCES:
        k = site.index[key]
        if site.frames[k][4] != 0.001:
            raise Unbound("changed Hongze grass lattice")
        span = site.rows(k)
        use = np.all(site.faces[span]["ink"] == TURF, axis=1)
        rows.append(np.flatnonzero(use) + span.start)
    ids = np.concatenate(rows)
    soil = np.rint(site.faces["p"][ids].astype(float) * 1000).astype("i8")
    up = profiles.normal(soil[:, :, ::2]) > 0
    soil, ids = soil[up], ids[up]
    plan = prepare(deck, soil, grade)
    mask = sh.union_all(sh.polygons(np.rint(deck[:, :, ::2] * 1000)))
    covered = sh.contains(mask, sh.points(plan.vertices[:, ::2]))
    used = np.unique(plan.corners[plan.faces])
    affected = np.isin(plan.corners, used[covered[used]]).any(1)
    if not affected[plan.faces].all():
        raise Unbound("uncovered Hongze conflict")
    picked = ids[affected]
    blocks = []
    for key, (first, stamp) in SOURCES.items():
        span = site.rows(site.index[key])
        faces = site.ids[picked[(picked >= span.start) & (picked < span.stop)]].tolist()
        if key == KEY and set(faces).intersection(TREE):
            raise Unbound("Hongze tree slope")
        blocks.append(Lawn(site, spec, key, (first, faces, (), stamp)))
    patches = sh.polygons(soil[affected, :, ::2] / 1000)
    for claim in reservations():
        if any(p in claim["pages"] for p, _ in SOURCES) or sh.intersects(sh.box(*claim["bounds"]), patches).any():
            raise Unbound("reserved Hongze turf")
    return blocks


def subdivide(plan, addresses):
    """The two oblique spokes approach from outside. At the road edge an
    unsplit spoke would require a 99 mm dip in a low, shared root. Sample
    the last inside lattice station and its midpoint on *both* owners.
    """
    deck = np.rint(plan.deck[:, :, ::2] * 1000).astype("i8")
    boundary = sh.union_all(sh.polygons(deck))
    knots = np.unique(deck.reshape(-1, 2), axis=0)
    cells = plan.vertices[plan.corners]
    changes = {}
    for pair in PAIRS:
        a, b = [addresses.index((KEY, f)) for f in pair]
        first, last = np.intersect1d(plan.corners[a], plan.corners[b])
        p, q = plan.vertices[[first, last]]
        if not boundary.contains(sh.Point(p[::2])):
            p, q = q, p
        axis = sh.LineString([p[::2], q[::2]])
        cut = axis.intersection(boundary.boundary)
        if cut.geom_type != "Point" or cut.is_empty or not boundary.contains(sh.Point(p[::2])):
            raise Unbound("changed Hongze street crossing")
        steps = np.gcd(*abs((q - p)[::2]))
        stop = int(axis.project(cut, normalized=True) * steps)
        if not 2 <= stop < steps:
            raise Unbound("short Hongze turf chord")
        shared = np.rint(p + np.array([stop // 2, stop])[:, None] * (q - p) / steps).astype("i8")
        for i in (a, b):
            # Preserve existing slope breaks in the final paving profile.
            tri = cells[i]
            inside = knots[sh.contains(sh.Polygon(tri[:, ::2]), sh.points(knots))]
            y = np.c_[inside, np.full(len(inside), 1000)] @ planes(tri[None] / 1000)[0]
            new = np.c_[inside[:, 0], np.floor(y + 1e-6), inside[:, 1]].astype("i8")
            xyz = np.vstack((tri, shared, new))
            path = Delaunay(xyz[:, ::2] - xyz[0, ::2]).simplices[:, ::-1]
            cycles = np.take_along_axis(path, (path.argmin(1)[:, None] + np.arange(3)) % 3, axis=1)
            pieces = xyz[sorted(cycles.tolist())]
            if (len(pieces) != 3 + 2 * len(new)
                    or profiles.normal(pieces[:, :, ::2]).sum() != plan.area[i]):
                raise Unbound("incomplete Hongze subdivision")
            changes[i] = pieces
    if set(plan.faces[plan.conflicts()]) != set(changes):
        raise Unbound("changed Hongze bank")
    pieces = [changes.get(i, tri[None]) for i, tri in enumerate(cells)]
    return np.vstack(pieces), np.repeat(np.arange(len(cells)), list(map(len, pieces)))


def exposed(deck, old, new, grade):
    """Outside the deck only the existing lip can change. Check the affine
    difference on every intersection with the fixed contact cells."""
    grounds = contact_cells(grade, old)
    mask = sh.union_all(sh.polygons(deck[:, :, ::2]))
    banks = sh.difference(sh.polygons(new[:, :, ::2]), mask)
    bed = sh.polygons(grounds[:, :, ::2])
    i, j = sh.STRtree(bed).query(banks, predicate="intersects")
    both = sh.intersection(banks[i], bed[j])
    keep = sh.area(both) > 1e-10
    xz, k = sh.get_coordinates(both[keep], return_index=True)
    i, j = i[keep][k], j[keep][k]
    points = np.c_[xz, np.ones(len(k))]
    support = planes(grounds)[j]
    prior, after = [(points * (planes(data)[i] - support)).sum(1) for data in (old, new)]
    if np.any(after < np.minimum(-0.014, prior - 1e-7)):
        raise Unbound("exposed Hongze lawn depression")


def fit_lawn(site, spec, grade):
    deck = paving(site)
    blocks = owners(site, spec, deck, grade)
    addresses = [(b.key, n) for b in blocks for n in b.old]
    raw = np.vstack([tri for b in blocks for tri in b.old.values()]) // 2
    soil, owner = subdivide(prepare(deck, raw, grade), addresses)
    result = prepare(deck, soil, grade).solve()
    if not np.array_equal(result[:, :, ::2], soil[:, :, ::2]):
        raise Unbound("moved Hongze lawn plan")
    exposed(deck, raw[owner] / 1000, result / 1000, grade)
    changed = {}
    for i, (key, n) in enumerate(addresses):
        refined = result[owner == i]
        if not np.array_equal(refined, raw[i:i + 1]):
            changed[key, n] = refined * 2
    extra = 0
    for b in blocks:
        b.panels = {n: changed[b.key, n] for n in b.old if (b.key, n) in changed}
        extra += b.finish({})
    drop = soil[:, :, 1] - result[:, :, 1]
    if extra != 18 or drop.max() > 55:
        raise Unbound("changed Hongze turf refinement")
    for b in blocks:
        b.commit(spec)
    return dict(parents=len(changed), added=extra, peakMM=int(drop.max()), clearanceMM=8)
