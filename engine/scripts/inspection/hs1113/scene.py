# SPDX-License-Identifier: MIT
"""World-metre interface shared by the Huashan 11–13 builders.

X east, Y up, Z south. Visual triangles and physical faces are independent.
The installer verifies face masks against the mounted survey, then converts
live face indices back to the owning source page.
"""
import math
import re

import numpy as np


def _colour(value):
    if not isinstance(value, str) or not re.fullmatch(r"#?[a-fA-F0-9]{6}", value):
        raise ValueError("Expected six-digit RGB: " + repr(value))
    return tuple(bytes.fromhex(value.lstrip("#")))


def _v(point):
    x, y, z = map(float, point)
    if not all(map(math.isfinite, (x, y, z))):
        raise ValueError("Non-finite vertex")
    return (x, y, z)


class Scene:
    def __init__(self):
        self.triangles = []
        self.colors = []
        self.contacts = {"floor": [], "wall": [], "footing": []}
        self.render_cuts = []
        self.contact_cuts = []
        self.grades = {}
        self.anchors = {}
        self.branches = {}
        self.projections = {}
        self.textured = {}
        self.crowns = []

    def crown(self, source, name, p, yaw, sprays):
        """Bind a tree at its root and its native ellipsoid leaf clusters."""
        points = np.asarray(list(sprays), dtype=float)
        if (not isinstance(source, str) or not re.fullmatch(r"hs1113\.[a-z0-9_.-]+", source)
                or not isinstance(name, str) or not name.strip() or not math.isfinite(yaw)
                or points.ndim != 2 or points.shape[1] != 6 or not len(points)
                or not np.isfinite(points).all() or (points[:, 3:] <= 0).any()):
            raise ValueError("Invalid native Huashan tree or leaf cluster")
        if any(row["source"] == source for row in self.crowns):
            raise ValueError("Duplicate Huashan tree " + source)
        self.crowns.append(dict(source=source, name=name, p=_v(p), yaw=float(yaw), sprays=points.tolist()))

    def tri(self, a, b, c, color):
        ink = _colour(color)
        self.triangles.append((_v(a), _v(b), _v(c)))
        self.colors.append(ink)

    def quad(self, a, b, c, d, color):
        self.tri(a, b, c, color)
        self.tri(a, c, d, color)

    def box(self, center, size, color, yaw=0):
        cx, cy, cz = _v(center)
        w, h, d = _v(size)
        if min(w, h, d) <= 0:
            raise ValueError("Box dimensions must be positive")
        co, si = math.cos(yaw), math.sin(yaw)
        corners = [(cx + x*co + z*si, cy + y, cz - x*si + z*co)
                   for y in (-h/2, h/2)
                   for x, z in ((-w/2, -d/2), (w/2, -d/2), (w/2, d/2), (-w/2, d/2))]
        for a, b, c, f in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1),
                           (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
            self.quad(corners[a], corners[b], corners[c], corners[f], color)

    def _contact(self, kind, a, b, c, d):
        a, b, c = _v(a), _v(b), _v(c)
        self.contacts[kind].append((a, b, c))
        if d is not None:
            self.contacts[kind].append((a, c, _v(d)))

    def floor(self, a, b, c, d=None):
        self._contact("floor", a, b, c, d)

    def wall(self, a, b, c, d=None):
        self._contact("wall", a, b, c, d)

    def footing(self, a, b, c, d=None):
        """Physical footing only, without declaring a new navigation surface."""
        self._contact("footing", a, b, c, d)

    def cut_render(self, fn):
        self.render_cuts.append(fn)
        return fn

    def cut_contact(self, fn):
        self.contact_cuts.append(fn)
        return fn

    def grade(self, x, z, y):
        """Replace a single even-metre grid point with its new height in metres."""
        x, y, z = _v((x, y, z))
        if x % 2 or z % 2 or not -32768 <= round(y * 100) <= 32767:
            raise ValueError("Expected even integer x,z and representable height")
        self.grades[x, z] = round(y * 100)

    def anchor(self, ident, p, target=None):
        self.anchors[ident] = (_v(p), None if target is None else _v(target))

    def corridor(self, ident, start, points):
        if not isinstance(start, int) or start < 0:
            raise ValueError("Expected nonnegative corridor start index")
        self.branches[ident] = (start, [_v(p) for p in points])

    def tile(self, asset, node, p, uv):
        """Insert an authored triangle in a retained textured draw."""
        triangle = tuple(_v(q) for q in p)
        coords = np.asarray(uv, dtype=float)
        if len(triangle) != 3 or coords.shape != (3, 2) or not np.isfinite(coords).all():
            raise ValueError("Expected three world corners and three UV pairs")
        self.textured.setdefault((asset, node), []).append((triangle, coords))

    def project(self, asset, node, fn):
        """Return a face selection and new UVs for its corners. Other draws stay untouched."""
        key = (asset, node)
        if key in self.projections:
            raise ValueError("Duplicate mapped draw " + node)
        self.projections[key] = fn

    def select(self, p, key, rgb=None):
        callbacks = self.contact_cuts if rgb is None else self.render_cuts
        keep = np.zeros(len(p), dtype=bool)
        for fn in callbacks:
            cut = fn(p, key) if rgb is None else fn(p, rgb, key)
            if cut is None or cut is False:
                continue
            mask = np.asarray(cut)
            if mask.shape != keep.shape or mask.dtype != bool:
                raise ValueError(f"{fn.__name__} for {key} must return bool[{len(keep)}]")
            keep |= mask
        return keep
