# SPDX-License-Identifier: GPL-3.0-only
"""Roadside Ficus, metres, Z up. Three linked meshes, no animated LOD or opacity.
Use plant = make(scene, assets), then plant(x,y,soil_z,scale,seed,box=True).
A planted bed is aligned to the existing H64 masonry, independent of tree yaw.
"""

from math import cos, sin, pi, tau
from pathlib import Path
import random

import numpy as np

Z = np.array((0.0, 0.0, 1.0))
GOLD = 2.399963229728653
BARK, TWIG, EARTH, SCAR, GREEN = range(5)


def _unit(p):
    return p / np.maximum(1e-12, np.linalg.norm(p, axis=-1, keepdims=True))


def _dir(a):
    return np.array((cos(a), sin(a), 0.0))


def _at(path, t):
    t = max(0.0, min(t, 1.0)) * (len(path) - 1)
    i = min(len(path) - 2, int(t))
    return path[i] + (path[i + 1] - path[i]) * (t - i)


class _Mesh:
    """Use compact triangle buffers, including UV seams at the back of the limbs."""

    def __init__(self):
        self.n = 0
        self.buffers = []

    def add(self, v, f, uv, mat, *, corner_uv=False):
        v = np.asarray(v, "f").reshape(-1, 3)
        f = np.asarray(f, "i").reshape(-1, 3)
        uv = np.asarray(uv, "f").reshape(-1, 2)
        if not corner_uv:
            uv = uv[f.ravel()]
        m = np.broadcast_to(np.asarray(mat, "i"), (len(f),))
        self.buffers.append((v, f + self.n, uv, m))
        self.n += len(v)

    def arrays(self):
        return tuple(np.concatenate(b) for b in zip(*self.buffers))

    def finish(self, name, palette):
        import bpy

        v, f, uv, mat = self.arrays()
        self.buffers.clear()
        mesh = bpy.data.meshes.new(name)
        for m in palette:
            mesh.materials.append(m)
        mesh.vertices.add(len(v))
        mesh.vertices.foreach_set("co", v.ravel())
        mesh.loops.add(f.size)
        mesh.loops.foreach_set("vertex_index", f.ravel())
        mesh.polygons.add(len(f))
        mesh.polygons.foreach_set("loop_start", np.arange(0, f.size, 3, dtype="i"))
        mesh.polygons.foreach_set("material_index", mat)
        mesh.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
        mesh.update(calc_edges=True)
        tex = mesh.uv_layers.new(name="UVMap", do_init=False)
        tex.uv.foreach_set("vector", uv.ravel())
        mesh.update()
        return mesh


def _grid(n, m):
    """n rows, m columns."""
    k = (np.arange(n - 1)[:, None] * m + np.arange(m - 1)).reshape(-1, 1)
    return k + np.array((0, 1, m + 1, 0, m + 1, m))


