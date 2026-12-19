# SPDX-License-Identifier: GPL-3.0-only
"""Minimal, deterministic geometry API. East / north / up in metres."""

import math
from collections import defaultdict
from functools import lru_cache


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def mag(a):
    return math.sqrt(sum(v * v for v in a))


def mul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def normal(a):
    return mul(a, 1.0 / mag(a))


@lru_cache(None)
def cycle(sides):
    return [(math.cos(i * math.tau / sides), math.sin(i * math.tau / sides)) for i in range(sides)]


@lru_cache(None)
def faces(n):
    return [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [
        (i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)
    ]


class Geometry:
    def __init__(self):
        self.buffers = defaultdict(lambda: ([], []))
        self.colors = {}

    def material(self, key, color, roughness=0.6, metallic=0.0):
        self.colors[key] = (color, roughness, metallic)
        return key

    def mesh(self, name, material, verts, faces):
        v, f = self.buffers[str(name), material]
        n = len(v)
        v.extend(tuple(q) for q in verts)
        top = len(v)
        for t in faces:
            ix = tuple((k + n if k >= 0 else top + k) for k in t)
            if len(ix) < 3 or min(ix) < n or max(ix) >= top:
                raise ValueError((name, material, t, n, top))
            f.append(ix)

    def box(self, name, material, center, size, rz=0):
        x, y, z = center
        a, b, c = (s / 2 for s in size)
        co, si = math.cos(rz), math.sin(rz)
        if min(a, b, c) <= 0:
            raise ValueError((name, material, center, size))
        verts = [
            (x + u * co - v * si, y + u * si + v * co, z + w)
            for w in (-c, c)
            for u, v in ((-a, -b), (a, -b), (a, b), (-a, b))
        ]
        self.mesh(name, material, verts, faces(4))

    def poly(self, name, material, xy_points, z0, z1):
        pts = list(xy_points)
        if pts[0] == pts[-1]:
            pts.pop()
        if sum(x * Y - y * X for (x, y), (X, Y) in zip(pts, pts[1:] + pts[:1])) < 0:
            pts.reverse()
        self.mesh(
            name, material, [(x, y, z) for z in sorted([z0, z1]) for x, y in pts], faces(len(pts))
        )

    def _profile(self, name, material, a, b, profile):
        axis = sub(b, a)
        if mag(axis) < 1e-7:
            raise ValueError((name, material, a, b))
        d = normal(axis)
        u = normal(cross((0, 0, 1) if abs(d[2]) < 0.999999 else (0, 1, 0), d))
        v = cross(d, u)
        vs = [
            (p[0] + x * u[0] + y * v[0], p[1] + x * u[1] + y * v[1], p[2] + x * u[2] + y * v[2])
            for p in (a, b)
            for x, y in profile
        ]
        self.mesh(name, material, vs, faces(len(profile)))

    def beam(self, name, material, pointA, pointB, width, depth=None):
        a, b = width * 0.5, (depth or width) * 0.5
        self._profile(name, material, pointA, pointB, [(-a, -b), (a, -b), (a, b), (-a, b)])

    def rod(self, name, material, pointA, pointB, radius, sides=8):
        self._profile(
            name, material, pointA, pointB, [(x * radius, y * radius) for x, y in cycle(sides)]
        )

    def inspect(self):
        totalV, totalT, bad = 0, 0, []
        lo = [math.inf] * 3
        hi = [-math.inf] * 3
        for (name, mat), (vs, fs) in self.buffers.items():
            if not vs or not fs:
                raise ValueError((name, mat, "empty mesh"))
            totalV += len(vs)
            for k in range(3):
                col = [v[k] for v in vs]
                if not all(map(math.isfinite, col)):
                    raise ValueError((name, mat, "nonfinite"))
                lo[k] = min(lo[k], min(col))
                hi[k] = max(hi[k], max(col))
            for face in fs:
                totalT += len(face) - 2
                if len(set(face)) != len(face) or all(
                    mag(cross(sub(vs[b], vs[face[0]]), sub(vs[c], vs[face[0]]))) < 1e-11
                    for b, c in zip(face[1:], face[2:])
                ):
                    bad.append((name, mat, face))
        return dict(
            objects=len(self.buffers),
            vertices=totalV,
            triangles=totalT,
            bounds=[[round(n, 4) for n in p] for p in (lo, hi)],
            degenerate=len(bad),
            examples=bad[:3],
        )


if __name__ == "__main__":
    import importlib, sys

    for mod in sys.argv[1:]:
        g = Geometry()
        importlib.import_module(mod).build(g)
        print(mod, g.inspect(), sorted(set(k[1] for k in g.buffers)), flush=True)
