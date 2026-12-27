# SPDX-License-Identifier: GPL-3.0-only
"""Reconcile the surviving soil between Liuyi's south bend and its sidewalk.

R78 detail744.support samples pavement.surface even away from paving. The
kind-4 soil shader path in grade.js only takes a *lower* road height. Where
their difference crosses the 3.25 m bridge guard, consecutive contact nodes
switch from raised verge to untouched pitch and back. See bank-source.mjs.
Never apply the inverse road correction to a bridge, road or sports slab.
"""

from collections import Counter, defaultdict
from copy import copy
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.ndimage import binary_dilation
from scipy.optimize import minimize

from survey import read


SOURCE = "tools/terrain_survey/pitch_bank.py#fit"
RECEIPT = Path(__file__).resolve().parents[2] / "engine/src/content/pitchBank.json"
SOUTH, EAST = "bc0a0b65edc46ae1", "c78090533f3e60dc"
# L0 fragment offset, original faces, lattice step. Excludes the store,
# the north bend and all parcels beyond the road (including EAST/12).
LAYOUT = {
    (SOUTH, 16): (8688, 746, .001),
    (SOUTH, 17): (9434, 43, .001),
    (EAST, 2): (903, 230, .001),
    (EAST, 3): (1133, 53, .0005),
    (EAST, 10): (5432, 88, .001),
    (EAST, 11): (5520, 577, .002),
}
GRASS = 0x99B76104
# One interior node can influence six triangles. SW to NE is the contact
# diagonal. A square test would discard real grass at the two unused tips.
STAR = np.array([[0, -2], [-2, 0], [-2, 2], [0, 2], [2, 0], [2, -2]])


def radius(x, z):
    """Liuyi's existing metric pitch frame, as in view/grounds/pitchFit.ts."""
    u = .999996145 * (x + 284.728) + .002776596 * (z + 626.657)
    v = .999996145 * (z + 626.657) - .002776596 * (x + 284.728)
    return np.hypot(u, np.maximum(0., abs(v) - 42.195))


def slopes(h):
    return np.maximum(np.hypot(h[1:, :-1] - h[:-1, :-1], h[:-1, 1:] - h[:-1, :-1]),
                      np.hypot(h[1:, 1:] - h[:-1, 1:], h[1:, 1:] - h[1:, :-1])) / 2


def bounded_slope(old, native, live, x, z):
    """Least change to contact and visible terrain subject to a walkable bank.

    Keep a weak bending energy on the native grid Laplacian. The triangle
    slope is a vector constraint: limiting X and Z separately misses corner
    spikes. Retain the existing pitch toe and the sidewalk arrival strip.
    Neither contact cells beyond the signed perimeter nor road residuals
    are optimization variables.
    """
    index = np.full(old.shape, -1)
    count = np.count_nonzero(live)
    index[live] = np.arange(count)
    cells = live[:-1, :-1] | live[:-1, 1:] | live[1:, :-1] | live[1:, 1:]
    ai, aj = np.nonzero(cells)

    def gradient(u, v):
        i = np.r_[ai, ai + 1]
        j = np.r_[aj, aj + 1]
        di = i + np.r_[ai * 0 + u, ai * 0 - u]
        dj = j + np.r_[aj * 0 + v, aj * 0 - v]
        # The last column represents all immutable perimeter values.
        matrix = np.zeros((len(i), count + 1))
        ids = np.arange(len(i))
        matrix[ids, index[i, j]] -= .5
        matrix[ids, index[di, dj]] += .5
        return matrix[:, :-1], .5 * (old[di, dj] - old[i, j])

    dx, x0 = gradient(1, 0)
    dz, z0 = gradient(0, 1)
    lap = dx.T @ dx + dz.T @ dz
    start = dx.T @ x0 + dz.T @ z0
    matrix = np.eye(count) * 1.2 + lap * .18 + lap.T @ lap * 1.65
    rhs = 1.65 * (lap.T @ start) + .18 * start - 1.2 * (native[live] - old[live]) * .42

    def energy(change):
        return change @ (matrix @ change + 2 * rhs), 2 * (matrix @ change + rhs)

    # 42-degree central bank, taper to the unchanged east return. Limit the
    # topmost row and the old 4 m level toe between slopes to 23 degrees.
    prior = x0**2 + z0**2
    limits = np.where(np.tile(z[ai, aj] < -552, 2), np.maximum(1.01**2, prior), .9**2)
    lip = np.tile((z[ai, aj] == -534) & (x[ai, aj] >= -268), 2)
    limits[lip] = np.maximum(.42**2, np.minimum(limits[lip], prior[lip]))
    toe = np.tile((z[ai, aj] == -540) & (x[ai, aj] >= -254) & (x[ai, aj] <= -252), 2)
    limits[toe] = np.minimum(.42**2, limits[toe])

    def remaining(d):
        return limits - ((dx @ d + x0)**2 + (dz @ d + z0)**2)

    def jac(d):
        return -2 * ((dx @ d + x0)[:, None] * dx + (dz @ d + z0)[:, None] * dz)

    result = minimize(energy, np.zeros(count), jac=True, method="SLSQP",
                      constraints=[dict(type="ineq", fun=remaining, jac=jac)],
                      options=dict(ftol=1.e-10, maxiter=250))
    if not result.success or remaining(result.x).min() < -1.e-7:
        raise ValueError("no continuous Liuyi grade")
    fitted = old.copy()
    fitted[live] += np.rint(result.x * 100) * .01
    if slopes(fitted)[cells].max() > 1.018 or abs(fitted - old).max() > 3.02:
        raise ValueError("unwalkable rounded pitch bank")
    return fitted, cells