def _tube(g, rng, path, radii, sides, mat=BARK, *, trunk=False):
    p = np.asarray(path)
    r = np.asarray(radii)
    d = _unit(np.gradient(p, axis=0))
    # Parallel transport so the grain and flutes follow the wood through forks.
    u = np.empty_like(d)
    last = _dir(rng.random() * tau)
    for j, axis in enumerate(d):
        last = last - axis * np.dot(axis, last)
        last /= max(1.0e-8, np.linalg.norm(last))
        u[j] = last
    v = np.cross(d, u)
    seg = np.r_[0.0, np.linalg.norm(np.diff(p, axis=0), axis=1).cumsum()]
    phi = np.linspace(0.0, tau, sides + 1)
    a = phi[None, :] + 0.07 * np.sin(2.8 * seg[:, None])
    ridge = (
        1
        + 0.045 * np.cos(3 * a + 0.35)
        + 0.024 * np.cos(5 * a - 1.7)
        + 0.012 * np.sin(8 * a + 0.74)
    )
    if trunk:
        z = p[:, 2, None]
        fold = (0.5 + 0.5 * np.cos(7 * a + 0.31 * np.sin(z * 3.2))) ** 2
        ridge += (0.088 + 0.4 * np.exp(-np.maximum(0, z) * 4.1)) * fold + 0.039 * np.sin(2 * a + z)
        ridge += 0.014 * np.sin(14 * a + z * 1.8) + 0.008 * np.cos(23 * a - z * 3.1)
    co = p[:, None] + (r[:, None] * ridge)[:, :, None] * (
        np.cos(a)[:, :, None] * u[:, None] + np.sin(a)[:, :, None] * v[:, None]
    )
    uv = np.zeros((len(p), sides + 1, 2))
    uv[:, :, 0] = rng.random() + phi * max(0.016, np.mean(r[: len(r) // 2 + 1])) / 1.12
    uv[:, :, 1] = rng.random() + seg[:, None] / 2.06
    # Weld the last column back into the first while keeping the UVs distinct.
    indices = _grid(len(p), sides + 1).ravel()
    loops = uv.reshape(-1, 2)[indices]
    faces = (indices // (sides + 1)) * sides + indices % (sides + 1) % sides
    g.add(co[:, :sides], faces, loops, mat, corner_uv=True)


# Sample only the blade interiors of the tree_small_02 atlas. Mesh edges
# supply the silhouette, so even backlit tangles do not depend on alpha depth.
_ATLAS = np.array(
    [
        [397, 472, 256, 451, 36],
        [412, 585, 276, 604, 36],
        [421, 827, 279, 809, 36],
        [433, 943, 302, 962, 35],
        [202, 348, 70, 400, 33],
        [187, 627, 54, 692, 34],
        [213, 770, 84, 815, 32],
        [696, 481, 586, 473, 29],
        [738, 424, 861, 386, 30],
        [692, 353, 587, 320, 27],
        [739, 548, 842, 522, 26],
        [424, 712, 292, 734, 24],
    ],
    float,
)
# Base, left/midrib/right on two stations, tip.
_LF = np.array(
    [(0, 2, 1), (0, 3, 2), (1, 2, 5), (1, 5, 4), (2, 3, 6), (2, 6, 5), (4, 5, 7), (5, 6, 7)]
)
_S = np.array([0.0, 0.29, 0.29, 0.29, 0.68, 0.68, 0.68, 1.0])
_T = np.array([0.0, 0.84, 0.0, -0.86, 0.94, 0.0, -0.90, 0.0])


def _blades(g, gen, base, along, cross, droop, shade):
    n = len(base)
    if not n:
        return
    # Crosswise roll and longitudinal camber leave a broad, soft highlight.
    s = _S[None, :, None]
    t = _T[None, :, None]
    normal = _unit(np.cross(along, cross))
    camber = (4 * s * (1 - s) - 0.48 * np.abs(t)) * gen.uniform(0.09, 0.24, (n, 1, 1))
    bend = camber * np.linalg.norm(cross, axis=1)[:, None, None]
    pos = (
        base[:, None]
        + along[:, None] * s
        + cross[:, None] * t
        + normal[:, None] * bend
        - Z * (s**2) * droop[:, None, None]
    )
    atlas = _ATLAS[gen.integers(0, len(_ATLAS), n)]
    axis = atlas[:, 2:4] - atlas[:, :2]
    side = _unit(axis[:, ::-1] * [-1.0, 1.0]) * atlas[:, 4:5]
    uv = (atlas[:, None, :2] + s * axis[:, None] + (0.89 * t) * side[:, None]) / 1024.0
    uv[:, :, 1] = 1.0 - uv[:, :, 1]
    faces = 8 * np.arange(n)[:, None, None] + _LF
    g.add(pos, faces, uv, np.repeat(GREEN + shade, len(_LF)))


def _sprays(g, gen, sprigs):
    """Alternate leaves grow directly out of crooked little stems, in cohorts."""
    p = np.asarray(sprigs)
    n = len(p)
    d = _unit(p[:, 2] - p[:, 0])
    # Three-sided tapered wood on the thin, outermost shoots.
    u = _unit(np.cross(d, Z))
    w = np.cross(d, u)
    a = np.arange(3) * tau / 3
    radial = u[:, None] * np.cos(a)[None, :, None] + w[:, None] * np.sin(a)[None, :, None]
    wood = (
        p[:, :, None, :]
        + radial[:, None] * np.array([0.0038, 0.0024, 0.00085])[None, :, None, None]
    )
    faces = np.array(
        [(j + i, j + (i + 1) % 3, j + 3 + i) for j in (0, 3) for i in range(3)]
        + [(j + 3 + i, j + (i + 1) % 3, j + 3 + (i + 1) % 3) for j in (0, 3) for i in range(3)]
    )
    g.add(wood, 9 * np.arange(n)[:, None, None] + faces, np.zeros((n * 9, 2)), TWIG)
    count = gen.integers(9, 16, n)
    idx = np.repeat(np.arange(n), count)
    k = np.arange(len(idx)) - np.repeat(np.cumsum(count) - count, count)
    t = 0.055 + 0.937 * (k + gen.uniform(0.22, 0.95, len(k))) / count[idx]
    segment = (t > 0.5).astype(int)
    base = p[idx, segment] + (2 * t - segment)[:, None] * (p[idx, segment + 1] - p[idx, segment])
    angle = np.arctan2(d[:, 1], d[:, 0])[idx] + (-1.0) ** k * (
        gen.uniform(0.88, 1.43, n)[idx] + gen.normal(0, 0.25, len(k)) - 0.42 * t
    )
    angle += gen.normal(0, 0.16, n)[idx] * k
    lateral = np.column_stack((-np.sin(angle), np.cos(angle), np.zeros(len(k))))
    pitch = 0.43 * d[idx, 2] + gen.normal(0.17, 0.28, len(k)) + 0.29 * t
    along = _unit(np.column_stack((np.cos(angle), np.sin(angle), pitch)))
    roll = gen.uniform(-0.49, 0.49, n)[idx] + gen.normal(0, 0.27, len(k))
    side = np.cos(roll)[:, None] * lateral + np.sin(roll)[:, None] * np.cross(along, lateral)
    size = gen.uniform(0.108, 0.157, n)[idx] * gen.uniform(0.8, 1.17, len(k)) * (1 - 0.21 * t**4)
    width = gen.uniform(0.201, 0.292, len(k)) * size
    # Flushes are local to emerging shoots. Avoid a uniform confetti of yellows.
    light = np.clip((p[:, 2, 2] - 4.0) * 0.11 + np.linalg.norm(p[:, 2, :2], axis=1) * 0.15, 0, 1)
    cohort = gen.normal(0.32, 0.19, n) + 0.32 * light
    shade = np.clip(
        (5.25 * (cohort[idx] + gen.normal(0, 0.079, len(k)) + 0.18 * t**4)).astype("i"), 0, 5
    )
    shade[(t > 0.68) & (gen.random(n)[idx] < 0.088 * light[idx])] = 6
    _blades(
        g,
        gen,
        base,
        along * size[:, None],
        side * width[:, None],
        size * gen.uniform(0.12, 0.43, len(k)),
        shade,
    )


def _tree(seed):
    g = _Mesh()
    rng = random.Random(seed)
    gen = np.random.default_rng(seed)
    r = rng.uniform
    phase = r(0, tau)
    lead = _dir(phase)
    sway = _dir(phase + pi / 2)
    z = np.array(
        [
            -0.13,
            -0.03,
            0.04,
            0.11,
            0.22,
            0.37,
            0.55,
            0.79,
            1.04,
            1.29,
            1.56,
            1.80,
            2.02,
            2.23,
            2.47,
            2.73,
            2.99,
            3.27,
            3.62,
            3.92,
            4.28,
            4.59,
            4.97,
            5.31,
            5.57,
        ]
    )
    shape = {6182: 2, 7153: 1, 9025: 0}.get(seed, seed % 3)
    lean = r(0.048, 0.119) * (0.79, 1.18, 0.85)[shape]

    def axis(h):
        return (
            h * Z
            + lead * (h * lean + 0.053 * sin(2.7 * h))
            + sway * (0.053 * sin(h * 1.65) + 0.019 * sin(4.8 * h))
        )

    trunk = np.array([axis(h) for h in z])
    sizes = np.array(
        [
            0.334,
            0.318,
            0.302,
            0.278,
            0.256,
            0.237,
            0.219,
            0.206,
            0.199,
            0.194,
            0.195,
            0.19,
            0.197,
            0.212,
            0.19,
            0.179,
            0.16,
            0.148,
            0.133,
            0.118,
            0.113,
            0.106,
            0.095,
            0.084,
            0.063,
        ]
    )
    thick = r(0.96, 1.11)
    _tube(g, rng, trunk, sizes * thick, 68, trunk=True)
    # Asymmetric buttresses merge into old aerial roots and divide at soil level.
    for i in range(8):
        a = phase + tau * i / 8 + r(-0.25, 0.25)
        h = r(0.72, 2.58)
        drift = r(-0.65, 0.65)
        reach = r(0.51, 0.68)
        root = []
        for f, dist in (
            (1.0, 0.119),
            (0.89, 0.163),
            (0.73, 0.184),
            (0.52, 0.185),
            (0.36, 0.196),
            (0.21, 0.221),
            (0.11, 0.261),
            (0.042, 0.351),
            (0.008, 0.435),
            (-0.05, reach),
        ):
            b = a + drift * f + 0.062 * sin(8 * f + i)
            root.append(axis(h * f) + _dir(b) * dist * thick)
        diam = np.array([0.046, 0.049, 0.052, 0.045, 0.051, 0.066, 0.083, 0.078, 0.053, 0.014]) * r(
            0.74, 1.28
        )
        _tube(g, rng, root, diam, 12)
        b = a + r(-0.6, 0.64)
        end = _dir(b) * reach
        _tube(
            g,
            rng,
            [
                root[-3],
                root[-2] + _dir(b + 0.61) * 0.047,
                0.43 * root[-2] + 0.57 * end + 0.017 * Z,
                end - 0.033 * Z,
            ],
            [0.036, 0.031, 0.022, 0.008],
            8,
        )
    # Low pruning wounds, with a raised lip and a small recessed face.
    for j in range(rng.randint(2, 4)):
        h = r(1.13, 2.83)
        a = phase + j * GOLD
        w = _dir(a)
        size = r(0.023, 0.048)
        p = axis(h) + w * 0.21 * thick
        rim = [p + f * w + f * 0.36 * Z for f in (-0.081, -0.02, 0.011, 0.029, 0.033, 0.028, 0.024)]
        _tube(g, rng, rim, np.array([1.8, 1.46, 1.27, 1.08, 0.86, 0.72, 0.52]) * size, 18)
        _tube(
            g,
            rng,
            [rim[-2], rim[-1], rim[-1] - 0.005 * w],
            [0.75 * size, 0.51 * size, 0.0004],
            18,
            SCAR,
        )
    sprigs = []
    for i in range(12):
        level = i / 11
        theta = phase + i * GOLD + r(-0.24, 0.23)
        # A prevailing direction and a few old low limbs break radial symmetry.
        theta += (0.16, -0.10, 0.24)[shape] * sin(theta - phase + 0.78)
        forward, side = _dir(theta), _dir(theta + pi / 2)
        z0 = (1.94, 2.32, 2.13)[shape] + level * 3.18 + r(-0.10, 0.10) if i < 11 else z[-1]
        start = _at(trunk, np.interp(z0, z, np.arange(len(z))) / (len(z) - 1))
        # Gradual changes of heading between forks, one ascending central leader.
        reach = r(3.03, 3.48) * (1 - (0.61, 0.69, 0.70)[shape] * level**2)
        reach *= 1 + 0.072 * cos(theta - phase + 1.21)
        rise = 4.54 + level * 3.83 + r(-0.47, 0.47)
        rise += (0.42, -0.32, 0.17)[shape] * cos(theta - phase) * sin(pi * level)
        if i in ((0, 3), (1,), (0, 2))[shape]:
            rise -= (0.36, 0.31, 0.27)[shape]
        end = forward * reach + Z * rise + lead * (0.18 + (0.59, -0.41, 0.23)[shape] * level)
        bow, lift = r(-0.53, 0.57), r(0.22, 0.63) * (1 - level)
        path = []
        for t in np.linspace(0.0, 1.0, 14):
            pt = start + (end - start) * t + sin(t * pi) * (bow * side + lift * Z - 0.23 * forward)
            pt += sin(2 * pi * t) * ((0.06 + 0.08 * cos(theta)) * forward - 0.097 * side)
            pt += sin(t * pi) * gen.normal(0, 0.034, 3)
            path.append(pt)
        width = r(0.101, 0.128) * (1 - level * 0.44)
        radii = width * (1.18 - 0.87 * np.linspace(0, 1, 14) ** 0.77)
        radii[-3:] *= (0.91, 0.72, 0.32)
        _tube(g, rng, path, radii, 18)
        # Sparse hanging fibres, only under established limbs clear of pedestrians.
        if i < 6 and (i % 2 == 0 or rng.random() < 0.31):
            t0 = r(0.46, 0.80)
            for strand in range(rng.randint(4, 10)):
                origin = _at(path, t0 + r(-0.044, 0.044)) + side * r(-0.038, 0.041)
                length = min(origin[2] - 2.55, r(0.25, 0.98))
                if length < 0.18:
                    continue
                fiber = [
                    origin
                    - Z * f * length
                    + side * (0.014 * sin(7 * f + strand))
                    + forward * (0.028 * f + 0.006 * sin(18 * f))
                    for f in np.linspace(0, 1, 10)
                ]
                _tube(g, rng, fiber, np.linspace(r(0.0038, 0.008), 0.0008, 10), 5, TWIG)
        for j in range(7):
            u = 0.33 + 0.65 * (j + r(0.17, 0.96)) / 7
            base = _at(path, u)
            sign = (-1) ** j
            # A fan of uneven side branches, with lighter shoots reaching up.
            heading = theta + sign * r(0.58, 1.40) * (1.18 - 0.61 * u)
            run = _dir(heading)
            spread = r(0.73, 1.45)
            aim = base + spread * run + side * sign * r(0.12, 0.59) + Z * r(0.09, 1.15)
            if j == 6:
                aim = end + forward * r(0.23, 0.61) + side * r(-0.36, 0.36) + Z * r(0.13, 0.79)
            elif j < 3:
                aim += side * sign * 0.47 + forward * 0.44
            b = r(-0.188, 0.19)
            fork = [
                base
                + t * (aim - base)
                + sin(pi * t) * (0.15 * Z + b * side)
                + sin(pi * t) * gen.normal(0, 0.044, 3)
                for t in np.linspace(0, 1, 7)
            ]
            _tube(g, rng, fork, np.linspace(width * (0.44 - 0.19 * u), 0.0065, len(fork)), 9)
            for k in range(7):
                v = 0.19 + 0.79 * (k + r(0.19, 1.0)) / 7
                base = _at(fork, v)
                az = heading + (-1) ** k * r(0.5, 1.55)
                # Some lower peripheral sprays sag below their attachment point.
                rise = r(-0.59, 0.62) + level * 0.22
                if base[2] < 3.96:
                    rise += 0.36
                out = _dir(az) * r(0.38, 0.82) + Z * rise
                tip = base + out
                radius = np.linalg.norm(tip[:2])
                if radius > 4.15:
                    tip[:2] *= r(3.92, 4.15) / radius
                tw = [
                    base,
                    base * 0.67 + tip * 0.33 + Z * 0.092 + gen.normal(0, 0.029, 3),
                    base * 0.36 + tip * 0.64 + Z * 0.105 + gen.normal(0, 0.036, 3),
                    tip,
                ]
                _tube(g, rng, tw, [0.012, 0.009, 0.006, 0.0033], 5, TWIG)
                for s in range(rng.randint(6, 10)):
                    t = r(0.065, 1.0)
                    o = _at(tw, t)
                    a = az + (-1) ** s * r(0.36, 1.79)
                    vec = _dir(a) * r(0.18, 0.41) + Z * (r(-0.31, 0.32) + rise * 0.28)
                    apex = o + vec
                    elbow = o + 0.53 * vec + Z * r(0.025, 0.103) + gen.normal(0, 0.013, 3)
                    sprigs.append((o, elbow, apex))
    # Small epicormic growth: low and sparse on only a couple of old forks.
    for j in range((2, 1, 0)[shape]):
        h = r(1.83, 2.57)
        az = phase + GOLD * (j + 1)
        a = axis(h) + 0.13 * _dir(az)
        b = a + 0.17 * _dir(az + 0.17) + Z * 0.082
        c = b + 0.136 * _dir(az + 0.38) + Z * 0.096
        _tube(g, rng, [a, b, c], [0.015, 0.008, 0.003], 6, TWIG)
        for k in range(3):
            tip = c + _dir(az + r(-1.42, 1.42)) * r(0.15, 0.26) + Z * r(0.02, 0.22)
            sprigs.append((c, (c + tip) * 0.5 + 0.044 * Z, tip))
    _sprays(g, gen, sprigs)
    return g


def _bed(seed):
    """The existing bed has a 1.553 x 1.693 metre opening, rim 61 mm above soil."""
    gen = np.random.default_rng(seed)
    rng = random.Random(seed)
    r = rng.uniform
    g = _Mesh()
    x, y = np.meshgrid(np.linspace(-0.785, 0.785, 47), np.linspace(-0.857, 0.857, 51))

    def height(x, y):
        return (
            0.011
            + 0.022 * np.exp(-6.5 * (x * x + y * y))
            + 0.004 * np.sin(12 * x + 2 * y) * np.sin(14 * y - x)
            + 0.0025 * np.sin(32 * x + 9 * y) * np.cos(23 * y)
        )

    z = height(x, y) + gen.uniform(-0.003, 0.003, x.shape)
    soil = np.stack((x, y, z), axis=-1)
    g.add(soil, _grid(*x.shape), soil[:, :, :2] / 1.78 + gen.uniform(0, 1, 2), EARTH)
    leaves = []

    def patch():
        while True:
            x, y = r(-0.71, 0.71), r(-0.78, 0.78)
            if x * x + y * y > 0.19:
                return np.array([x, y, height(x, y)])

    # Loose fountain-shaped drifts of sedge with a few spent blades.
    for j in range(rng.randint(6, 11)):
        base = patch()
        sz = r(0.072, 0.227)
        for k in range(rng.randint(10, 26)):
            a = k * GOLD + r(-0.45, 0.45)
            d, side = _dir(a), _dir(a + pi / 2)
            o = base + r(0.001, 0.038) * d - 0.012 * Z
            high = r(0.46, 1.23)
            reach = r(0.23, 1.09)
            curve = r(0.17, 0.79) * reach
            t = np.linspace(0.0, 1.0, 7)[:, None]
            h = high * (t + 0.28 * t * (1.0 - t)) - curve * t * t * t
            line = o + sz * (Z * h + d * reach * t**1.42)
            width = r(0.003, 0.009) * np.array([0.35, 0.82, 1.0, 0.94, 0.76, 0.46, 0.03])[:, None]
            vec = side * width + Z * width * r(-0.56, 0.56)
            leaf = np.stack((line - vec, line + vec), axis=1)
            uv = np.zeros((7, 2, 2))
            uv[:, :, 0] = 0.375 - 0.107 * t
            uv[:, :, 1] = 0.542 + 0.016 * t + np.array([0.005, -0.005])
            g.add(leaf, _grid(7, 2), uv, GREEN + rng.choice([1, 2, 2, 3, 3, 4, 4, 5, 7]))
    # Sprouting groundcover grows along runners instead of evenly dotted tufts.
    for j in range(8):
        base = patch()
        direction = _dir(r(0, tau))
        for k in range(rng.randint(4, 10)):
            p = base + direction * r(-0.08, 0.08) + gen.normal(0, 0.023, 3) * [1.0, 1.0, 0.0]
            p[0] = np.clip(p[0], -0.738, 0.738)
            p[1] = np.clip(p[1], -0.804, 0.804)
            p[2] = height(*p[:2]) - 0.005
            h = r(0.032, 0.106)
            tip = p + Z * h + direction * r(0.002, 0.038)
            _tube(g, rng, [p, tip], [0.0016, 0.0008], 4, TWIG)
            for q in range(6):
                a = q * GOLD + j
                L = r(0.026, 0.061)
                leaves.append(
                    (
                        p + (tip - p) * (0.25 + 0.15 * q),
                        (_dir(a) + Z * r(0.09, 0.8)) * L,
                        _dir(a + pi / 2) * L * r(0.29, 0.45),
                        L * r(0.06, 0.32),
                        rng.randint(2, 6),
                    )
                )
    for j in range(rng.randint(29, 53)):
        p = patch()
        a = r(0, tau)
        L = r(0.048, 0.119)
        leaves.append(
            (
                p + 0.005 * Z,
                (_dir(a) + Z * r(0.012, 0.15)) * L,
                _dir(a + pi / 2) * L * r(0.17, 0.28),
                r(-0.006, 0.008),
                rng.choice([0, 1, 4, 7, 7, 7, 8, 8, 9]),
            )
        )
    _blades(g, gen, *map(np.array, zip(*leaves)))
    for j in range(14):
        p = patch() + Z * 0.005
        vec = _dir(r(0, tau)) * r(0.058, 0.135)
        _tube(g, rng, [p, p + 0.53 * vec + 0.007 * Z, p + vec], [0.0037, 0.0028, 0.0011], 5, TWIG)
    return g


def _materials(assets):
    import bpy

    cache = {}

    def surface(label, rgb, rough):
        nonlocal tree
        m = bpy.data.materials.new("G66 · " + label)
        m.use_nodes = True
        m.diffuse_color = tuple(map(float, rgb)) + (1.0,)
        m.roughness = rough
        tree = m.node_tree
        bs = tree.nodes.get("Principled BSDF")
        out = tree.nodes.get("Material Output")
        bs.location = (330, 200)
        out.location = (950, 150)
        bs.inputs["Base Color"].default_value = m.diffuse_color
        bs.inputs["Roughness"].default_value = rough
        bs.inputs["Specular IOR Level"].default_value = 0.31
        return m, bs, out

    def node(kind, x, y):
        a = tree.nodes.new("ShaderNode" + kind)
        a.location = (x, y)
        return a

    def link(output, target):
        tree.links.new(output, target)

    def sample(path, x, y, uv=None, height=False):
        path = str(assets / path)
        if path not in cache:
            im = bpy.data.images.load(path, check_existing=True)
            if height:
                im.colorspace_settings.name = "Non-Color"
            cache[path] = im
        n = node("TexImage", x, y)
        n.image = cache[path]
        if uv is not None:
            link(uv, n.inputs["Vector"])
        return n.outputs["Color"]

    def mix(a, b, weight, x, y):
        q = node("MixRGB", x, y)
        if isinstance(weight, float):
            q.inputs[0].default_value = weight
        else:
            link(weight, q.inputs[0])
        link(a, q.inputs[1])
        link(b, q.inputs[2])
        return q.outputs[0]

    def multiply(a, vec, x, y):
        q = node("VectorMath", x, y)
        q.operation = "MULTIPLY"
        link(a, q.inputs[0])
        q.inputs[1].default_value = vec
        return q.outputs[0]

    def relief(a, strength, dist):
        q = node("Bump", 69, -314)
        q.inputs["Strength"].default_value = strength
        q.inputs["Distance"].default_value = dist
        link(a, q.inputs["Height"])
        link(q.outputs[0], bs.inputs["Normal"])

    tree = None
    bark, bs, out = surface("榕木 · 地衣和湿根", (0.125, 0.087, 0.058), 0.78)
    coords = node("TexCoord", -1660, 100)
    uv = multiply(coords.outputs["UV"], (1.14, 2.24, 1.0), -1460, -187)
    bark1, bark2 = "chinese_hackberry_bark/", "japanese_camphor_bark/"
    c1 = sample(bark1 + "Diffuse.jpg", -1170, 620)
    c2 = sample(bark2 + "Diffuse.jpg", -1170, 309, uv)
    h1 = sample(bark1 + "Displacement.jpg", -1170, -73, height=True)
    h2 = sample(bark2 + "Displacement.jpg", -1170, -374, uv, True)
    col = multiply(mix(c1, c2, 0.136, -752, 377), (0.91, 1.06, 1.21), -490, 437)
    sep = node("SeparateXYZ", -1150, 845)
    link(coords.outputs["Object"], sep.inputs[0])
    lift = node("MapRange", -666, 830)
    lift.inputs[1].default_value = 0.016
    lift.inputs[2].default_value = 0.57
    link(sep.outputs["Z"], lift.inputs[0])
    wet = multiply(col, (0.41, 0.55, 0.37), -275, 523)
    link(mix(wet, col, lift.outputs[0], -46, 589), bs.inputs["Base Color"])
    relief(mix(h1, h2, 0.34, -637, -285), 0.48, 0.021)
    twig, _, _ = surface("嫩枝和气根", (0.118, 0.077, 0.043), 0.71)
    soil, bs, out = surface("覆土与细苔", (0.129, 0.093, 0.046), 0.87)
    mud = "brown_mud_leaves_01/"
    link(sample(mud + "Diffuse.jpg", -486, 326), bs.inputs["Base Color"])
    relief(sample(mud + "Displacement.jpg", -484, -108, height=True), 0.61, 0.029)
    cut, _, _ = surface("旧剪口", (0.118, 0.068, 0.032), 0.9)
    palette = [bark, twig, soil, cut]
    # Multipliers work in scene-linear space. New shoots are less waxy.
    for i, amount in enumerate(
        (
            (0.36, 0.60, 0.61),
            (0.50, 0.77, 0.63),
            (0.66, 0.91, 0.68),
            (0.87, 1.06, 0.68),
            (1.12, 1.26, 0.69),
            (1.55, 1.55, 0.75),
            (2.32, 1.97, 0.78),
            (1.84, 0.77, 0.36),
            (1.64, 0.48, 0.23),
            (3.35, 1.69, 0.4),
        )
    ):
        m, bs, out = surface(
            "实叶 %02d" % i,
            np.array(amount) * (0.088, 0.154, 0.049),
            0.516 + 0.012 * i if i < 7 else 0.73,
        )
        leaf = sample("tree_small_02/textures/tree_small_02_leaves_diff_1k.png", -923, 372)
        col = multiply(leaf, tuple(np.array(amount) * (1.12, 1.10, 1.17)), -535, 396)
        link(col, bs.inputs["Base Color"])
        if i < 7:
            bs.inputs["IOR"].default_value = 1.385
            bs.inputs["Roughness"].default_value = 0.62 + 0.012 * i
            tint = multiply(col, (1.16, 1.13, 0.88), -240, -137)
            trans = node("BsdfTranslucent", 329, -159)
            link(tint, trans.inputs[0])
            soft = node("MixShader", 698, 136)
            soft.inputs[0].default_value = 0.34
            link(bs.outputs[0], soft.inputs[1])
            link(trans.outputs[0], soft.inputs[2])
            link(soft.outputs[0], out.inputs["Surface"])
        palette.append(m)
    return palette


def make(scene, assets):
    """Return plant(x,y,z,scale,seed,*,box=False). z is the existing soil surface."""
    import bpy

    palette = _materials(Path(assets))
    plants = bpy.data.collections.new("G66 · 校道榕荫")
    scene.collection.children.link(plants)
    trees, beds = {}, {}

    def put(label, geo, x, y, z, angle, scale):
        o = bpy.data.objects.new("G66 · " + label, geo)
        o.location = (x, y, z)
        o.rotation_euler[2] = angle
        o.scale = scale
        plants.objects.link(o)
        return o

    def plant(x, y, z, scale, seed, *, box=False):
        seed = int(seed)
        index = seed % 3
        rand = random.Random(seed + 519904)
        if index not in trees:
            g = _tree((6182, 7153, 9025)[index])
            trees[index] = g.finish("G66 · 细叶榕 %d" % index, palette)
        s = float(scale)
        tree = put(
            "细叶榕 %d" % seed,
            trees[index],
            x,
            y,
            z,
            rand.uniform(0, tau),
            (
                s * rand.uniform(1.006, 1.092),
                s * rand.uniform(0.995, 1.084),
                s * rand.uniform(0.984, 1.044),
            ),
        )
        if box:
            k = seed % 4
            if k not in beds:
                beds[k] = _bed(21147 + k).finish("G66 · 树穴地被 %d" % k, palette)
            put("树穴地被 %d" % seed, beds[k], x, y, z, rand.choice((0.0, pi)), (1.0, 1.0, 1.0))
        return tree

    plant.palette = palette
    plant.templates = trees
    return plant
