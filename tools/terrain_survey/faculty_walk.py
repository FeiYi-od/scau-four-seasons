# SPDX-License-Identifier: GPL-3.0-only
"""One grass bed under the narrow concrete walk beside the east stair.

The paving changes fragment and LOD across the two parallel wall bases.
Both the asphalt fan and the granite landing already own incident grass
faces. Compute one ceiling on the unmodified mesh for both owners. Keep
all earlier, deeper cuts and retain the original XZ, face IDs and winding.
"""
from hashlib import sha256

import numpy as np

from street_clearance import constraints

ENTRY = "architecture-entry-6-205503548"
MAIN = ("9b6281fdb8939ffd", 11)
DETAIL = ("6ea8d6606e62b5c0", 25)


def limits(fragment):
    """Return signed WSP parent -> three world Y values in millimetres."""
    from pavement import GRASS, settle

    deck = []
    digest = sha256()
    for part, faces in [(DETAIL, [3]), (MAIN, [372, 373, 374, 376])]:
        ids, data = fragment(*part)
        ink = data["ink"].copy().view(">u4").ravel()
        p = np.rint(data["p"].astype(float) * 2000) / 2000
        up = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1]
        hit = np.isin(ids, faces)
        if (not np.array_equal(ids[hit], faces) or np.any(ink[hit] != 0xB5AD9900)
                or np.any(up[hit] < .01)):
            raise ValueError("changed faculty concrete")
        deck.extend(p[hit])
        if part == MAIN:
            grass = (ink == GRASS) & (up > .00001)
            turf, ordinal = p[grass], ids[grass]
    # The main fragment contains the entire grass ring.
    deck = np.array(deck)
    digest.update(np.rint(deck * 2000).astype("<i4").tobytes())
    _, dy, j = constraints(deck, turf)
    keys = set(map(tuple, turf[j[dy > -.004], :, ::2].reshape(-1, 2)))
    ring = np.array([any(tuple(q) in keys for q in t[:, ::2]) for t in turf])
    old = turf[ring]
    digest.update(ordinal[ring].astype("<i4").tobytes())
    digest.update(np.rint(old * 1000).astype("<i4").tobytes())
    after = settle(deck, old, .001, set())
    if (np.any(after[:, :, 1] > old[:, :, 1]) or (old - after).max() > .264
            or constraints(deck, after)[1].max() > -.003999):
        raise ValueError("unresolved faculty walk")
    heights = np.rint(after[:, :, 1] * 1000).astype("<i4")
    digest.update(heights.tobytes())
    if digest.hexdigest() != "50c8281577638a949e6cc1e13ccd26ce5b454157cb890bb826e3966314dcbac9":
        raise ValueError("changed faculty wall bed " + digest.hexdigest())
    selected = (old != after).any((1, 2))
    return {int(face): y for face, y in zip(ordinal[ring][selected], heights[selected], strict=True)}


def fit_fans(surface, index, turf, soil, lawn, handed):
    """Keep the signed asphalt parents, even when their grass edge lowers."""
    def fragment(page, chunk):
        a, b = surface.chunks.searchsorted([index[page, chunk], index[page, chunk] + 1])
        return surface.ordinal[a:b], surface.v[a:b]

    ceilings = limits(fragment)
    for j in np.flatnonzero((soil != lawn).any((1, 2)) & ~handed):
        if surface.chunks[turf[j]] != index[MAIN]:
            raise ValueError("foreign faculty turf")
        face = int(surface.ordinal[turf[j]])
        if face in ceilings:
            lawn[j, :, 1] = np.minimum(lawn[j, :, 1], ceilings[face] * .001)


def finish(site, fans, limits, edits):
    """Apply the same ceiling to the remaining landing and verge parents."""
    i = site.index[MAIN]
    _, _, y, _, step, _, mask = site.frames[i]
    if site.blocks[i][2:5] != [0, 6191, 2312] or step != .001 or mask:
        raise ValueError("changed faculty grass frame")
    base = round(y * 1000)
    owned = {row[0]: row for p, c, *_, rows in fans if (p, c) == MAIN for row in rows}
    taken = {row[3]: row for row in edits if tuple(row[:2]) == MAIN}
    joints = {}
    for face, heights in limits.items():
        top = heights - base
        if face in owned:
            old, new = owned[face][1:3]
            if (face in taken or len(new) != 9 or np.any(new[1::3] > top)
                    or old[::3] != new[::3] or old[2::3] != new[2::3]):
                raise ValueError("stale faculty walk fan")
        elif face in taken:
            new = taken[face][-1]
            new[1::3] = np.minimum(new[1::3], top).tolist()
        else:
            _, at = site.face([*MAIN, 6191, face])
            old, _ = site.sample(i, at)
            new = old.copy()
            new[1::3] = top.tolist()
            edits.append([*MAIN, 6191, face, old, new])
        for x, h, z in np.reshape(new, (3, 3)):
            if joints.setdefault((x, z), h) != h:
                raise ValueError("split faculty walk joint")