def measured(points, terrain):
    """Project only the original upward, exposed soil parents, never roofs."""
    xy = points.reshape(-1, 2)
    i, j = sh.STRtree(sh.polygons(terrain[:, :, ::2])).query(sh.points(xy), predicate="intersects")
    a, b, c = terrain.transpose(1, 0, 2)
    normal = np.cross(b - a, c - a)
    heights = a[j, 1] - ((xy[i] - a[j, ::2]) * normal[j, ::2]).sum(1) / normal[j, 1]
    result = np.full(len(xy), np.nan)
    result[i] = heights
    if np.max(abs(result[i] - heights)) > .0021:
        raise ValueError("stacked levels at pitch edge")
    return result.reshape(points.shape[:-1])


def plan(grade, terrain, paving):
    frame = grade.frame
    if tuple(frame[k] for k in ("x", "z", "cell", "cols", "rows")) != (-1600, -1152, 2, 1601, 993):
        raise ValueError("different Liuyi contact frame")
    x, z = np.meshgrid(np.arange(-284, -221, 2), np.arange(-564, -525, 2))
    xy = np.stack((x, z), axis=-1)
    idx = (z + 1152) // 2 * 1601 + (x + 1600) // 2
    before = grade.grid.ravel()[idx]
    old = before * .01
    free = sh.union_all(sh.polygons(terrain[:, :, ::2])).difference(paving)
    stars = sh.polygons(xy[:, :, None, :] + STAR)
    allowed = sh.covers(free.buffer(1.e-6), stars)
    native = measured(xy, terrain)
    steep = np.zeros_like(allowed)
    severe = slopes(old) > .95
    for i in (0, 1):
        for j in (0, 1):
            steep[i:i+len(severe), j:j+severe.shape[1]] |= severe
    allowed &= (x >= -274) & (z >= -556)
    core = allowed & ((abs(native - old) > .38) | steep)
    live = allowed & (radius(x, z) > 51.5) & binary_dilation(core, np.ones((3, 3)))
    incident = binary_dilation(live, np.ones((3, 3)))
    if (not np.isfinite(native[live]).all() or np.any(grade.index[idx[incident]]) or
            np.count_nonzero(live) != 88 or np.any((x == -222) & live)):
        raise ValueError("pitch verge ownership or road grade changed")
    fitted, cells = bounded_slope(old, native, live, x, z)
    after = np.rint(100 * fitted).astype(int)
    nodes = [[int(k), int(u), int(v)] for k, u, v in zip(idx[live], before[live], after[live], strict=True) if u != v]
    target = copy(grade)
    target.grid = grade.grid.copy()
    target.grid.ravel()[idx[live]] = after[live]
    return nodes, target, sh.union_all(stars[live]), float(slopes(old)[cells].max())


