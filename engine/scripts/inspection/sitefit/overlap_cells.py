# SPDX-License-Identifier: MIT
"""Exact vertical clearance on common projected polygons, in metres."""

import numpy as np
import shapely as sh

from overlap_faces import PAINT, SOIL, samples

NEAR = 0.004
PAINT_GAP = 0.08
EPS = 1e-9


def surfaces(cells):
    """Drop one-dimensional remnants, including rings left by touching cuts.

    Boolean overlay cannot reuse a mixed collection. A zero-distance
    polygon buffer keeps the islands and holes but discards loose lines.
    Reject an invalid input rather than silently reshaping its area.
    """
    mixed = sh.get_type_id(cells) == sh.GeometryType.GEOMETRYCOLLECTION
    if not np.any(mixed):
        return cells
    fixed = sh.buffer(cells[mixed], 0)
    if not np.allclose(sh.area(fixed), sh.area(cells[mixed]), atol=EPS, rtol=1e-10):
        raise ValueError("Boolean operation changed the exposure area")
    result = cells.copy()
    result[mixed] = fixed
    return result


def clip(cells, equation, threshold, above, low, high):
    """Keep the part on one side of an affine height threshold.
    A half-plane only needs to extend beyond the diagonal of the cell.
    """
    if not above:
        equation, threshold, low, high = -equation, -threshold, -high, -low
    out = cells.copy()
    out[high < threshold] = None
    crossing = (low < threshold) & (high > threshold)
    out[(low < threshold) & (high == threshold)] = None
    if crossing.any():
        plane = equation[crossing]
        box = sh.bounds(cells[crossing])
        centre = (box[:, :2] + box[:, 2:]) * 0.5
        r = np.linalg.norm(box[:, :2] - box[:, 2:], axis=1, keepdims=True) + 1e-6
        unit = plane[:, :2].copy()
        length = np.linalg.norm(unit, axis=1, keepdims=True)
        unit /= length
        h = (centre * plane[:, :2]).sum(1) + plane[:, 2] - threshold
        foot = centre - unit * (h[:, None] / length)
        perp = unit[:, ::-1] * [1, -1] * r
        left, right = foot - perp, foot + perp
        cutter = sh.polygons(np.stack([left, right, right + unit * r * 2, left + unit * r * 2], 1))
        out[crossing] = sh.intersection(cells[crossing], cutter)
    return out


def window(cells, plane, lo, hi, bottom, top):
    """Use both inequalities on a crossing even when no original corner is in-band."""
    if bottom is not None:
        cells = clip(cells, plane, bottom, True, lo, hi)
    if top is not None:
        cells = clip(cells, plane, top, False, lo, hi)
    return cells


def uncover(tape, a, b, cells):
    """A buried concrete slab isn't the top paving. Remove only the shared
    portion overtopped by another hard surface in the same vertical storey.
    An overhead bridge must not mask a conflict on the lower road.
    """
    at, row = tape.tree.query(cells)
    ix = tape.hard[row]
    possible = (ix != a[at]) & (ix != b[at])
    at, ix = at[possible], ix[possible]
    if not len(at):
        return cells
    base = b[at]
    lo0 = tape.p[base, :, 1].min(1)
    hi0 = tape.p[base, :, 1].max(1)
    use = (tape.p[ix, :, 1].max(1) > lo0 + NEAR) & (tape.p[ix, :, 1].min(1) < hi0 + 1.8)
    at, ix = at[use], ix[use]
    if not len(at):
        return cells
    sub = sh.intersection(cells[at], sh.polygons(tape.xz[ix]))
    use = sh.area(sub) > EPS
    at, ix, sub = at[use], ix[use], sub[use]
    if not len(at):
        return cells
    diff = tape.equations[ix] - tape.equations[b[at]]
    lo, hi = samples(sub, diff)
    remove = window(sub, diff, lo, hi, NEAR, 1.8)
    ok = sh.area(remove) > EPS
    remove, at = remove[ok], at[ok]
    # STRtree orders by query geometry. Apply subtractions with disjoint
    # target rows in each batch, including three or more coincident layers.
    while len(at):
        first = np.r_[True, at[:-1] != at[1:]]
        ids = at[first]
        cells[ids] = sh.difference(cells[ids], remove[first])
        remove, at = remove[~first], at[~first]
    return cells


def pieces(tape, ground, summary):
    """Yield material pairs on grade. Keep physical layers separate from
    the question of visibility, which still needs an in-game check.
    """
    for a, b, cells, lo, hi in tape.contacts():
        summary["pairs"] += len(a)
        soil = tape.kind[a] == SOIL
        paint = tape.kind[a] == PAINT
        hard = ~(soil | paint)
        summary["clearSoil"] += int(np.count_nonzero(soil & (hi < -NEAR)))
        summary["soilPairs"] += int(soil.sum())
        summary["stripePairs"] += int(paint.sum())
        same = np.zeros(len(a), bool)
        # A seamless duplicate is recorded separately. Its area should not
        # outweigh a much smaller competing pigment on a real walkway.
        same[hard] = (tape.v["ink"][tape.indices[a[hard]]] == tape.v["ink"][tape.indices[b[hard]]]).all(1)
        for name, live, lower, upper in (
            ("soil-above", soil & (hi > 0), 0, None),
            ("soil-near", soil & (hi >= -NEAR) & (lo <= 0), -NEAR, 0),
            ("paving-near", hard & ~same & (lo <= NEAR) & (hi >= -NEAR), -NEAR, NEAR),
            ("repeat", same & (lo <= NEAR) & (hi >= -NEAR), -NEAR, NEAR),
            ("stripe-above", paint & (hi > PAINT_GAP) & (lo < 1.8), PAINT_GAP, 1.8),
        ):
            if not live.any():
                continue
            u, v = a[live], b[live]
            plane = tape.equations[u] - tape.equations[v]
            contours = window(cells[live], plane, lo[live], hi[live], lower, upper)
            valid = sh.area(contours) > EPS
            if not valid.any():
                continue
            u, v, contours = u[valid], v[valid], contours[valid]
            centre = sh.get_coordinates(sh.centroid(contours))
            floor = (centre * tape.equations[v, :2]).sum(1) + tape.equations[v, 2]
            delta = floor - ground.height(centre)
            # Terrain height is a coarse floor discriminator, not a test for
            # a conflict. The clearance itself always uses the two meshes.
            nearby = (delta >= -0.50) & (delta <= 0.90)
            summary["otherLevels"] += int((~nearby).sum())
            if not nearby.any():
                continue
            u, v, contours = u[nearby], v[nearby], contours[nearby]
            contours = uncover(tape, u, v, contours)
            active = sh.area(contours) > EPS
            summary["covered"] += int((~active).sum())
            if active.any():
                yield name, u[active], v[active], contours[active]
