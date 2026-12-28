# SPDX-License-Identifier: MIT
"""Shape only source paving to the final bed. Never drape a building or a riser."""
from dataclasses import replace
import math

import numpy as np
import shapely as sh

from .source import require


def top_polygon(item):
    t = item.triangles
    n = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
    q = t[n[:, 1] > 1e-6]
    require(len(q) and np.ptp(q[:, :, 1]) < .001, "Expected one source paving plane")
    return sh.union_all(sh.polygons(q[:, :, [0, 2]]), grid_size=.001)


def triangulate(poly, spacing):
    """Intersect a common lattice in parcel space. No old route or garden is filled."""
    x0, z0, x1, z1 = poly.bounds
    x = np.arange(math.floor(x0/spacing), math.ceil(x1/spacing))*spacing
    z = np.arange(math.floor(z0/spacing), math.ceil(z1/spacing))*spacing
    u, v = np.meshgrid(x, z)
    cells = sh.box(u.ravel(), v.ravel(), (u+spacing).ravel(), (v+spacing).ravel())
    # Keep diagonal intersections at micrometre precision. Snapping a
    # slanted outline back to whole millimetres at every lattice crossing
    # perturbs its area even when all adjacent cells own the same nodes.
    tiles = sh.get_parts(sh.intersection(cells, poly, grid_size=.000001))
    tiles = tiles[sh.area(tiles) > 0]
    mesh = sh.get_parts(sh.constrained_delaunay_triangles(tiles))
    require(abs(sh.area(mesh).sum()-poly.area) < .001, "Paving coverage lost")
    pts = sh.get_coordinates(mesh).reshape(-1, 4, 2)[:, :3]
    pts = np.rint(pts*1e6).astype(np.int64)
    nodes, order = np.unique(pts.reshape(-1, 2), axis=0, return_inverse=True)
    return nodes*.000001, order.reshape(-1, 3)


def oriented(xyz, faces):
    q = xyz[faces]
    n = np.cross(q[:, 1]-q[:, 0], q[:, 2]-q[:, 0])
    require((abs(n[:, 1]) > 1e-9).all(), "Collapsed pavement")
    flip = n[:, 1] < 0
    faces[flip] = faces[flip, ::-1]
    n[flip] *= -1
    return n


def normals(q):
    n = np.cross(q[:, 1]-q[:, 0], q[:, 2]-q[:, 0])
    length = np.linalg.norm(n, axis=1)
    require((length > 1e-10).all(), "Collapsed joint")
    return n/length[:, None]


