# SPDX-License-Identifier: GPL-3.0-only
"""Cut the obsolete cross-slope *inside* Qilin South's west trench.

terrain743/decks.py builds an 8.82 m wide road between retaining walls.
The old terrain and three strips of footpath still span the sunken road.
The surveyed deck, its contacts, kerbs and the flyover must stay put.
"""

from collections import defaultdict

import numpy as np
import shapely as sh
from claims import reservations
from review_plantings import planes
from scipy.optimize import linprog
from scipy.sparse import csr_matrix

# 871061297.0 -> 871775482.0 -> 256585675.0 (reversed), world XZ.
AXIS = np.array(
    [
        [436.08, -186.53],
        [472.83, -198.20],
        [503.94, -219.52],
        [544.49, -244.89],
        [556.59, -248.88],
        [685.04, -247.49],
        [760.74, -246.69],
    ]
)
LINE = sh.LineString(AXIS)
ROAD = LINE.buffer(4.10, join_style="mitre")
PAGES = ("ee2b5d48a328e41b", "3e1cb1af37659bcd", "6a014eaeda065c35")
CHUNKS = {PAGES[0]: (5, 9), PAGES[1]: (1, 4, 5, 8, 12), PAGES[2]: (0, 4, 9)}
CROSSINGS = {*range(77, 89), *range(93, 99)}
CLEAR = 0.010


def collect(grade, surface, blocks, reserved):
    """Read the current child triangles, never undo an earlier seam."""
    data = surface.v
    old, deck, soil, owners = {}, [], [], []
    for i, (page, chunk, band, _, _, _) in enumerate(blocks):
        if band or chunk not in CHUNKS.get(page, ()):
            continue
        _, x, y, z, step, _, masked = surface.frames[i]
        if page in reserved or masked or step > 0.002:
            raise ValueError("Qilin corridor reserved or re-exported")
        a, b = surface.chunks.searchsorted([i, i + 1])
        ink = data["ink"][a:b]
        xyz = data["p"][a:b].astype(float)
        asphalt = (ink == [121, 123, 119, 5]).all(1)
        normal = np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0])
        top = xyz[asphalt & (normal[:, 1] > 0.001)]
        centre = top.mean(1)
        # The upper deck and the lower foundation use the same paint.
        # Compare with the road centre at the same station. The 2 m ground
        # samples at the shoulders can already be climbing the earthwork.
        path = sh.points(centre[:, ::2])
        sample = centre.copy()
        station = sh.line_locate_point(LINE, path)
        sample[:, ::2] = sh.get_coordinates(sh.line_interpolate_point(LINE, station))
        take = (
            (sh.distance(LINE, path) < 4.10)
            & (centre[:, 0] > 465)
            & (abs(centre[:, 1] - grade(sample)) < 0.133)
        )
        deck.extend(top[take])

        use = (ink == [153, 183, 97, 4]).all(1)
        if page == PAGES[-1] and chunk == 0:
            bands = np.isin(surface.ordinal[a:b], list(CROSSINGS))
            if bands.sum() != len(CROSSINGS) or not (ink[bands] == [181, 173, 153, 0]).all():
                raise ValueError("Qilin cross-path palette or source changed")
            use |= bands
        prior = {r[0]: r for r in surface.repairs.get(i, ())}
        for k in np.flatnonzero(use) + a:
            row = prior.get(surface.ordinal[k])
            if row is None:
                tri = xyz[k - a : k - a + 1]
            else:
                if len(row) != 3 or not row[2]:
                    continue
                old[k] = row
                tri = np.reshape(row[2], (-1, 3, 3)) * step + [x, y, z]
            soil.extend(tri)
            owners.extend([k] * len(tri))
    if len(deck) != 906 or not owners:
        raise ValueError("Incomplete Qilin deck, check registered way and grade")
    mesh = np.rint(np.array(soil) * 1000) * 0.001
    # Include every child of a candidate parent, also those outside the cut.
    owner = np.array(owners)
    near = sh.distance(sh.points(mesh.reshape(-1, 3)[:, ::2]), LINE).reshape(-1, 3)
    take = np.isin(owner, owner[(near < 9).any(1)])
    return np.rint(np.array(deck) * 1000) * 0.001, mesh[take], owner[take], old


