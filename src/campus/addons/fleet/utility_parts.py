# SPDX-License-Identifier: MIT
"""Stamped sheet, road lighting and pressed steel wheels for the utility vehicles."""

from math import copysign, cos, pi, sin, tau


def loft(v, name, rows, mat, parent=None, *, vertical=False, power=0.46):
    """Rounded cross sections defined by station, lower and upper limits and half-width."""
    verts, faces = [], []
    n = 40
    for at, lo, hi, width in rows:
        for i in range(n):
            a, b = cos(i * tau / n), sin(i * tau / n)
            y = width * copysign(abs(a) ** power, a)
            z = (hi + lo) / 2 + (hi - lo) / 2 * copysign(abs(b) ** power, b)
            verts.append((z, y, at) if vertical else (at, y, z))
    for i in range(0, len(verts) - n, n):
        for j in range(n):
            a, b = i + j, i + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.extend([tuple(range(n)), tuple(range(len(verts) - n, len(verts)))])
    obj = v.mesh(name, verts, faces, mat, parent, smooth=True)
    for p in obj.data.polygons[-2:]:
        p.use_smooth = False


def plate(v, name, border, at, thick, mat, parent=None, *, bevel=0.0015, cross=False):
    """Extrude an XZ (or YZ) outline into a thin pressed panel."""
    n = len(border)
    pts = [(a, x, z) if cross else (x, a, z) for a in (at - thick / 2, at + thick / 2) for x, z in border]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, i + n, j + n, j))
    v.mesh(name, pts, faces, mat, parent, bevel=bevel, segments=2)


def bolt(v, x, y, z, side, r, mat, washer, parent=None, *, cross=False):
    def at(k):
        d = side * r * k
        return (x + d, y, z) if cross else (x, y + d, z)

    v.rod('垫圈', at(-0.13), at(0.22), r * 1.32, washer, 12, parent)
    v.rod('镀锌螺栓', at(0.15), at(0.88), r, mat, 6, parent)


def projector(v, x, y, z, r, c, parent=None):
    """Deep reflector bucket, internal LED optic and fluted cover glass, facing +X."""
    v.rod('灯杯', (x - r * 0.83, y, z), (x, y, z), r, c.frame, 36, parent, 0.09 * r)
    v.torus('镀铬反光碗', (x, y, z), 0.75 * r, 0.18 * r, c.chrome, 'X', parent, 36, 10)
    v.rod('光学芯', (x - r * 0.06, y, z), (x + r * 0.136, y, z), 0.56 * r, c.optic, 36, parent, 0.055 * r)
    v.torus('透镜环', (x + r * 0.14, y, z), 0.43 * r, 0.032 * r, c.lens, 'X', parent, 36, 6)
    v.rod('发光单元', (x + r * 0.13, y, z), (x + r * 0.22, y, z), 0.293 * r, c.lens, 24, parent, r * 0.04)
    v.torus('镜圈压条', (x + r * 0.17, y, z), 0.96 * r, 0.066 * r, c.chrome, 'X', parent, 40, 8)
    v.rod('灯玻璃', (x + r * 0.207, y, z), (x + r * 0.24, y, z), 0.941 * r, c.glass, 36, parent)
    for i in (-0.82, -0.72, -0.62, -0.52, 0.52, 0.62, 0.72, 0.82):
        h = r * (0.88 - i * i) ** 0.5
        v.rod(
            '棱镜压纹',
            (x + r * 0.234, y + i * r, z - h),
            (x + r * 0.234, y + i * r, z + h),
            0.023 * r,
            c.glass,
            6,
            parent,
        )


def vented_disc(v, center, side, radius, depth, holes, mat, parent):
    """Stamped wheel centre with dished face and open, rolled ventilation windows.

    Build an annulus around each opening in the *same* welded disc. Inner and
    outer faces share a return lip, so light passes through the web.
    """
    x, y, z = center
    verts, faces, keys = [], [], {}

    def vertex(a, d, height):
        p = (x + radius * d * cos(a), y + side * depth * height, z + radius * d * sin(a))
        key = tuple(round(q, 7) for q in p)
        if key not in keys:
            keys[key] = len(verts)
            verts.append(p)
        return keys[key]

    def band(a, b):
        for j in range(len(a)):
            faces.append((a[j - 1], a[j], b[j], b[j - 1]))

    # An eight-sided perimeter per sector subdivided into sixteen segments.
    outer = (
        [(1 - i / 2, 1) for i in range(4)]
        + [(-1, 1 - i / 2) for i in range(4)]
        + [(i / 2 - 1, -1) for i in range(4)]
        + [(1, i / 2 - 1) for i in range(4)]
    )
    for k in range(holes):
        previous = None
        for offset, bulge in [
            (1, 0.16),
            (0.70, 0.24),
            (0.60, 0.275),
            (0.55, 0.23),
            (0.55, 0.075),
            (0.60, 0.112),
            (0.70, 0.111),
            (1, 0.021),
        ]:
            loop = []
            for j, (a, b) in enumerate(outer):
                if offset < 1:
                    angle = pi / 4 + j * tau / 16
                    a, b = cos(angle) * offset * 0.83, sin(angle) * offset * 0.86
                loop.append(vertex((2 * k + a) * pi / holes, 0.616 + 0.21 * b, bulge - 0.07 * b))
            if previous is not None:
                band(previous, loop)
            previous = loop
    for profile in (
        ((0.406, 0.23), (0.35, 0.41), (0.218, 0.41), (0.215, 0.27), (0.35, 0.27), (0.406, 0.091)),
        ((0.826, 0.09), (0.874, -0.17), (0.928, -0.22), (0.93, -0.36), (0.865, -0.31), (0.826, -0.049)),
    ):
        previous = None
        for d, h in profile:
            loop = [vertex(i * tau / (holes * 4), d, h) for i in range(holes * 4)]
            if previous is not None:
                band(previous, loop)
            previous = loop
    v.mesh('冲压钢轮心与散热孔', verts, faces, mat, parent, smooth=True)
