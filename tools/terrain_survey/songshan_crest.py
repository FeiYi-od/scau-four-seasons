# SPDX-License-Identifier: GPL-3.0-only
"""Resolve the shared embankment between Songshan residences 1 and 3."""

from copy import deepcopy
from hashlib import sha256

import numpy as np
import shapely as sh
from apron_grade import fit
from lawn_faces import SCALE, cover, measure
from songshan_lawn import TURF

# Original X,Y,Z on the half-millimetre lattice. Two WSP chunks meet here.
CREST = np.array([-405800, 7292, 192800])
NORTH = (9, 10, 11, 12, 14, 15)
SOUTH = (70, 71, 83, 2750, 2751, 2752, 2759, 2760)
RAW = "280415c2f16eb9044e270754bbbe7367f81c61f17d5cc6f30c3b76881d055755"
SPLIT = "9276d55ee04c0fe09e3ebda0c88c10341321cb03898e191488b80c0dec97476f"


def crest_mark(points, level):
    mask = (points == CREST).all(-1)
    points[..., 1][mask] = level
    return int(mask.sum())


def place(site, spec, bank, grade):
    """Stage the original corners and all copies of the crest. The entrance
    follows both fans. No pre-existing children can be re-numbered.
    """
    page = bank.key[0]
    other = next(r for r in spec["fans"] if r[:2] == [page, 7])
    north = deepcopy(other)
    entry = next(
        r for r in spec["entries"]["blocks"] if (r["page"], r["chunk"]) == (page, 7)
    )
    edge = next(r for r in spec["groundEdges"] if r[:2] == [page, 7])
    if (
        edge[4] != entry["before"]
        or north[2:5] != [7226, 6950, 6956]
        or north[4] + north[5] != entry["before"]
        or any(row[0] in NORTH for row in entry["edits"])
        or entry.get("course")
        or entry.get("anchor", [-1])[0] in NORTH
    ):
        raise ValueError("occupied Songshan entrance")
    level = round((grade(CREST[None] / SCALE)[0] - 0.005) * 1000) * 2
    if level != 6236:
        raise ValueError("changed Songshan crest support")
    digest = sha256()
    count = 0
    for block, addresses in ((north, NORTH), (bank.block, SOUTH)):
        _, chunk, start = block[:3]
        sides = next(r for r in spec["groundEdges"] if r[:2] == [page, chunk])
        if any(
            k // 3 in addresses
            for ix, step in ((6, 2), (7, 3))
            for k in np.cumsum(sides[ix][::step]) - 1
        ):
            raise ValueError("occupied Songshan crest")
        used = {r[0]: r for r in block[7]}
        if any(n // 8 in addresses for n in block[6]) or set(used).intersection(
            addresses
        ) != ({2752} if chunk == 10 else set()):
            raise ValueError("changed Songshan crest fans")
        for i in addresses:
            slot, k = site.face((page, chunk, start, i))
            raw, ink = site.sample(slot, k)
            origin = np.array(site.frames[slot][1:4]) * SCALE
            points = np.rint(site.faces[k]["p"].astype(float) * SCALE).astype(int)
            if (
                ink != TURF
                or site.frames[slot][4] != 0.001
                or not np.array_equal(points, origin + np.reshape(raw, (3, 3)) * 2)
            ):
                raise ValueError("changed Songshan crest source")
            digest.update(points.astype("<i4").tobytes())
            if chunk == 10 and i in bank.panels:
                count += crest_mark(bank.panels[i], level)
                continue
            if i == 2752:
                row = used[i]
                if (
                    row[1] != raw
                    or sha256(np.asarray(row[2], dtype="<i2").tobytes()).hexdigest()
                    != SPLIT
                ):
                    raise ValueError("changed Songshan five-way split")
                points = origin + np.asarray(row[2]).reshape(5, 3, 3) * 2
            count += crest_mark(points, level)
            local = ((points - origin) // 2).ravel().tolist()
            if i in used:
                used[i][2] = local
            else:
                block[7].append([i, raw, local])
    if digest.hexdigest() != RAW or count != 12:
        raise ValueError("incomplete Songshan crest")
    return other, north, edge, entry


def bind_stair(bank, loose, grade):
    """The original five-way neighbour has a midpoint 264 mm above
    the former single chord. Respect its face IDs. Grade both copies of
    that midpoint and insert it on the adjacent face too.
    """
    a, b, c = loose[2750][0]
    row = next(row for row in bank.block[7] if row[0] == 2752)
    other = bank.origin + np.reshape(row[2], (5, 3, 3)) * bank.step
    mid = (a + c) // 2
    mask = (other[..., ::2] == mid[::2]).all(-1)
    if mask.sum() != 2 or not (other[..., 1][mask] == 6180).all():
        raise ValueError("changed Songshan stair midpoint")
    mid[1] = round((grade(mid[None] / SCALE)[0] - 0.005) * 1000) * 2
    other[mask] = mid
    row[2] = ((other - bank.origin) // bank.step).ravel().tolist()
    # The level edge against parent 639 stays collinear in XYZ. Its
    # half-station makes an odd number of descendants for parent 2750.
    tie = (b + c) // 2
    if b[1] != c[1] or (tie * 2 != b + c).any() or (tie % 2).any():
        raise ValueError("changed Songshan plinth")
    loose[2750] = np.array([[a, b, mid], [b, tie, mid], [tie, c, mid]])


def profile(site, crest, bank, grade):
    """A single height at the shared crest does not constrain a 3.59 m
    diagonal. Cut the two incident faces together, including the side of
    the stair plinth. The outer kerb, wall and entrance are fixed.
    """
    north = crest[1]
    ends = [(north, NORTH), (bank.block, (2750, 2759, 2760))]
    loose = {}
    handles = {}
    for block, numbers in ends:
        slot = site.face((*block[:3], numbers[0]))[0]
        origin = np.array(site.frames[slot][1:4]) * SCALE
        rows = {r[0]: r for r in block[7]}
        for number in numbers:
            row = rows[number]
            loose[number] = origin + np.reshape(row[2], (1, 3, 3)) * 2
            handles[number] = (row, origin, block)
    bind_stair(bank, loose, grade)
    old = {**loose, 70: bank.panels[70], 71: bank.panels[71]}
    deck = {(i, j): t / SCALE for i, row in old.items() for j, t in enumerate(row)}
    inside = sh.union_all(sh.polygons(np.array(list(deck.values()))[:, :, ::2])).buffer(
        -0.25
    )
    cuts = fit(
        deck, grade, {}, lambda p: np.ones(len(p)), inside, parent=lambda k: k[0]
    )
    new = {}
    extra = 0
    for i, row in old.items():
        # Keep the first child of each input face in place. Only the new
        # descendants follow the existing ones.
        sets = [cuts[i, j] for j in range(len(row))]
        faces = np.vstack([t[:1] for t in sets] + [t[1:] for t in sets])
        cells = new[i] = np.rint(faces * SCALE).astype(int)
        shape = sh.union_all(cover({i: row}))
        if (
            len(cells) > 127
            or len(cells) % 2 != 1
            or not sh.union_all(cover({i: cells})).equals(shape)
        ):
            raise ValueError("changed Songshan source footprint")
        if i not in loose:
            bank.panels[i] = cells
            continue
        handle, origin, block = handles[i]
        delta, remainder = np.divmod(cells - origin, 2)
        if remainder.any() or abs(delta).max() >= 32768:
            raise ValueError("unpacked Songshan slope")
        handle[2] = delta.ravel().tolist()
        added = len(cells) - 1
        block[5] += added
        if block is bank.block:
            bank.edges[4] += added
        extra += added
    xz, dy, _ = measure(new, grade)
    interior = sh.contains_xy(inside, xz[:, 0], xz[:, 1])
    peak = float(np.max(abs(dy[interior])))
    if peak > 0.05:
        raise ValueError("unsupported Songshan embankment")
    return {
        "additional": extra,
        "coreErrorM": round(peak, 6),
        "topM2": round(float(inside.area), 6),
    }


def install(crest):
    """Commit only after both fragments and the paving have passed."""
    prior, new, edges, entry = crest
    count = new[5] - prior[5]
    edges[4] += count
    entry["before"] += count
    prior[:] = new