def side(triangle):
    x, z = triangle[:, ::2].T
    return sh.distance(LINE, sh.points(x, z)) * np.sign(z - np.interp(x, *AXIS.T))


def wall(x):
    # The original wall foot steps out to 4.20 m on the eastern rise.
    # Keep its old corners. Move the new cut 3 cm inside the concrete.
    return np.interp(x, [638, 642, 649, 652], [4.18, 4.23, 4.23, 4.18])


def cut(mesh, owner):
    """Split at the wall, preserving all original outside corners.
    Snap the common edge once, in world space on both 1 and 2 mm pages.
    """
    result, parent, knots = [], [], {}
    for triangle, k in zip(mesh, owner):
        stack = [triangle]
        if triangle[:, 0].min() > 480 and triangle[:, 0].max() < 770:
            for sign in (1, -1):
                parts = []
                for t in stack:
                    d = sign * side(t) - wall(t[:, 0])
                    if d.min() >= 0 or d.max() <= 0:
                        parts.append(t)
                        continue
                    inside, outside = [], []
                    for j, v in enumerate(t):
                        if (d[j - 1] > 0) != (d[j] > 0):
                            u = t[j - 1]
                            edge = tuple(sorted((tuple(u), tuple(v))))
                            if edge not in knots:
                                p = u + (v - u) * (d[j - 1] / (d[j - 1] - d[j]))
                                knots[edge] = np.rint(p * 500) * 0.002
                            inside.append(knots[edge])
                            outside.append(knots[edge])
                        (outside if d[j] > 0 else inside).append(v)
                    for ring in (inside, outside):
                        for j in range(2, len(ring)):
                            parts.append(np.array([ring[0], ring[j - 1], ring[j]]))
                stack = parts
        if len(stack) > 1:
            # The millimetre weld must not invert a thin triangle.
            parts = np.array(stack)
            up = np.cross(parts[:, 1] - parts[:, 0], parts[:, 2] - parts[:, 0])[:, 1]
            ref = np.cross(triangle[1] - triangle[0], triangle[2] - triangle[0])[1]
            if np.any(up * ref < 0):
                raise ValueError("Inverted Qilin cut")
        result.extend(stack)
        parent.extend([k] * len(stack))
    return np.array(result), np.array(parent)


def freeze(surface, owner, points):
    """Protect a shared vertex if any incident face has another author."""
    eligible = sh.distance(sh.points(points[:, ::2]), LINE) <= wall(points[:, 0]) + 0.002
    eligible &= (points[:, 0] >= 465) & (points[:, 0] <= 760.9)
    by_key = {tuple(row): i for i, row in enumerate(np.rint(points * 1000).astype(int)) if eligible[i]}
    for i, (_, x, _, z, step, *_) in enumerate(surface.frames):
        reach = step * 32768
        if x + reach < 464 or x - reach > 762 or z + reach < -255 or z - reach > -180:
            continue
        a, b = surface.chunks.searchsorted([i, i + 1])
        other = np.arange(a, b)
        other = other[~np.isin(other, owner)]
        p = surface.v["p"][other].reshape(-1, 3)
        p = p[(p[:, 0] >= 464) & (p[:, 0] < 762) & (p[:, 2] > -255) & (p[:, 2] < -180)]
        for q in np.rint(p.astype(float) * 1000).astype(int):
            key = by_key.get(tuple(q))
            if key is not None:
                eligible[key] = False
    return eligible


def overlaps(deck, terrain):
    a = sh.polygons(deck[:, :, ::2])
    b = sh.polygons(terrain[:, :, ::2])
    good = np.flatnonzero(sh.area(b) > 1e-9)
    i, j = sh.STRtree(b[good]).query(a, predicate="intersects")
    j = good[j]
    cells = sh.intersection(sh.intersection(a[i], b[j]), ROAD)
    live = sh.area(cells) > 1e-8
    xz, k = sh.get_coordinates(cells[live], return_index=True)
    under, above = j[live][k], i[live][k]
    diff = planes(terrain[under]) - planes(deck[above])
    gap = (np.c_[xz, np.ones(len(xz))] * diff).sum(1)
    return xz, under, gap


