# SPDX-License-Identifier: GPL-3.0-only
"""East of Zhiyuan dining hall, along the existing pavement and stone quay.

Grass 293 used to span a 2.14 m break near the walkable crest. Preserve the
original shore, the 13 outer edges and the four existing pre-fan splits
elsewhere in the chunk. Only the 23 grass parents receive new children.
Positions are on lawn_faces' half-mm lattice; this WSP encodes 2 mm steps.
"""

from collections import Counter

import numpy as np
import shapely as sh
from scipy.spatial import Delaunay

from claims import reservations
from entrance_bake import Passage
from grade_surface import Grade
from lawn_faces import SCALE, Lawn, audit, cover, measure
from stair_paving import chain, contact_cells, interior
from street_clearance import constraints

KEY = "48a86ba74b82e287", 7
TURF = (*range(255, 264), *range(284, 297), 298)
STAMP = "5e3734704295c60582d677246136e3d1d4e6e30b99ac27e92818b66ae9177703"
# Forest rows in mm, including crown width, height, and species times 1000.
ROOTS = {
    285: (14952, [821700, -6930, 424900, 7970, 16640, 1000]),
    256: (14959, [821400, -9330, 416200, 4730, 12700, 0]),
}
STEP = 4
SHOULDER = 0.30


def edges(tri):
    return [
        tuple(sorted((tuple(v), tuple(w))))
        for v, w in zip(tri, np.roll(tri, -1, axis=0), strict=True)
    ]


