# SPDX-License-Identifier: GPL-3.0-only
"""Removable scenic interior for the curved booth. Not a room survey."""

from math import cos, sin, pi


def fit_out(g, x, y, r, zfloor):
    m = g.material
    birch = m("e_interior_birch", "#b68563", 0.46)
    steel = m("e_interior_steel", "#9ca6a8", 0.34, 0.4)
    dark = m("e_interior_graphite", "#343e41", 0.38)
    blind = m("e_interior_shades", "#d0c5af", 0.57, 0.08)
    desk = m("e_interior_counter", "#d7cdb9", 0.45)
    linen = m("e_interior_fabric", "#326c72", 0.74)
    files = [
        m("e_interior_folder" + str(i), c) for i, c in enumerate(["#86402f", "#1c5772", "#b59862"])
    ]
    bulb = m("glow_interior", "#ffebcd", 0.32)

    def b(mat, c, size, ang=0.0):
        g.box("Office", mat, c, size, ang)

    def pin(mat, x, y, a, b, r):
        g.rod("Office", mat, (x, y, a), (x, y, b), r, 12)

    # Sectional blinds hung on individual rails behind the nine panes.
    for i in range(9):
        a = -pi + (i + 0.5) * pi / 9
        X, Y = x + (r - 0.205) * cos(a), y + (r - 0.205) * sin(a)
        b(steel, (X, Y, 2.939), (0.068, 0.81, 0.072), a)
        n = [8, 7, 7, 9, 5, 6, 9, 8, 8][i]
        for j in range(n):
            b(blind, (X, Y, 2.89 - 0.034 * j), (0.042, 0.796, 0.012), a)
        for t in (-0.284, 0.284):
            pin(blind, X - t * sin(a), Y + t * cos(a), 2.882 - n * 0.034, 2.923, 0.003)
        b(steel, (X, Y, 2.880 - n * 0.034), (0.035, 0.798, 0.021), a)
    # Island counter with two screen backs, monitor feet and a pair of chairs.
    Y = y - 0.91
    b(birch, (x, Y, 1.136), (3.54, 0.707, 0.066))
    b(desk, (x, Y - 0.295, 0.68), (3.414, 0.041, 0.861))
    for s in (-1, 1):
        X = x + s * 0.86
        b(desk, (x + s * 1.68, Y, 0.68), (0.045, 0.595, 0.861))
        b(steel, (X, Y, 1.182), (0.31, 0.22, 0.022))
        pin(dark, X, Y, 1.18, 1.59, 0.032)
        b(dark, (X, Y + 0.085, 1.492), (0.56, 0.063, 0.336), 0.08 * s)
        b(linen, (X, Y + 0.12, 1.492), (0.522, 0.023, 0.306), 0.08 * s)
        b(dark, (X, Y + 0.23, 1.183), (0.394, 0.142, 0.026))
        pin(steel, X, Y + 0.762, zfloor, 0.68, 0.034)
        b(dark, (X, Y + 0.762, 0.286), (0.414, 0.48, 0.043))
        b(linen, (X, Y + 0.762, 0.686), (0.46, 0.44, 0.093))
        b(dark, (X, Y + 0.962, 0.964), (0.427, 0.058, 0.628))
        b(linen, (X, Y + 0.92, 1.045), (0.406, 0.063, 0.442))
        for a in (-1, 1):
            for t in (-1, 1):
                pin(dark, X + a * 0.193, Y + 0.762 + 0.222 * t, zfloor, 0.276, 0.029)
        for cy in (-1.37, 1.75):
            X = x + s * 1.04
            b(steel, (X, cy, 3.15), (1.268, 0.475, 0.086))
            b(bulb, (X, cy, 3.1), (1.192, 0.399, 0.024))
            for k in range(9):
                b(desk, (X + (k - 4) * 0.137, cy, 3.087), (0.015, 0.405, 0.022))
    X = x + 1.56
    for j in range(4):
        b(desk, (X, 3.222, 0.266 + j * 0.529), (1.23, 0.405, 0.053))
        b(steel, (X + 0.589, 3.222, 0.529 + j * 0.529), (0.037, 0.401, 0.53))
        b(steel, (X - 0.589, 3.222, 0.529 + j * 0.529), (0.037, 0.401, 0.53))
        for k in range(6 + j):
            xx = X - 0.49 + k * 0.087
            b(files[(j + k) % 3], (xx, 3.213, 0.482 + j * 0.529), (0.076, 0.286, 0.381))
            b(desk, (xx, 3.066, 0.546 + j * 0.529), (0.052, 0.009, 0.107))
    b(desk, (X, 3.222, 2.382), (1.23, 0.405, 0.053))