def lower(deck, mesh, owner, surface):
    keys, index = np.unique(np.rint(mesh.reshape(-1, 3) * 1000).astype(int), axis=0, return_inverse=True)
    points, ids = keys * 0.001, index.reshape(-1, 3)
    xz, face, gap = overlaps(deck, mesh)
    bad = gap > -CLEAR
    # The gap is affine on each clipped triangle pair. Enforcing its
    # vertices covers the entire intersection, including thin slivers.
    t = mesh[face[bad], :, ::2]
    edge = (t[:, 1:] - t[:, :1]).transpose(0, 2, 1)
    uv = np.linalg.solve(edge, (xz[bad] - t[:, 0])[:, :, None])[:, :, 0]
    weight = np.c_[1 - uv.sum(1), uv].clip(0, 1)
    matrix = csr_matrix(
        (weight.ravel(), (np.arange(len(t)).repeat(3), ids[face[bad]].ravel())),
        shape=(len(t), len(points)),
    )
    allowed = freeze(surface, owner, points)
    area = sh.area(sh.polygons(mesh[:, :, ::2]))
    mass = np.bincount(ids.ravel(), np.repeat(area, 3))
    result = linprog(
        1 + 0.02 * mass,
        A_ub=-matrix,
        b_ub=-(gap[bad] + CLEAR),
        bounds=np.c_[np.zeros(len(points)), 1.8 * allowed],
        method="highs",
    )
    if not result.success:
        raise ValueError("Cannot fit Qilin without moving the wall or protected road")
    delta = np.ceil(result.x * 500) * 0.002
    final = mesh.copy()
    final[:, :, 1] -= delta[ids]
    dirty = np.unique(owner[(delta[ids] > 0).any(1)])
    return final, dirty, int(np.count_nonzero(delta))


def trim_walks(deck, surface, blocks, reserved, claims):
    """Two more cross-paths at x=677 and x=687 lie on top of the asphalt.
    These fragments are bounded by both walls. Keep the path at the open
    junction further east and everything outside the cut.
    """
    groups = {
        (PAGES[-1], 4): range(254, 261),
        ("a218cf2064908541", 12): range(7, 13),
    }
    removed = []
    for i, (page, chunk, *_) in enumerate(blocks):
        ids = groups.get((page, chunk))
        if ids is None:
            continue
        active = {r[0] for r in surface.repairs.get(i, ())}
        if page in reserved or surface.frames[i][6] or active.intersection(ids):
            raise ValueError("Qilin footpath already owned")
        a, b = surface.chunks.searchsorted([i, i + 1])
        removed.extend(np.flatnonzero(np.isin(surface.ordinal[a:b], ids)) + a)
    if len(removed) != 13 or not (surface.v["ink"][removed] == [181, 173, 153, 0]).all():
        raise ValueError("Unexpected Qilin crossing shape or finish")
    tri = np.rint(surface.v["p"][removed].astype(float) * 2000) / 2000
    paving = sh.polygons(tri[:, :, ::2])
    if any(sh.intersects(sh.box(*r["bounds"]), paving).any() for r in claims):
        raise ValueError("Qilin crossing reserved")
    _, faces, gap = overlaps(deck, tri)
    if abs(gap).max() > 0.022 or len(np.unique(faces)) != len(removed):
        raise ValueError("Qilin crossing no longer conflicts with the pavement")
    area = sh.union_all(sh.polygons(deck[:, :, ::2]))
    if np.any(sh.area(sh.difference(paving, area)) > 1e-7):
        raise ValueError("Qilin crossing is not fully covered by the road")
    for k in removed:
        source = surface.local(k, surface.v["p"][k].astype(float))
        surface.repairs[surface.chunks[k]].append([int(surface.ordinal[k]), source.ravel().tolist(), []])
    return {"retired": len(removed), "area": round(float(sh.union_all(paving).area), 4)}


