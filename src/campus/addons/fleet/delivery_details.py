# SPDX-License-Identifier: MIT
"""Shared formed sheet, tyre and lighting geometry for the two delivery vehicles."""

from math import cos, sin, tau


def sheet(v, name, point, nu, nv, mat, parent=None, *, smooth=True):
    """Closed panel with two skins. point(u, t, layer) uses normalised coordinates."""
    verts, faces = [], []
    w = nu + 1
    for layer in (0, 1):
        for i in range(nv + 1):
            for j in range(nu + 1):
                k = len(verts)
                verts.append(point(j / nu, i / nv, layer))
                if i and j:
                    faces.append((k - w - 1, k - w, k, k - 1))
    skin_count = len(faces)
    perimeter = [*range(nu), *range(nu, w * nv, w), *range(w * nv + nu, w * nv, -1), *range(w * nv, 0, -w)]
    offset = w * (nv + 1)
    for a, b in zip(perimeter, perimeter[1:] + perimeter[:1]):
        faces.append((a, b, b + offset, a + offset))
    obj = v.mesh(name, verts, faces, mat, parent, smooth=smooth)
    for p in obj.data.polygons[skin_count:]:
        p.use_smooth = False


def tread(v, center, width, rim, tyre, wheel):
    """One continuous radial casing with water channels swept back on each shoulder."""
    x, y, r = center
    half = width / 2
    # Lateral position / drop / fraction of the tread pitch. Centre rib stays uncut.
    profile = [
        (0, 0, 0),
        (0.12, 0.007, 0),
        (0.17, 0.071, 0.04),
        (0.21, 0.081, 0.055),
        (0.245, 0.029, 0.083),
        (0.38, 0.059, 0.137),
        (0.50, 0.119, 0.228),
        (0.54, 0.169, 0.269),
        (0.59, 0.24, 0.291),
        (0.64, 0.183, 0.32),
        (0.75, 0.24, 0.42),
        (0.83, 0.32, 0.49),
        (0.9, 0.436, 0.56),
        (0.975, 0.67, 0.61),
        (1.0, 0.90, 0.61),
        (0.975, 1.23, 0.61),
        (0.84, (r - rim) / half - 0.14, 0.61),
        (0.74, (r - rim) / half, 0.61),
    ]
    profile = [(-d, h, f) for d, h, f in profile[:0:-1]] + profile
    m, count = len(profile), 44
    verts, faces = [], []
    for i in range(count):
        for step, depth in ((0, 0), (0.48, 0), (0.86, 0), (0.901, 0.076), (0.96, 0.076)):
            for d, h, shift in profile:
                # A half pitch stagger prevents parallel impact at the contact patch.
                angle = (
                    tau
                    * (i + step - shift if d >= 0 else i + step - shift + 0.3 * min(1, abs(d) * 4))
                    / count
                )
                cut = depth if 0.2 < abs(d) < 0.91 else 0
                radius = r - half * (h + cut)
                verts.append((x + radius * cos(angle), y + d * half, r + radius * sin(angle)))
    for i in range(0, len(verts), m):
        j = (i + m) % len(verts)
        for a in range(m):
            b = (a + 1) % m
            faces.append((i + a, j + a, j + b, i + b))
    v.mesh('排水沟槽外胎', verts, faces, tyre, wheel, smooth=True, center=center)
    for s in (-1, 1):
        for d, h in ((0.994, 0.964), (0.952, 1.25)):
            v.torus('胎壁模线', (x, y + s * d * half, r), r - h * half, 0.0011, tyre, parent=wheel, n=56, m=6)


