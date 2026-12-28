# SPDX-License-Identifier: GPL-3.0-only
"""Stitch a narrow open strip bounded by two signed ground courses.

All topology is in X/Z on the common half-millimetre lattice. The boundary
can turn through a short edge in a different material. Always recover its
own elevation, even when the neighbouring edge has no vertex there.
"""

import itertools

import numpy as np
import shapely as sh

SCALE = 2000
EPS = 0.00025  # XZ tolerance of a seven-decimal-place survey, in lattice units


class Unbound(ValueError):
    """Ambiguous ownership or no safe, fully sampled return."""


def mouths(loop, triangles):
    """One directed owner per edge. Don't bridge a common edge, stack or T by proximity."""
    if not len(triangles):
        raise Unbound("absent course")
    start = triangles.reshape(-1, 3)
    stop = np.roll(triangles, -1, axis=1).reshape(-1, 3)
    delta = stop[:, ::2] - start[:, ::2]
    length = np.hypot(*delta.T)
    offset = loop[:, None] - start[:, ::2]
    along = np.einsum("eik,ik->ei", offset, delta) / np.maximum(1, length * length)
    side = offset[:, :, 0] * delta[:, 1] - offset[:, :, 1] * delta[:, 0]
    on = (np.abs(side) <= EPS * length) & (length > 0)
    on &= np.maximum(-along, along - 1) * length < EPS
    # The neighbouring surface and the void have opposite winding.
    good = on & np.roll(on, -1, axis=0) & (along < np.roll(along, -1, axis=0))
    if np.any(good.sum(1) != 1):
        raise Unbound("ambiguous edge")
    chosen = np.argmax(good, axis=1)

    def elevation(indices):
        at = along[np.arange(len(loop)), indices]
        return start[indices, 1] + at * (stop[indices, 1] - start[indices, 1])

    return chosen // 3, elevation(chosen), elevation(np.roll(chosen, 1))


def vertices(ring):
    if not ring.is_valid or not ring.area or ring.interiors:
        raise Unbound("invalid outline")
    u = np.array(ring.exterior.coords[:-1])
    return u if sh.is_ccw(ring.exterior) else u[::-1]


def spans(vertices):
    return np.hypot(*(np.roll(vertices, -1, axis=0) - vertices).T)


def sample(coords):
    # Probe across the patch as well as along the long chords. Comparing
    # just the corners misses hanging road shoulders on a curved grade.
    a = np.asarray(coords, float)
    b = np.roll(a, -1, axis=0)
    out = []
    for start, step in zip(a, b - a, strict=True):
        length = np.hypot(step[0], step[2]) / SCALE
        n = max(1, int(np.ceil(length / 0.25)))
        out.append(start + step * np.arange(n)[:, None] / n)
    return np.concatenate(out)


def split(poly, levels):
    """Triangulate the actual corridor, not its convex hull. Keep every rim vertex."""
    indices = {tuple(x): i for i, x in enumerate(poly)}
    shape = sh.Polygon(poly)
    if not shape.is_valid or not shape.area:
        raise Unbound("collapsed lattice")
    pieces = sh.get_parts(sh.constrained_delaunay_triangles(shape))
    faces = []
    for tri in pieces:
        t = vertices(tri)[::-1]
        ids = [indices[tuple(v)] for v in t]
        # Use the same start, order and winding across GEOS enumerations.
        ids = ids[ids.index(min(ids)) :] + ids[: ids.index(min(ids))]
        faces.append(ids)
    if len(faces) != len(poly) - 2 or abs(sh.area(pieces).sum() - shape.area) > 0.001:
        raise Unbound("incomplete boundary")
    points = np.column_stack((poly[:, 0], levels, poly[:, 1]))
    return points[np.array(sorted(faces))]


def outside(values, upper, step):
    """Quantise an existing vertical return away from its top.

    For signed joins to an unsplit chord only. A nearest rounding that
    stops short of the true chord leaves a sub-grid strip open to the sky.
    All arguments use the same units. Keep exact grid points stationary.
    """
    if not isinstance(step, (int, np.integer)) or step < 1:
        raise Unbound("invalid side lattice")
    value = np.asarray(values, dtype=float) / step
    top = np.asarray(upper, dtype=float) / step
    if not (np.isfinite(value).all() and np.isfinite(top).all()):
        raise Unbound("missing side height")
    return np.where(value < top, np.floor(value + 1e-8), np.ceil(value - 1e-8)).astype("i8") * step


