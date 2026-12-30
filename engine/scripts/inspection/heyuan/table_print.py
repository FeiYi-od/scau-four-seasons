# SPDX-License-Identifier: GPL-3.0-only
"""Laminated tabletop slips, from 02:55, 04:35, 07:30 and 07:55.

At 07:55 the near right corner projects to approximately (3315,1799),
(3537,1827), (3692,1942), (3427,1906) in the 3840 × 2160 frame. Rectifying
both tabletops suggests a slip of about 17 × 18.5 cm. The original lettering
and square symbol do not resolve. Use the same ornamental square throughout,
without generating, tracing or embedding any code or payment information.
"""

from itertools import groupby

import posters
from common import mat

WIDTH = 0.170
DEPTH = 0.186
_MARK = (
    "1110111111011",
    "1010110100111",
    "1111100110101",
    "0101111101111",
    "1111000001011",
    "0101000001110",
    "1111000001011",
    "1101000001111",
    "0111000001101",
    "1110111111011",
    "1011101110110",
    "1100110011101",
    "1111011110111",
)


def _layout():
    """Partition one sheet into ink and paper. All dimensions in mm.

    Adjacent colours share an edge, never two overlapping planes. This also
    keeps the pattern legible in the GLB without a separate texture atlas.
    """
    paper, coral, grey, ink = range(4)

    def strip(top, bottom, spans=(), left=0, right=170):
        for start, end, colour in spans:
            if left < start:
                yield paper, left, top, start, bottom
            yield colour, start, top, end, bottom
            left = end
        if left < right:
            yield paper, left, top, right, bottom

    # Only the colour and spacing of the faded header are observable.
    yield from strip(0, 8)
    yield from strip(8, 11, [(8, 162, coral)])
    yield from strip(11, 17)
    yield from strip(17, 23, [(11, 25, coral), (30, 66, coral), (117, 156, grey)])
    yield from strip(23, 42)
    for j, row in enumerate(_MARK):
        top = 42 + 5 * j
        cursor = 94
        spans = []
        for bit, run in groupby(row):
            end = cursor + 5 * len(list(run))
            if bit == "1":
                spans.append((cursor, end, ink))
            cursor = end
        yield from strip(top, top + 5, spans, 94)
    # Faint short rules stand in for the unreadable microprint.
    yield from strip(42, 51, [(11, 48, grey)], right=94)
    yield from strip(51, 62, right=94)
    for j, end in enumerate((81, 72, 79, 55)):
        yield from strip(62 + j * 10, 65 + j * 10, [(11, end, grey)], right=94)
        yield from strip(65 + j * 10, 72 + j * 10, right=94)
    yield from strip(102, 107, right=94)
    yield from strip(107, 114)
    yield from strip(114, 118, [(101, 152, grey)])
    yield from strip(118, 167)
    yield from strip(167, 169, [(11, 158, grey)])
    yield from strip(169, 186)


def _template():
    """Merge matching runs and index shared vertices once per finish."""
    points = {}
    faces = [[] for _ in range(4)]

    def corner(x, y, z=0.00064):
        point = (x / 1000 - WIDTH / 2, DEPTH / 2 - y / 1000, z)
        return points.setdefault(point, len(points))

    strips = {}
    for colour, x0, y0, x1, y1 in _layout():
        key = colour, x0, x1
        y0 = strips.pop((*key, y0), y0)
        strips[(*key, y1)] = y0
    for (colour, x0, x1, y1), y0 in strips.items():
        faces[colour].append(
            (corner(x0, y0), corner(x0, y1), corner(x1, y1), corner(x1, y0))
        )
    rim = [(0, 0), (0, 186), (170, 186), (170, 0)]
    for a, b in zip(rim, rim[1:] + rim[:1]):
        faces[0].append((corner(*a, 0), corner(*b, 0), corner(*b), corner(*a)))

    # A third-floor batch splits meshes by finish. Avoid copying unused
    # vertices of the other three colours into each mesh.
    coords = list(points)
    for group in faces:
        order = dict.fromkeys(i for quad in group for i in quad)
        indices = {original: i for i, original in enumerate(order)}
        yield (
            [coords[i] for i in order],
            [tuple(indices[i] for i in quad) for quad in group],
        )


_SHEET = tuple(_template())


def bind_uv(ob):
    """One full image per laminated face, even across the batched upper floor."""
    if "table" not in posters.loaded:
        return
    data = ob.data
    slot = next(
        (
            i
            for i, m in enumerate(data.materials)
            if m and m.get("poster_id") == "table"
        ),
        None,
    )
    if slot is None:
        return
    layer = data.uv_layers.new(name="UVMap")
    for face in data.polygons:
        if face.material_index == slot:
            for loop, uv in zip(
                face.loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1)), strict=True
            ):
                layer.data[loop].uv = uv


def slip(x, y, top, scale=1.0):
    if "table" in posters.loaded:
        _, finish, _ = posters.print_material("table", 0)
        a, b = WIDTH * scale / 2, DEPTH * scale / 2
        z = top + 0.00064
        points = [
            (x - a, y - b, z),
            (x + a, y - b, z),
            (x + a, y + b, z),
            (x - a, y + b, z),
        ]
        yield finish, points, [(0, 1, 2, 3)]
        rim = mat("桌贴 · 白色覆膜", "#faf9ef", 0.238)
        yield (
            rim,
            points + [(u, v, top) for u, v, _ in points],
            [(j, j + 4, (j + 1) % 4 + 4, (j + 1) % 4) for j in range(4)],
        )
        return
    colours = (
        mat("桌贴 · 白色覆膜", "#faf9ef", 0.238),
        mat("桌贴 · 淡朱色", "#d49a92", 0.265),
        mat("桌贴 · 浅青灰", "#b8ccca", 0.265),
        mat("桌贴 · 方纹", "#454952", 0.265),
    )
    for finish, (points, faces) in zip(colours, _SHEET):
        yield (
            finish,
            [(x + a * scale, y + b * scale, top + c) for a, b, c in points],
            faces,
        )


def corner_slips(tables):
    """07:55: one on each outer corner of a paired table, clear of the joint."""
    for x, y, top in tables:
        paired_right = any(
            1.39 <= other_x - x <= 1.42 and abs(other_y - y) < 0.02
            for other_x, other_y, _ in tables
        )
        edge = 0.695 - WIDTH / 2 - 0.012
        yield from slip(
            x - edge if paired_right else x + edge, y - 0.365 + DEPTH / 2 + 0.012, top
        )
