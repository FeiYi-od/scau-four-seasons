# SPDX-License-Identifier: GPL-3.0-only
"""Keep the Huijing west stone edge on the surveyed asphalt profile.

The stone and asphalt outlines coincide in XZ. Three long pavers bridge
intermediate road knots. Weld fine stone to its shared stone anchors
and return only the genuine steps. The road, contact deck and physical
grade remain untouched.
"""

from hashlib import sha256

import numpy as np
from arena_chords import signed_faces
from huijing_west import SOURCE
from lawn_faces import replace_sides
from rim_geometry import Unbound

PAGE, FINE = "954e7bfadafd651a", "68b8203cbdf21610"
EDGE_STAMP = "46cee7599e895084f5581147340a83028b9b445abd42ebe1087b39c6b5527193"
WELDS = "b209d1625e47e3833fb726dba11dc8827f943e8497a615b6a641e48bd52333bc"
STONE, ROAD = [181, 173, 153, 0], [121, 123, 119, 5]
# Ordered B -> A, opposite the stone's long first edge.
CHAINS = {525: (895, 896, 898), 526: (847, 867, 870, 892), 527: (804, 807, 829)}
# Origin face/side and reverse face/side. All receive the exact opposite
# endpoint heights in the finer lattice. Do not alter the asphalt.
COURSES = (
    (PAGE, 7, 3034, [1070, -216, -7, 551, 0.001], (
        (519, 0, 741, 1), (520, 2, 597, 1), (528, 2, 788, 1),
    )),
    (FINE, 3, 28, [29, -233, -5, 566, 0.0005], (
        (27, 0, 532, 0), (28, 0, 531, 1), (28, 1, 536, 1),
    )),
    (FINE, 7, 110, [48, -215, -2, 567, 0.0005], (
        (22, 2, 334, 0), (23, 1, 510, 1), (24, 0, 534, 2), (25, 2, 533, 0),
        (31, 0, 521, 0), (31, 2, 516, 0), (33, 0, 529, 0), (33, 2, 537, 2),
        (34, 0, 528, 0), (34, 1, 535, 0),
    )),
)


def split_stones(cells):
    result = {}
    for parent, neighbours in CHAINS.items():
        a, b, c = cells[parent]
        last = b
        pieces = []
        for donor in neighbours:
            side = cells[donor]
            if last not in side:
                raise Unbound("lost Huijing asphalt knot")
            point = side[(side.index(last) + 1) % 3]
            u, v = np.subtract(point, a), np.subtract(b, a)
            if u[0] * v[2] != u[2] * v[0] or not a[0] <= point[0] < last[0]:
                raise Unbound("changed Huijing stone outline")
            if abs(u[1] * v[0] - u[0] * v[1]) > 3 * v[0]:
                raise Unbound("Huijing kerb now has a step")
            pieces.append((point, last, c))
            last = point
        if last != a:
            raise Unbound("disconnected Huijing paving")
        result[parent] = np.array(pieces[::-1])
    return result


def kerb_panels(tape):
    colours = {v: ROAD for chain in CHAINS.values() for v in chain}
    colours.update(dict.fromkeys(CHAINS, STONE))
    cells = signed_faces(
        tape, PAGE, 7, 3034, [1070, -216, -7, 551, 0.001],
        "cd527e16a03d198b35d1823fbf9027cd414a224f5111e92dac0486704e58c99b", colours,
    )
    return [(PAGE, 7, parent, patch) for parent, patch in split_stones(cells).items()]


def weld_stone(site, tables, targets):
    """Move all 21 incident fine corners, once, to the nine original shared knots."""
    rows = []
    changes = {}
    for (page, chunk), (slot, edge) in sorted(tables.items()):
        if page != FINE:
            continue
        n, x, y, z, *_ = site.frames[slot]
        shifts = dict(zip(np.cumsum(edge[6][::2]) - 1, edge[6][1::2], strict=True))
        patch = changes[chunk] = {}
        for face in range(n):
            raw, ink = site.sample(*site.face((page, chunk, edge[2], face)))
            for j, point in enumerate(np.reshape(raw, (3, 3)) + np.array([x, y, z]) * 2000):
                corner = face * 3 + j
                old = shifts.get(corner, 0)
                point[1] += old
                delta = targets.get(tuple(point))
                if delta is None:
                    continue
                if ink != STONE or abs(delta) != 1:
                    raise Unbound("changed fine Huijing knot")
                rows.append([chunk, face, j, *point, delta])
                patch[corner] = ((old,) if old else None, (old + delta,) if old + delta else None)
    if len(targets) != 9 or sha256(np.asarray(rows, "<i4").tobytes()).hexdigest() != WELDS:
        raise Unbound("missing or extra incident Huijing face")
    for chunk, patch in changes.items():
        replace_sides(site, *tables[FINE, chunk], {}, {6: patch})


