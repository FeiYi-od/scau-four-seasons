# SPDX-License-Identifier: GPL-3.0-only
"""Two-sided decoration fitted to the windscreen. Measurements are estimates."""

from math import cos, sin, tau
from coach import front


def build(g):
    plum = g.material("fare_plum", "#642d51", 0.59)
    cream = g.material("fare_cream", "#fff6df", 0.52)
    rose = g.material("fare_rose", "#cd93ac", 0.54)
    sun = g.material("fare_sun", "#ffd3d7", 0.48)
    centre = -0.423

    def patch(name, key, x, z, w, h, d, nx=24, nz=1):
        pts, faces = [], []
        for j in range(nz + 1):
            v = z + h * (j / nz - 0.5)
            for i in range(nx + 1):
                u = x - w * (i / nx - 0.5)
                n = len(pts)
                pts.append((u, front(u, v) + d, v))
                if i and j:
                    faces.append((n - nx - 2, n - nx - 1, n, n - 1))
        g.mesh("Tariff." + name, key, pts, faces)

    def disc(x, z, r, offset, key, outside=False):
        verts = []
        for i in range(36):
            a = i * tau / 36
            u = x + r * cos(a) * (1 if outside else -1)
            v = z + r * sin(a)
            verts.append((u, front(u, v) + offset, v))
        g.mesh("Sunstrip.Wheels" if outside else "Tariff.Wheels", key, verts, [tuple(range(36))])

    patch("Backing", "minibus_rim", centre, 1.6975, 0.402, 0.212, 0.008, 36, 18)
    patch("Border", cream, centre, 1.6975, 0.402, 0.212, 0.009, 36, 18)
    patch("Paper", plum, centre, 1.6975, 0.398, 0.209, 0.010, 36, 18)
    patch("Line", cream, centre, 1.676, 0.368, 0.0018, 0.012)
    patch("Road", rose, centre, 1.607, 0.398, 0.001, 0.012)
    for sign in (-1, 1):
        x = centre + 0.099 * sign
        patch("Roof", rose, x, 1.621, 0.038, 0.0013, 0.013, 5)
        patch("Body", rose, x, 1.613, 0.038, 0.004, 0.013, 5)
        for k in (-1, 0, 1):
            patch("Pillar", rose, x + 0.017 * k, 1.6175, 0.0013, 0.006, 0.013, 1)
        for k in (-1, 1):
            disc(x + 0.012 * k, 1.61, 0.0036, 0.014, rose)
            disc(x + 0.012 * k, 1.61, 0.0018, 0.015, plum)
    # The pale pink wheels are part of the exterior wordmark.
    for x in (-0.143, 0.143):
        disc(x, 1.768, 0.016, -0.013, sun, True)
