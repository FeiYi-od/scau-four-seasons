# SPDX-License-Identifier: GPL-3.0-only
"""Append the west door's second pair of lawn T junctions.

The first pair already owns mounted children 1057-1060. Allocate the
new children afterwards, even though 934 precedes 946 in the source.
"""
import json
from hashlib import sha256

import numpy as np

from gym_grade import BLOCK
from west_walks import need, ticks

PRIOR = "33333c3340e0f02cfd62439d75b89bec4a94bc6b8eaf546bc473a281f7aca75d"
SOURCE = "efd7e7ceb3fa9a9f6580a555bf76283fc64326674764b568e09f048326bbde46"


def _side(client):
    i = client.lookup[BLOCK]
    win = client.slots(i)
    xyz = ticks(client.v["p"][win])
    use = ((xyz[:, :, 2] == -706000) & (xyz[:, :, 0] >= 2558000) & (xyz[:, :, 0] <= 2561832)).any(1)
    use |= client.order[win] == 1055
    keys = np.flatnonzero(use) + win.start
    rows = np.c_[client.order[keys], client.v["face"][keys], xyz[use].reshape(-1, 9)]
    need(sha256(rows.astype("<i4").tobytes()).hexdigest() == SOURCE, "Changed gym side source")
    need(np.all(client.colours[keys] == [153, 183, 97, 4]), "Wrong side grass")
    controls = {int(client.order[k]): int(k) for k in keys}
    a, b, north = xyz[controls[934] - win.start]
    c, south, _ = xyz[controls[951] - win.start].copy()
    # 951 was already prolonged by 1 mm with four source-bound slivers.
    # Keep their exact union and all five original pick slots. Rebuild
    # the end using the far point shared by 991 on the neighbouring page.
    far = xyz[controls[1056] - win.start, 1]
    other = client.slots(client.lookup[("9c6cfb3af80027ca", 0, 0, 0)])
    neighbour, = np.flatnonzero(client.order[other] == 991) + other.start
    need(client.v["face"][neighbour] == 991 and np.all(client.colours[neighbour] == [153, 183, 97, 4])
         and np.array_equal(ticks(client.v["p"][neighbour])[1:], [far, south]), "Moved lawn diagonal")
    # Bring the high toe onto the opposite authored edge, not a target
    # colour or arbitrary grid offset. The source has a 1 mm lattice.
    c[1] = 2 * round((a[1] + (b[1] - a[1]) * (c[0] - a[0]) / (b[0] - a[0])) / 2)
    mid = np.rint((b + c) / 4).astype(int) * 2
    changes = {controls[956] * 3 + 1: int(c[1])}
    # Use an interior vertex in the widest triangle, preserving the
    # unbroken diagonal and the two original outside edges.
    centre = np.rint((far + b + south) / 6).astype(int) * 2
    west = np.array([[north, a, c], [north, c, mid], [north, mid, b]])
    east = np.array([[south, far, centre], [far, b, centre], [b, south, centre],
                     [south, b, mid], [south, mid, c]])
    strip = [controls[j] for j in (951, 1053, 1054, 1055, 1056)]

    def area(faces):
        return np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])[:, 1]

    for slots, faces in (([controls[934]], west), (strip, east)):
        old = xyz[np.array(slots) - win.start]
        need(np.all(area(faces) > 0) and area(faces).sum() == area(old).sum(), "Different lawn footprint")
    splits = {controls[934]: west}
    splits.update({k: tri[None] for k, tri in zip(strip, east, strict=True)})
    return changes, splits


def append(client, result, packet):
    row, = [r for r in result["rows"] if (r["page"], r["chunk"]) == BLOCK[:2]]
    need(sha256(json.dumps(row, sort_keys=True, separators=(",", ":")).encode()).hexdigest() == PRIOR,
         "Previous gym lawn addresses changed")
    update = packet(client, *_side(client))
    part, = update["rows"]
    need(all(part[k] == row[k] for k in ("page", "chunk", "fragment", "frame")), "Moved gym lawn")
    row["corners"].extend(part["corners"])
    row["fans"].extend(part["fans"])
