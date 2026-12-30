# SPDX-License-Identifier: GPL-3.0-only
"""Minimum-volume vertical clearance under an already tessellated street.

Only shared XYZ stations inside the actual paving footprint may descend.
Callers bind original owners, pass all copies of each station and handle
any required subdivisions on their own native grid before writing fans.
"""
from dataclasses import dataclass

import numpy as np
import shapely as sh
from rim_geometry import SCALE, Unbound
from scipy.optimize import linprog
from scipy.sparse import csr_matrix
from street_clearance import constraints

CLEARANCE = 0.008
EPS = 1e-8


def top(tape, indices):
    """Return the positive-area tops in metres, excluding all vertical lips."""
    from paving_profiles import normal

    deck = []
    for i in indices:
        b = tape.chunk[i]
        x, y, z, step = tape.frames[b][1:5]
        raw = tape.patches.get(b, {}).get(i)
        if raw is None or not len(raw) or len(raw) % 9:
            raise Unbound("missing final paving profile")
        tri = np.asarray(raw, dtype="i8").reshape(-1, 3, 3)
        area = normal(tri[:, :, ::2])
        if np.any(area < 0) or not np.any(area > 0):
            raise Unbound("inverted paving profile")
        deck.append(tri[area > 0] * step + [x, y, z])
    return np.concatenate(deck)


@dataclass
class Projection:
    deck: np.ndarray
    scale: int
    vertices: np.ndarray
    corners: np.ndarray
    area: np.ndarray
    limits: np.ndarray
    faces: np.ndarray
    xz: np.ndarray
    weights: np.ndarray
    demand: np.ndarray

    def conflicts(self):
        """Projected samples that cannot clear the deck at the current resolution."""
        allowed = self.limits[self.corners[self.faces]]
        return np.flatnonzero(self.demand > (self.weights * allowed).sum(1) + EPS * self.scale)

    def solve(self):
        """Return integer triangles in input order. Never touch an uncovered corner."""
        if len(self.conflicts()):
            raise Unbound("paving clearance requires subdivision")
        if not len(self.faces):
            return self.vertices[self.corners]
        # An affine height delta integrates to area * mean(corner drops).
        # Charge all incident triangles, including their unpaved portions.
        cost = np.bincount(self.corners.ravel(), weights=np.repeat(self.area, 3))
        keys = self.corners[self.faces]
        mat = csr_matrix(
            (self.weights.ravel(), (np.repeat(np.arange(len(keys)), 3), keys.ravel())),
            shape=(len(keys), len(cost)),
        )
        free = np.flatnonzero(self.limits)
        sol = linprog(
            cost[free] / cost[free].max(), A_ub=-mat[:, free], b_ub=-self.demand,
            bounds=np.c_[np.zeros(len(free)), self.limits[free]], method="highs",
        )
        if not sol.success:
            raise Unbound("no supported paving clearance")
        # Every coefficient is nonnegative. Rounding the drops up is safe.
        drop = np.ceil(sol.x - 1e-7).astype("i8")
        if np.any(drop > self.limits[free]) or np.any(drop < 0):
            raise Unbound("unsupported turf drop")
        out = self.vertices.copy()
        out[free, 1] -= drop
        soil = out[self.corners]
        if np.any(constraints(self.deck, soil / self.scale)[1] > -CLEARANCE + EPS):
            raise Unbound("incomplete street clearance")
        return soil


def prepare(deck, soil, grade, scale=1000):
    """Deck in metres, turf in integer world units (500, 1000 or 2000 per metre).

    A crossing of two projected triangles is convex and the height difference
    affine on it. The inequalities at its vertices therefore cover its interior,
    including narrow wedges missed by point or station sampling.
    """
    from paving_profiles import normal

    soil = np.asarray(soil)
    if scale not in (500, 1000, 2000) or soil.dtype.kind != "i":
        raise Unbound("expected signed turf lattice")
    soil = soil.astype("i8", copy=False)
    area = normal(soil[:, :, ::2])
    if np.any(area <= 0) or np.any(normal(deck[:, :, ::2]) <= 0):
        raise Unbound("not a paving or turf top")
    vertices, keys = np.unique(soil.reshape(-1, 3), axis=0, return_inverse=True)
    corners = keys.reshape(-1, 3)
    mask = sh.union_all(sh.polygons(np.rint(deck[:, :, ::2] * SCALE)))
    points = sh.points(vertices[:, ::2] * (SCALE // scale))
    # A covered soil vertex is an underlay. At the exposed edge keep it
    # within one clearance plus a millimetre below the actual contact bed.
    inside = sh.contains(mask, points)
    buffer = np.where(inside, 0.040, CLEARANCE + 0.001)
    maximum = vertices[:, 1] - (grade(vertices / scale) - buffer) * scale
    limits = np.maximum(0, np.floor(maximum + EPS)).astype("i8")
    limits[~sh.covers(mask, points)] = 0
    xz, delta, faces = constraints(deck, soil / scale)
    need = delta > -CLEARANCE + EPS
    xz, faces = xz[need], faces[need]
    tri = soil[faces, :, ::2] / scale
    uv = np.einsum("nk,nkj->nj", xz - tri[:, 0], np.linalg.inv(tri[:, 1:] - tri[:, :1]))
    weights = np.column_stack([1 - uv.sum(1), uv]).clip(0, 1)
    return Projection(
        deck, scale, vertices, corners, area, limits, faces, xz, weights, (delta[need] + CLEARANCE) * scale
    )
