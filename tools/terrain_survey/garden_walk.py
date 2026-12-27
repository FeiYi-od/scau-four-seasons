# SPDX-License-Identifier: GPL-3.0-only
"""Reseat the four displaced granite strips from src/seasons/places.py#landmarks.

These are four boxes, not 5,377 unrelated WSP faces. The two mesh bands
contain complementary parts of each box. Preserve the normal-facing caps,
the underside, the source side detail, and every pre-existing XZ, including
at page boundaries. The two inner walks and the central court do not move.
"""

import numpy as np
import shapely as sh
from grade_surface import Grade
from review_plantings import planes
from street_clearance import constraints

SOURCE = "src/seasons/places.py#landmarks"
X, Z = -491.270, 194.520
GRANITE = (207, 191, 172, 0)
LAWN = (153, 183, 97, 4)
# The base pages contain both the substrate and large cap triangles.
BASE = {
    "c10edcb156120466": (11, 14),
    "7d47ed5eae93d88c": (10, 15),
    "fb7d6d8e144dfdd6": (16, 20),
    "dc1a36ed1199ffc9": (0, 4, 5, 7),
}
DETAIL = {
    "bb47686de87be47c": (25, 26),
    "0c34207e44ef64ef": (3, 8, 9, 13),
    "2f0117155162c7ae": (56, 57),
    "ae641b8f212eabf1": (0, 11, 17, 18),
    "b812104ac1b0d16b": (9, 10),
    "054cacc7c63c70f4": (0, 1, 5),
}


def up(p):
    return np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1]


def masks(p):
    """The original box footprints, including the two-millimetre page lattice."""
    u, v = abs(p[:, :, 0] - X), p[:, :, 2] - Z
    outer = ((abs(u - 43) < 0.893) & (abs(v - 63) < 30.003)).all(1)
    across = ((abs(v - 74) < 0.933) & (abs(u - 37) < 26.003)).all(1)
    return outer, across


def children(tri, bits, grade, origin, step):
    """Read the active subdivisions of a grass parent as in bakeSoil()."""
    ring = []

    def inserted(a):
        q = np.floor(a * 500 + 0.5) / 500
        q[1] = np.floor((grade(q[None])[0] - 0.005) * 500 + 0.5) / 500
        return origin + step * np.floor((q - origin) / step + 0.5)

    for k, a in enumerate(tri):
        ring.append(a)
        if bits & (1 << k):
            b = tri[(k + 1) % 3]
            ring.extend([inserted((2 * a + b) / 3), inserted((a + 2 * b) / 3)])
    centre = inserted(tri.mean(0))
    return [[a, ring[(k + 1) % len(ring)], centre] for k, a in enumerate(ring)]