def local(surface, blocks, reserved):
    """Read full-precision triangles on the active six frames and all nearby paving."""
    frames = {}
    for i, row in enumerate(blocks):
        key = tuple(row[:2])
        if key in LAYOUT:
            origin = surface.frames[i]
            if (row[2] != 0 or (row[3], row[4], origin[4]) != LAYOUT[key] or
                    origin[6] or row[0] in reserved or key in frames):
                raise ValueError("unexpected pitch fragment")
            frames[key] = i
    if frames.keys() != LAYOUT.keys():
        raise ValueError("incomplete pitch survey")
    # Filter by source bounds without constructing a second full campus mesh.
    indices = []
    for i, frame in enumerate(surface.frames):
        _, x, _, z, q, *_ = frame
        if -285 - 32768*q <= x <= -222 + 32768*q and -565 - 32768*q <= z <= -523 + 32768*q:
            lo, hi = surface.chunks.searchsorted([i, i + 1])
            p = surface.v["p"][lo:hi]
            mask = ((p[:, :, 0].max(1) >= -285) & (p[:, :, 0].min(1) <= -222) &
                    (p[:, :, 2].max(1) >= -565) & (p[:, :, 2].min(1) <= -523))
            indices.extend(lo + np.flatnonzero(mask))
    idx = np.array(indices)
    p = np.rint(surface.v["p"][idx].astype(float) * 2000) / 2000
    paint = surface.v["ink"][idx].copy().view(">u4").ravel()
    up = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1] > .00002
    soil = up & (paint == GRASS) & np.isin(surface.chunks[idx], list(frames.values()))
    hard = up & (paint != GRASS) & (paint != 0x89936F09)
    return idx[soil], p[soil], sh.union_all(sh.polygons(p[hard][:, :, ::2]))



def lattice(edge, grade):
    """The same SW/NE split as Rapier, without fine road offsets on grass."""
    lo = np.floor(edge.min(0) / 2) * 2
    hi = np.ceil(edge.max(0) / 2) * 2
    x, z = np.meshgrid(*(np.arange(a, b, 2) for a, b in zip(lo, hi, strict=True)))
    origin = np.c_[x.ravel(), np.zeros(x.size), z.ravel()][:, None, None, :]
    cells = (origin + [[[0, 0, 0], [0, 0, 2], [2, 0, 0]],
                       [[2, 0, 2], [2, 0, 0], [0, 0, 2]]]).reshape(-1, 3, 3)
    cells[:, :, 1] = grade(cells)
    return cells


def split(tri, target, shape, knots, levels, active):
    from stair_paving import interior, triangulate
    from street_clearance import constraints

    # The same edge knots must be representable on 0.5, 1 and 2 mm pages.
    edge = tri[:, ::2]
    more = [p for j, a in enumerate(edge) for p in knots.get((tuple(a), tuple(edge[j-2])), ())]
    if active:
        inside = interior(edge)
        more.extend(inside[np.all(inside % 2 == 0, axis=1) & sh.covers(shape, sh.points(inside))])
    points = edge
    xyz = tri.copy()
    for j, a in enumerate(edge):
        xyz[j, 1] = levels.get(tuple(a), tri[j, 1])
    if not more:
        return xyz[None]
    cells = lattice(edge, target)
    safe = sh.Polygon(edge).buffer(-.02).intersection(shape.buffer(.005))
    # A Delaunay chord can still cut a diagonal in the contact bed. The
    # extrema between two planes occur on their clipped polygon's vertices.
    for _ in range(8):
        points = np.vstack([points, more])
        pos = np.rint(np.asarray(more) / .002) * .002
        add = np.c_[pos[:, 0], np.zeros(len(pos)), pos[:, 1]]
        add[:, 1] = np.rint((target(add) - .005) / .002) * .002
        xyz = np.vstack([xyz, add])
        mesh = xyz[triangulate(edge, points).simplices]
        xz, delta, _ = constraints(cells, mesh)
        keep = sh.contains_xy(safe, *xz.T) & (abs(delta + .005) > .011)
        if not keep.any():
            break
        more = np.unique(np.rint(xz[keep] / .002) * .002, axis=0)
        more = more[np.linalg.norm(more[:, None] - points, axis=2).min(1) > .026]
        if not len(more):
            break
    return mesh


def edge_knots(a, b, target):
    from stair_paving import chain

    # Keep the original shoulder under the pitch concrete. The stadium
    # already reserved a chord in the old mesh, including three children.
    edge = chain(np.rint(np.array(a) * 2000), np.rint(np.array(b) * 2000), target)
    edge = [p for p in edge if radius(*p) > 49.08]
    if len(edge) % 2:
        path = [a, *edge, b]
        spans = [np.linalg.norm(np.subtract(u, v)) if min(radius(*u), radius(*v)) > 49.08 else -1
                 for u, v in zip(path, path[1:])]
        i = int(np.argmax(spans))
        if spans[i] <= 0:
            return []
        edge.insert(i, np.add(path[i], path[i+1]) / 2)
    return edge


