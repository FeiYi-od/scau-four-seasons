# SPDX-License-Identifier: GPL-3.0-only
"""Close a one-unit slit between two lawn panels west of the stairs at
Songshan 4 (854396412). Leave the separate stair footprint, contacts,
tree and both turf faces intact. This is an additive vertical face.
"""

import numpy as np
import shapely as sh
from arena_chords import signed_faces
from game_relief import FACES
from rim_geometry import SCALE, Unbound

PAGE, CHUNK = "d7e487be30af80ea", 14
FRAME = [5703, -170, 12, 74, 0.001]
BOUNDS = (-175, 90.5, -172.83, 91.52)
SOURCE = "f90ff95ee5a9ef2a9ec2198c72a1d840f415c1d06a973470a007abe71049aa25"
HIGH, LOW = 3279, 3285


def panels(tape):
    ink = {i: [153, 183, 97, 4] for i in (HIGH, LOW)}
    cells = signed_faces(tape, PAGE, CHUNK, 23617, FRAME, SOURCE, ink)
    a, high, _ = cells[HIGH]
    low, b, _ = cells[LOW]
    if a != b or np.subtract(high, low).tolist() != [0, 1, 0]:
        raise Unbound("changed Songshan stair turf edge")
    # The ground inspector omits vertical faces. Check the underlying
    # block as well in case a previous pass already supplied this side.
    k = next(i for i, row in enumerate(tape.rows) if row[:2] == [PAGE, CHUNK])
    start = sum(row[-1] for row in tape.rows[:k])
    source = np.memmap(tape.folder / "visible.bin", dtype=FACES, mode="r")
    block = source[start:start + tape.rows[k][-1]]
    if np.isin(block["face"], [HIGH, LOW]).sum() != 2 or any(
        tape.parent[i] in ink for i in tape.patches.get(k, {})
    ):
        raise Unbound("Songshan turf edge already occupied")
    # Both original top edges are traversed in reverse, including the
    # lower endpoint. Nothing projects onto an additional XZ footprint.
    tri = np.asarray([high, a, low])
    points = tri * (SCALE // 1000) + np.array(FRAME[1:4]) * SCALE
    if PAGE in tape.reserved or len(tape.zones.query(sh.LineString(points[:, ::2]), predicate="intersects")):
        raise Unbound("reserved Songshan turf edge")
    tape.check(points)
    return [(PAGE, CHUNK, HIGH, tri)]