def courses(site, fans, grade):
    """Only read soil, including existing edits. Never claim its corners."""
    plan = {(p, c): (flags, seams) for p, c, _, _, _, _, flags, seams in fans}
    slabs, soil, refs = [], [], []
    for page, parts in (BASE | DETAIL).items():
        for chunk in parts:
            i = site.index[page, chunk]
            span = site.rows(i)
            rows = site.faces[span]
            _, x, y, z, step, _, masked = site.frames[i]
            if masked or step > 0.002 or site.blocks[i][2] != int(page in DETAIL):
                raise ValueError("unexpected garden fragment")
            origin = np.array([x, y, z])
            selected = np.flatnonzero(np.all(rows["ink"] == GRANITE, axis=1)) + span.start
            slabs.extend(site.faces[selected]["p"])
            refs.extend((i, int(k)) for k in selected)
            if page in DETAIL:
                continue
            flags, seams = plan.get((page, chunk), ([], []))
            split = {v // 8: v % 8 for v in flags}
            patch = {r[0]: r for r in seams}
            for k in np.flatnonzero(np.all(rows["ink"] == LAWN, axis=1)) + span.start:
                face = site.ids[k]
                if face in patch:
                    row = patch[face]
                    if len(row) == 3 and row[2]:
                        soil.extend(np.reshape(row[2], (-1, 3, 3)) * step + origin)
                else:
                    tri = site.local(i, site.faces[k]["p"]) * step + origin
                    if face in split:
                        soil.extend(children(tri, split[face], grade, origin, step))
                    else:
                        soil.append(tri)
    ground = np.asarray(soil)
    return np.asarray(slabs, dtype=float), refs, ground[up(ground) > 0.00001]


def clear_course(target, bed, movable, station):
    """Solve the vertical inequalities at *all* intersection polygon corners.

    Give both edges of one course the same correction. On an unchanged
    transition edge only the other station may move. Each participating
    station receives at least its worst deficit, so every convex combination
    of its corrected heights clears the underlying triangle.
    """
    xz, gap, j = constraints(bed, target)
    hit = gap < 0.012
    j, xz, gap = j[hit], xz[hit], gap[hit]
    a = target[j][:, :, ::2]
    uv = np.einsum("nk,nkj->nj", xz - a[:, 0], np.linalg.inv(a[:, 1:] - a[:, :1]))
    w = np.column_stack((1 - uv.sum(1), uv)).clip(0, 1) * movable[j]
    fraction = w.sum(1)
    demand = (0.012 - gap) / np.maximum(fraction, 1e-9)
    needed = np.zeros(int(station.max()) + 1)
    np.maximum.at(needed, station[j], np.where(w > 1e-8, demand[:, None], 0))
    if needed.max() > 0.055:
        raise ValueError("garden course no longer meets its surveyed ground")
    return needed


def seat(p, outer, bed, grade):
    # Preserve the existing driveway, two inner paths and their intersections.
    x, z = p[:, :, 0], p[:, :, 2]
    active = z > Z + 34 if outer else abs(x - X) > 19.2
    top = up(p) > 0
    station = (z if outer else abs(x - X)) * np.sign(x - X)
    _, groups = np.unique(np.rint(station * 100), return_inverse=True)
    groups = groups.reshape(active.shape)
    target = p.copy()
    # 13 mm is the authored paving centre. The imported shallow side courses
    # can be thinner than the original 20 mm after WSP quantisation.
    xz = np.rint(p[:, :, ::2].reshape(-1, 2) * 2000)
    _, columns = np.unique(xz, axis=0, return_inverse=True)
    columns = columns.reshape(active.shape)
    low = np.full(columns.max() + 1, np.inf)
    high = np.full_like(low, -np.inf)
    np.maximum.at(high, columns, p[:, :, 1])
    np.minimum.at(low, columns, p[:, :, 1])
    depth = high[columns] - p[:, :, 1]
    base = grade(p) + 0.013
    target[:, :, 1] = np.where(active, base - depth, p[:, :, 1])
    needed = clear_course(target[top], bed, active[top], groups[top])
    target[:, :, 1] += needed[groups] * active
    floor = target[:, :, 1] - (p[:, :, 1] - low[columns])
    if np.max(abs(target[:, :, 1] - p[:, :, 1])) > 0.52:
        raise ValueError("different garden path grade")
    return target, floor, active


def toes(edges, soil):
    """Measure only the uncovered length of an actual slab edge.

    The deficit is affine along each interval cut by a ground triangle.
    A vertical return extends to the worst sample plus 3 mm of insertion
    to cover local rounding. No terrain triangle means no authority to add.
    """
    lines = sh.linestrings(edges[:, :, ::2])
    beds = sh.polygons(soil[:, :, ::2])
    i, j = sh.STRtree(beds).query(lines, predicate="intersects")
    cells = sh.intersection(lines[i], beds[j])
    keep = sh.length(cells) > 0.001
    points, k = sh.get_coordinates(cells[keep], return_index=True)
    i, j = i[keep][k], j[keep][k]
    height = (planes(soil)[j] * np.column_stack([points, np.ones(len(points))])).sum(1)
    u = edges[i, 0]
    v = edges[i, 1] - u
    t = ((points - u[:, ::2]) * v[:, ::2]).sum(1) / (v[:, ::2] ** 2).sum(1)
    gaps = np.zeros(len(edges))
    np.maximum.at(gaps, i, u[:, 1] + v[:, 1] * t - height)
    if gaps.max(initial=0) > 0.27:
        raise ValueError("unresolved garden embankment")
    return np.where(gaps > 0.001, gaps + 0.003, 0.0)


def sides(site, source, target, active, floor, outer, soil, skirts):
    # The two long sides of every slab are in detail band 1. Do not
    # extrapolate a return across a path end, a doorway or a junction.
    a = abs(abs(target[:, :, 0] - X) - 43) if outer else abs(target[:, :, 2] - Z - 74)
    rim = abs(a - (0.89 if outer else 0.93)) < 0.003
    axis = 0 if outer else 2
    rows = []
    edges = []
    for k in np.flatnonzero((up(target) > 0) & active.any(1)):
        for j in range(3):
            b = (j + 1) % 3
            if not (rim[k, j] and rim[k, b]) or target[k, b, axis] != target[k, j, axis]:
                continue
            i, idx = source[k]
            page, chunk, band, frag, _, _ = site.blocks[i]
            if band != 1 or site.ids[idx] != site.faces[idx]["face"]:
                raise ValueError("missing detail-band garden rim")
            rows.append([page, chunk, frag, int(site.ids[idx])])
            edge = target[k, [b, j]].copy()
            edge[:, 1] = floor[k, [b, j]]
            edges.append(edge)
    for anchor, edge, depth in zip(rows, edges, toes(np.asarray(edges), soil), strict=True):
        if depth > 0:
            quad = np.vstack((edge, edge[::-1] - [0, depth, 0]))
            skirts.append((anchor, quad, list(GRANITE)))


def fit(site, fans, skirts):
    f = site.meta["frame"]
    grade = Grade(site.capture, f, site.grid.reshape(f["rows"], f["cols"]))
    p, refs, bed = courses(site, fans, grade)
    soil = bed
    outer, across = masks(p)
    edits = []
    # The north-south runner remains continuous over the transverse course.
    for selected, count, area, long in [(across, 2852, 193.44, False), (outer, 2525, 213.6, True)]:
        src = p[selected]
        normal = up(src)
        if len(src) != count or abs(normal[normal > 0].sum() * 0.5 - area) > 0.08:
            raise ValueError("changed source plan for administrative garden")
        target, floor, active = seat(src, long, bed, grade)
        sides(site, [refs[i] for i in np.flatnonzero(selected)], target, active, floor, long, soil, skirts)
        bed = np.concatenate((bed, target[normal > 0]))
        for k, q in zip(np.flatnonzero(selected), target, strict=True):
            i, index = refs[k]
            page, chunk, _, fragment, _, _ = site.blocks[i]
            old, _ = site.sample(i, index)
            new = site.local(i, q).ravel().tolist()
            if old != new:
                edits.append([page, chunk, fragment, int(site.ids[index]), old, new])
    return edits
