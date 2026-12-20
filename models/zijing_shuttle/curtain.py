# SPDX-License-Identifier: GPL-3.0-only
"""Sewn canopy edges, rollers and segmented weather curtains.

Vehicle coordinates are in metres. +X is the driver's left. Each drop,
including all of its trim, can be hidden independently of the top rail.
"""

from math import sin, cos, pi, tau


# The long back panel fastens above the rear tyre. The front four panels
# end on the low running board between the wheel arches.
BAYS = (-1.203, -0.585, 0.063, 0.70, 1.322, 2.167)
VALANCE = "minibus_canvas"


def surface(g, name, material, point, nu, nv, reverse=False):
    vertices = [point(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    faces = []
    for j in range(nv):
        for i in range(nu):
            a = i + j * (nu + 1)
            f = (a, a + 1, a + nu + 2, a + nu + 1)
            faces.append(f[::-1] if reverse else f)
    g.mesh(name, material, vertices, faces)


def valance(g, s):
    # Cloth wraps over the hard roof. Ease off at both corners, then
    # let the lower hem sag between ties, with a turned-under return.
    def edge(u, v):
        y = -1.985 + 4.395 * u
        end = max(0, 1 - 18 * min(u, 1 - u)) ** 2
        sag = (0.011 * sin(5 * pi * u) ** 2 + 0.004 * sin(11 * pi * u) ** 2) * (1 - end)
        fold = 0.004 * sin(11 * y + 2 * v) + 0.002 * cos(22 * y - 3 * v)
        x = 0.724 + 0.111 * sin(v * 1.91) + v * fold - 0.045 * end
        z = 2.054 - 0.109 * v**1.55 - sag * v + 0.023 * v * end
        return (s * x, y, z)

    surface(g, "Canopy.Valance", VALANCE, edge, 110, 10, s > 0)

    def hem(u, v):
        x, y, z = edge(u, 1)
        angle = tau * v
        return (x + s * 0.004 * cos(angle), y, z + 0.004 * sin(angle))

    surface(g, "Canopy.Piping", "minibus_binding", hem, 110, 8, s < 0)


def roller(g, s):
    x = s * 0.783
    z = 1.941

    def sleeve(a, b, radius, mat):
        g.rod("RainRoll", mat, (x, a, z), (x, b, z), radius, 24)

    sleeve(-1.986, 2.33, 0.021, "minibus_nickel")
    for y in (-1.937, -1.487, 0.239, 1.864, 2.25):
        g.beam("Canopy.Hangers", "minibus_nickel", (s * 0.724, y, 1.988), (x, y, z), 0.024, 0.012)
    for y in (-1.981, 2.305):
        sleeve(y, y + 0.022, 0.041, "minibus_binding")
        sleeve(y - 0.006, y + 0.028, 0.029, "minibus_chrome")
        sleeve(y - 0.009, y + 0.031, 0.016, "minibus_rim")
        sleeve(y - 0.011, y + 0.033, 0.009, "minibus_black")
    edges = (-1.962, *BAYS, 2.298)
    for a, b in zip(edges, edges[1:]):
        sleeve(a + 0.004, b - 0.004, 0.038, "minibus_roll")
        sleeve(a + 0.012, a + 0.022, 0.039, "minibus_binding")
        sleeve(b - 0.023, b - 0.013, 0.039, "minibus_binding")
        if b - a < 0.2:
            continue
        for y in (a + 0.10, b - 0.10):
            sleeve(y - 0.01, y + 0.01, 0.041, "minibus_black")
            g.box("Canopy.Straps", "minibus_black", (s * 0.798, y, 1.899), (0.006, 0.020, 0.041))
            g.box("Canopy.Straps", "minibus_rim", (s * 0.803, y, 1.894), (0.005, 0.025, 0.010))


def curtain(g, s, bay, a, b):
    side = "L" if s > 0 else "R"
    name = f"RainCurtain.{side}.{bay:02}"
    base = 0.731 if bay == len(BAYS) - 1 else 0.34

    def drop(u, v):
        y = a + 0.0051 + u * (b - a - 0.0102)
        z = base + (1.931 - base) * v
        # Gentle low-frequency billow and smaller creases gathered near
        # the zip. Suppress them at the roller and the bottom weight.
        crease = 0.004 * cos(32 * y + 2 * z) + 0.003 * sin(55 * y - 5 * z + sin(9 * z))
        billow = (0.014 + 0.004 * sin(9 * z + bay)) * sin(pi * u)
        x = 0.797 + (billow + crease) * sin(pi * v)
        return (s * x, y, z)

    surface(g, name, "shuttle_vinyl", drop, 26, 21, s < 0)
    for v in (0, 1):
        z = drop(0, v)[2]
        g.box(name, "minibus_binding", (s * 0.797, (a + b) / 2, z), (0.012, b - a - 0.003, 0.021))
    for u in (0, 1):

        def tape(t, v):
            x, y, z = drop(u, v)
            return (x + s * 0.004, y + (t - 0.5) * 0.010, z)

        surface(g, name, "minibus_binding", tape, 1, 21, s < 0)
    for y in (a + 0.052, b - 0.052):
        g.box(name, "minibus_black", (s * 0.802, y, base - 0.011), (0.009, 0.019, 0.048))
        g.rod(
            name, "minibus_nickel", (s * 0.766, y, base - 0.021), (s * 0.81, y, base - 0.021), 0.005, 10
        )


def build(g, all_curtains=False):
    g.material("minibus_binding", "#cbb494", 0.74)
    g.material("minibus_roll", "#d0c9bf", 0.43)
    g.material("shuttle_vinyl", "#b8c4bf", 0.177, 0.02)
    for s in (-1, 1):
        valance(g, s)
        roller(g, s)
        for bay, (a, b) in enumerate(zip(BAYS, BAYS[1:]), 1):
            if s > 0 or all_curtains or bay == len(BAYS) - 1:
                curtain(g, s, bay, a, b)