def side_faces(upper, out, arriving):
    """Return only the strips needed at height discontinuities.
    Heights may exchange order across the edge. Split rather than fold.
    """
    result = []
    for i, u in enumerate(upper):
        j = (i + 1) % len(upper)
        v = upper[j]
        lo = u.copy()
        hi = v.copy()
        lo[1] = out[i]
        hi[1] = arriving[j]
        left = lo[1] - u[1]
        right = hi[1] - v[1]
        if left * right < 0:
            # A clipped return is allowed to touch either neighbour along
            # one segment only. Never fill across the crossing as a quad.
            count = int(np.gcd(*np.abs((v - u)[::2])))
            at = round(count * left / (left - right))
            cross = np.rint(u + (v - u) * (at / count)).astype("i8")
            if at > 0:
                result.append([u, lo, cross])
            if at < count:
                result.append([v, hi, cross])
        elif left and right:
            # Two full-height ends form a single trapezoid. Share the
            # u-hi diagonal, never the u-v rim: sharing the latter draws
            # one wedge twice and leaves the opposite wedge open.
            result.extend(([u, hi, lo], [v, hi, u]))
        else:
            if left:
                result.append([u, lo, v])
            if right:
                result.append([v, hi, u])
    return np.array(result, dtype="i8").reshape(-1, 3, 3)


def convex_cells(polygon):
    """Only merge cells if their union is convex. Concave corners are
    constraints: a hull of the whole outline can cover an occupied court.
    """
    if polygon.equals(polygon.convex_hull):
        return [polygon]
    cells = sorted(
        sh.get_parts(sh.constrained_delaunay_triangles(polygon)),
        key=lambda a: (a.bounds, sh.normalize(a).wkb),
    )
    done = []
    while cells:
        a = cells.pop()
        while True:
            for i, b in enumerate(cells):
                if a.intersection(b).length <= 0:
                    continue
                u = a.union(b)
                if u.geom_type == "Polygon" and u.equals(u.convex_hull):
                    cells.pop(i)
                    a = u
                    break
            else:
                break
        done.append(a)
    return done


def lattice_hull(cell, step):
    """Integer hull of a convex cell via the two ends of each scan line.

    A rounded analytic crossing can overlap its neighbour. On the narrowest
    axis keep at most two grid points per column, all inside both courses.
    No 2D bitmap or geometric buffer. XZ is still in half-millimetres.
    """
    ring = np.asarray(cell.exterior.coords) / step
    if np.all(abs(ring - np.rint(ring)) < EPS / step):
        return sh.Polygon(np.rint(ring) * step)
    swap = np.ptp(ring[:, 0]) > np.ptp(ring[:, 1])
    if swap:
        ring = ring[:, ::-1]
    left = int(np.ceil(ring[:, 0].min() - EPS / step))
    right = int(np.floor(ring[:, 0].max() + EPS / step))
    if right - left > 160000:
        raise Unbound("lattice span")
    xx = np.arange(left, right + 1, dtype="i8")
    low = np.full(len(xx), np.inf)
    high = -low
    for a, b in itertools.pairwise(ring):
        if a[0] > b[0]:
            a, b = b, a
        if b[0] - a[0] < 1e-9:
            continue
        lo = max(0, int(np.ceil(a[0] - 1e-9)) - left)
        hi = min(len(xx), int(np.floor(b[0] + 1e-9)) - left + 1)
        if hi <= lo:
            continue
        k = slice(lo, hi)
        y = a[1] + (xx[k] - a[0]) * ((b[1] - a[1]) / (b[0] - a[0]))
        low[k] = np.minimum(low[k], y)
        high[k] = np.maximum(high[k], y)
    low = np.ceil(low - 1e-8)
    high = np.floor(high + 1e-8)
    ok = low <= high
    if not ok.any():
        return sh.Polygon()

    # The scan is already ordered. Build the two monotone chains using
    # exact integer orientation. Several thousand near-collinear points at
    # large translated coordinates must not fold the hull back on itself.
    def chain(xs, ys):
        hull = []
        for x, y in zip(xs, ys, strict=True):
            while len(hull) > 1:
                a, b = hull[-2]
                c, d = hull[-1]
                if (c - a) * (y - b) > (d - b) * (x - a):
                    break
                hull.pop()
            hull.append((x, y))
        return hull

    x = xx[ok].tolist()
    ring = chain(x, low[ok].astype("i8").tolist()) + chain(x[::-1], high[ok][::-1].astype("i8").tolist())
    p = np.asarray([q for i, q in enumerate(ring) if q != ring[i - 1]], dtype="i8") * step
    if len(p) < 3:
        return sh.Polygon()
    hull = sh.Polygon(p[:, ::-1] if swap else p)
    return hull if hull.area else sh.Polygon()