def close_kerb(site, spec):
    """Replay the signed grades, turf and grid welds before returning each edge."""
    sides = [side for *_, group in COURSES for side in group]
    (fan,) = [row for row in spec["fans"] if row[:2] == [PAGE, 7]]
    grass = {row[0]: row[1:] for row in fan[7]}
    cells = {}
    tables = {}
    for page, chunk, start, frame, group in COURSES:
        slot = site.index[page, chunk]
        (edge,) = [r for r in spec["groundEdges"] if r[:2] == [page, chunk]]
        if site.frames[slot][:5] != frame or edge[2:4] != [start, frame[0]]:
            raise Unbound("changed Huijing kerb frame")
        entries = spec["entries"]
        edits = {
            row[0]: row for block in entries["blocks"] if (block["page"], block["chunk"]) == (page, chunk)
            for row in block["edits"]
        }
        ids = {a for a, *_ in group}
        if page == PAGE:
            ids.update(b for _, _, b, _ in sides)
        if any(v // 3 in ids for v in np.cumsum(edge[7][::3]) - 1):
            raise Unbound("Huijing kerb already stitched")
        shifts = dict(zip(np.cumsum(edge[6][::2]) - 1, edge[6][1::2], strict=True))
        step = round(2000 * frame[4])
        tables[page, chunk] = slot, edge
        for key in ids:
            row, ink = site.sample(*site.face((page, chunk, start, key)))
            data = np.reshape(row, (3, 3))
            colour = ROAD if key in (597, 741, 788) else STONE
            if key == 334:
                colour = [153, 183, 97, 4]
                old, patch = grass[key]
                if old != row or len(patch) != 9:
                    raise Unbound("changed north turf return")
                data = np.reshape(patch, (3, 3))
            if ink != colour:
                raise Unbound("changed Huijing kerb material")
            # The grade fit moved the opposite face of these three joins.
            if key in (531, 597, 741):
                if key not in edits:
                    raise Unbound("lost Huijing road grade")
                _, paint, old, target, index = edits[key]
                if paint != ink or old != row or len(target) != 3 or entries["recipes"][index] != SOURCE:
                    raise Unbound("missing Huijing kerb grade")
                data[:, 1] = target
            elif key in edits:
                raise Unbound("changed Huijing kerb fit")
            for j in range(3):
                data[j, 1] += shifts.get(3 * key + j, 0)
            cells[key] = 2000 * np.array(frame[1:4]) + data * step
    rows = [[i, *cells[i].ravel()] for i in sorted(cells)]
    if sha256(np.asarray(rows, "<i4").tobytes()).hexdigest() != EDGE_STAMP:
        raise Unbound("recheck both edges of Huijing kerb")
    targets = {}
    for page, chunk, _, frame, group in COURSES:
        changes = {}
        for a, i, b, j in group:
            delta = cells[b][[(j + 1) % 3, j]] - cells[a][[i, (i + 1) % 3]]
            value, rest = np.divmod(delta[:, 1], round(2000 * frame[4]))
            peak = 4 if a == 520 else 1
            if delta[:, ::2].any() or rest.any() or abs(value).max() != peak:
                raise Unbound("unpaired Huijing kerb")
            if page == PAGE:
                changes[a * 3 + i] = (None, tuple(value.tolist()))
            else:
                for corner, shift in zip((i, (i + 1) % 3), value.tolist(), strict=True):
                    if shift and targets.setdefault(tuple(cells[a][corner]), shift) != shift:
                        raise Unbound("conflicting Huijing kerb heights")
        if changes:
            replace_sides(site, *tables[page, chunk], {}, {7: changes})
    weld_stone(site, tables, targets)
    return len(targets)