def projector(v, c, x, y, z, r):
    """Recessed projector. x denotes its bezel, optical axis is parallel to +X."""

    def disc(name, a, b, rad, mat):
        v.rod(
            name, (x + a * r, y, z), (x + b * r, y, z), rad * r, mat, 40, bevel=min(0.032, 0.28 * (b - a)) * r
        )

    def ring(name, a, radius, gauge, mat):
        v.torus(name, (x + a * r, y, z), r * radius, r * gauge, mat, axis='X', n=48, m=8)

    disc('灯组遮光筒', -0.86, -0.14, 1, c.ink)
    disc('抛光反射碗', -0.165, -0.11, 0.95, c.silver)
    disc('透镜基座', -0.126, -0.06, 0.82, c.steel)
    ring('反射碗压圈', -0.083, 0.934, 0.067, c.silver)
    ring('日行灯导光环', -0.019, 0.837, 0.047, c.white)
    ring('透镜止口', -0.017, 0.55, 0.053, c.silver)
    disc('投射遮光板', -0.067, -0.012, 0.506, c.ink)
    disc('投射光源', -0.016, 0.011, 0.324, c.white)
    for i in range(16):
        u, w = 0.692 * r * cos(tau * i / 16), 0.692 * r * sin(tau * i / 16)
        v.rod(
            '环形散射棱镜',
            (x - 0.062 * r, y + u, z + w),
            (x - 0.018 * r, y + u, z + w),
            0.039 * r,
            c.silver,
            8,
        )
    # Two shallow convex faces kept separate to preserve the specular rings.
    for radius, a, h in ((0.46, 0.008, 0.128), (0.91, 0.071, 0.133)):

        def lens(u, t, layer, *, a=a, h=h, radius=radius):
            # Map a square to a round aperture without coalescing the pole vertices.
            u, t = 2 * u - 1, 2 * t - 1
            b = u * (1 - 0.5 * t * t) ** 0.5
            d = t * (1 - 0.5 * u * u) ** 0.5
            return (
                x + r * (a + h * (1 - b * b - d * d) - 0.022 * layer),
                y + r * radius * b,
                z + r * radius * d,
            )

        sheet(v, '弧面玻璃灯罩', lens, 16, 16, c.glass)
    ring('玻璃压圈', 0.038, 0.951, 0.051, c.silver)


