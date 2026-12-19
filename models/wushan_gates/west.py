# SPDX-License-Identifier: GPL-3.0-only
"""West entrance, post-2023 appearance. Local metres, +Y along the road into campus.

Photo interpretation of the SCAU west gate news release, May 2023:
https://www.scau.edu.cn/2023/0504/c17646a344833/page.htm
https://m.thepaper.cn/baijiahao_22958531
The project does not publish a measured gate survey. Bay count, angles, depth,
and course sizes below are visual estimates. The standing characters, planting,
and pierced outer sheets of the fence are supplied by the site assembly.
"""

import math
import random


# The front of each pierced sheet faces local -X. The assembly makes its face
# between x and x+.03; the recessed amber diffuser is fixed behind it.
FENCE_X = 8.40
FENCE_Y = 4.40
BAY = 3.18
N_BAYS = 10
RICE_PLATES = [
    (8.095, round(FENCE_Y + BAY * i + 0.265, 4), round(FENCE_Y + BAY * (i + 1) - 0.265, 4), 0.16, 0.82)
    for i in range(N_BAYS)
]
TREE_BEDS = [(7.34, 8.50), (7.24, 15.65), (7.05, 23.8), (7.22, 30.0)]


def build(g):
    rng = random.Random(20230504)
    clay = [
        g.material("w_clay%02d" % i, color, 0.81)
        for i, color in enumerate(
            ("#ad5942", "#b76046", "#b7644c", "#b8644d", "#bb6549", "#bf6b52", "#c57256", "#a85542")
        )
    ]
    brick = g.material("brick_w_field", "#b35c43", 0.78)
    brick_deep = g.material("brick_w_return", "#99503d", 0.80)
    joint = g.material("w_limeJoint", "#c1b1a0", 0.89)
    cap_joint = g.material("w_shadedJoint", "#927966", 0.89)
    iron = g.material("w_rail", "#2c3439", 0.45, 0.57)
    oxide = g.material("w_weld", "#45413b", 0.52, 0.48)
    glaze = g.material("w_glaze", "#086050", 0.20, 0.17)
    glaze_dark = g.material("w_glazeDeep", "#044239", 0.21, 0.16)
    glaze_gilt = g.material("w_glazeRim", "#24725c", 0.21, 0.10)
    grout = g.material("w_glazeGrout", "#74897c", 0.74)
    earth = g.material("w_soil", "#443626", 0.99)
    rust = g.material("rust_w_sheet", "#bf6926", 0.67, 0.31)
    rust2 = g.material("rust_w_iron", "#ae5922", 0.63, 0.33)
    rustedge = g.material("rust_w_fold", "#7e3b1b", 0.56, 0.45)
    sign = g.material("rust_w_letters", "#9e4d25", 0.68, 0.32)
    shadow = g.material("w_recess", "#352822", 0.93)
    light = g.material("glow_w_rice", "#392615", 0.58, 0.06)
    light_reveal = g.material("glow_w_slit", "#694528", 0.64, 0.04)
    light_spot = g.material("glow_w_wash", "#e4ce94", 0.24)
    granite = g.material("w_sill", "#70675d", 0.87)

    def block(name, mat, x0, y0, z0, x1, y1, z1):
        g.box(
            name, mat, ((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5), (x1 - x0, y1 - y0, z1 - z0)
        )

    def frame(a, b):
        """Along a line; positive depth points into the wall."""
        x, y = a
        dx, dy = b[0] - x, b[1] - y
        length = math.hypot(dx, dy)
        dx, dy = dx / length, dy / length
        angle = math.atan2(dy, dx)

        def box(name, mat, u0, u1, d0, d1, z0, z1):
            u, d = (u0 + u1) * 0.5, (d0 + d1) * 0.5
            g.box(
                name,
                mat,
                (x + dx * u - dy * d, y + dy * u + dx * d, (z0 + z1) * 0.5),
                (u1 - u0, d1 - d0, z1 - z0),
                angle,
            )

        return length, box

    def course(
        f, name, u0, u1, z0, z1, rows, width=0.242, front=0.0, recess=0.030, seam=0.007, headers=False
    ):
        """Individual closed solids on the visible face of a recessed wall.

        The width is quantized per panel to keep the returns in laid brick
        modules. Alternate courses start and end with a half stretcher.
        """
        count = max(1, round((u1 - u0) / width))
        w = (u1 - u0) / count
        h = (z1 - z0) / rows
        for r in range(rows):
            z = z0 + r * h
            half = r % 2 == 1 and not headers and count > 1
            for j in range(count + int(half)):
                a = max(u0, u0 + (j - 0.5 * int(half)) * w)
                b = min(u1, u0 + (j + 1 - 0.5 * int(half)) * w)
                f(
                    name,
                    rng.choice(clay),
                    a + seam * 0.5,
                    b - seam * 0.5,
                    front - rng.uniform(0, 0.0018),
                    front + recess,
                    z + seam * 0.5,
                    z + h - seam * 0.5,
                )

    def tower():
        # 311.jpg: a setback base, three steps to the left of the
        # inscription, single- and double-depth returns on the rear face.
        x = -6.60
        block("Monument.Foot", granite, -7.69, -1.028, 0.087, -5.51, 0.888, 0.176)
        for x0, x1, y0, y1, l, h, n in (
            (-7.698, -5.502, -1.038, 0.885, 0.176, 0.511, 5),
            (-7.553, -5.818, -0.871, 0.711, 0.511, 0.846, 5),
        ):
            block("Monument.Base", brick, x0 + 0.025, y0 + 0.022, l, x1 - 0.025, y1, h - 0.007)
            for a, b in [((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x0, y1), (x0, y0))]:
                length, f = frame(a, b)
                f("Monument.Joints", joint, 0.006, length - 0.006, 0.006, 0.031, l, h - 0.005)
                course(f, "Monument.Plinth", 0, length, l, h, n)
            # Flat header row over each ledge.
            pieces = round((x1 - x0) / 0.117)
            for k in range(pieces):
                w = (x1 - x0) / pieces
                block(
                    "Monument.Header",
                    rng.choice(clay),
                    x0 + k * w + 0.003,
                    y0 + 0.001,
                    h - 0.009,
                    x0 + (k + 1) * w - 0.003,
                    y0 + 0.243,
                    h + 0.008,
                )

        # Body with fine mortar joints at the letter face; inscription and
        # crest sit proud of y=-.56. Leave a slim bullnose at the perimeter.
        x0, x1 = x - 0.465, x + 0.465
        block("Monument.Shaft", brick, x0, -0.528, 0.838, x1, 0.407, 6.129)
        block("Monument.FrontJoints", joint, x0 + 0.002, -0.551, 0.844, x1 - 0.002, -0.526, 6.131)
        _, t = frame((x0, -0.56), (x1, -0.56))
        course(t, "Monument.Facing", 0, 0.93, 0.846, 6.126, 79)
        block("Monument.Crown", cap_joint, x0 + 0.007, -0.552, 6.125, x1 - 0.007, 0.405, 6.253)
        course(t, "Monument.Soldiers", 0, 0.93, 6.126, 6.260, 1, width=0.062, headers=True)
        # Crown coping, vertical brick faces visible from the right as well.
        for n in range(8):
            block(
                "Monument.Crown",
                rng.choice(clay),
                x0 + n * 0.11625 + 0.003,
                -0.539,
                6.242,
                x0 + (n + 1) * 0.11625 - 0.003,
                0.40,
                6.26,
            )
        for j in range(3):
            depth = -0.412 + j * 0.156
            top = 5.957 - j * 0.182
            xs = x0 - 0.125 * (j + 1)
            block("Monument.Steps", brick, xs, depth + 0.015, 0.84, x0 - 0.125 * j, 0.392, top)
            block(
                "Monument.Steps",
                joint,
                xs + 0.003,
                depth + 0.006,
                0.84,
                xs + 0.123,
                depth + 0.021,
                top - 0.004,
            )
            _, f = frame((xs, depth), (xs + 0.125, depth))
            course(f, "Monument.Return", 0, 0.125, 0.846, top, round((top - 0.846) / 0.067))
            block(
                "Monument.Steps",
                rng.choice(clay),
                xs - 0.002,
                depth - 0.003,
                top,
                xs + 0.124,
                0.399,
                top + 0.069,
            )
        for dx in [-0.32, 0.32]:
            # Small recessed uplights bolted to the upper step.
            g.rod("Monument.WashBase", iron, (x + dx, -0.73, 0.84), (x + dx, -0.73, 0.902), 0.052, 12)
            g.rod("Monument.Wash", iron, (x + dx, -0.74, 0.892), (x + dx, -0.702, 0.977), 0.042, 12)
            g.rod(
                "Monument.Lens", light_spot, (x + dx, -0.702, 0.977), (x + dx, -0.70, 0.981), 0.033, 12
            )

    def screen(a, b, groups, i):
        # Its inner slots are genuine openings, with lit narrow reveals.
        # 311 / 317 / 331 show triplets of slots, pilasters, and soldier courses.
        length, f = frame(a, b)
        w = 0.105
        openings = []
        for j in range(groups):
            mid = (0.5 + j) * length / groups
            spacing = min(0.298, 0.194 * length / groups)
            for center in (mid - spacing, mid, mid + spacing):
                openings.append((center - w * 0.5, center + w * 0.5))
        name = "Screen."
        f(name + "Foot", granite, 0, length, 0.007, 0.351, 0.089, 0.159)
        f(name + "Core", brick, 0, length, 0.028, 0.342, 0.159, 1.177)
        f(name + "Clinker", cap_joint, 0, length, 0.007, 0.036, 0.159, 1.168)
        course(f, name + "Footing", 0, length, 0.159, 0.289, 1, width=0.067, headers=True)
        # Recessed rectangular bands below the sills.
        stops = round(length / 0.33)
        for k in range(stops):
            u0 = k * length / stops
            u1 = (k + 1) * length / stops
            depth = -0.025 if k % 2 == 0 else 0.002
            f(name + "BelowSill", joint, u0 + 0.002, u1 - 0.002, depth + 0.006, 0.039, 0.287, 1.113)
            course(
                f,
                name + "LowerCourses",
                u0,
                u1,
                0.289,
                1.095,
                12,
                width=0.165,
                front=depth,
                recess=0.043,
            )
        f(name + "Sill", brick_deep, 0, length, -0.041, 0.349, 1.093, 1.218)
        course(
            f, name + "SillCaps", 0, length, 1.095, 1.219, 1, width=0.063, front=-0.048, headers=True
        )
        # Stop at every aperture. No opaque rectangle behind the slots.
        for j, (lo, hi) in enumerate(
            zip([0] + [b for a, b in openings], [a for a, b in openings] + [length])
        ):
            f(name + "Jambs", brick, lo, hi, 0.022, 0.341, 1.218, 3.035)
            f(name + "Mortar", joint, lo, hi, 0.007, 0.027, 1.218, 3.035)
            course(f, name + "JambFaces", lo, hi, 1.218, 3.035, 27, width=0.240)
        for lo, hi in openings:
            f(name + "RevealLight", light_reveal, hi - 0.016, hi + 0.001, 0.026, 0.075, 1.247, 3.009)
            f(name + "ConcealedLight", shadow, lo + 0.001, lo + 0.017, 0.055, 0.071, 1.226, 3.028)
            f(name + "RevealLight", light_reveal, lo + 0.015, hi - 0.015, 0.107, 0.275, 1.216, 1.221)
        f(name + "Lintel", brick, 0.0, length, 0.009, 0.343, 3.035, 3.166)
        course(f, name + "TopCourses", 0, length, 3.035, 3.169, 2)
        f(name + "CopingBed", cap_joint, 0, length, -0.018, 0.356, 3.164, 3.292)
        course(f, name + "Coping", 0, length, 3.169, 3.302, 1, width=0.067, front=-0.026, headers=True)
        # Vertical piers on the folded wall double as weather protection
        # for the joints where consecutive panels meet.
        for c in (0.0, length) if i == len(panels) - 2 else (0.0,):
            f(name + "Pier", brick, c - 0.123, c + 0.123, -0.059, 0.363, 0.129, 3.182)
            f(name + "PierCap", brick_deep, c - 0.134, c + 0.134, -0.071, 0.373, 3.182, 3.312)

    def pier(y):
        # The columns are square, with a recessed emerald tile strip in
        # three registers on the street side. Source close-ups 325 and 349.
        x = FENCE_X
        block("Piers.Footing", brick_deep, x - 0.265, y - 0.259, 0.08, x + 0.264, y + 0.259, 0.261)
        block("Piers.Base", brick, x - 0.247, y - 0.245, 0.26, x + 0.249, y + 0.245, 0.825)
        block("Piers.Stem", brick, x - 0.158, y - 0.245, 0.821, x + 0.245, y + 0.245, 2.826)
        for signum in [-1, 1]:
            c = y + 0.1835 * signum
            block("Piers.Sides", brick, x - 0.245, c - 0.0615, 0.824, x - 0.154, c + 0.0615, 2.827)
            _, f = frame((x - 0.248, c + 0.0615), (x - 0.248, c - 0.0615))
            course(f, "Piers.Edge", 0, 0.123, 0.823, 2.832, 30)
        block("Piers.Inlay", grout, x - 0.18, y - 0.122, 0.844, x - 0.156, y + 0.122, 2.806)
        for z0, z1 in [(0.936, 1.29), (1.358, 2.35), (2.42, 2.73)]:
            # Stagger the glazed stretcher ends by one half module. The
            # slight bevel on the shiny tile edges is modelled as raised lips.
            for col in range(4):
                c = y - 0.09 + 0.06 * col
                j = 0
                h = 0.237
                start = z0 - (0.118 if col % 2 else 0.0)
                while start < z1 - 0.017:
                    a = max(start, z0) + 0.002
                    b = min(start + h, z1) - 0.002
                    if b - a > 0.012:
                        tile = glaze if (j + col) % 3 else glaze_dark
                        block(
                            "Piers.GlazedTile", tile, x - 0.195, c - 0.0288, a, x - 0.179, c + 0.0288, b
                        )
                        block(
                            "Piers.GlazeLip",
                            glaze_gilt,
                            x - 0.198,
                            c - 0.0288,
                            a,
                            x - 0.194,
                            c - 0.0265,
                            b,
                        )
                        block(
                            "Piers.GlazeLip",
                            glaze_gilt,
                            x - 0.198,
                            c - 0.0286,
                            b - 0.002,
                            x - 0.194,
                            c + 0.0287,
                            b,
                        )
                    j += 1
                    start += h
        for z0, z1 in ((0.819, 0.936), (1.29, 1.358), (2.35, 2.42), (2.73, 2.84)):
            block("Piers.CrossBricks", brick, x - 0.248, y - 0.126, z0, x - 0.165, y + 0.126, z1)
        # Corbelled brick caps, a recessed soldier row and a stepped crown.
        for half, z0, z1, pitch in (
            (0.256, 2.826, 2.89, 0.235),
            (0.328, 2.89, 2.960, 0.224),
            (0.298, 2.96, 3.027, 0.208),
            (0.246, 3.027, 3.152, 0.066),
            (0.328, 3.152, 3.220, 0.227),
            (0.266, 3.22, 3.351, 0.065),
            (0.192, 3.351, 3.484, 0.066),
        ):
            block(
                "Piers.CrownBed",
                cap_joint,
                x - half + 0.006,
                y - half + 0.006,
                z0,
                x + half - 0.006,
                y + half - 0.006,
                z1,
            )
            corners = (
                (x - half, y - half),
                (x + half, y - half),
                (x + half, y + half),
                (x - half, y + half),
            )
            for a, b in zip(corners, corners[1:] + corners[:1]):
                length, f = frame(a, b)
                course(f, "Piers.Corbel", 0, length, z0, z1, 1, width=pitch, recess=0.012, headers=True)

    def fence(i):
        x, y0, y1, z0, z1 = RICE_PLATES[i]
        xmid = FENCE_X
        block("Fence.Kick", rustedge, x + 0.045, y0 - 0.006, 0.12, 8.691, y1 + 0.006, z0)
        block("Fence.Foundation", rust2, x + 0.089, y0 - 0.004, z0, 8.69, y1 + 0.004, z1 - 0.02)
        block("Fence.Diffusers", light, x + 0.054, y0 + 0.001, z0, x + 0.092, y1 - 0.001, z1 - 0.006)
        block("Fence.Deck", rust, x - 0.002, y0 - 0.005, z1 - 0.018, 8.705, y1 + 0.005, z1 + 0.003)
        # 2.65 m long leaves with small terminal gaps and discrete cover plates.
        for y in (y0, y1):
            block("Fence.EndPlate", rustedge, x - 0.001, y - 0.006, z0, x + 0.065, y + 0.006, z1)
        for z in (0.966, 2.43, 2.714):
            block(
                "Fence.Rails",
                iron,
                xmid - 0.033,
                y0 - 0.02,
                z - 0.022,
                xmid + 0.033,
                y1 + 0.02,
                z + 0.022,
            )
            for y in (y0 - 0.022, y1 + 0.022):
                block(
                    "Fence.Weld",
                    oxide,
                    xmid - 0.056,
                    y - 0.014,
                    z - 0.049,
                    xmid + 0.056,
                    y + 0.014,
                    z + 0.049,
                )
        for k in range(23):
            c = y0 + (k + 0.5) * (y1 - y0) / 23
            # Flat-bar fence with a sparse open band below its upper rail.
            top = 2.695 if k % 3 == 2 else 2.41
            block("Fence.Bars", iron, xmid - 0.04, c - 0.011, 0.986, xmid + 0.04, c + 0.011, top)
            if k % 3 == 2:
                block("Fence.Anchors", iron, xmid - 0.029, c - 0.02, z1, xmid + 0.029, c + 0.02, 0.95)
                block(
                    "Fence.Bolts",
                    oxide,
                    xmid - 0.065,
                    c - 0.047,
                    z1 + 0.002,
                    xmid + 0.065,
                    c + 0.047,
                    z1 + 0.012,
                )
                for s in [-0.046, 0.046]:
                    g.rod("Fence.Bolts", iron, (xmid + s, c, 0.83), (xmid + s, c, 0.842), 0.009, 6)

    def left_return():
        # Keep the low bed open to the sky so bamboo can grow through the bars.
        block("Bamboo.Fill", earth, -11.46, 0.15, 0.117, -7.435, 1.157, 0.490)
        block("Bamboo.Corten", rust, -11.50, 0.11, 0.116, -7.40, 0.16, 0.552)
        block("Bamboo.Lip", rustedge, -11.50, 0.11, 0.549, -7.40, 0.18, 0.563)
        for x in [-11.5, -7.45]:
            block("Bamboo.Corten", rust2, x, 0.149, 0.117, x + 0.05, 1.19, 0.550)
        block("Bamboo.Back", brick_deep, -11.50, 1.157, 0.10, -7.36, 1.201, 0.619)
        for z in [0.672, 2.234, 2.491]:
            block("Bamboo.Bars", iron, -11.49, 1.145, z, -7.318, 1.207, z + 0.043)
        for j in range(36):
            x = -11.45 + j * 0.115
            block(
                "Bamboo.Bars",
                iron,
                x - 0.012,
                1.138,
                0.607,
                x + 0.012,
                1.214,
                2.496 if j % 3 == 0 else 2.24,
            )
        for x in (-11.5, -9.49, -7.39):
            block("Bamboo.Posts", iron, x - 0.038, 1.126, 0.612, x + 0.038, 1.215, 2.535)

    def skirt(name, foot, rim):
        """Folded, inward-canted Corten sheet, open at the planted top.

        Build each facet as a solid panel with expressed folded edges. Split
        twisted quads into triangles for the GLB and Cycles versions alike.
        """
        n = len(foot)
        cx = sum(p[0] for p in foot) / n
        cy = sum(p[1] for p in foot) / n
        low = [(x, y, 0.119) for x, y in foot]

        def inset(p):
            x, y, z = p
            return (x + (cx - x) * 0.022, y + (cy - y) * 0.022, z)

        for i in range(n):
            j = (i + 1) % n
            a, b, c, d = low[i], low[j], rim[j], rim[i]
            sheet = [a, b, c, d] + [inset(k) for k in [a, b, c, d]]
            mat = rust if i % 4 != 3 else rust2
            faces = [
                (0, 1, 2),
                (0, 2, 3),
                (6, 5, 4),
                (7, 6, 4),
                (0, 4, 5, 1),
                (3, 2, 6),
                (3, 6, 7),
                (0, 3, 7, 4),
                (1, 5, 6, 2),
            ]
            g.mesh(name + ".FoldedPlate", mat, sheet, faces)
            g.rod(name + ".Return", rust2, d, c, 0.008, 6)
            g.rod(name + ".Seam", rustedge, a, d, 0.005, 8)
            g.beam(name + ".BentLip", rustedge, inset(d), inset(c), 0.017, 0.024)
            for t in (0.08, 0.92):
                p = tuple(t * q + (1 - t) * w for q, w in zip(a, b))
                q = tuple(t * u + (1 - t) * w for u, w in zip(d, c))
                g.beam(name + ".Stiffener", oxide, inset(p), inset(q), 0.035, 0.036)

    def beds():
        # Main polygon in front of the openwork screen. Two diagonals frame
        # the old tree and allow a direct path from the walkway to the road.
        foot = [
            (6.77, 0.05),
            (8.32, -0.99),
            (13.68, -0.69),
            (13.98, 1.34),
            (13.45, 2.82),
            (10.06, 2.38),
            (7.01, 1.66),
        ]
        rim = [
            (7.04, 0.08, 0.887),
            (8.44, -0.817, 0.693),
            (13.48, -0.46, 0.62),
            (13.78, 1.30, 0.691),
            (13.34, 2.62, 0.86),
            (10.02, 2.20, 1.02),
            (7.27, 1.51, 0.998),
        ]
        skirt("WestBed", foot, rim)
        g.poly("WestBed.Fill", earth, [(x, y) for x, y, z in rim], 0.129, 0.51)
        # Standing letter plate. The sign is mounted to its inclined upper
        # edge rather than sitting on an independent pedestal.
        profile = [
            (7.05, 0.47),
            (10.26, 0.47),
            (10.26, 1.44),
            (9.56, 1.36),
            (8.34, 1.23),
            (7.05, 0.938),
        ]
        pts = [(x, y, z) for y in (0.87, 0.922) for x, z in profile]
        n = len(profile)
        fs = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
        fs.extend((j + n, (j + 1) % n + n, (j + 1) % n, j) for j in range(n))
        g.mesh("WestBed.LetterPlate", sign, pts, fs)
        for (x, h), (X, H) in zip(profile[2:-1], profile[3:]):
            g.beam("WestBed.Fold", rustedge, (x, 0.911, h - 0.007), (X, 0.911, H - 0.007), 0.026, 0.018)
        # Steel return from the high side of the sign towards the trunk.
        v = [
            (x, y, z)
            for x in (10.212, 10.26)
            for y, z in ((0.916, 0.49), (2.22, 0.49), (2.22, 1.03), (0.916, 1.438))
        ]
        g.mesh(
            "WestBed.Return",
            rust2,
            v,
            [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
        )
        # Threaded returns are located under the strokes, not in the bowl of 门.
        for x in (8.25, 8.655, 8.901, 9.374):
            for z in (1.156, 1.188):
                g.rod("WestBed.LetterStuds", oxide, (x, 0.883, z), (x, 0.812, z), 0.009, 10)
                g.rod("WestBed.Nuts", oxide, (x, 0.876, z), (x, 0.86, z), 0.014, 6)
        for k, (x, y) in enumerate(TREE_BEDS):
            half = 0.65
            # Leave the approach to the four pedestrian gates at y=9.92 clear.
            length = 1.26 if k else 0.762
            outline = [
                (-half, -length + 0.28),
                (-half + 0.24, -length),
                (0.63, -length + 0.12),
                (0.652, length - 0.14),
                (-half + 0.12, length),
                (-half, length - 0.12),
            ]
            foot = [(x + u, y + v) for u, v in outline]
            top = [
                (x + u * 0.91, y + v * 0.955, 0.49 + 0.035 * math.cos(i * 1.21))
                for i, (u, v) in enumerate(outline)
            ]
            skirt("TreeBed", foot, top)
            g.poly("TreeBed.Fill", earth, [(X, Y) for X, Y, h in top], 0.127, 0.38)

    tower()
    left_return()
    panels = [
        (8.155, 4.155),
        (8.155, 3.53),
        (9.07, 3.53),
        (9.89, 4.232),
        (12.50, 4.232),
        (13.19, 3.562),
        (15.86, 3.562),
        (16.55, 4.232),
        (19.25, 4.232),
        (20.12, 3.545),
    ]
    for n, (a, b) in enumerate(zip(panels, panels[1:])):
        screen(a, b, 0 if n == 0 else 2 if math.dist(a, b) > 2.5 else 1, n)
    for n in range(N_BAYS + 1):
        pier(FENCE_Y + BAY * n)
    for n in range(N_BAYS):
        fence(n)
    beds()
