# SPDX-License-Identifier: GPL-3.0-only
"""Regrade adjacent millimetre WSP fragments as one courtyard.

The caller supplies the signed deck, preserved end heights, a taper and a
region where the contact mesh must be followed. No parcel box selects
triangles here. Perimeter edges stay straight. Both users of an interior
edge get the same stations in opposite order, including across page cuts.
"""

from collections import defaultdict
from itertools import pairwise

import numpy as np
import shapely as sh
from stair_paving import chain, contact_cells, interior, on_chord, triangulate
from street_clearance import constraints


def edges(tri):
    return pairwise([*tri, tri[0]])


def joins(deck):
    lines = defaultdict(list)
    for i, v in deck.items():
        for u, w in edges(v):
            a, b = tuple(u[::2]), tuple(w[::2])
            lines[tuple(sorted((a, b)))].append(i)
    for (u, v), group in lines.items():
        if len(group) > 2 or u == v:
            raise ValueError("ambiguous apron edge")
    return lines


def heights(host, a, b):
    return np.array([next(y for x, y, z in host if (x, z) == pt) for pt in (a, b)])


def shared(u, v, first, second, target):
    levels = heights(first, u, v)
    if not np.array_equal(levels, heights(second, u, v)):
        raise ValueError("unbound apron heights")
    line = np.asarray(v) - u

    def profile(p):
        t = (p[:, ::2] - u) @ line / (line @ line)
        return target(p, levels[0] + t * (levels[1] - levels[0]))

    return chain(*np.rint(np.array([u, v]) * 2000).astype(int), profile)


def cut(tri, more, grade, inside, target, weight, offset):
    edge = tri[:, ::2]
    axis = tri[1:] - tri[0]
    inv = np.linalg.inv(axis[:, ::2])

    def fan(pts):
        if len(pts) == 3:
            return tri[None]
        indices = triangulate(edge, pts).simplices
        p = np.c_[pts[:, 0], np.zeros(len(pts)), pts[:, 1]]
        original = tri[0, 1] + (pts - edge[0]) @ inv @ axis[:, 1]
        p[:, 1] = target(p, original)
        p[:3] = tri
        # A pair of pages can reconstruct the same half quantum from
        # opposite directions. Round the numerical noise before quantising.
        return np.rint(np.round(p[indices], 7) * 1000) / 1000

    ins = interior(edge)
    pts = np.array([*edge, *more])
    if len(ins):
        q = np.c_[ins[:, 0], np.zeros(len(ins)), ins[:, 1]]
        linear = tri[0, 1] + (ins - edge[0]) @ inv @ axis[:, 1]
        ramp = (np.abs(target(q, linear) - linear) > 0.040) & (weight(q) < 0.999)
        pts = np.vstack([pts, ins[ramp]])
    out = fan(pts)
    if inside.is_empty:
        return out
    # Compare the two actual piecewise-planar meshes, not just a sample
    # at the new corners. Only insert interior points on this side.
    cells = contact_cells(grade, tri[None])
    for _ in range(16):
        xz, dy, _ = constraints(cells, out)
        delta = np.rint(abs(dy - offset) * 1e6)
        ok = (delta > 6400) & sh.contains_xy(inside, *xz.T)
        if not ok.any():
            break
        xz = np.round(xz[ok], 3)
        order = np.lexsort((xz[:, 1], xz[:, 0], -delta[ok]))
        prev = len(pts)
        for pt in xz[order]:
            if np.linalg.norm(pts - pt, axis=1).min() < 0.052:
                continue
            if len(pts) > prev and np.linalg.norm(pts[prev:] - pt, axis=1).min() < 0.37:
                continue
            pts = np.vstack([pts, pt])
            if len(pts) >= prev + 5 or len(out) + 2 * (len(pts) - prev) >= 117:
                break
        if prev == len(pts):
            break
        out = fan(pts)
        if len(out) >= 117:
            break
    return out


def fit(deck, grade, fixed, weight, inside, offset=-0.006, *, parent=None):
    """Adjust unlocked interior corners in metres. When supplied, parent
    identifies an original face. Keep its exact projected perimeter, while
    allowing sub-millimetre re-cutting of its own internal diagonals.
    """
    deck = {k: t.copy() for k, t in deck.items()}
    lines = joins(deck)
    locked = {pt for pair, rows in lines.items() if len(rows) == 1 for pt in pair} | set(fixed)

    def target(p, old):
        return old + (grade(p) + offset - old) * weight(p)

    for tri in deck.values():
        for j, (x, y, z) in enumerate(tri):
            if (x, z) not in locked:
                tri[j, 1] = np.round(target(tri[[j]], y)[0], 3)
    increments = {}
    for (a, b), group in lines.items():
        values = shared(a, b, deck[group[0]], deck[group[1]], target) if len(group) == 2 else []
        if values and parent is not None and parent(group[0]) != parent(group[1]):
            ends = np.rint(np.array([a, b]) * 2000).astype(int)
            values = list(on_chord(*ends, values) / 2000)
        increments[a, b] = values
        increments[b, a] = values[::-1]
    patches = {}
    for k, tri in deck.items():
        xz = tri[:, ::2]
        more = [x for u, v in edges(xz) for x in increments[tuple(u), tuple(v)]]
        core = sh.Polygon(xz).buffer(-0.025).intersection(inside)
        patches[k] = cut(tri, more, grade, core, target, weight, offset)
    check(deck, patches)
    return patches


def check(deck, patches):
    hull = sh.union_all(sh.polygons(np.array(list(deck.values()))[:, :, ::2]))
    triangles = np.vstack(list(patches.values()))
    normals = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
    if np.min(normals[:, 1]) <= 0 or not np.isfinite(triangles).all():
        raise ValueError("collapsed apron triangle")
    if any(len(p) % 2 != 1 or len(p) > 127 for p in patches.values()):
        raise ValueError("unpaired apron descendants")
    pieces = sh.polygons(triangles[:, :, ::2])
    result = sh.union_all(pieces)
    if sh.area(pieces).sum() - result.area > 1e-7 or hull.symmetric_difference(result).area > 1e-7:
        raise ValueError("apron gap or overlap")

    # Identical footprints alone would miss a crack between different Y
    # values. Cancel reversed half edges on the full integer XYZ lattice.
    def boundary(faces):
        seen = set()
        for tri in np.rint(faces * 1000).astype(int):
            for u, v in edges(tri):
                a, b = tuple(u), tuple(v)
                if (b, a) in seen:
                    seen.remove((b, a))
                else:
                    seen.add((a, b))
        return seen

    if boundary(np.array(list(deck.values()))) != boundary(triangles):
        raise ValueError("changed courtyard perimeter or opened seam")