def trim_marking(deck, surface, blocks, reserved, claims):
    """The transverse dash ends were left behind when the lower road was cut.
    Verify both complete strips, the neighbouring ends and the working asphalt.
    """
    page = "a218cf2064908541"
    (ix,) = (i for i, b in enumerate(blocks) if b[:5] == [page, 0, 1, 0, 181])
    if page in reserved or surface.repairs.get(ix) or surface.frames[ix][6]:
        raise ValueError("Qilin marking already owned")
    a, b = surface.chunks.searchsorted([ix, ix + 1])
    ids = np.flatnonzero(surface.ordinal[a:b] >= 173) + a
    if (
        not np.array_equal(surface.ordinal[ids], np.arange(173, 181))
        or not (surface.v["ink"][ids] == [226, 223, 169, 0]).all()
    ):
        raise ValueError("Qilin stripe ends changed")
    tri = surface.v["p"][ids].astype(float)
    # Each orphan has a complete edge on one of the two adjoining approaches.
    ends = [set(map(tuple, q.reshape(-1, 3))) for q in np.split(tri, 4)]
    if len(ends[0] & ends[1]) != 2 or len(ends[2] & ends[3]) != 2:
        raise ValueError("Qilin cross-road connection changed")
    polygons = sh.polygons(tri[:, :, ::2])
    if not np.array_equal(sh.intersects(ROAD, polygons), [False] * 2 + [True] * 4 + [False] * 2):
        raise ValueError("Qilin stripe no longer crosses the trench")
    tips = polygons[2:6]
    if any(sh.intersects(sh.box(*r["bounds"]), tips).any() for r in claims):
        raise ValueError("Qilin stripe reserved")
    if (sh.area(sh.difference(tips, sh.union_all(sh.polygons(deck[:, :, ::2])))) > 1e-7).any():
        raise ValueError("Road no longer continues under Qilin stripe")
    _, faces, gap = overlaps(deck, tri[2:6])
    if len(np.unique(faces)) != 4 or gap.min() < 0.90 or gap.max() > 1.10:
        raise ValueError("Qilin stripe is not suspended over the road")
    for k in ids[2:6]:
        local = surface.local(k, surface.v["p"][k].astype(float))
        surface.repairs[ix].append([int(surface.ordinal[k]), local.ravel().tolist(), []])
    return {"removed": 4, "height": [round(float(gap.min()), 4), round(float(gap.max()), 4)]}


def fit(grade, surface, blocks, flagged, reserved):
    deck, source, owner, old = collect(grade, surface, blocks, reserved)
    mesh, parent = cut(source, owner)
    final, dirty, moved = lower(deck, mesh, parent, surface)
    if set(dirty) & flagged:
        raise ValueError("Qilin overlaps adaptive fans")
    claims = reservations()
    changed = np.isin(owner, dirty)
    for r in claims:
        if sh.intersects(sh.box(*r["bounds"]), sh.polygons(source[changed, :, ::2])).any():
            raise ValueError("Qilin overlaps " + r["owner"])
    _, _, before = overlaps(deck, source)
    keep = np.isin(parent, dirty)
    _, _, after = overlaps(deck, np.concatenate([source[~changed], final[keep]]))
    if after.max() > -CLEAR + 1e-7:
        raise ValueError(f"Incomplete Qilin clearance {after.max():.6f}")
    edits = defaultdict(list)
    for k, t in zip(parent[keep], final[keep]):
        edits[k].append(t)
    for k in dirty:
        ix = surface.chunks[k]
        patch = surface.local(k, np.asarray(edits[k]))
        if len(patch) % 2 != 1 or len(patch) > 127:
            raise ValueError("Invalid Qilin fan capacity")
        data = patch.ravel().tolist()
        if k in old:
            old[k][2] = data
        else:
            expected = surface.local(k, surface.v["p"][k].astype(float))
            surface.repairs[ix].append([int(surface.ordinal[k]), expected.ravel().tolist(), data])
    return {
        "covered": trim_walks(deck, surface, blocks, reserved, claims),
        "stripe": trim_marking(deck, surface, blocks, reserved, claims),
        "parents": len(dirty),
        "added": int(keep.sum() - changed.sum()),
        "corners": moved,
        "before": round(float(before.max()), 6),
        "clearance": round(float(-after.max()), 6),
        "paving": int((surface.v["ink"][dirty, 3] == 0).sum()),
    }
