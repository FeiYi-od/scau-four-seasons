# SPDX-License-Identifier: GPL-3.0-only
"""Join the two native grass courses under the west banyan at QB-020.

The long edge has two versions of each endpoint in the original WSP.
Choose only between those existing controls, using actual walk support
at each end. The adjacent 4 mm triangular return collapses in its own
slot once both copies coincide. One metre east two T junctions need the
same stations in each adjoining grass course. No new footprint or collider.
"""
from hashlib import sha256

import numpy as np

from grade_surface import Grade
from west_walks import need, ticks

BLOCK = ("c28f3d1f4df3b90f", 10, 0, 2909)
# Active ordinal, parent and all three ordered XYZ (half-mm) of each of
# the 30 incident triangles, including prior fan/edge children.
SOURCE = "b82cf512083fe74b8b842fe533f689aff7d4641b027aaa697168ae384ff12ef2"


def seat(d, changes, splits):
    block = d.lookup.get(BLOCK)
    need(block is not None and d.frames[block] == [973, 1264, -18, -360, 0.001], "Moved gym lawn")
    window = d.slots(block)
    p = ticks(d.v["p"][window])
    ends = np.array([[1276, 0, -352.2], [1276, 0, -357.8]])
    use = (p[:, :, 0] == ticks(ends)[0, 0]) & np.isin(p[:, :, 2], ticks(ends)[:, 2])
    joints = np.array([[1277, 0, z] for z in (-355, -354, -353.8, -353)])
    east = (p[:, :, 0] == ticks(joints)[0, 0]) & np.isin(p[:, :, 2], ticks(joints)[:, 2])
    mask = (use | east).any(1)
    active = np.flatnonzero(mask) + window.start
    record = np.c_[d.order[active], d.v["face"][active], p[mask].reshape(len(active), 9)]
    need(sha256(record.astype("<i4").tobytes()).hexdigest() == SOURCE, "Changed gym lawn source")
    need(np.all(d.colours[active] == [153, 183, 97, 4]), "Changed gym turf pigment")
    need(all(i not in splits and not any(i * 3 + j in changes for j in range(3)) for i in active),
         "Conflicting gym lawn fit")

    frame = d.meta["frame"]
    grid = np.memmap(d.folder / "survey.i16", mode="r", dtype="<i2", shape=(frame["rows"], frame["cols"]))
    grade = Grade(d.folder, frame, grid)
    heights = grade(ends)
    pending = {}
    for (_, _, z), h, count in zip(ticks(ends), heights, (3, 6), strict=True):
        i, j = np.where(use & (p[:, :, 2] == z))
        ys = p[i, j, 1]
        choices = np.unique(ys)
        need(len(choices) == 2, "Missing gym lawn edge")
        nearest = int(choices[np.argmin(abs(choices - h * 2000))])
        need(abs(nearest - h * 2000) <= 17 and (ys != nearest).sum() == count,
             "Review gym lawn support")
        for k in np.flatnonzero(ys != nearest):
            pending[int((window.start + i[k]) * 3 + j[k])] = nearest

    # East edge of 946 ends 200 mm beyond the start of 889. Reuse both
    # original vertices plus one common mid-station on the 1 mm lattice.
    # Two three-piece fans keep paired pick IDs and the original winding.
    def piece(source):
        slot, = active[d.order[active] == source]
        return int(slot), p[slot - window.start]

    left, (west, c, a) = piece(946)
    right, (b, e, tip) = piece(889)
    line = np.stack([a, b, c, e])
    need(np.array_equal(line[:, ::2], ticks(joints)[:, ::2]), "Moved gym T junction")
    need(np.max(abs(grade(joints) - line[:, 1] / 2000)) < 0.122,
         "Review gym T junction support")
    mid = np.rint((b + c) / 4).astype(int) * 2
    for slot, pole, edge in ((left, west, (c, mid, b, a)), (right, tip, (b, mid, c, e))):
        fan = np.array([[pole, u, v] for u, v in zip(edge[:-1], edge[1:], strict=True)])
        src = p[slot - window.start]

        def area(rows):
            u = rows[:, 1] - rows[:, 0]
            v = rows[:, 2] - rows[:, 0]
            return u[:, 2] * v[:, 0] - u[:, 0] * v[:, 2]

        need(np.all(area(fan) > 0) and area(fan).sum() == area(src[None])[0], "Shifted lawn edge")
        splits[slot] = fan
    changes.update(pending)
