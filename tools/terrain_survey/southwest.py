# SPDX-License-Identifier: GPL-3.0-only
"""Seat the south-west edge of the NQ-020 forecourt on its own graded bed.

avenue24.apply laid 240 mm granite prisms 138 mm above the natural bed.
underfoot24.foot then cut two wells. Use the surviving stone, its existing
welded contacts and the actual terrain triangulations, not a plaza polygon.
"""
from hashlib import sha256

import numpy as np
import shapely as sh
from scipy.optimize import linprog
from scipy.spatial import cKDTree

from game_relief import field
from review_plantings import planes
from street_clearance import constraints
from survey import read

SOURCE = "src/campus/avenue24.py#apply"
STONE = {"0a59eb1b7d8a6df2": (4, 9, 11, 13, 14), "3f1c618c64bb1482": (0, 3)}
PALETTE = ("aeaba300", "b3b0a800", "a29d9300", "9e9a9200")
EARTH = ("89936f09", "99b76104")
BANKS = (("1b6cd0250ce9248a", 8, 3100), ("fff2b64fe9898f5a", 7, 1340))

SLABS_KEY = "e05bbbf3565c3a8c787818f39f12f0382f05faf60acc3a72e60e8973b86f154c"
DECK_KEY = "a0edbdf596969f2d6ab58819e38cd8e987fefd669d66e3caef6e744a0417df74"
SOIL_KEY = "a435ca24d5b52c9fb0fe81ec1faffb2a73cc25a06a14f0dfcfd694855e658053"
FAN_KEY = "12621bc40058b0844d4de3fec466dfab9960dd0c5d194634db2126c53540947c"
RIM_KEY = "413a821b977fe5f5fea6cb7fcaf2fd153230fa3332fd100764e7952a3a320622"
GRID_KEY = "6a08088cee57fdfaaa1d5066fadd99db4045f5e5ebf5ad8670b145988b858a49"


def signature(p, scale=1000):
    return sha256(np.rint(p * scale).astype("<i4").tobytes()).hexdigest()


def triangles(site, page, chunk, swatches, level):
    i = site.index[page, chunk]
    _, x, y, z, q, _, masked = site.frames[i]
    if site.blocks[i][2] != level or q != (.0005 if level else .001) or masked:
        raise ValueError("changed forecourt source frame")
    span = site.rows(i)
    rows = site.faces[span]
    use = np.any([np.all(rows["ink"] == list(bytes.fromhex(s)), axis=1) for s in swatches], axis=0)
    p = site.local(i, rows["p"][use]) * q + [x, y, z]
    up = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1] > .0001
    return i, span.start + np.flatnonzero(use)[up], p[up]


