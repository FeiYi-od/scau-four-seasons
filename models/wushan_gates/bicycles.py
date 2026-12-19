# SPDX-License-Identifier: GPL-3.0-only
"""Original, unmarked campus bicycles and hoops. Local units are metres."""

from math import sin, cos, tau


def _parking(g, x, ys, slots):
    m = g.material
    iron = m("cycle_alloy", "#abb3b5", 0.32, 0.76)
    tire = m("cycle_tyres", "#292b2a", 0.72, 0.0)
    black = m("cycle_rubber", "#383635", 0.44, 0.08)
    shell = m("cycle_shell", "#505756", 0.41, 0.39)
    rear = m("cycle_taillight", "#a32921", 0.32, 0.06)
    front = m("cycle_headlight", "#e9e4d0", 0.2, 0.14)
    paint = [
        m("cycle_paint" + str(i), hexcode, 0.32, 0.28)
        for i, hexcode in enumerate(("#398994", "#e7ae3c", "#353e50", "#a2453c", "#d9e0d9", "#3873a2"))
    ]
    z0 = 0.13
    # Individual rounded side hoops. The stand is continuous even at vacancies.
    for y in ys:
        for d in (-0.126, 0.126):
            Y = y + d
            for X in (x + 0.386, x + 0.853):
                g.box("CycleStand", iron, (X, Y, z0 + 0.018), (0.105, 0.083, 0.036))
            path = [
                (x + 0.386, Y, z0 + 0.022),
                (x + 0.386, Y, z0 + 0.334),
                (x + 0.412, Y, z0 + 0.397),
                (x + 0.478, Y, z0 + 0.427),
                (x + 0.763, Y, z0 + 0.427),
                (x + 0.827, Y, z0 + 0.397),
                (x + 0.853, Y, z0 + 0.334),
                (x + 0.853, Y, z0 + 0.022),
            ]
            for u, v in zip(path, path[1:]):
                g.rod("CycleStand", iron, u, v, 0.016, 6)
    for X in (x + 0.386, x + 0.853):
        g.box(
            "CycleStand",
            shell,
            (X, (ys[0] + ys[-1]) / 2, z0 + 0.024),
            (0.044, ys[-1] - ys[0] + 0.425, 0.048),
        )

    def bicycle(index, color, angle, electric):
        name = "Bicycle.%02d" % index
        c, s = cos(angle), sin(angle)

        def p(a, b, h):
            return x + 0.57 + c * (a - 0.57) - s * b, ys[index] + s * (a - 0.57) + c * b, z0 + h

        def pipe(mat, u, v, r, n=6):
            g.rod(name, mat, p(*u), p(*v), r, n)

        def block(mat, u, w):
            g.box(name, mat, p(*u), w, angle)

        def torus(a, z, r, t, mat, n=24, k=6):
            points = []
            quads = []
            for i in range(n):
                u = tau * i / n
                for j in range(k):
                    v = tau * j / k
                    rt = r + t * cos(v)
                    points.append(p(a + rt * cos(u), t * sin(v), z + rt * sin(u)))
                    q = i * k + j
                    h = i * k + (j + 1) % k
                    quads.append((q, h, (h + k) % (n * k), (q + k) % (n * k)))
            g.mesh(name, mat, points, quads)

        col = paint[color]
        R = 0.277 if electric else 0.332
        thick = 0.042 if electric else 0.026
        back, head = -0.49, 0.577
        for a in (back, head):
            torus(a, R, R - thick, thick, tire)
            torus(a, R, R - 2 * thick, 0.012, iron, 24, 4)
            hub = 0.112 if electric and a == back else 0.036
            pipe(shell, (a, -0.05, R), (a, 0.05, R), hub, 12)
            pipe(iron, (a, -0.087, R), (a, 0.087, R), 0.019, 8)
            for i in range(16):
                u = tau * i / 16
                pipe(
                    iron,
                    (a, (-1) ** i * 0.022, R),
                    (a + cos(u) * (R - 2 * thick), 0, R + sin(u) * (R - 2 * thick)),
                    0.003,
                    4,
                )
            # Short fender arcs leave the lower half of each wheel open.
            start = 0.435 if a == back else 1.03
            end = 2.82 if a == back else 2.49

            def fender(i):
                u = start + i * (end - start) / 10
                return p(a + (R + 0.021) * cos(u), 0, R + (R + 0.021) * sin(u))

            for i in range(10):
                g.beam(name, col if electric else shell, fender(i), fender(i + 1), 0.078, 0.014)
        crank = (-0.066, 0, 0.287)
        seat = (-0.202, 0, 0.733)
        stem = (0.447, 0, 0.735)
        for b in (-0.07, 0.07):
            pipe(col, (back, b, R), crank, 0.017)
            pipe(col, (back, b, R), seat, 0.014)
            pipe(col, (head, b, R), (0.485, b, 0.588), 0.019)
            pipe(col, (0.485, b, 0.588), stem, 0.019)
        pipe(col, crank, seat, 0.027)
        pipe(col, crank, (0.492, 0, 0.59), 0.041 if electric else 0.028)
        pipe(col, (0.485, 0, 0.572), (0.413, 0, 0.839), 0.031)
        if electric:
            block(col, (0.067, 0, 0.321), (0.463, 0.252, 0.081))
            block(black, (0.078, 0, 0.371), (0.43, 0.22, 0.024))
            block(shell, (-0.181, 0, 0.541), (0.184, 0.212, 0.311))
            block(col, (-0.205, 0, 0.672), (0.223, 0.228, 0.072))
        else:
            pipe(col, seat, stem, 0.022)
            pipe(shell, (back, -0.065, R + 0.046), (-0.063, -0.065, 0.362), 0.013)
            pipe(shell, (back, -0.065, R - 0.041), (-0.063, -0.065, 0.213), 0.009)
        pipe(iron, (-0.066, -0.078, 0.287), (-0.066, 0.078, 0.287), 0.049, 10)
        for k in (-1, 1):
            pipe(
                shell,
                (-0.066, k * 0.076, 0.287),
                (-0.066 + 0.082 * k, k * 0.088, 0.287 + 0.121 * k),
                0.011,
            )
            block(black, (-0.066 + 0.082 * k, k * 0.119, 0.287 + 0.121 * k), (0.07, 0.099, 0.028))
        pipe(iron, seat, (-0.234, 0, 0.85), 0.019)
        block(black, (-0.241, 0, 0.854), (0.207, 0.162, 0.066))
        block(black, (-0.117, 0, 0.852), (0.09, 0.079, 0.044))
        block(shell, (-0.507, 0, 0.737), (0.36, 0.195, 0.026))
        if electric:
            block(black, (-0.502, 0, 0.778), (0.317, 0.193, 0.064))
        for b in (-0.084, 0.084):
            pipe(iron, (back, b, R), (-0.618, b, 0.729), 0.009)
            pipe(iron, (back, b, R), (-0.361, b, 0.729), 0.009)
        block(rear, (-0.691, 0, 0.707), (0.031, 0.089, 0.044))
        pipe(iron, (0.413, 0, 0.834), (0.377, 0, 1.003), 0.019)
        pipe(iron, (0.38, -0.19, 1.002), (0.38, 0.19, 1.002), 0.014)
        for k in (-1, 1):
            pipe(black, (0.38, k * 0.17, 1.002), (0.32, k * 0.294, 1.035), 0.022)
            pipe(iron, (0.379, k * 0.189, 0.985), (0.414, k * 0.253, 1.001), 0.008)
        pipe(shell, (0.419, 0, 0.837), (0.494, 0, 0.837), 0.052, 10)
        pipe(front, (0.489, 0, 0.837), (0.505, 0, 0.837), 0.044, 10)
        pipe(shell, (-0.108, -0.065, 0.29), (-0.271, -0.225, 0.017), 0.012)
        block(black, (-0.273, -0.224, 0.014), (0.04, 0.043, 0.028))
        if electric or index % 2 == 0:
            block(shell, (0.66, 0, 0.747), (0.259, 0.324, 0.024))
            pipe(shell, (0.447, 0, 0.722), (0.681, 0, 0.727), 0.014)
            for k in (-1, 1):
                pipe(shell, (0.515, k * 0.186, 0.947), (0.809, k * 0.186, 0.947), 0.009)
                pipe(
                    shell, (0.662 + k * 0.147, -0.186, 0.947), (0.662 + k * 0.147, 0.186, 0.947), 0.009
                )
                for j in range(-3, 4):
                    pipe(
                        shell,
                        (0.66 + j * 0.041, k * 0.155, 0.751),
                        (0.66 + j * 0.048, k * 0.186, 0.947),
                        0.005,
                        4,
                    )
                    pipe(
                        shell,
                        (0.66 + k * 0.127, j * 0.048, 0.751),
                        (0.66 + k * 0.148, j * 0.058, 0.947),
                        0.005,
                        4,
                    )

    for i, col, a, e in slots:
        bicycle(i, col, a, e)


def east(g):
    _parking(
        g,
        7.34,
        [12.62 + 0.741 * i for i in range(8)],
        [
            (0, 0, 0.038, False),
            (1, 4, -0.078, True),
            (3, 1, 0.014, False),
            (4, 2, 0.044, True),
            (6, 5, 0.076, False),
            (7, 3, -0.032, False),
        ],
    )


def west(g):
    _parking(g, 6.77, [5.114, 5.93, 6.746], [(0, 2, -0.049, True), (2, 0, 0.084, False)])
