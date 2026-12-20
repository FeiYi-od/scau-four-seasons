# SPDX-License-Identifier: MIT
"""Profiles for the NIU and Ninebot studies. Coordinates are in vehicle space."""

import itertools
from math import cos, pi, sin, tau


def rounded(path, cuts=2):
    """Corner-cut a polyline while retaining both attachment points."""
    for _ in range(cuts):
        out = [path[0]]
        for a, b in itertools.pairwise(path):
            for t in (0.25, 0.75):
                out.append(tuple((1 - t) * u + t * w for u, w in zip(a, b)))
        path = out + [path[-1]]
    return path


def skin(v, name, rows, mat, parent=None, closed=False):
    n, m = len(rows), len(rows[0])
    faces = []
    for j in range(n if closed else n - 1):
        a, b = j * m, ((j + 1) % n) * m
        for k in range(m):
            t = (k + 1) % m
            faces.append((a + k, b + k, b + t, a + t))
    if not closed:
        faces.extend([tuple(range(m)), tuple(range(n * m - 1, (n - 1) * m - 1, -1))])
    ob = v.mesh(name, [pt for row in rows for pt in row], faces, mat, parent, smooth=True)
    if not closed:
        for face in ob.data.polygons[-2:]:
            face.use_smooth = False
    return ob


def turned(v, name, origin, section, mat, parent=None, axis='Y', n=64):
    x, y, z = origin

    def point(d, r, a):
        u, w = r * cos(a), r * sin(a)
        if axis == 'X':
            return x + d, y + u, z + w
        if axis == 'Z':
            return x + u, y + w, z + d
        return x + u, y + d, z + w

    return skin(
        v, name, [[point(d, r, j * tau / n) for d, r in section] for j in range(n)], mat, parent, closed=True
    )


def road_tyre(v, x, radius, half, bead, rubber, parent, count):
    """Continuous carcass with recessed, swept rain grooves, no separate tread plates."""
    h = radius - bead
    # Section ordered from the bead through the sidewall to the centreline.
    section = [
        (0.71, 0, 0),
        (0.87, 0.065, 0),
        (0.958, 0.177, 0),
        (0.995, 0.295, 0),
        (1, 0.402, 0),
        (0.995, 0.483, 0),
        (0.975, 0.56, 0),
        (0.936, 0.65, 0.07),
        (0.865, 0.738, 0.49),
        (0.766, 0.807, 0.82),
        (0.666, 0.867, 0.97),
        (0.50, 0.927, 1),
        (0.412, 0.948, 1),
        (0.371, 0.903, 1),
        (0.338, 0.906, 1),
        (0.31, 0.974, 1),
        (0.199, 0.99, 0.68),
        (0.105, 0.998, 0),
    ]
    profile = section + [(0, 1, 0)] + [(-y, t, grip) for y, t, grip in reversed(section)]
    verts, faces = [], []
    # The two tyre halves are staggered. Only the shoulders have transverse cuts.
    slots = [(0, 0), (0.13, 0), (0.17, 0.84), (0.22, 1), (0.262, 0.18), (0.287, 0), (0.63, 0)]
    for i in range(count):
        for phase, depth in slots:
            for y, t, grip in profile:
                u = abs(y)
                a = tau * (i + phase + 0.67 * u * u + (0.37 * min(1, u * 3) if y < 0 else 0)) / count
                d = bead + h * t - min(0.005, h * 0.095) * depth * grip
                verts.append((x + d * cos(a), half * y, radius + d * sin(a)))
    m = len(profile)
    for i in range(0, len(verts), m):
        j = (i + m) % len(verts)
        for k in range(m):
            q = (k + 1) % m
            faces.append((i + k, j + k, j + q, i + q))
    v.mesh('外胎 · 定向排水槽', verts, faces, rubber, parent, smooth=True)
    for s in (-1, 1):
        v.torus(
            '外胎分模线', (x, s * half, radius), bead + h * 0.394, 0.00062, rubber, parent=parent, n=64, m=6
        )


def rotor(v, x, y, z, outer, steel, wheel):
    """Drill a staggered row of holes through the annular friction surface."""
    verts, faces = [], []
    count = 36
    for height in (y - 0.0023, y + 0.0023):
        for i in range(2 * count):
            a = pi * i / count
            for d in (outer - 0.029, outer - 0.014, outer):
                verts.append((x + d * cos(a), height, z + d * sin(a)))
    layer = 6 * count
    for i in range(count):
        a, b = 6 * i, 6 * (i + 1) % layer
        ring = [a, a + 3, b, b + 1, b + 2, a + 5, a + 2, a + 1]
        hole = len(verts)
        t = (2 * i + 1) * pi / count
        d = outer - (0.0087 if i % 2 else 0.016)
        for height in (y - 0.0023, y + 0.0023):
            for j in range(8):
                phi = (j - 1) * pi / 4
                r, ang = d - 0.0032 * cos(phi), t + 0.0032 * sin(phi) / d
                verts.append((x + r * cos(ang), height, z + r * sin(ang)))
        for j, p in enumerate(ring):
            k = (j + 1) % 8
            q = ring[k]
            faces.append((p, q, hole + k, hole + j))
            faces.append((q + layer, p + layer, hole + 8 + j, hole + 8 + k))
            faces.append((hole + j, hole + k, hole + 8 + k, hole + 8 + j))
            if j in (0, 1, 4, 5):
                faces.append((p, p + layer, q + layer, q))
    v.mesh('制动盘 · 贯穿散热孔', verts, faces, steel, wheel)
