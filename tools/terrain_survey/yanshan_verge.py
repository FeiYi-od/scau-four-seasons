# SPDX-License-Identifier: GPL-3.0-only
"""Cut the three buried beds at the back of the Yanshan Road pavement.

The same six-metre lawn remesh pokes up through both the carriageway
and the narrow interleaved sidewalk strips outside graduate halls 4–6.
Keep the soil underneath, including while fine-band tiles are streaming.
Only the turf in the actual paved footprint can be lowered.
"""

from collections import defaultdict
from hashlib import sha256

import numpy as np
import shapely as sh

from claims import reservations
from game_relief import FACES
from review_plantings import planes
from street_clearance import constraints
from survey import read
from yanshan_bank import BANK, close_bank
from yanshan_corners import CORNERS, close_corners

# Way 188244789.0. Keys = (WSP page, chunk, fragment), values = original
# paving ordinals. Each digest covers those surfaces and all turf parents
# intersecting them, with ordinal, half-millimetre XYZ and source colour.
BEDS = {
    "969710167": (
        {
            ("cf5a2af8654481d1", 10, 8254): [163, 166, 168, 169, 170, 173, 225, 227, 228, 230, 232, 238, 240,
                                           1276, 1277, 1278, 1279],
            ("3e6549362686ab13", 52, 3073): [0, 3, 4, 5, 6, 7, 8, 10],
        },
        "f034deb7c682780580fa60c7d3ffadb160c33def7804b8882714a38de1cf7c3b",
    ),
    "969710168": (
        {
            ("cf5a2af8654481d1", 18, 13834): [104],
            ("db327f2c07a2981a", 3, 306): [41, 43, 46, 47, 59, 60, 61],
            ("e05d06181054e78f", 13, 168): [1, 2, 4, 5, 8, 9, 10],
        },
        "9a70b5a595b9b3f69a6e313fc59ef3284c567b42ab3af008465f03ccde545381",
    ),
    "969710169": (
        {
            ("db327f2c07a2981a", 10, 3273): [338, 403, 408],
            ("db327f2c07a2981a", 18, 7564): [240, 243, 244, 245, 248, 311, 312, 313, 315, 321, 323, 324],
            ("e05d06181054e78f", 34, 1441): [3, 7, 10, 14],
            ("46c160e2587910cd", 4, 127): [2, 5, 7, 9],
        },
        "bbfc039db0f75e7c1cd01a9e794c973be9aadbe8c042c678931a70d2f9d38340",
    ),
}


def split(turf, edge, step):
    """Make one or three triangles per parent. Traverse a shared edge in
    the same direction on both faces to snap exactly once, even across
    chunks with different origins. Retain the original winding.
    """
    faces, parents = [], []
    for i, tri in enumerate(turf):
        outside = tri[:, 2] > edge
        if not outside.any():
            faces.append(tri)
            parents.append(i)
            continue
        k = np.flatnonzero(outside if outside.sum() == 1 else ~outside).item()
        a, b, c = tri[np.arange(k, k + 3) % 3]

        def cut(other):
            p, q = sorted((a, other), key=lambda pt: pt[2])
            x = p[0] + (q[0] - p[0]) * ((edge - p[2]) / (q[2] - p[2]))
            return [round(x / step) * step, 0, edge]

        u, v = cut(b), cut(c)
        faces.extend(([a, u, v], [u, b, c], [u, c, v]))
        parents.extend([i] * 3)
    return np.asarray(faces), np.asarray(parents)


def fit_bed(deck, turf, step):
    # The outer edge of these sidewalk strips is straight. Intersect
    # actual triangles first, never extrapolate through an unpaved gap.
    edge = deck[:, :, 2].max()
    result, parents = split(turf, edge, step)
    vertices = result.reshape(-1, 3)
    inside = vertices[:, 2] <= edge
    pts = vertices[inside]
    tiles = sh.polygons(deck[:, :, ::2])
    i, j = sh.STRtree(tiles).query(sh.points(pts[:, ::2]), predicate="intersects")
    limit = np.full(len(pts), np.inf)
    np.minimum.at(limit, i, (planes(deck)[j] * np.c_[pts[i, ::2], np.ones(len(i))]).sum(1))
    if not np.isfinite(limit).all():
        raise ValueError("uncovered Yanshan turf vertex")
    # Keep a small reveal beneath the walking surface, tapering to eight
    # millimetres at its edge. Never raise a buried original vertex.
    y = np.where(pts[:, 2] == edge, limit - .008, np.minimum(pts[:, 1], limit - .016))
    vertices[inside, 1] = np.floor(y / step + 1e-8) * step
    cross = np.cross(result[:, 1] - result[:, 0], result[:, 2] - result[:, 0])
    if np.any(cross[:, 1] <= 0):
        raise ValueError("collapsed Yanshan cut")
    # Verify projected coverage and every crossing of the two meshes.
    # Independent checks catch both a hole and a duplicated footprint.
    before = sh.union_all(sh.polygons(turf[:, :, ::2]))
    panels = sh.polygons(result[:, :, ::2])
    after = sh.union_all(panels)
    x0, z0, x1, _ = after.bounds
    apron = after & sh.box(x0, z0, x1, edge)
    if (
        sh.area(before ^ after) > 1e-8
        or sh.area(panels).sum() - after.area > 1e-8
        or sh.area(apron - sh.union_all(tiles)) > 1e-8
    ):
        raise ValueError("broken Yanshan footprint")
    _, gap, _ = constraints(deck, result)
    if gap.max() > -.007:
        raise ValueError("insufficient Yanshan clearance")
    return result, parents