def flat(item, xyz, tag, name=None):
    n = normals(xyz)
    return replace(item, position=xyz.reshape(-1, 3), normal=np.repeat(n, 3, axis=0), uv=None,
                   faces=np.arange(xyz.size//3, dtype=np.int32).reshape(-1, 3),
                   finish=tag, colors=None, name=name or item.name)


def border(points, faces, lower):
    # A closed reveal follows the edge of the actual paving, including holes.
    edges = np.concatenate([faces[:, [i, (i+1) % 3]] for i in range(3)])
    _, ids, n = np.unique(np.sort(edges, axis=1), axis=0, return_index=True, return_counts=True)
    require(n.max() == 2, "Non-manifold paving")
    edge = edges[ids[n == 1]]
    a, b = points[edge[:, 0]], points[edge[:, 1]]
    c, d = a.copy(), b.copy()
    c[:, 1] = lower[edge[:, 0]]
    d[:, 1] = lower[edge[:, 1]]
    return np.concatenate([np.stack([b, a, c], axis=1), np.stack([c, d, b], axis=1)])


class Apron:
    def __init__(self, terrain, spec):
        self.terrain = terrain
        self.options = spec.get("apron", {})
        self.audit = {}

    def pavement(self, coords):
        # Anchor the rigid threshold at its own world elevation. Grade the
        # transition back to the visible ground outside that rectangle.
        raw = self.terrain.measure(coords)
        y = raw+self.options.get("reveal", .025)
        for left, top, right, bottom, target in self.options.get("landings", []):
            dx, dz = (coords-np.clip(coords, [left, top], [right, bottom])).T
            y = np.maximum(y, target-np.hypot(dx, dz)*.11)
        return y

    def build(self, parts):
        by_key = {part.key: part for part in parts}
        result = []
        pad = self.options.get("parts", [])
        if not pad:
            return parts
        theme = by_key[pad[0]]
        footprint = sh.union_all([top_polygon(by_key[k]) for k in pad], grid_size=.001)
        for box in self.options.get("keep", []):
            footprint = sh.difference(footprint, sh.box(*box), grid_size=.001)
        # A surveyed apron can end short of the path retained by a different
        # author. A junction is an explicit footprint in the same local frame.
        # Fuse BEFORE triangulating so no two paving skins share a depth.
        for contour in self.options.get("join", []):
            strip = sh.Polygon(contour)
            require(strip.is_valid and 0 < strip.area < 130 and strip.intersects(footprint),
                    "Disconnected or invalid approach")
            joined = sh.union(footprint, strip, grid_size=.001)
            require(joined.is_valid and joined.area > footprint.area and
                    len(sh.get_parts(joined)) <= len(sh.get_parts(footprint)),
                    "Approach must extend the apron")
            footprint = joined
        uv, f = triangulate(footprint, self.options.get("step", 1.))
        y = self.pavement(uv)
        # Close shallow intrusions between samples. Solve only upwards,
        # sharing node heights between both incident triangles.
        weights = np.array([[.5, .5, 0], [0, .5, .5], [.5, 0, .5], [1/3]*3])
        check = (weights@uv[f]).reshape(-1, 2)
        need = self.terrain.measure(check).reshape(-1, len(weights))+.014
        extra = np.maximum(0., (need-y[f]@weights.T).max(1))
        corrections = np.zeros(len(uv))
        np.maximum.at(corrections, f.ravel(), np.repeat(extra, 3))
        y += corrections
        require(corrections.max() < .145, "Subdivide or separate intersecting layers")
        xyz = np.c_[uv[:, 0], y, uv[:, 1]]
        n = oriented(xyz, f)
        slope = np.linalg.norm(n[:, [0, 2]], axis=1)/n[:, 1]
        require(slope.max() < .60, f"Check crossing or exposed edge: {slope.max():.3f}")
        smooth = np.zeros_like(xyz)
        np.add.at(smooth, f.ravel(), np.repeat(n, 3, axis=0))
        smooth /= np.linalg.norm(smooth, axis=1)[:, None]
        self.audit = dict(parts=pad, area=round(footprint.area, 4), count=len(f),
                          grade=round(float(slope.max()), 4), corrected=round(float(extra.max()), 4),
                          **self.terrain.summary(uv))
        result.append(replace(theme, position=xyz, faces=f, uv=None, normal=smooth,
                              colors=None, finish=self.options["finish"], name=theme.name+" · 室外铺地"))
        lower = np.minimum(y-.18, self.terrain.bed(uv)-.11)
        skirt = flat(theme, border(xyz, f, lower), "edge", theme.name+" · 基座收口")
        skirt.primitive = f"{theme.primitive}.edge"
        result.append(skirt)
        # Other source geometry stays rigid. Fittings resting on the rebaked
        # pavement move as one assembly so lettering, plinth and base agree.
        for group in self.options.get("fittings", []):
            dz = float(self.pavement(np.asarray([group["at"]]))[0])-group.get("base", 0.)
            for key in group["parts"]:
                item = by_key[key]
                by_key[key] = replace(item, position=item.position+[0., dz, 0.])
        # Only garden edging, planted masses and rails tagged by their author
        # follow that grade. Never use this path for buildings or steps.
        for key in self.options.get("following", []):
            item = by_key[key]
            p = item.position.copy()
            p[:, 1] += self.pavement(p[:, [0, 2]])
            by_key[key] = replace(item, position=p)
        return result+[p for key, p in by_key.items() if key not in pad]