def lattice_footprints(poly, step):
    # A tiny rounding at an intersection cannot be allowed to change a
    # neighbouring material. Preserve every original integer constraint.
    cells = [lattice_hull(c, step) for c in convex_cells(poly)]
    out = sh.union_all(cells)
    if out.difference(poly).area > 0.05:
        raise Unbound("lattice overhang")
    fragments = []
    for p in sh.get_parts(out):
        if p.is_empty or p.area < 0.5 or p.geom_type != "Polygon":
            continue
        # A diagonal shared by two cell hulls can leave thin internal
        # islands. Their interiors are safe only if *all* are vacant.
        if p.interiors:
            whole = sh.Polygon(p.exterior)
            if whole.difference(poly).area > 0.05:
                raise Unbound("enclosed island")
            p = whole
        loop = vertices(sh.normalize(p))
        exact = np.rint(loop / step).astype("i8") * step
        if np.any(abs(exact - loop) > EPS) or len(exact) > 160:
            raise Unbound("lattice crossing")
        # Reinstate the intermediate knots that the convex hull can drop.
        original = np.asarray(poly.exterior.coords[:-1])
        candidates = np.rint(original / step).astype("i8") * step
        keep = np.all(abs(original - candidates) < EPS, axis=1)
        candidates = np.unique(candidates[keep], axis=0)
        ring = []
        for a, b in zip(exact, np.roll(exact, -1, axis=0), strict=True):
            ring.append(a)
            v = b - a
            u = candidates - a
            line = u[:, 0] * v[1] == u[:, 1] * v[0]
            dist = u @ v
            ids = np.flatnonzero(line & (dist > 0) & (dist < v @ v))
            ring.extend(candidates[ids[np.argsort(dist[ids])]])
        fragments.append(np.stack(ring))
    return sorted(fragments, key=lambda v: tuple(v.ravel()))


def rim_profile(ring, loop, outgoing, incoming):
    """Recover the donor height on each end of an actual exposed edge.
    New cut lines (e.g. the footprint of a fixed prop) have no riser.
    """
    ends = np.roll(ring, -1, axis=0)
    d = np.roll(loop, -1, axis=0) - loop
    start = ring[:, None] - loop
    stop = ends[:, None] - loop
    edge = np.einsum("ji,ji->j", d, d)
    scale = np.maximum(edge, 1e-9)
    u = np.einsum("kji,ji->kj", start, d) / scale
    v = np.einsum("kji,ji->kj", stop, d) / scale
    p = np.hypot(*(start - np.clip(u, 0, 1)[:, :, None] * d).transpose(2, 0, 1))
    q = np.hypot(*(stop - np.clip(v, 0, 1)[:, :, None] * d).transpose(2, 0, 1))
    cost = np.maximum(p, q)
    k = np.argmin(cost, axis=1)
    take = np.arange(len(ring)), k
    aligned = (cost[take] < EPS) & (v[take] > u[take])
    delta = np.roll(incoming, -1) - outgoing
    a = outgoing[k] + delta[k] * u[take]
    b = outgoing[k] + delta[k] * v[take]
    return np.where(aligned, a, np.nan), np.roll(np.where(aligned, b, np.nan), 1)


def refine(ring, step, bed):
    """Introduce only *on-line* points if a long segment leaves the grade.
    A T-junction here is intentional; its return must be exactly vertical.
    """
    ends = np.roll(ring, -1, axis=0)
    delta = ends - ring
    needs = np.hypot(*delta.T) > SCALE * 1.5
    if not np.any(needs):
        return ring
    height = bed(ring)
    mids = ring[needs] + delta[needs, None, :].transpose(1, 0, 2) * np.array([0.25, 0.5, 0.75])[:, None, None]
    expected = height[needs] + (np.roll(height, -1) - height)[needs] * np.array([0.25, 0.5, 0.75])[:, None]
    actual = bed(mids.reshape(-1, 2)).reshape(3, -1)
    needs[needs] = np.max(abs(actual - expected), axis=0) > SCALE * 0.017
    result = []
    for a, v, add in zip(ring, delta, needs, strict=True):
        result.append(a)
        if not add:
            continue
        count = int(np.gcd(*np.abs(v // step)))
        if count <= 1:
            continue
        n = min(count, int(np.ceil(np.hypot(*v) / (1.25 * SCALE))))
        j = np.rint(np.arange(1, n) * count / n).astype("i8")
        result.extend(a + j[:, None] * (v // count))
    return np.stack(result)