def pin_edge(mesh, tri, side):
    """Retain both original corner slots in child zero for the edge command."""
    for i, child in enumerate(mesh):
        for j in range(3):
            if np.array_equal(child[[j, j-2], ::2], tri[[side, side-2], ::2]):
                mesh[[0, i]] = mesh[[i, 0]]
                mesh[0] = np.roll(mesh[0], side - j, axis=0)
                return
    raise ValueError("pitch bank consumed the sidewalk joint")


def render(surface, flagged, target, shape, indices, terrain, paving):
    def saved(i):
        k = indices[i]
        return k in flagged or any(row[0] == surface.ordinal[k]
                                   for row in surface.repairs.get(surface.chunks[k], ()))

    footprint = sh.polygons(terrain[:, :, ::2])
    touched = set(np.flatnonzero(sh.area(sh.intersection(footprint, shape)) > 1.e-6))
    edges, vertices = defaultdict(list), defaultdict(list)
    for i, tri in enumerate(terrain):
        for j, a in enumerate(tri):
            vertices[tuple(a[::2])].append((i, j))
            edges[tuple(a[::2]), tuple(tri[j-2, ::2])].append(i)
    levels = {}
    for u, hits in vertices.items():
        if not any(i in touched for i, _ in hits):
            continue
        left = Counter(tuple(terrain[i, j-1, ::2]) for i, j in hits)
        right = Counter(tuple(terrain[i, j-2, ::2]) for i, j in hits)
        if (left != right or max(left.values()) > 1 or any(saved(i) for i, _ in hits)
                or paving.distance(sh.Point(u)) < .01 or radius(*u) < 48.2):
            continue
        point = terrain[hits[0]]
        height = target(point[None])[0]
        if abs(height - point[1]) > .009 and shape.distance(sh.Point(u)) < 1:
            levels[u] = round((height - .005) / .002) * .002

    active = touched | {i for u in levels for i, _ in vertices[u]}
    knots = {}
    for (a, b), hits in sorted(edges.items()):
        if len(hits) != 1 or a > b or len(edges.get((b, a), ())) != 1:
            continue
        i, j = hits[0], edges[b, a][0]
        if not {i, j} & touched or saved(i) or saved(j) or shape.distance(sh.LineString([a, b])) > .01:
            continue
        points = edge_knots(a, b, target)
        if points:
            knots[a, b], knots[b, a] = points, points[::-1]
            active.update((i, j))
    # At the sidewalk the two sides of an old grass edge may differ by the
    # final rounding bit. Keep the coarsest actual source corner, including
    # the reverse owner. Never move a paving corner or an entire second layer.
    for u, hits in vertices.items():
        if u in levels or not any(i in active for i, _ in hits):
            continue
        y = [terrain[i, j, 1] for i, j in hits]
        if np.ptp(y):
            steps = [surface.frames[surface.chunks[indices[i]]][4] for i, _ in hits]
            anchor = y[int(np.argmax(steps))]
            if np.ptp(y) > max(steps) * .5 + 1.e-7:
                raise ValueError("ambiguous pitch corner")
            levels[u] = anchor
            active.update(i for (i, _), value in zip(hits, y, strict=True) if value != anchor)

    result, sides = {}, {}
    for i in sorted(active):
        if saved(i):
            raise ValueError("pitch grass overlaps a previous repair")
        tri = terrain[i]
        patch = split(tri, target, shape, knots, levels, i in touched)
        for side in range(3):
            edge = tuple(tri[side-2, ::2]), tuple(tri[side, ::2])
            if edge not in edges:
                if i in sides:
                    raise ValueError("ambiguous pitch boundary")
                pin_edge(patch, tri, side)
                sides[i] = side
        result[i] = patch
    return result, sides, len(knots)//2


