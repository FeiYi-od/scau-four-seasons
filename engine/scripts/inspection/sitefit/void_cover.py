# SPDX-License-Identifier: MIT
"""Resolve opaque cover separately from the walking surface.

A model region box, canopy, roof or collision-only floor is not a paving
triangle. Subtract only the portions hidden below eye level, using the
mounted geometry, and record the exclusions for comparison.
"""

from collections import Counter, defaultdict
from hashlib import sha256

import numpy as np
import shapely as sh

from fixed import Model, require
from grade_models import apply_grade, mounted_grades
from huijing_pits import apply_huijing
from overflight import FACE, plaza_edits
from overlap_cells import EPS, surfaces, window
from overlap_faces import planes, samples
from void_faces import BATCH, SCALE, lattice

EYE = 1.60


def water_surface(rows):
    """Match the local-to-world transform in content/water.ts."""
    out = []
    for row in rows:
        spec = row["water"]
        yaw = row.get("yaw", 0)
        c, s = np.cos(yaw), np.sin(yaw)
        if "faces" in spec:
            local = sh.polygons(np.asarray(spec["faces"])[:, :, ::2])
        else:
            x, z = np.asarray(spec["size"]) * .5
            local = [sh.box(-x, -z, x, z)]
        origin = np.array(row["p"])[::2]
        out.append(sh.transform(sh.union_all(local), lambda p: p @ [[c, -s], [s, c]] + origin))
    return sh.union_all(out)


def polygons(geometry):
    """Ignore lines and points left where a cover touches the rim."""
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield geometry
    elif hasattr(geometry, "geoms"):
        for part in geometry.geoms:
            yield from polygons(part)


class Occlusion:
    def __init__(self, cells, ground):
        self.cells = cells
        self.ground = ground
        self.tree = sh.STRtree(cells)
        sh.prepare(cells)
        self.cuts = defaultdict(list)
        self.count = Counter()

    def add(self, p, source):
        """Intersect only triangles whose projected boxes meet a hole.

        Clip sloping surfaces at the local eye plane on each individual
        intersection. A sloping road is not one horizontal WSP tile.
        """
        xz = p[:, :, ::2]
        a, b = xz[:, 1] - xz[:, 0], xz[:, 2] - xz[:, 0]
        rows = np.flatnonzero(abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) > 1e-10)
        if not len(rows):
            return
        triangles = sh.polygons(xz[rows])
        j, ids = self.tree.query(triangles)
        if not len(j):
            return
        hit = sh.intersects(self.cells[ids], triangles[j])
        j, ids = j[hit], ids[hit]
        q = rows[j]
        common = sh.intersection(self.cells[ids], triangles[j])
        enough = sh.area(common) > EPS
        if not enough.any():
            return
        ids, common = ids[enough], common[enough]
        eq = planes(p[q[enough]])
        pieces = self.covered(ids, common, eq)
        good = sh.area(pieces) > EPS
        self.count[source] += int(good.sum())
        for i, part in zip(ids[good], pieces[good], strict=True):
            self.cuts[i].append(part)

    def covered(self, ids, common, eq):
        eq[:, 2] -= self.ground.height(sh.get_coordinates(sh.point_on_surface(common)))
        low, high = samples(common, eq)
        return window(common, eq, low, high, None, EYE)

    def secondary(self, mesh):
        """Check the other WSP materials and all detail bands, then bridges
        and aprons rendered by the client outside the page stream.
        """
        for start in range(0, len(mesh.v), BATCH):
            use = ~mesh.skin[start:start + BATCH]
            b = mesh.backdrop - start
            use[b[(b >= 0) & (b < len(use))]] = False
            if use.any():
                self.add(lattice(mesh.v["p"][start:start + BATCH][use]) / SCALE, "wsp")
        self.fronts(mesh)

    def fronts(self, mesh):
        raw = (mesh.folder / "fronts.bin").read_bytes()
        require(sha256(raw).hexdigest() == mesh.meta["projection"]["fronts"], "Stale bridge or apron sample")
        self.add(np.frombuffer(raw, dtype=FACE)["p"].astype(float), "fronts")

    def models(self, mesh, assets, root):
        """Use the signed surfaces, including lamp, plaza and road grades.
        Coarse instance boxes are for culling only. A courtyard inside a
        part's bounding box must stay visible.
        """
        grades = mounted_grades(mesh.meta["layers"], root)
        projection = mesh.meta["projection"]
        sites = {site["asset"]: site for site in assets["sites"]}
        for row in assets["files"]:
            m = Model(row, root)
            edits = grades.get(m.key, {})
            plaza = plaza_edits(m, projection) if "huijingPits" in projection else None
            owner = sites.get(m.key, {})
            require(not owner.get("turn"), "Unexpected static rotation " + m.key)
            yaw = owner.get("yaw", 0)
            c, s = np.cos(yaw), np.sin(yaw)
            rotation = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
            seen = set()
            for part in m.parts():
                name = part.node.get("name")
                if name in edits:
                    apply_grade(part, edits[name], row["sha256"])
                    seen.add(name)
                if plaza and name == plaza["part"]:
                    apply_huijing(part, plaza)
                if part.material.get("alphaMode") == "BLEND":
                    continue
                lo, hi = part.boxes
                if yaw:
                    centre = (.5 * (lo + hi) - m.origin) @ rotation + m.origin
                    radius = .5 * (hi - lo) @ abs(rotation)
                    lo, hi = centre - radius, centre + radius
                selected, _ = self.tree.query(sh.box(lo[:, 0], lo[:, 2], hi[:, 0], hi[:, 2]))
                selected = np.unique(selected)
                if not len(selected):
                    continue
                matrix, offsets = part.matrix
                size = max(BATCH // len(part.index), 1)
                for start in range(0, len(selected), size):
                    keys = selected[start:start + size]
                    p = part.local @ matrix[keys].transpose(0, 2, 1) + offsets[keys, None]
                    if yaw:
                        p = (p - m.origin) @ rotation + m.origin
                    for at in range(0, len(part.index), BATCH):
                        self.add(p[:, part.index[at:at + BATCH]].reshape(-1, 3, 3), "model")
            require(seen == set(edits), "Missing graded mesh " + m.key)

    def exposed(self, i):
        if i not in self.cuts:
            return self.cells[i]
        # Intersections can include detached lines. Snapping a thin
        # polygon in the union can create more of them, so normalise
        # both operands again before the second overlay.
        mask = sh.union_all(surfaces(np.asarray(self.cuts[i])), grid_size=1e-6)
        cell, mask = surfaces(np.array([self.cells[i], mask]))
        return sh.difference(cell, mask, grid_size=1e-6)