def fit_yanshan(mesh, spec):
    blocks = read(mesh / "visible.json")
    frames = read(mesh / "fragment-frames.json")["frames"]
    slots = {(r[0], r[1], r[3]): i for i, r in enumerate(blocks)}
    ends = np.cumsum([r[-1] for r in blocks])
    raw = np.memmap(mesh / "visible.bin", dtype=FACES, mode="r")
    ordinal = np.memmap(mesh / "ordinals.u32", dtype="<u4", mode="r")
    fans = {tuple(row[:3]): row for row in spec["fans"]}
    entries = {(r["page"], r["chunk"], r["fragment"]) for r in spec["entries"]["blocks"]}
    claims = reservations()
    pending, report = defaultdict(list), {}
    for plot, (tiles, stamp) in BEDS.items():
        hard, soil = [], []
        digest = sha256()
        for key, faces in tiles.items():
            k = slots[key]
            if frames[k][6] or key in entries or any(key[0] in c["pages"] for c in claims):
                raise ValueError("protected Yanshan source")
            ids = np.arange(ends[k] - blocks[k][-1], ends[k])
            hard.extend(ids[np.isin(ordinal[ids], faces)])
            if blocks[k][2] == 0:
                soil.extend(ids[(raw["ink"][ids] == [153, 183, 97, 4]).all(1)])

        def signed(indices):
            ticks = np.rint(raw["p"][indices].astype(float) * 2000).astype("<i4")
            digest.update(ordinal[indices].tobytes())
            digest.update(ticks.tobytes())
            digest.update(raw["ink"][indices].tobytes())
            return ticks.astype(float) / 2000

        deck = signed(hard)
        outline = sh.union_all(sh.polygons(deck[:, :, ::2]))
        grass = sh.polygons(np.rint(raw["p"][soil][:, :, ::2].astype(float) * 1000) / 1000)
        covers = sh.area(sh.intersection(grass, outline))
        keys = np.asarray(soil)[covers > 1e-9]
        turf = signed(keys)
        if digest.hexdigest() != stamp:
            raise ValueError(f"changed Yanshan sources for {plot}")
        if any(sh.intersects(sh.box(*c["bounds"]), outline) for c in claims):
            raise ValueError("reserved Yanshan pavement")
        affected = np.r_[hard, keys]
        owners = ends.searchsorted(affected, "right")
        for key in tiles:
            k = slots[key]
            local = ordinal[affected[owners == k]]
            if key in fans:
                row = fans[key]
                taken = {a[0] for a in row[7]} | {n // 8 for n in row[6]}
                if taken.intersection(local) or row[3:5] != [frames[k][0], frames[k][5]]:
                    raise ValueError("occupied Yanshan face")

        owners = owners[len(hard):]
        (step,) = {frames[i][4] for i in owners}
        result, parents = fit_bed(deck, turf, step)
        offsets = np.cumsum(np.r_[0, np.bincount(parents)])
        for n, (idx, k) in enumerate(zip(keys, owners, strict=True)):
            block = blocks[k]
            key = (block[0], block[1], block[3])
            face = int(ordinal[idx])
            if key not in fans or face >= block[4] or face != raw["face"][idx] or step not in (.001, .002):
                raise ValueError("unbound Yanshan fan")
            origin = frames[k][1:4]
            patch = result[offsets[n]:offsets[n + 1]]
            old = np.rint((turf[n] - origin) / step).astype(int).ravel().tolist()
            new = np.rint((patch - origin) / step).astype(int).ravel().tolist()
            if old != new:
                pending[key].append([face, old, new])
        if BANK in tiles:
            close_bank(raw, frames, ends, ordinal, slots[BANK], fans[BANK], pending[BANK], claims)
        for key in tiles:
            if key in CORNERS:
                k = slots[key]
                ids = np.arange(ends[k] - blocks[k][-1], ends[k])
                close_corners(key, raw, ordinal, ids, frames[k], deck, fans[key], pending[key])
        report[plot] = dict(
            paving=len(deck), turf=len(keys), overlapM2=round(float(covers.sum()), 5),
            extra=sum(len(row[2]) // 9 - 1 for key in tiles for row in pending.get(key, [])),
        )
    for key, edits in pending.items():
        fans[key][5] += sum(len(row[2]) // 9 - 1 for row in edits)
        fans[key][7].extend(edits)
        fans[key][7].sort()
    return report
