# SPDX-License-Identifier: GPL-3.0-only
"""Lower only the through-grass on the west walk and adjoining lane.

The two draped stone courses and asphalt overlap one measured, densely
sampled grass bed. Use the actual intersections and keep all copies of
each interior vertex together. The upper/lower banks and open ends stay put.
"""

from hashlib import sha256

import numpy as np
from game_relief import packed
from ground_edges import commands
from songshan_lawn import moves
from street_clearance import constraints, lower

FINE = "32b924b78663932d"
STONE = [332, 333, 334, 339, 345]
ROAD = [375, 376, 377, 383, 385, 386, 387, 388, 393, 397, 398]
SHOULDER = "261eadbb182230e6d1ff108ba23c117b113b2286248c343a94ee26871745c33d"
COURSES = "7f7457750fbcad524a894e322db83cbd1a42cd6d9cff902453ac560bc683c242"
BED = "3fcc4fd10c647b9ed6bb984c3c66cdfdea7ecd9f6e6a59d26fb070282a14b364"
STONE_INK = [181, 173, 153, 0]


def signature(v):
    return sha256(np.asarray(v, dtype="<i4").tobytes()).hexdigest()


def closed(points, shifts):
    """Each changed vertex has its full ring, with the same integer drop."""
    if (
        not len(shifts)
        or shifts[:, 1].max() >= 0
        or shifts[:, 1].min() < -28
        or shifts[:, 0].min() < 0
        or shifts[:, 0].max() >= len(points) * 3
        or len(np.unique(shifts[:, 0])) != len(shifts)
    ):
        raise ValueError("unbounded Ningyin bed")
    offsets = np.zeros(points.shape[:2], dtype=int)
    offsets.flat[shifts[:, 0]] = shifts[:, 1]
    changed = np.unique(points[offsets != 0], axis=0)
    for xyz in changed:
        i, j = np.nonzero(np.all(points == xyz, axis=2))
        left = points[i, (j + 1) % 3]
        right = points[i, (j + 2) % 3]
        ring = set(map(tuple, left))
        if (
            len(i) < 3
            or len(ring) != len(i)
            or ring != set(map(tuple, right))
            or len(np.unique(offsets[i, j])) != 1
        ):
            raise ValueError("incomplete Ningyin bed ring")
    return changed


def offset(bed, raw, ids, grade):
    # Keep the buried toe and the retaining wall. Their heights can differ
    # from the upper pedestrian support by more than half a metre.
    soil = raw[ids] / 1000
    vertices = np.unique(raw[ids].reshape(-1, 3), axis=0)
    fixed = vertices[np.abs(grade(vertices / 1000) - vertices[:, 1] / 1000) > 0.05]
    out, stats = lower(bed, soil, set(map(tuple, fixed[:, ::2])), -655)
    delta = np.rint(out[:, :, 1] * 1000).astype(int) - raw[ids, :, 1]
    i, j = np.nonzero(delta)
    shifts = np.c_[ids[i] * 3 + j, delta[i, j]]
    changed = closed(raw, shifts)
    gap = -constraints(bed, out)[1].max()
    if (
        len(changed) != 108
        or len(shifts) != 648
        or gap < 0.008 - 1e-8
        or not np.all(np.abs(out[i, j, 1] - grade(out[i, j])) < 0.033)
    ):
        raise ValueError("changed Ningyin grass clearance")
    return shifts, {
        **stats,
        "corners": len(shifts),
        "clearanceMm": round(float(gap) * 1000, 3),
    }


def install(site, slot, row, shifts):
    """Re-encode the entire old row, without changing any signed returns."""
    span = site.rows(slot)
    ids = np.arange(span.start, span.stop)
    chunks = np.full(len(ids), slot)

    def encode(entries):
        return commands(
            entries[:, 0],
            entries[:, 1:],
            ids,
            chunks,
            site.ids,
            site.frames,
            site.faces,
        )[slot]

    original = moves(row[6], 2)
    before, old = encode(original)
    side, returns = encode(moves(row[7], 3))
    if (
        row[6] != old
        or row[7] != returns
        or row[5] != (before * 65537 + side) & 0xFFFFFFFF
    ):
        raise ValueError("stale Ningyin bed commands")
    after, data = encode(np.vstack([original, shifts]))
    stamp = (after * 65537 + side) & 0xFFFFFFFF
    # Four steep copies beside the north turn keep their own course.
    # Two returns close it instead of welding across a crest.
    if stamp != 2187122154:
        raise ValueError("changed Ningyin bed output")
    row[5], row[6] = stamp, data


def fit_bed(site, slot, colors, grade, edge, spec, edits):
    # The paving reaches two half-millimetre stones across the page seam.
    # Face 337 is already split by the west verge. Use its actual new rim.
    fine = [r for r in spec["groundEdges"] if r[:2] == [FINE, 36]]
    if (
        len(fine) != 1
        or sha256(packed(fine[0])).hexdigest() != SHOULDER
        or any(f[:2] == [FINE, 36] for f in spec["fans"])
        or any([r["page"], r["chunk"]] == [FINE, 36] for r in spec["entries"]["blocks"])
    ):
        raise ValueError("occupied Ningyin west walk")
    span = site.rows(slot)
    raw = np.rint(site.faces[span]["p"].astype(float) * 1000).astype(int)
    if not np.array_equal(site.ids[span], np.arange(4553)):
        raise ValueError("changed Ningyin bed addresses")
    station = [site.face((FINE, 36, 12715, i))[1] for i in (6, 7)]
    shoulder = np.rint(site.faces["p"][station].astype(float) * 2000).astype(int)
    panels = np.concatenate((2 * raw[STONE + ROAD], 2 * edits[337], shoulder))
    turf = np.arange(2448, 3602)
    turf = turf[~np.isin(turf, list(edits))]
    xz = raw[turf, :, ::2]
    turf = turf[
        (xz.min(1) < [-655000, -349000]).all(1)
        & (xz.max(1) > [-659000, -355000]).all(1)
    ]
    if (
        signature(raw[turf]) != BED
        or signature(panels) != COURSES
        or not np.all(colors[span][turf] == [153, 183, 97, 4])
        or not np.all(colors[span][STONE] == STONE_INK)
        or not np.all(colors[station] == STONE_INK)
        or not np.all(colors[span][ROAD] == [121, 123, 119, 5])
    ):
        raise ValueError("changed Ningyin bed or wearing courses")
    trees = site.forest[:, [0, 2]]
    if np.any(
        np.linalg.norm(trees - np.clip(trees, [-659, -355], [-655, -349]), axis=1) < 1
    ):
        raise ValueError("planted Ningyin bed")
    shifts, result = offset(panels / 2000, raw, turf, grade)
    install(site, slot, edge, shifts)
    return result
