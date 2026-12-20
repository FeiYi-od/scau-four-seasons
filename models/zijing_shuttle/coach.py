# SPDX-License-Identifier: GPL-3.0-only
"""Body of an open electric campus shuttle. Metres, +Z up, nose at -Y.
Scale and moulding profiles are estimates from SCAU photographs, not factory CAD.
"""

from math import sin, cos, tau, pi
from geometry import normal, sub, cross
import curtain


def front(x, z):
    # Front fanout of the curved windscreen, increasing rake up to the visor.
    u = (z - 0.904) / 1.107
    return -2.638 + 0.143 * (x / 0.765) ** 4 + 0.046 * u + 0.215 * u * u + 0.24 * u**5


def nose(x, z):
    return -2.638 + 0.137 * (x / 0.774) ** 4 + 0.025 * (z - 0.57) ** 2


def make(g, all_curtains=False):
    paint = g.material("minibus_white", "#eef3ef", 0.29, 0.085)
    trim = g.material("minibus_trim", "#e0e8e8", 0.315, 0.16)
    black = g.material("minibus_black", "#212325", 0.53, 0.075)
    seal = g.material("minibus_seal", "#10151c", 0.33, 0.12)
    graphite = g.material("minibus_rim", "#393e45", 0.29, 0.25)
    band = g.material("minibus_teal", "#00665f", 0.51, 0.02)
    canvas = g.material(curtain.VALANCE, "#dfc6a8", 0.79)
    pink = g.material("minibus_pink", "#d95884", 0.42, 0.02)
    g.material("minibus_text", "#006956", 0.54, 0.045)
    g.material("minibus_ivory", "#fffef5", 0.39, 0.05)
    g.material("minibus_number", "#941831", 0.49, 0.05)
    g.material("minibus_ink", "#141518", 0.52, 0)
    alloy = g.material("minibus_nickel", "#bccacf", 0.23, 0.76)
    chrome = g.material("minibus_chrome", "#e3e8eb", 0.16, 0.83)
    mirror = g.material("minibus_mirror", "#9fb2bf", 0.045, 0.96)
    glass = g.material("shuttle_glass", "#7e9db4", 0.14, 0.17)
    lens = g.material("minibus_lens", "#c6d8e4", 0.16, 0.44)
    lamp = g.material("minibus_bulb", "#fefce0", 0.17, 0.26)
    fog = g.material("minibus_fog", "#e6d98d", 0.18, 0.19)
    amber = g.material("minibus_amber", "#f98c15", 0.21, 0.27)
    red = g.material("minibus_red", "#d12828", 0.25, 0.17)
    fabric = g.material("minibus_safety", "#b60e1f", 0.62, 0.05)
    g.material("minibus_orange", "#e98a21", 0.41, 0.16)
    g.material("minibus_decal", "#cb396d", 0.46, 0.03)
    g.material("lens_clear", "#f5faff", 0.082, 0.08)

    def path(n, m, pts, r, k=12):
        for u, v in zip(pts, pts[1:]):
            g.rod(n, m, u, v, r, k)

    def rect(n, m, x, y, z, w, d, h, r=0.02, nseg=6, axis=1):
        # Axis-aligned rounded cabinet extruded in y, x, or z.
        loop = []
        for i, (sx, sz) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
            for j in range(nseg + 1):
                a = pi * 0.5 * (i + j / nseg)
                loop.append(((w / 2 - r) * sx + r * cos(a), (h / 2 - r) * sz + r * sin(a)))

        def proj(u, v, t):
            return ((x + t, y + u, z + v), (x + u, y - t, z + v), (x + u, y + v, z + t))[axis]

        from geometry import faces

        g.mesh(n, m, [proj(u, v, t) for t in (-d / 2, d / 2) for u, v in loop], faces(len(loop)))

    def plane(n, m, f, xa, xb, za, zb, nx, nz, offset=0, rev=False):
        v = []
        fs = []
        for j in range(nz + 1):
            z = za + (zb - za) * j / nz
            for i in range(nx + 1):
                x = xa + (xb - xa) * i / nx
                v.append((x, f(x, z) + offset, z))
                if i * j:
                    p = len(v) - 1
                    face = (p - nx - 2, p - nx - 1, p, p - 1)
                    fs.append(face[::-1] if rev else face)
        g.mesh(n, m, v, fs)

    def outline(n, m, pts, depth, base=nose):
        # Small floating relief on a curved shell. pts CCW in x,z when seen from the front.
        if sum(x * Z - X * z for (x, z), (X, Z) in zip(pts, pts[1:] + pts[:1])) < 0:
            pts = pts[::-1]
        from geometry import faces

        g.mesh(n, m, [(x, base(x, z) - d, z) for d in depth for x, z in pts], faces(len(pts)))

    # Moulded cowl: full closed stacked loops with a swept shoulder and flared bumper lips.
    loops = []
    for z, w, lift in [
        (0.233, 0.745, 0.023),
        (0.243, 0.761, 0.006),
        (0.267, 0.774, -0.006),
        (0.292, 0.774, -0.008),
        (0.327, 0.774, 0.004),
        (0.413, 0.774, 0.008),
        (0.51, 0.774, 0.001),
        (0.596, 0.774, -0.001),
        (0.651, 0.774, 0.002),
        (0.735, 0.774, 0.008),
        (0.815, 0.772, 0.005),
        (0.863, 0.769, -0.001),
        (0.89, 0.765, -0.003),
        (0.904, 0.764, 0),
    ]:
        line = []
        for i in range(61):
            x = w * (2 * i / 60 - 1)
            line.append((x, nose(x, z) + lift, z))
        line.extend([(w, -2.38, z), (-w, -2.38, z)])
        loops.append(line)

    def loft(name, mat, loops):
        n = len(loops[0])
        faces = [list(reversed(range(n)))]
        for j in range(len(loops) - 1):
            for i in range(n):
                a = i + j * n
                b = (i + 1) % n + j * n
                faces.append((a, b, b + n, a + n))
        faces.append(list(range(n * (len(loops) - 1), n * len(loops))))
        g.mesh(name, mat, [v for row in loops for v in row], faces)

    loft("Bonnet", paint, loops)
    # Swept bumper band follows the cowl with cross sections along the
    # curvature. A single concave ngon would bridge across the recessed centre.
    keylines = [
        (-0.714, 0.285, 0.252),
        (-0.52, 0.328, 0.285),
        (-0.38, 0.376, 0.33),
        (0.38, 0.376, 0.33),
        (0.52, 0.328, 0.285),
        (0.714, 0.285, 0.252),
    ]
    rolled = []
    for k, (a, b) in enumerate(zip(keylines, keylines[1:])):
        for i in range(12 + (k == 4)):
            x, hi, lo = [u + (v - u) * i / 12 for u, v in zip(a, b)]
            rolled.append(
                [
                    (x, nose(x, z) - d, z)
                    for z, d in (
                        (lo, 0.004),
                        (lo, 0.021),
                        (lo + 0.005, 0.026),
                        (hi - 0.005, 0.026),
                        (hi, 0.020),
                        (hi, 0.004),
                    )
                ]
            )
    loft("Bonnet.Lip", trim, [p[::-1] for p in rolled])
    rect("Plate", paint, 0, -2.657, 0.305, 0.435, 0.027, 0.121, 0.012)
    for x in (-0.188, 0.188):
        for z in (0.273, 0.337):
            g.rod("Plate.Fixing", alloy, (x, -2.670, z), (x, -2.673, z), 0.0052, 12)
            g.rod("Plate.Fixing", graphite, (x, -2.673, z), (x, -2.6736, z), 0.0022, 6)
    # Shallow double fold of the front pressing above the lettering.
    fold = []
    for i in range(49):
        x = -0.714 + 1.428 * i / 48
        h = 0.738 + 0.094 * (x / 0.714) ** 4
        fold.append(
            [
                (x, nose(x, h) - off, h + dz)
                for off, dz in (
                    (0.001, -0.014),
                    (0.018, -0.011),
                    (0.024, 0.0),
                    (0.022, 0.009),
                    (0.011, 0.025),
                    (0, 0.040),
                )
            ][::-1]
        )
    loft("Bonnet.Shoulder", paint, fold)
    # Lamps are housed in angular bezels echoed by the central shoulder line.
    for s in (-1, 1):
        basepts = [
            (0.324, 0.623),
            (0.358, 0.577),
            (0.653, 0.604),
            (0.705, 0.632),
            (0.737, 0.786),
            (0.727, 0.805),
            (0.649, 0.793),
            (0.502, 0.749),
            (0.295, 0.67),
        ]
        for m, fac, ofs in [(graphite, 1.0, 0.015), (alloy, 0.967, 0.021), (trim, 0.898, 0.029)]:
            outline(
                "Headlight.Bevel",
                m,
                [(s * (0.531 + (a - 0.531) * fac), 0.687 + (b - 0.687) * fac) for a, b in basepts],
                (ofs - 0.006, ofs),
            )
        for j, (xc, z, r) in enumerate(
            [(0.398, 0.641, 0.052), (0.542, 0.673, 0.058), (0.668, 0.707, 0.034), (0.601, 0.417, 0.044)]
        ):
            x = xc * s
            y = nose(x, z)

            def p(t):
                # Sink the housings into the moulding, leaving just the
                # optical cover and the narrow rim proud of the bezel.
                t -= 0.036 if j == 3 else 0.021
                return (x + s * (xc**3) * 0.77 * t, y - t, z)

            for mat, a, b, rad in [
                (alloy if j != 3 else paint, 0.008, 0.044, r * 1.18),
                (chrome if j != 3 else trim, 0.044, 0.052, r * 1.057),
                (graphite if j != 3 else paint, 0.052, 0.055, r * 0.931),
                ((lens, lens, amber, fog)[j], 0.055, 0.061, r * 0.872),
                (amber if j == 2 else lamp, 0.061, 0.063, r * 0.43),
            ]:
                g.rod("Indicator" if j == 2 else "Headlight", mat, p(a), p(b), rad, 48)
            # An optical cover projects from the concentric bezel. Its
            # local tangent basis stays normal to each individual light.
            forward = normal(sub(p(0.01), p(0)))
            right = (-forward[1], forward[0], 0.0)
            rings = []
            for radius, depth in (
                (0.898, 0.056),
                (0.909, 0.061),
                (0.872, 0.064),
                (0.76, 0.066),
                (0.54, 0.068),
                (0.31, 0.069),
                (0.09, 0.0695),
            ):
                u, v, w = p(depth)
                rr = r * radius
                rings.append(
                    [
                        (u + rr * cos(a) * right[0], v + rr * cos(a) * right[1], w + rr * sin(a))
                        for a in (tau * q / 48 for q in range(48))
                    ]
                )
            # Open base: the lens fits over the reflector without an opaque
            # backing that would cover the LED and facets.
            faces = [
                (k * 48 + i, k * 48 + (i + 1) % 48, (k + 1) * 48 + (i + 1) % 48, (k + 1) * 48 + i)
                for k in range(len(rings) - 1)
                for i in range(48)
            ]
            faces.append(tuple(range((len(rings) - 1) * 48, len(rings) * 48)))
            g.mesh("Cover", "lens_clear", [v for row in rings for v in row], faces)
            for k in range(24):
                a = tau * k / 24
                dx = s * r * cos(a)
                dz = r * sin(a)

                def rib(f):
                    u, v, w = p(0.062)
                    return (u + dx * f, v + dx * s * (xc**3) * 0.77 * f, w + dz * f)

                g.rod("Headlight.Facets", (chrome, chrome, amber, fog)[j], rib(0.49), rib(0.83), 0.00105, 5)

        # Glazed side quarterlight and its dark rubber channels.
        def edge(z):
            return front(0.75, z)

        top = 1.626
        for j in range(15):
            a = 0.904 + (top - 0.904) * j / 15
            b = 0.904 + (top - 0.904) * (j + 1) / 15

            def rail(z, t):
                yA = edge(z)
                return (0.75 * s, yA + (max(yA + 0.078, -2.323 + 0.155 * (z - 0.90)) - yA) * t, z)

            vs = [rail(a, 0), rail(a, 1), rail(b, 1), rail(b, 0)]
            g.mesh(
                "Quarterlight",
                glass if j > 0 and j < 14 else seal,
                vs,
                [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)],
            )
            for t in (0, 1):
                g.beam("Quarterlight.Frame", seal, rail(a, t), rail(b, t), 0.027, 0.03)
            if j in (0, 14):
                g.beam("Quarterlight.Frame", black, rail(a, 0), rail(a, 1), 0.028, 0.038)
        # Off-white channel on the cabin side of each quarter window.
        for i in range(15):
            a = rail(0.904 + (top - 0.904) * i / 15, 1)
            b = rail(0.904 + (top - 0.904) * (i + 1) / 15, 1)
            g.beam(
                "Quarterlight.Channel",
                paint,
                (a[0], a[1] + 0.024, a[2]),
                (b[0], b[1] + 0.024, b[2]),
                0.034,
                0.031,
            )
        g.box("Quarterlight.Sill", paint, (s * 0.744, -2.337, 0.887), (0.051, 0.117, 0.048))
        # White A-pillars above the quarterlight.
        # Continuous moulding replaces the stepped tangent segments.
        column = []
        for j in range(33):
            z = top + (2.004 - top) * j / 32
            y = front(0.734, z) + 0.056
            arc = []
            for k, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for l in range(5):
                    theta = (k + l / 4) * pi / 2
                    arc.append(
                        (
                            s * 0.737 + a * 0.023 + 0.0085 * cos(theta),
                            y + b * 0.071 + 0.0085 * sin(theta),
                            z,
                        )
                    )
            column.append(arc)
        loft("UpperPillar", paint, column)
        # Mirror stalk and two-tone case with repeater.
        g.box("Mirror.Base", seal, (s * 0.759, -2.346, 1.029), (0.036, 0.070, 0.091))
        for z in (1.00, 1.059):
            g.rod("Mirror.Base", alloy, (s * 0.777, -2.346, z), (s * 0.780, -2.346, z), 0.005, 12)
        x = s * 0.94
        path(
            "Mirror.Arm",
            black,
            [
                (s * 0.742, -2.34, 1.032),
                (s * 0.80, -2.32, 1.067),
                (x, -2.352, 1.086),
                (x, -2.352, 1.166),
            ],
            0.022,
        )
        g.rod("Mirror.Arm", graphite, (x, -2.352, 1.087), (x, -2.352, 1.113), 0.030, 24)
        rect("Mirror.Housing", paint, x, -2.35, 1.221, 0.158, 0.083, 0.234, 0.037)
        rect("Mirror.Rubber", seal, x, -2.306, 1.221, 0.149, 0.012, 0.221, 0.031)
        rect("Mirror.Lens", mirror, x, -2.297, 1.221, 0.132, 0.008, 0.205, 0.024)
        g.rod(
            "Mirror.Signal",
            alloy,
            (x + 0.03 * s, -2.389, 1.271),
            (x + 0.03 * s, -2.394, 1.271),
            0.022,
            28,
        )
        g.rod(
            "Mirror.Signal",
            amber,
            (x + 0.03 * s, -2.39, 1.271),
            (x + 0.03 * s, -2.398, 1.271),
            0.018,
            28,
        )
    plane("Windscreen", glass, front, -0.704, 0.704, 0.975, 1.948, 46, 32)
    plane("Windscreen.Film", seal, front, -0.752, 0.752, 0.895, 0.976, 48, 4, -0.0002)
    plane("Windscreen.Brow", seal, front, -0.728, 0.728, 1.945, 2.015, 42, 4)
    for s in (-1, 1):
        plane(
            "Windscreen.Frame",
            seal,
            front,
            min(0.703 * s, 0.754 * s),
            max(0.703 * s, 0.754 * s),
            0.968,
            1.951,
            5,
            36,
            -0.002,
        )
    plane("Windscreen.Strip", pink, front, -0.702, 0.702, 1.741, 1.926, 48, 10, -0.0056)

    # Fired ceramic dot gradient along the inside edge of the black seal.
    def frit(x, z, r):
        vs = []
        for i in range(7):
            a = tau * i / 7
            u, v = x + r * cos(a), z + r * sin(a)
            vs.append((u, front(u, v) - 0.0016, v))
        g.mesh("Windscreen.Frit", seal, vs, [tuple(range(7))])

    for j, r in enumerate((0.0038, 0.0028, 0.0017)):
        shift = (j % 2) * 0.004
        for i in range(153):
            frit(-0.688 + 0.009 * i + shift, 1.738 - j * 0.008, r)
        for i in range(81):
            for s in (-1, 1):
                frit(s * (0.699 - j * 0.008), 0.982 + 0.009 * i + shift, r)
    # Tinted glare strip and progressively smaller fired dots, seen most
    # clearly from inside the cab below the pink name band.
    tint = g.material("shuttle_tint", "#0c837c", 0.24, 0.09)
    plane("Windscreen.Tint", tint, front, -0.702, 0.702, 1.581, 1.742, 48, 12, 0.003)
    for j in range(15):
        for i in range(140):
            frit(-0.697 + 0.010 * i + (j % 2) * 0.005, 1.713 - j * 0.010, 0.0037 - j * 0.00017)
    # Flush windscreen ticket and local fleet number.
    circ = [(-0.58 + 0.053 * cos(i * tau / 48), 0.978 + 0.053 * sin(i * tau / 48)) for i in range(48)]
    outline("FleetID", "minibus_decal", circ, (0.004, 0.007), front)

    def pp(x, z, d=0.028):
        return (x, front(x, z) - d, z)

    # A single pantograph. Both arms run from the moulded cowl to a
    # short transverse link, keeping the blade nearly vertical while parked.
    def stud(x, z, d, radius):
        g.rod("Wiper.Axle", seal, pp(x, z, 0.002), pp(x, z, d), radius, 20)
        g.rod("Wiper.Axle", graphite, pp(x, z, d), pp(x, z, d + 0.005), radius * 0.75, 16)
        g.rod("Wiper.Axle", alloy, pp(x, z, d + 0.005), pp(x, z, d + 0.007), radius * 0.41, 6)

    for x in (-0.039, 0.014):
        stud(x, 0.851, 0.053, 0.022)
        base = pp(x, 0.851, 0.041)
        elbow = pp(x - 0.096, 0.980, 0.040)
        g.beam("Wiper.Parallelogram", black, base, elbow, 0.025, 0.019)
        end = pp(x - 0.391, 1.321, 0.057)
        g.beam("Wiper.Parallelogram", seal, elbow, end, 0.012, 0.015)
        stud(x - 0.391, 1.321, 0.061, 0.014)
    g.beam("Wiper.Link", graphite, pp(-0.436, 1.321, 0.049), pp(-0.372, 1.321, 0.049), 0.016, 0.019)

    def blade(v, d):
        return pp(-0.461 + 0.114 * v + 0.012 * sin(pi * v), 0.998 + 0.666 * v, d)

    for i in range(32):
        for d, mat, w in ((0.004, seal, 0.007), (0.012, black, 0.011)):
            g.beam("Wiper.Blade", mat, blade(i / 32, d), blade((i + 1) / 32, d), w, 0.011)
    for a, b in ((0.08, 0.48), (0.48, 0.92)):
        middle = (a + b) / 2
        path("Wiper.Bracket", graphite, [blade(a, 0.012), blade(middle, 0.031), blade(b, 0.012)], 0.006)
        g.beam("Wiper.Bracket", black, blade(middle, 0.031), blade(0.48, 0.049), 0.011, 0.010)
    # Canopy header follows the final bend of the laminated glazing.
    loft(
        "Canopy.Header",
        paint,
        [
            [
                (x, front(x, 2.011) + y, z)
                for y, z in (
                    (-0.012, 1.993),
                    (-0.018, 2.014),
                    (-0.004, 2.03),
                    (0.127, 2.03),
                    (0.133, 1.993),
                )
            ][::-1]
            for x in (-0.727 + i * 1.454 / 48 for i in range(49))
        ],
    )
    # Canopy with a slightly crowned top profile and rolled eaves.
    roof = []
    for z, w, frontedge, backedge, r in [
        (1.982, 0.765, -2.051, 2.48, 0.11),
        (1.991, 0.796, -2.062, 2.515, 0.134),
        (2.011, 0.795, -2.095, 2.511, 0.15),
        (2.042, 0.779, -2.053, 2.469, 0.153),
        (2.059, 0.729, -1.986, 2.412, 0.16),
        (2.07, 0.596, -1.934, 2.323, 0.19),
    ]:
        loop = []
        for i, (sx, cy) in enumerate(
            [(1, backedge - r), (-1, backedge - r), (-1, frontedge + r), (1, frontedge + r)]
        ):
            for j in range(9):
                a = pi * 0.5 * (i + j / 8)
                loop.append((sx * (w - r) + r * cos(a), cy + r * sin(a), z))
        roof.append(loop)
    loft("Canopy.Moulding", canvas, roof)
    curtain.build(g, all_curtains)
    for s in (-1, 1):
        x = s * 0.724
        # Two ladder-section piers on the wheel housings.
        for y in (-1.487, 1.864):
            for sign in (-1, 1):
                q = y + 0.075 * sign
                a = (x, q, 0.734)
                b = (x, q, 1.784)
                c = (x, q + sign * 0.029, 1.982)
                g.beam("LadderPillars", paint, a, b, 0.038, 0.034)
                g.beam("LadderPillars", paint, b, c, 0.038, 0.036)
            for z in (0.753, 1.102, 1.517, 1.794, 1.965):
                g.box("Pillar.Spacer", paint, (x, y, z), (0.038, 0.179 if z < 1.88 else 0.229, 0.035))
            for z in (0.759, 1.963):
                g.box("Pillar.Shoe", trim, (x, y, z), (0.049, 0.196 if z < 1 else 0.248, 0.047))
                for sign in (-1, 1):
                    g.rod(
                        "Pillar.Fastener",
                        alloy,
                        (x, y + sign * 0.055, z),
                        (x + 0.028 * s, y + sign * 0.055, z),
                        0.008,
                        10,
                    )
        g.beam("Pillar.Knee", paint, (x, 1.79, 1.075), (x, 2.122, 0.747), 0.044, 0.051)
        g.box("Gutter", alloy, (x, -0.01, 1.984), (0.044, 4.00, 0.015))
        x = 0.742 * s
        g.beam("CentrePost", alloy, (s * 0.737, 0.239, 0.347), (x, 0.239, 1.748), 0.035, 0.033)
        g.beam("CentrePost", alloy, (x, 0.239, 1.748), (s * 0.675, 0.239, 1.984), 0.034, 0.034)
        if s == 1:
            for z in (0.886, 1.083):
                g.rod("Safety.Rail", alloy, (x, -1.533, z), (x, 1.868, z), 0.015, 12)
            for y in (-0.636, 0.197, 1.035):
                g.rod("Safety.Rail", alloy, (x, y, 0.885), (x, y, 1.086), 0.012, 10)
        for y in [-1.594, 2.016] if s == 1 else [-1.593, -1.27, -0.421, 0.422, 1.269, 2.015]:
            # Soft safety loops retained at the side of each bench.
            pts = []
            for i in range(49):
                a = tau * i / 48
                pts.append(
                    (
                        s * (0.749 + 0.023 * (1 - cos(a)) * 0.5),
                        y + 0.079 * sin(a),
                        0.919 + 0.127 * cos(a),
                    )
                )
            verts = []
            faces = []
            for i, (px, py, pz) in enumerate(pts[:-1]):
                tangent = normal(sub(pts[(i + 1) % 48], pts[(i - 1) % 48]))
                across = normal(cross((1, 0, 0), tangent))
                side = normal(cross(tangent, across))
                for j in range(12):
                    a = tau * j / 12
                    verts.append(
                        tuple(
                            v + 0.013 * (u * cos(a) + w * sin(a))
                            for v, u, w in zip((px, py, pz), across, side)
                        )
                    )
                    p = i * 12 + j
                    q = i * 12 + (j + 1) % 12
                    faces.append((p, q, (q + 12) % 576, (p + 12) % 576))
            visible_red = s < 0 and abs(y) < 0.5
            g.mesh(
                "Safety.RedLoops" if visible_red else "Safety.Webbing",
                fabric if visible_red else black,
                verts,
                faces,
            )
            g.rod("Safety.Hooks", black, (s * 0.691, y, 1.031), (s * 0.759, y, 1.056), 0.014)
    # Tail, rear route board and the rear-facing bench.
    rect("Rear.Sill", paint, 0, 2.408, 0.515, 1.417, 0.08, 0.365, 0.054)
    rect("Rear.LowerBand", black, 0, 2.438, 0.352, 1.402, 0.053, 0.057, 0.015)
    for s in (-1, 1):
        x = s * 0.509
        rect("Rear.LampHousing", alloy, x, 2.456, 0.467, 0.36, 0.022, 0.134, 0.046)
        for j, c in enumerate((lamp, red, amber)):
            xx = x + s * (j - 1) * 0.102
            for r, t, m in [(0.048, 2.481, seal), (0.041, 2.49, c), (0.03, 2.496, c)]:
                g.rod("Rear.Lamp", m, (xx, t - 0.016, 0.465), (xx, t, 0.465), r, 40)
            for k in range(20):
                a = tau * k / 20
                p = lambda r: (xx + r * cos(a), 2.496, 0.465 + r * sin(a))
                g.rod("Rear.Ribs", c, p(0.015), p(0.029), 0.00125, 6)
        # Keep the passenger footwell clear. The two outboard rails meet
        # the rear passenger display bar at its exposed ends.
        top = (s * 0.680, 2.342, 1.987)
        elbow = (s * 0.680, 2.635, 1.250)
        base = (s * 0.680, 2.404, 0.674)
        for u, v in ((top, elbow), (elbow, base)):
            g.rod("Rear.Guard", black, u, v, 0.014, 16)
        g.rod("Rear.GuardCap", alloy, (s * 0.666, 2.635, 1.250), (s * 0.695, 2.635, 1.250), 0.019, 16)
    # Reuse the overhead display shell. Route and operator occupy adjacent
    # panels so the original legends can clear all three rear seats.
    rect("Rear.Marquee", graphite, 0, 2.268, 1.88, 0.943, 0.201, 0.187, 0.022)
    rect("Rear.Notice", paint, 0, 2.376, 1.880, 0.915, 0.022, 0.161, 0.014)
    rect("Rear.NoticeBand", band, 0.222, 2.389, 1.880, 0.461, 0.006, 0.151, 0.011)
    for s in (-1, 1):
        for z in (1.824, 1.936):
            g.rod("Rear.NoticeBolt", chrome, (s * 0.431, 2.386, z), (s * 0.431, 2.395, z), 0.0055, 12)
    for y in [-0.78, 0.76]:
        rect("Canopy.Luminaire", trim, 0, y, 1.968, 0.18, 0.020, 0.53, 0.053, 5, 2)
        rect("Canopy.Lens", lamp, 0, y, 1.955, 0.139, 0.009, 0.482, 0.034, 5, 2)
    # Lower flank fillets tying the upper canopy to the curved glass.
    for s in (-1, 1):
        g.beam("TopHinge", paint, (s * 0.738, -2.101, 1.976), (s * 0.738, -1.78, 2.014), 0.081, 0.048)


def build(g, all_curtains=False):
    make(g, all_curtains)