def verify(terrain, output, shape, target):
    from street_clearance import constraints

    mesh = np.concatenate(list(output.values()))
    normal = np.cross(mesh[:, 1] - mesh[:, 0], mesh[:, 2] - mesh[:, 0])
    if (np.any(normal[:, 1] < 1.e-6) or np.any(np.linalg.norm(normal[:, ::2], axis=1) > 1.16 * normal[:, 1])
            or any(len(t) % 2 == 0 or len(t) > 127 for t in output.values())):
        raise ValueError("folded or over-budget pitch bank")
    source = sh.union_all(sh.polygons(terrain[list(output), :, ::2]))
    triangles = sh.polygons(mesh[:, :, ::2])
    footprint = sh.union_all(triangles)
    if (source.symmetric_difference(footprint).area > 1.e-8 or
            abs(sh.area(triangles).sum() - footprint.area) > 1.e-8):
        raise ValueError("pitch bank changed projected coverage")
    # All internal edges must now have one exact, reversed XYZ edge.
    mm = np.rint(mesh * 2000).astype("i8")
    counts = Counter((tuple(a), tuple(b)) for t in mm for a, b in zip(t, np.roll(t, -1, axis=0), strict=True))
    for (a, b), count in counts.items():
        if count != 1 or ((b, a) not in counts and
                          footprint.boundary.distance(sh.Point(np.add(a[::2], b[::2]) / 4000)) > 1.e-6):
            raise ValueError("unwelded pitch bank")
    cells = lattice(np.array(shape.bounds).reshape(2, 2), target)
    cells = cells[sh.covers(shape, sh.points(cells[:, :, ::2].mean(1)))]
    _, delta, _ = constraints(cells, mesh)
    if abs(delta).max() > .018 or shape.difference(footprint).area > 1.e-6:
        raise ValueError("pitch bank misses a contact crease")
    return len(mesh), len(delta), float(abs(delta).max())



def checksum(records):
    """Match stairPaving's integer stamp; include all child and parent positions."""
    state = 2166136261
    for face, before, patch in records:
        for value in (face, len(patch), *before, *patch):
            state = ((state ^ int(value)) * 16777619) & 0xFFFFFFFF
    return state


def derive(grade, surface, blocks, flagged, reserved):
    indices, terrain, paving = local(surface, blocks, reserved)
    nodes, target, shape, prior = plan(grade, terrain, paving)
    output, sides, edges = render(surface, flagged, target, shape, indices, terrain, paving)
    faces, samples, error = verify(terrain, output, shape, target)
    commands, returns = defaultdict(list), defaultdict(list)
    for i, patch in output.items():
        k = indices[i]
        block, face = int(surface.chunks[k]), int(surface.ordinal[k])
        old = surface.local(k, terrain[i]).ravel().tolist()
        new = surface.local(k, patch).ravel().tolist()
        commands[block].append([face, old, new])
        if i in sides:
            returns[block].append([face, sides[i]])
    sheets = []
    for block, records in commands.items():
        records.sort()
        page, part, _, fragment, count, _ = blocks[block]
        sheets.append([page, part, fragment, count, checksum(records),
                       [row[0] for row in records], sorted(returns[block])])
    proof = dict(nodes=len(nodes), area=shape.area, parents=len(output), openings=len(sides), edges=edges,
                 triangles=faces, samples=samples, peakMM=round(1000 * error, 3), oldSteepest=round(prior, 3))
    return {"nodes": nodes, "sheets": sorted(sheets)}, commands, proof


def fit(grade, surface, blocks, flagged, reserved):
    receipt, commands, proof = derive(grade, surface, blocks, flagged, reserved)
    if receipt != read(RECEIPT):
        raise ValueError("changed Liuyi bank source, contact or contour")
    for index, rows in commands.items():
        surface.repairs[index].extend(rows)
    return proof


def inspected(fans):
    """Only original edge slots retained in the first child can own returns."""
    sheets = read(RECEIPT)["sheets"]
    index = {tuple(row[:2]): row for row in fans}
    result = {}
    for page, part, fragment, count, stamp, ids, sides in sheets:
        table = index.get((page, part))
        if not table or table[2:4] != [fragment, count]:
            raise ValueError("missing pitch bank sheet")
        rows = {item[0]: item for item in table[7]}
        if not set(ids) <= rows.keys() or checksum(rows[k] for k in ids) != stamp:
            raise ValueError("stale pitch bank sheet")
        for k, corner in sides:
            _, old, patch = rows[k]
            result[page, part, k] = (corner, old, patch[:9])
    if len(result) != 18:
        raise ValueError("incomplete pitch curb")
    return result


def coarse(site, fans):
    inspected(fans)
    nodes = read(RECEIPT)["nodes"]
    if any(site.grid[k] != old for k, old, _ in nodes):
        raise ValueError("Liuyi bank no longer meets the same grade")
    return nodes
