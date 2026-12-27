# SPDX-License-Identifier: MIT
"""Compare the common runs of opposed *top* edges, in engine metres.

Cancel internal diagonals only within one finish. Project onto the bisector
of the two directions, so a short edge never inherits its longer neighbour's
length. Retain both profiles, including their real vertical separation.
"""
from dataclasses import dataclass
from typing import Callable

import numpy as np
import shapely as sh
from side_seams import loose

NEAR = .010  # catches the 8 mm offset on the two admin approaches
FIT = .001   # two ticks of the finest WSP lattice
STEP = .24   # same street-bed limit as returnCourses.ts, not a walkability test
EPS = 1e-8
PROFILE = ("shared", "fitted", "near", "step", "separate")


def inside(p, box):
    if box is None:
        return np.ones(len(p), bool)
    return ((p[:, :, ::2].min(1) <= np.array(box[2:]) + NEAR).all(1)
            & (p[:, :, ::2].max(1) >= np.array(box[:2]) - NEAR).all(1))


@dataclass
class Finish:
    layer: str
    kind: str
    rgb: str
    xyz: np.ndarray
    faces: np.ndarray
    source: Callable
    far: np.ndarray
    deck: tuple = (None, None)
    gradient: Callable | None = None

    def rim(self, far):
        rows = np.flatnonzero(self.far) if far else np.arange(len(self.faces))
        # WSP: exact at .5 mm. For a graded GLB only use the micrometre
        # key for locating identical sides; keep original XYZ for the test.
        p = self.xyz[rows]
        if self.gradient is not None:
            # A hard colour break can occur at a duplicated position. A
            # gradient needs the interpolated colours on both sides first.
            edge = np.arange(len(p) * 3)
        else:
            edge = loose(np.rint(p * (2000 if self.layer == "wsp" else 1e6)).astype("i8"))
        return rows[edge // 3], edge % 3


def interval(p, offset, direction):
    """A projection interval must be *common*, not just a near endpoint."""
    start = np.sum((p[:, 0, ::2] - offset) * direction, axis=1)
    end = np.sum((p[:, 1, ::2] - offset) * direction, axis=1)
    return start, end


def candidates(p, box):
    """Yield opposed spans with metric endpoint parameters on both sides."""
    if not len(p):
        return
    xz = p[:, :, ::2]
    delta = xz[:, 1] - xz[:, 0]
    size = np.linalg.norm(delta, axis=1)
    unit = delta / size[:, None]
    tree = sh.STRtree(sh.linestrings(xz))
    for first in range(0, len(p), 8192):
        a, b = tree.query(tree.geometries[first:first + 8192], predicate="dwithin", distance=NEAR + EPS)
        a += first
        # Ignore point crossings. The angular guard alone cannot qualify
        # an interval: both ends still need to be within the metric limit.
        take = (a < b) & (np.sum(unit[a] * unit[b], axis=1) <= -.999)
        a, b = a[take], b[take]
        if not len(a):
            continue
        axis = unit[a] - unit[b]
        axis /= np.linalg.norm(axis, axis=1)[:, None]
        origin = xz[a, 0]
        e, f = interval(p[a], origin, axis)
        g, h = interval(p[b], origin, axis)
        lo, hi = np.maximum(e, h), np.minimum(f, g)
        if box is not None:
            # Clip the *midline*, including long edges with both ends outside.
            mid = origin + .5 * (xz[b, 0] - origin - g[:, None] * delta[b] / (h - g)[:, None])
            for k in range(2):
                parallel = np.abs(axis[:, k]) < EPS
                t = (np.array(box[k::2]) - mid[:, k, None]) / np.where(parallel, 1, axis[:, k])[:, None]
                lo = np.where(parallel, lo, np.maximum(lo, t.min(1)))
                hi = np.where(parallel, hi, np.minimum(hi, t.max(1)))
                hi[parallel & ((mid[:, k] < box[k]) | (mid[:, k] > box[k + 2]))] = -np.inf
        # Parameters are local to the source half-edges, not the test area.
        t = np.stack((lo, hi), axis=1)
        ta = (t - e[:, None]) / (f - e)[:, None]
        tb = (t - g[:, None]) / (h - g)[:, None]
        pa = sample(p[a], ta)
        pb = sample(p[b], tb)
        across = np.linalg.norm((pa - pb)[:, :, ::2], axis=2).max(1)
        rise = np.abs((pa - pb)[:, :, 1]).max(1)
        good = (across <= NEAR + EPS) & (hi - lo > np.maximum(EPS, across))
        # Worst endpoint over the shared run. A crossing of two slopes
        # must not earn a tiny "perfect join" where their Y happens to tie.
        gap = np.maximum(across, rise)
        grade = np.searchsorted(np.array([0, FIT, NEAR, STEP]) + EPS, gap)
        for i in np.flatnonzero(good):
            yield int(grade[i]), float(gap[i]), int(a[i]), int(b[i]), tuple(ta[i]), tuple(tb[i])


def sample(p, t):
    return p[:, :1] + (p[:, 1:] - p[:, :1]) * t[:, :, None]


def remaining(used, st):
    """Map previously consumed spans on one actual side to this pair's [0,1]."""
    start, end = st
    for l, r in used:
        a, b = (l - start) / (end - start), (r - start) / (end - start)
        if b < a:
            a, b = b, a
        if a < 1 and b > 0:
            yield max(a, 0.), min(b, 1.)


def match(p, box=None):
    """Prefer exact contacts over quantisation neighbours. Split when
    a short side consumes only part of the opposite long side. Claims
    never cross decks, and a segment shared by coincident copies counts once.
    """
    occupied = {}
    for grade, gap, a, b, u, v in sorted(candidates(p, box)):
        taken = sorted((*remaining(occupied.get(a, ()), u), *remaining(occupied.get(b, ()), v)))
        last = 0.
        for start, end in [*taken, (1., 1.)]:
            if start - last > EPS:
                x = u[0] + (u[1] - u[0]) * last, u[0] + (u[1] - u[0]) * start
                y = v[0] + (v[1] - v[0]) * last, v[0] + (v[1] - v[0]) * start
                if grade < 4:
                    occupied.setdefault(a, []).append(x)
                    occupied.setdefault(b, []).append(y[::-1])
                yield a, b, x, y
            last = max(last, end)