def paving(site):
    """Check the 711 actual prism tops against their paired, centimetre
    contact triangles. Never infer a support from an absent tree-well slab."""
    slabs = np.concatenate([triangles(site, page, chunk, PALETTE, 1)[2]
                            for page, chunks in STONE.items() for chunk in chunks])
    parts = read(site.capture / "active.json")
    data = np.memmap(site.capture / "active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    end = np.cumsum([row[1] for row in parts])
    floors = [data[at - n:at] for (key, n, kind, support), at in zip(parts, end, strict=True)
              if key.startswith("surface.southwest-slab.") and kind == "southwest-slab" and support]
    if len(slabs) != 1422 or not floors or end[-1] != len(data):
        raise ValueError("incomplete forecourt")
    deck = np.round(np.concatenate(floors).astype(float), 2)
    dist, index = cKDTree(deck.mean(1)[:, ::2]).query(slabs.mean(1)[:, ::2])
    if (len(deck) != len(slabs) or len(np.unique(index)) != len(slabs) or dist.max() > .012
            or abs(deck[index].mean(1)[:, 1] - slabs.mean(1)[:, 1]).max() > .0051
            or signature(slabs, 2000) != SLABS_KEY
            or signature(deck[index], 100) != DECK_KEY):
        raise ValueError("changed south-west paving or contacts")
    wells = np.array([[-697.08, 0., 505.65], [-674.24, 0., 503.53]])
    if np.isfinite(level(slabs, wells)).any() or np.isfinite(level(deck, wells)).any():
        raise ValueError("forecourt planting well is covered")
    return slabs, deck[index]


def bank(site, fans):
    """Face 107 is already split at the adjoining grass T-junctions.
    Three inserted corners also belong to ordinary triangles across
    the adjoining fragments. Keep all child ordinals and winding."""
    page, chunk, fragment = BANKS[1]
    rows = [e for p, c, f, _, _, _, _, seams in fans if (p, c, f) == (page, chunk, fragment)
            for e in seams if e[0] == 107]
    if (len(rows) != 1 or len(rows[0]) != 3 or len(rows[0][2]) != 63
            or signature(np.array(rows[0][2]), 1) != FAN_KEY):
        raise ValueError("changed forecourt seam")
    row = rows[0]
    pieces, references = [], []
    for page, chunk, frag in BANKS:
        i, indices, p = triangles(site, page, chunk, EARTH, 0)
        if site.blocks[i][3] != frag:
            raise ValueError("changed forecourt bank")
        for index, t in zip(indices, p, strict=True):
            if page == BANKS[1][0] and site.ids[index] == row[0]:
                if site.sample(i, index)[0] != row[1]:
                    raise ValueError("changed forecourt parent")
                _, x, y, z, q, *_ = site.frames[i]
                for j, child in enumerate(np.reshape(row[2], (-1, 3, 3)) * q + [x, y, z]):
                    pieces.append(child)
                    references.append((i, index, j))
            else:
                pieces.append(t)
                references.append((i, index, None))
    soil = np.round(np.array(pieces), 3)
    if signature(soil) != SOIL_KEY:
        raise ValueError("changed south-west terrain")
    return soil, references, row


def level(mesh, points):
    """Vertical projection, including holes and triangle edges."""
    tri = sh.polygons(mesh[:, :, ::2])
    i, j = sh.STRtree(tri).query(sh.points(points[:, ::2]), predicate="intersects")
    h = (np.c_[points[i, ::2], np.ones(len(i))] * planes(mesh)[j]).sum(1)
    result = np.full(len(points), -np.inf)
    np.maximum.at(result, i, h)
    return result


def lower(deck, mesh, pitch, depth, clearance, bounds):
    """Minimise the cut beyond the bedding depth at the actual corners
    of every slab/soil intersection. The height difference is affine on
    each convex cell. Rounding the cuts *up* preserves every inequality."""
    v, ids = np.unique(mesh.reshape(-1, 3), axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    lo, hi, cost = bounds(v)
    xz, diff, j = constraints(deck, mesh)
    use = diff > -clearance
    if not np.any(use) or not np.isfinite(diff).all():
        raise ValueError("missing forecourt overlap")
    t = mesh[j[use], :, ::2]
    uv = np.einsum("nk,nkj->nj", xz[use] - t[:, 0], np.linalg.inv(t[:, 1:] - t[:, :1]))
    matrix = np.zeros((len(uv), len(v)))
    matrix[np.arange(len(uv))[:, None], ids[j[use]]] = np.c_[1 - uv.sum(1), uv].clip(0, 1)
    active = hi > 0
    if (not np.any(active) or np.any(lo < 0) or np.any(lo > hi) or np.max(hi) > depth
            or not np.isfinite([lo, hi, cost]).all()):
        raise ValueError("invalid forecourt excavation bounds")
    result = linprog(cost[active], A_ub=-matrix[:, active], b_ub=-diff[use] - clearance,
                     bounds=np.c_[lo[active], hi[active]], method="highs")
    if not result.success or not np.isfinite(result.x).all():
        raise ValueError("forecourt exceeds the original excavation limit")
    v[active, 1] -= np.ceil(result.x / pitch - 1.e-7) * pitch
    fitted = np.round(v[ids], 3)
    if (abs(mesh - fitted).max() > depth + 1.e-6
            or constraints(deck, fitted)[1].max() > -clearance + 1.e-6):
        raise ValueError("unresolved forecourt penetration")
    return fitted


def grade(site, contact, before, after):
    """Use the same two triangles per cell as SurfaceData.height. The
    first exposed rows follow the corrected, rising soil out to its next
    original contour. Retain both well centres and the road as surveyed."""
    f = site.meta["frame"]
    x, z = np.meshgrid(np.arange(-702, -688, 2), np.arange(506, 524, 2))
    if f["cell"] != 2 or f["x"] % 2 or f["z"] % 2:
        raise ValueError("different forecourt grid")
    k = (z - f["z"]) // 2 * f["cols"] + (x - f["x"]) // 2
    if signature(site.grid[k], 1) != GRID_KEY:
        raise ValueError("changed forecourt grade")
    if set(k.ravel()).intersection(row[0] for row in read(site.capture / "road-grade.json")["patches"]):
        raise ValueError("refined road in forecourt")
    p = np.stack([x, site.grid[k] * .01, z], axis=2)
    a, b, c, d = p[:-1, :-1], p[1:, :-1], p[:-1, 1:], p[1:, 1:]
    grid = np.stack([a, b, c, d, c, b], axis=2).reshape(-1, 3, 3)

    def bounds(v):
        x, y, z = v.T
        keep = (x >= -698) & (x <= -692) & (z >= 508) & (z <= 520)
        old, new = level(before, v), level(after, v)
        want = np.where(keep & (new < old - .001), y - new - .005, 0)
        return want.clip(0, .80), keep * .80, np.ones(len(x))

    out = lower(contact, grid, .01, .80, .010, bounds)
    changes = {}
    for x, y, z in out.reshape(-1, 3):
        i = int((z - f["z"]) // 2 * f["cols"] + (x - f["x"]) // 2)
        old, target = int(site.grid[i]), round(float(y) * 100)
        if old != target:
            changes[i] = [i, old, target]
    return sorted(changes.values())


def rim(site, points):
    """Two strips of grass jut out over the natural bank. The outside
    edges of the cut land on old faces 364 and 100. Between them use the
    two surveyed boundary heights at the same Z, including the shared
    vertices of the pre-existing seam. Never project a roof or a pathway."""
    outer = []
    for chunk, fragment, face in [(9, 1534, 364), (7, 1340, 100)]:
        i, index = site.face([BANKS[1][0], chunk, fragment, face])
        _, x, y, z, q, *_ = site.frames[i]
        xyz, ink = site.sample(i, index)
        if bytes(ink).hex() != EARTH[1]:
            raise ValueError("different south-west turf")
        outer.append(np.reshape(xyz, (3, 3)) * q + [x, y, z])
    west, east = np.round(outer, 3)
    if signature(west) != RIM_KEY:
        raise ValueError("changed adjacent grass")
    target = np.zeros(len(points))
    x, y, z = points.T
    # Join from the high side to the measured bed below the outer edge.
    # Bury an exposed lip by 1 cm inside the existing overlapping turf.
    for tri, edges in [(west, [(-695., 511.2), (-693.1, 516.5)]),
                       (east, [(-693.5, 513.6), (-691.7, 517.4)])]:
        sel = np.any([((x == a) & (z == b)) for a, b in edges], axis=0)
        h = level(tri[None], points[sel])
        if not np.isfinite(h).all() or sel.sum() != len(edges):
            raise ValueError("open forecourt grass edge")
        target[sel] = y[sel] - h + .01
    # The two actual abutting source edges bound the intervening trough.
    mid = np.any([((x == a) & (z == b)) for a, b in
                  [(-695.1, 510.5), (-693.3, 515.), (-691.6, 518.1), (-691.4, 519.5)]], axis=0)

    def section(a, b):
        return a + ((z[mid] - a[2]) / (b[2] - a[2]))[:, None] * (b - a)

    left = section(west[2], west[1])
    right = section(east[1], east[2])
    t = (x[mid] - left[:, 0]) / (right[:, 0] - left[:, 0])
    if not np.all((t >= 0) & (t <= 1)):
        raise ValueError("unbound turf interpolation")
    target[mid] = y[mid] - (left[:, 1] + t * (right[:, 1] - left[:, 1]))
    # The last inserted knot of 107 is on a long, very narrow wedge.
    # Keep its grade along the original edge to avoid folding that fan.
    head = (x == -693.3) & (z == 515.)
    knot = (x == -691.4) & (z == 519.5)
    tail = (x == -689.6) & (z == 524.1)
    if not head.sum() == knot.sum() == tail.sum() == 1:
        raise ValueError("changed forecourt split edge")
    t = (z[knot] - z[head]) / (z[tail] - z[head])
    target[knot] = y[knot] - ((1 - t) * (y[head] - target[head]) + t * y[tail])
    return target


def crest(site, mesh, coarse):
    """Finish at the five existing contour nodes above the apron. The
    old isolated peak stands 399 mm above its own contact grid. Sample
    the corrected physical triangles and share each height on both sides."""
    f = site.meta["frame"]
    grid = site.grid.copy()
    for i, _, cm in coarse:
        grid[i] = cm
    grid = grid.reshape(f["rows"], f["cols"])
    x, y, z = mesh.transpose(2, 0, 1)
    for east, south in [(-700.7, 520.2), (-700.1, 520.7), (-698.8, 521.7), (-697., 521.7), (-693.4, 521.7)]:
        take = (x == east) & (z == south)
        height = round(float(field(grid, east, south, f)) * .01 - .005, 3)
        if not np.any(take) or np.max(abs(y[take] - height)) > .50:
            raise ValueError("different forecourt perimeter")
        y[take] = height


def fit(site, fans):
    """Return entry edits and (index, old cm, new cm) grid changes.
    Update only the existing split's shared heights in the supplied plan."""
    slabs, contact = paving(site)
    soil, refs, seam = bank(site, fans)

    def bounds(v):
        x, y, z = v.T
        keep = (x >= -698.2) & (x <= -693.1) & (z >= 509.8) & (z <= 516.5)
        top = level(contact, v)
        under = np.isfinite(top) & (y > top)
        want = np.where(keep & under, y - top + .138, 0)
        # Prefer using the interior of the 24 cm stone over cutting away
        # the outer exposed bank. Nothing below a slab should reach its base.
        limit = np.where(under, y - top + .22, .81)
        lip = rim(site, v)
        return np.maximum(want, lip), (keep | (lip > 0)) * np.minimum(.81, limit), np.where(under, 1., 3.)

    settled = lower(slabs, soil, .001, .81, .014, bounds)
    coarse = grade(site, contact, soil, settled)
    crest(site, settled, coarse)
    # Recheck after the outer contour is seated. Restrict changes to
    # the connected bank and preserve ordinary paving, wells and road.
    changed = np.any(abs(soil - settled) > .0001, axis=(1, 2))
    if (constraints(slabs, settled)[1].max() > -.014 + 1.e-6
            or np.linalg.norm(planes(settled[changed])[:, :2], axis=1).max() > 1.1):
        raise ValueError("irregular forecourt transition")
    children = seam[2].copy()
    edits = []
    for index in np.flatnonzero(changed):
        i, k, child = refs[index]
        new = site.local(i, settled[index]).ravel().tolist()
        if child is not None:
            children[child * 9:child * 9 + 9] = new
        else:
            page, chunk, _, fragment, *_ = site.blocks[i]
            old, _ = site.sample(i, k)
            edits.append([page, chunk, fragment, int(site.ids[k]), old, new])
    seam[2][:] = children
    return edits, coarse