def thermal_bag(v, c, cargo, lid, x):
    """Soft insulated bag. The rear zipper pull lifts with the full padded flap."""
    from math import exp, pi

    foil = v.mat('压纹铝箔', 'B7BDC0', 0.54, 0.39)
    tape = v.mat('高亮反光织带', 'E4E7DF', 0.27, 0.33)
    binding = v.mat('防水包边织带', '313236', roughness=0.49)
    piping = v.mat('蜡线', '8D8777', roughness=0.58)

    def box(*args, parent=cargo):
        return v.box(*args, parent=parent, segments=2)

    def rim(z, dx, dy, rad, mat, parent=cargo):
        path = []
        for k, (a, b) in enumerate(((dx, dy), (-dx, dy), (-dx, -dy), (dx, -dy))):
            for j in range(6):
                t = (k + j / 5) * pi / 2
                path.append((x + a + 0.021 * cos(t), b + 0.021 * sin(t), z))
        v.tube('热合压边', path, rad, mat, parent, cyclic=True)

    box('耐磨包底', (x, 0, 0.786), (0.527, 0.466, 0.056), c.ink, 0.024)
    box('铝箔内衬底', (x, 0, 0.81), (0.47, 0.41, 0.022), foil, 0.01)
    for s in (-1, 1):
        box('前后隔热壁', (x + s * 0.23, 0, 0.975), (0.038, 0.414, 0.346), foil, 0.012)
        box('侧面隔热壁', (x, s * 0.205, 0.975), (0.497, 0.039, 0.346), foil, 0.013)
        for dx in (-0.231, 0.231):
            box('包角', (x + dx, 0.201 * s, 0.975), (0.051, 0.051, 0.348), c.lemon, 0.018)
            for a in (0.21, 1.36):
                v.rod(
                    '角部缝线',
                    (x + dx * (1 + 0.101 * cos(a)), s * (0.202 + 0.023 * sin(a)), 0.802),
                    (x + dx * (1 + 0.101 * cos(a)), s * (0.202 + 0.023 * sin(a)), 1.146),
                    0.0014,
                    binding,
                    6,
                    cargo,
                )
    rim(0.807, 0.238, 0.208, 0.006, binding)
    rim(1.145, 0.235, 0.205, 0.008, c.ink)
    rim(1.144, 0.192, 0.166, 0.005, foil)

    # The film sags between the battens. Diagonal compression creases are deepest
    # at sewn ends, and carry through the reflective tape and webbing.
    for side in range(4):
        s = (-1, 1)[side % 2]
        lateral = side < 2
        half, outset = (0.238, 0.228) if lateral else (0.207, 0.258)

        def wall(d, z, offset=0, *, half=half, lateral=lateral, outset=outset, s=s, side=side):
            u, t = d / half, min(1, max(0, (z - 0.803) / 0.341))
            edge = max(0, 1 - u * u)
            phase = side * 0.84
            fold = 0.0027 * sin(8 * u + 9 * t + phase) + 0.0015 * sin(21 * u - 7 * t + phase)
            fold += 0.0014 * sin(8 * u - 20 * t + 0.7 * sin(11 * u) + phase)
            a = t if u < 0 else 1 - t
            for h, slope in ((0.036, 0.32), (0.087, 0.4), (0.22, 0.19), (0.94, -0.21)):
                l = a - h - slope * (1 - abs(u)) - 0.018 * sin(8 * u + phase)
                fold += abs(u) ** 2 * (0.005 * exp(-500 * l * l) - 0.006 * exp(-720 * (l - 0.041) ** 2))
            bulge = 0.007 * edge + fold
            delta = sin(pi * t) ** 0.55 * edge**0.35 * min(0.014, bulge)
            dist = s * (outset + delta + offset)
            return (x + d, dist, z) if lateral else (x + dist, d, z)

        def patch(name, u, width, z, h, lift, gauge, mat, nx, ny):
            def point(a, fraction, layer):
                return wall(u + width * (a - 0.5), z + h * fraction, lift - gauge * layer)

            sheet(v, name, point, nx, ny, mat, cargo)

        patch('防水覆膜牛津布', 0, 2 * half, 0.803, 0.341, 0, 0.008, c.lemon, 44, 32)
        patch('下围织带', 0, 2 * half, 0.829, 0.046, 0.0025, 0.003, binding, 34, 4)
        patch('反光条', 0, 2 * half, 0.838, 0.027, 0.0038, 0.002, tape, 34, 3)
        for d in (-half + 0.051, half - 0.051):
            patch('加固带', d, 0.036, 0.803, 0.341, 0.0054, 0.006, c.ink, 4, 32)
            for b in (-0.014, 0.014):
                v.tube(
                    '织带锁边',
                    [wall(d + b, 0.805 + 0.338 * j / 32, 0.0055) for j in range(33)],
                    0.0007,
                    binding,
                    cargo,
                    n=5,
                )
            for k in (-1, 1):
                v.tube(
                    '交叉缝线',
                    [wall(d + k * 0.014 * (i / 4 - 1), 1.053 + i * 0.006, 0.0057) for i in range(9)],
                    0.0006,
                    piping,
                    cargo,
                    n=5,
                )

        if lateral:
            # Compliant outside sleeve under an elasticated lip.
            def pocket(u, t, layer):
                d = (2 * u - 1) * 0.147
                z = 0.885 + 0.144 * t + 0.006 * sin(9 * u) * t
                lift = 0.003 + sin(pi * u) * (0.009 + 0.018 * t + 0.003 * sin(24 * u - 4 * t))
                return wall(d, z, lift - 0.004 * layer)

            sheet(v, '折叠侧袋', pocket, 32, 15, c.lemon, cargo)
            v.tube('侧袋松紧滚边', [pocket(j / 32, 1, 0) for j in range(33)], 0.005, binding, cargo)
            for k in (0, 1):
                v.tube('侧袋车线', [pocket(k, j / 15, 0) for j in range(16)], 0.001, binding, cargo, n=6)

            def grip(u, t, layer, *, half=half):
                along = abs(2 * u - 1)
                return wall(
                    (2 * u - 1) * (half - 0.05),
                    1.078 - 0.035 * (1 - along**2) + 0.027 * (t - 0.5),
                    0.008 + 0.031 * (1 - along**3) - layer * 0.004,
                )

            sheet(v, '软提带', grip, 22, 3, c.ink, cargo)
        elif s < 0:
            # A weatherproof sleeve with a blank removable delivery slip.
            patch('插卡袋焊边', 0, 0.197, 0.94, 0.127, 0.0025, 0.004, binding, 20, 12)
            patch('运单袋', 0, 0.18, 0.946, 0.114, 0.004, 0.002, tape, 20, 12)
            patch('运单分隔线', 0, 0.156, 1.026, 0.003, 0.005, 0.0015, binding, 18, 1)
            for i in range(17):
                patch(
                    '运单条码',
                    -0.073 + i * 0.0056,
                    (0.0017, 0.0033, 0.0022)[i % 3],
                    0.962,
                    0.03,
                    0.005,
                    0.0014,
                    c.ink,
                    1,
                    3,
                )
            patch('透明插卡膜', 0, 0.185, 0.945, 0.119, 0.006, 0.002, c.glass, 20, 12)

    box('防水拉链座', (x, 0, 1.156), (0.533, 0.476, 0.018), c.ink, 0.008, parent=lid)
    box('箱盖软包', (x, 0, 1.183), (0.527, 0.473, 0.046), c.lemon, 0.019, parent=lid)
    box('箱盖内衬', (x, 0, 1.147), (0.424, 0.372, 0.012), foil, 0.005, parent=lid)
    rim(1.164, 0.242, 0.216, 0.004, binding, lid)
    rim(1.2, 0.237, 0.21, 0.004, binding, lid)

    def padded_top(u, t, layer):
        a, b = 2 * u - 1, 2 * t - 1
        h = (1 - a * a) * (1 - b * b)
        ripple = sin(23 * a + 7 * b) + 0.46 * sin(12 * b - 11 * a) + 0.31 * sin(36 * a - 21 * b)
        return x + 0.246 * a, 0.22 * b, 1.203 + 0.016 * h + 0.003 * ripple * h**0.38 - layer * 0.021

    sheet(v, '顶盖防水织物', padded_top, 40, 30, c.lemon, lid)
    for side in (-1, 1):
        y = side * 0.135
        box('柔性铰边', (-0.507, y, 1.135), (0.009, 0.092, 0.049), c.ink, 0.004)
        box('铰边上段', (-0.503, y, 1.177), (0.01, 0.09, 0.047), c.ink, 0.004, parent=lid)
        box('速脱扣织带', (-1.043, side * 0.156, 1.149), (0.007, 0.034, 0.105), binding, 0.003, parent=lid)
        box('扣肩', (-1.044, side * 0.156, 1.102), (0.019, 0.046, 0.058), c.ink, 0.007, parent=lid)
        box('插扣', (-1.051, side * 0.156, 1.106), (0.01, 0.029, 0.039), binding, 0.004, parent=lid)
        box('插扣底环', (-1.041, side * 0.156, 1.078), (0.018, 0.042, 0.011), binding, 0.004)
        # Pulls are staggered on either side of the zip stop.
        y = side * 0.012
        box('拉头', (-1.036, y, 1.156), (0.011, 0.023, 0.012), c.steel, 0.004, parent=lid)
        loop = [(y, 1.157), (y + side * 0.019, 1.132), (y + side * 0.009, 1.126), (y, 1.157)]
        v.tube('拉片', [(-1.042, a, b) for a, b in loop], 0.0023, c.silver, lid, n=6)

    # Batch the individual zip teeth in one mesh.
    verts, faces = [], []
    for side in (-1, 1):
        for i in range(60):
            k = len(verts)
            a = -0.236 + 0.008 * i
            for dz in (-0.002, 0.002):
                for du, dy in ((0, 0), (0.005, 0), (0.005, 0.002), (0, 0.002)):
                    verts.append((x + a + du, side * (0.2375 + dy), 1.155 + dz))
            faces.extend([(k, k + 1, k + 2, k + 3), (k + 4, k + 5, k + 6, k + 7)])
            for j in range(4):
                f, g = k + j, k + (j + 1) % 4
                faces.append((f, g, g + 4, f + 4))
    v.mesh('拉链齿', verts, faces, c.trim, lid)

    def handle(u, t, layer):
        d = 2 * u - 1
        return x + 0.036 * (t - 0.5), 0.156 * d, 1.212 + 0.029 * (1 - d**4) - 0.005 * layer

    sheet(v, '顶盖提手', handle, 24, 3, c.ink, lid)
    for s in (-1, 1):
        box('提手补强片', (x, s * 0.149, 1.213), (0.053, 0.049, 0.008), c.ink, 0.003, parent=lid)
