# SPDX-License-Identifier: GPL-3.0-only
"""Re-cut Huijing North Road at its existing split vertices after grade recovery.

The two short edges and their opposite chord differ by up to 2.41 mm in
plan, enough for daylight at walking height. No new control points or bed.
"""

from hashlib import sha256

import numpy as np
from rim_geometry import SCALE, Unbound

PAGE, CHUNK = "2f8d169b3efd43a5", 16
BOUNDS = (-41, 592, -8, 613)
FRAME = [2488, -24, -3, 600, 0.001]
SOURCE = "a5962720db6ab2d7134a5f9ce3532fa6c4f3344073e85c003e1325e852136b0b"
# Original face, long side, neighbours which own the two short sides.
JOINS = (
    (548, 1, 544, 545), (932, 2, 935, 936), (1008, 2, 1011, 1012), (1062, 2, 1065, 1066),
    (1346, 2, 1349, 1350), (1392, 1, 1388, 1389), (1473, 1, 1468, 1469), (1474, 2, 1472, 1473),
    (1476, 2, 1479, 1480), (1535, 1, 1530, 1531), (1536, 2, 1534, 1535), (1538, 2, 1541, 1542),
    (1599, 2, 1602, 1603), (1645, 1, 1641, 1642), (1683, 1, 1679, 1680), (1685, 1, 1686, 1687),
    (1686, 2, 1690, 1691), (1738, 2, 1744, 1745), (1739, 1, 1735, 1736), (1745, 1, 1733, 1734),
    (1857, 1, 1851, 1852), (1858, 2, 1856, 1857), (1860, 2, 1863, 1864), (1952, 1, 1948, 1949),
    (1954, 1, 1955, 1956), (1955, 2, 1959, 1960), (2051, 1, 2047, 2048), (2136, 2, 2147, 2148),
    (2142, 2, 2145, 2146), (2143, 1, 2136, 2137), (2243, 1, 2239, 2240), (2318, 2, 2321, 2322),
    (2407, 1, 2403, 2404),
)
TIP = (2051, 2052)


def split(faces):
    return split_joins(faces, JOINS, TIP)


def split_joins(faces, joins, tip=None):
    """Match the reverse B-C-A chain including height, not a projected midpoint."""
    result = {}
    for face, edge, left, right in joins:
        if face in result:
            raise Unbound("repeated Huijing chord")
        tri = faces[face]
        a, b, d = tri[edge:] + tri[:edge]
        first, last = faces[left], faces[right]
        if b not in first or a not in last:
            raise Unbound("lost Huijing side")
        c = first[(first.index(b) + 1) % 3]
        if c != last[last.index(a) - 1]:
            raise Unbound("disconnected Huijing midpoint")
        if tip and face == tip[0]:
            # C lies just past A-D. Splitting only 2051 inverts its
            # narrow tip. Reuse the adjacent 2052 vertex across A-D.
            u, v, e = faces[tip[1]]
            if (u, v) != (a, d) or tip[1] in result:
                raise Unbound("changed Huijing tip")
            result[face] = [(c, b, d)]
            result[tip[1]] = [(a, c, e), (c, d, e)]
        else:
            result[face] = [(a, c, d), (c, b, d)]
    for batch in result.values():
        for a, b, c in batch:
            if (b[0] - a[0]) * (c[2] - a[2]) >= (b[2] - a[2]) * (c[0] - a[0]):
                raise Unbound("folded Huijing road")
    return result


def panels(tape):
    return signed_panels(tape, PAGE, CHUNK, 7609, FRAME, SOURCE, JOINS, TIP)


def signed_panels(tape, page, chunk, first, frame, source, joins, tip=None):
    """Bind both sides of each cut in the final, post-recovery millimetre frame."""
    keys = {i for f, _, l, r in joins for i in (f, l, r)}
    if tip:
        keys.add(tip[1])
    colours = {face: [121, 123, 119, 5] for face in keys}
    cells = signed_faces(tape, page, chunk, first, frame, source, colours)
    cuts = split_joins(cells, joins, tip)
    return [(page, chunk, k, np.asarray(batch)) for k, batch in sorted(cuts.items())]


def signed_faces(tape, page, chunk, first, frame, source, colours):
    """Read all original faces before cutting any shared donor."""
    parts = [k for k, row in enumerate(tape.rows) if row[:2] == [page, chunk]]
    if len(parts) != 1 or tape.rows[parts[0]][2:5] != [0, first, frame[0]]:
        raise Unbound("changed Huijing road frame")
    # Other seams can add children after the original faces. Tape.commands
    # binds their current total to the runtime frame.
    actual = tape.frames[parts[0]]
    if actual[:5] != frame or actual[5] < frame[0] or actual[6]:
        raise Unbound("changed Huijing road frame")
    cells = {}
    for i in np.flatnonzero(tape.chunk == parts[0]):
        face = int(tape.order[i])
        if face not in colours:
            continue
        if face in cells or tape.parent[i] != face or tape.paint[i].tolist() != colours[face] * 3:
            raise Unbound("changed Huijing course source")
        local = tape.p[i] - SCALE * np.array(frame[1:4])
        if np.any((1000 * local) % SCALE):
            raise Unbound("off-grid Huijing vertex")
        cells[face] = (1000 * local // SCALE).tolist()
    rows = [[k, *np.ravel(cells[k])] for k in sorted(cells)]
    if cells.keys() != colours.keys() or sha256(np.asarray(rows, "<i4").tobytes()).hexdigest() != source:
        raise Unbound("recheck Huijing chord and both recovered road edges")
    return cells