def apron(outer, grade):
    """Meet the old kerb and the -10.39 m quay on their exact lines.

    A narrow shoulder tapers the residual at the closest point on the
    perimeter. Beyond it the true support, including road refinements,
    is sampled by the same rule as the surrounding native grass.
    """
    a = outer[:, 0, ::2]
    step = outer[:, 1, ::2] - a
    lengths = (step**2).sum(1)

    def sample(xz):
        points = np.c_[xz[:, 0], np.zeros(len(xz), int), xz[:, 1]]
        target = grade(points / SCALE) - 0.005
        delta = xz[:, None] - a
        t = np.clip(np.einsum("ijk,jk->ij", delta, step) / lengths, 0, 1)
        distance = np.linalg.norm(delta - t[:, :, None] * step, axis=2) / SCALE
        i = np.arange(len(xz))
        j = distance.argmin(1)
        foot = (outer[j, 0] + (outer[j, 1] - outer[j, 0]) * t[i, j, None]) / SCALE
        residual = foot[:, 1] - grade(foot) + 0.005
        width = np.clip(abs(residual) * 0.42, 0.06, SHOULDER)
        target += np.maximum(0, 1 - distance[i, j] / width) * residual
        points[:, 1] = np.rint(target * (SCALE // STEP)).astype(int) * STEP
        return points

    return sample


def stations(key, grade, rim):
    """Use one reversed chain for both parents. All new vertices must
    lie *on* the original integer edge. An even number of extra stations
    preserves the paired-child picking layout.
    """
    a, b = np.array(key)[:, ::2]
    n = np.gcd.reduce(abs(b - a)) // STEP
    knots = chain(a, b, grade)
    length = np.linalg.norm(b - a) / SCALE
    for corner, sign in zip(key, (1, -1), strict=True):
        point = np.array(corner) / SCALE
        if length > 2 * SHOULDER and abs(grade(point[None])[0] - point[1]) > 0.08:
            knots.append(point[::2] + sign * (b - a) * (0.32 / length) / SCALE)
    # Preserve a station just inside an oblique shoulder too.
    line = (a + np.arange(0.14, length, 0.14)[:, None] / length * (b - a)) / SCALE
    gap = sh.distance(sh.points(line * SCALE), rim) / SCALE
    knots.extend(line[(gap > SHOULDER) & (gap < 0.4)])
    if not knots:
        return None
    axis = np.argmax(abs(b - a))
    loc = (np.array(knots) * SCALE - a)[:, axis] / (b - a)[axis] * n
    pick = np.unique(np.rint(loc).astype(int))
    pick = pick[(pick > 0) & (pick < n)]
    if len(pick) % 2:
        span = np.r_[0, pick, n]
        k = np.diff(span).argmax()
        pick = np.insert(pick, k, (span[k] + span[k + 1]) // 2)
    return a + pick[:, None] * ((b - a) // n)


def refine(tri, xyz, rim, sample, grade):
    # The support grid breaks on x, z, and x+z. Check all intersections of
    # both triangulations. Extra knots stay inside their own source face.
    support = contact_cells(grade, tri[None] / SCALE)
    interior_zone = sh.Polygon(tri[:, ::2]).buffer(-40)
    for _ in range(12):
        uv = xyz[:, ::2] - xyz[0, ::2]
        # Resolve cocircular square cells in the support grid's direction.
        ids = Delaunay(uv @ np.array([[1000, 0], [1, 1000]])).simplices[:, ::-1]
        order = np.take_along_axis(
            ids, (ids.argmin(1)[:, None] + np.arange(3)) % 3, axis=1
        )
        mesh = xyz[sorted(order.tolist())]
        pt, err, _ = constraints(support, mesh / SCALE)
        high = abs(err) > 0.024
        ix = np.rint(pt[high] * (SCALE // STEP)).astype(int) * STEP
        eligible = sh.contains_xy(interior_zone, ix[:, 0], ix[:, 1]) & (
            sh.distance(sh.points(ix), rim) > SHOULDER * SCALE
        )
        keys = np.argsort(-abs(err[high]), kind="stable")
        candidates = []
        for k in keys[eligible[keys]]:
            v = ix[k]
            if np.min(np.linalg.norm(xyz[:, ::2] - v, axis=1)) < 80:
                continue
            if (
                candidates
                and np.min(np.linalg.norm(np.array(candidates) - v, axis=1)) < 120
            ):
                continue
            candidates.append(v)
            if len(candidates) >= 4:
                break
        if not candidates:
            return mesh
        xyz = np.vstack([xyz, sample(np.array(candidates))])
    raise ValueError("unresolved Zhiyuan slope")


def build(bank, grade):
    rims = sh.union_all(cover(bank.old)).boundary
    counts = Counter(k for deck in bank.old.values() for k in edges(deck[0]))
    outer = np.array([k for k, n in counts.items() if n == 1])
    if len(outer) != 13 or max(counts.values()) != 2:
        raise ValueError("changed Zhiyuan perimeter")
    sample = apron(outer, grade)
    breaks = {}
    for key, count in counts.items():
        if count == 2:
            xz = stations(key, grade, rims)
            if xz is not None and len(xz):
                breaks[key] = sample(xz)

    for i, row in bank.old.items():
        tri = row[0]
        xyz = [tri] + [breaks[k] for k in edges(tri) if k in breaks]
        inside = interior(tri[:, ::2] / SCALE)
        if len(inside):
            xyz.append(sample(np.rint(inside * SCALE).astype(int)))
        # Lay the inner lip parallel to the native outer course. Never
        # subdivide an edge shared with a pavement, quay or adjacent page.
        zone = sh.Polygon(tri[:, ::2]).buffer(-40)
        for key in edges(tri):
            if counts[key] != 1:
                continue
            a, b = np.array(key)[:, ::2]
            line = b - a
            normal = np.array([line[1], -line[0]]) / np.linalg.norm(line)
            if (tri[:, ::2].mean(0) - a) @ normal < 0:
                normal = -normal
            n = int(np.linalg.norm(line) / 650) + 1
            uv = a + line * (np.arange(1, n) / n)[:, None] + normal * (SHOULDER * SCALE)
            xz = np.rint(uv / STEP).astype(int) * STEP
            xz = xz[sh.contains_xy(zone, xz[:, 0], xz[:, 1])]
            if len(xz):
                dist = np.linalg.norm(np.vstack(xyz)[:, ::2, None] - xz.T, axis=1)
                xz = xz[dist.min(0) > 180]
                if len(xz):
                    xyz.append(sample(xz))
        if i in ROOTS:
            xyz.append(np.array([ROOTS[i][1][:3]]) * 2)
        bank.panels[i] = refine(tri, np.vstack(xyz), rims, sample, grade)


def verify(bank, grade):
    # The existing quay is 1.11 m below the 2 m bed at its outside corner,
    # and has its own contact layer. Do not use that bound on walkable soil.
    result = audit([bank], grade, [], 0, 1.111)
    rim = sh.union_all(cover(bank.old)).boundary
    xz, error, _ = measure(bank.panels, grade)
    middle = sh.distance(sh.points(xz * SCALE), rim) > 0.50 * SCALE
    peak = abs(error[middle]).max()
    if peak > 0.055:
        raise ValueError("unsupported Zhiyuan grass")
    for i, row in bank.panels.items():
        original = sh.Polygon(bank.old[i][0, :, ::2])
        if not sh.union_all(cover({i: row})).equals(original):
            raise ValueError("changed Zhiyuan parent")
        if i in ROOTS and not (row == np.array(ROOTS[i][1][:3]) * 2).all(-1).any():
            raise ValueError("unsupported Zhiyuan root")
    result["interiorErrorM"] = round(float(peak), 6)
    return result


def fit_zhiyuan(mesh, spec):
    site = Passage(mesh)
    frame = site.meta["frame"]
    grade = Grade(mesh, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    bank = Lawn(site, spec, KEY, (11740, TURF, [], STAMP))
    area = sh.union_all(cover(bank.old))
    for claim in reservations():
        if (
            KEY[0] in claim["pages"]
            or any(j in claim["treeRows"] for j, _ in ROOTS.values())
            or sh.box(*(np.asarray(claim["bounds"]) * SCALE)).intersects(area)
        ):
            raise ValueError("reserved Zhiyuan bank")
    for index, expected in ROOTS.values():
        if np.rint(site.forest[index].astype(float) * 1000).tolist() != expected:
            raise ValueError("changed Zhiyuan tree")
    build(bank, grade)
    count = bank.finish(None)
    result = verify(bank, grade)
    bank.commit(spec)
    return dict(result, added=count)
