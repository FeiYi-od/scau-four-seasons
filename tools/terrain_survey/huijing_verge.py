# SPDX-License-Identifier: GPL-3.0-only
"""Recover the grass ribbon on the north side of Huijing west.

The pavement survey lifted the main courses, including their stone edges.
Nine soil corners still follow the hollow. Fan 422 meets a straight chord
where the bordering pavement has four edges, leaving 0.81 m² open to sky.
Keep the original seven corners of that fan, follow the five paving knots
and reuse its parent and material. No new grade, cells, or contact faces.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from entrance_bake import Passage
from game_relief import packed
from grade_surface import Grade
from huijing_kerb import close_kerb
from huijing_west import SOURCE
from lawn_faces import replace_sides

PAGE = "954e7bfadafd651a"
CHUNK, FRAGMENT = 7, 3034
KERB = ("68b8203cbdf21610", 3)
HOST = 422
FACES = (*range(329, 337), *range(410, 413), *range(415, 423), 424, 425)
# Immutable source XZ and prior Y, game millimetres. Include every incident
# face, including the old retriangulation's three intermediate vertices.
LOW = [
    (-238500, 569100, -4776),
    (-235100, 568900, -4852),
    (-231600, 568600, -4821),
    (-228200, 568400, -4729),
    (-224700, 568100, -4746),
    (-223600, 568500, -4860),
    (-219000, 568500, -4922),
    (-228200, 569100, -4770),
    (-228200, 569400, -4777),
]
ORIGIN = np.array([-216000, -7000, 551000])
SIGNATURE = "326b0ab7ee02dfffa820dd8ae0ee5cdf9d8a43c2075dfc1bc79c15045a043897"


def material(site, key, kind):
    i, index = site.face(key)
    old, paint = site.sample(i, index)
    if bytes(paint).hex() != kind or site.frames[i][6]:
        raise ValueError("changed Huijing finish")
    return old


def read_sources(site, fan):
    if fan[:7] != [PAGE, CHUNK, FRAGMENT, 1070, 1080, 4, []] or len(fan[7]) != 1:
        raise ValueError("changed Huijing fan")
    slot = site.index[PAGE, CHUNK]
    if site.frames[slot][1:5] != [-216, -7, 551, 0.001]:
        raise ValueError("changed Huijing frame")
    old = {i: material(site, [PAGE, CHUNK, FRAGMENT, i], "99b76104") for i in FACES}
    parent, before, split = fan[7][0]
    if parent != HOST or old[HOST] != before:
        raise ValueError("changed Huijing parent")
    # The first four stone faces supply the exact western rim A-B-C-D-E.
    # Three half-mm faces across the ribbon meet at a second low corner.
    keys = [
        (PAGE, 1, 30, 119),
        *((PAGE, CHUNK, FRAGMENT, i) for i in (488, 490, 491)),
        *((*KERB, 28, i) for i in (24, 25, 26)),
    ]
    borders = []
    for key in keys:
        q = material(site, key, "b5ad9900")
        _, x, y, z, step, *_ = site.frames[site.index[key[:2]]]
        borders.append([*key, x, y, z, step, q])
    stamp = sha256(packed([old, split, borders])).hexdigest()
    if stamp != SIGNATURE:
        raise ValueError("changed Huijing verge source " + stamp)
    rims = []
    for *_, x, y, z, step, q in borders:
        rims.append(
            np.rint((np.reshape(q, (3, 3)) * step + [x, y, z]) * 2000).astype(int)
        )
    a, b, c, d, e = rims[0][0], rims[0][1], rims[1][0], rims[2][1], rims[3][0]
    pin = rims[4][1]
    if not (
        np.array_equal(rims[1][2], b)
        and np.array_equal(rims[2][0], c)
        and np.array_equal(rims[3][2], d)
        and np.array_equal(rims[5][2], pin)
        and np.array_equal(rims[6][2], pin)
    ):
        raise ValueError("disconnected Huijing paving")
    edge = np.array([a, b, c, d, e, pin])
    if (edge % 2).any():
        raise ValueError("off-grid Huijing curb")
    return old, np.reshape(split, (-1, 3, 3)) + ORIGIN, edge // 2


def grade_targets(grade, pin):
    marks = np.array(LOW)
    p = marks[:, [0, 2, 1]] * 0.001
    top = grade(p)
    result = np.rint(1000 * top - 5).astype(int)
    if not np.array_equal(pin[::2], marks[-1, :2]) or abs(pin[1] - top[-1] * 1000) > 2:
        raise ValueError("unmatched Huijing curb")
    result[-1] = pin[1]
    if not np.all((result > marks[:, 2]) & (result - marks[:, 2] <= 195)):
        raise ValueError("unexpected Huijing grade")
    return {tuple(v): y for v, y in zip(marks[:, [0, 2, 1]], result, strict=True)}


def zipper(fan, border):
    # Split along the short cross-ribbon edges rather than stretching a
    # sliver over the 23 m chord. The two ends have actual 8 and 3 mm
    # returns. Divide the taller end halfway so parents remain pairable.
    f, g, h = fan[0]
    i, j = fan[1, 1:]
    _, right, left = fan[2]
    a, b, c, d, e = border
    if not (
        np.array_equal(a[::2], left[::2])
        and np.array_equal(e[::2], right[::2])
        and a[1] - left[1] == 8
        and e[1] - right[1] == 3
    ):
        raise ValueError("changed Huijing terminal edges")
    mid = (left + a) // 2
    patch = np.array(
        [
            [a, f, b],
            [f, g, b],
            [g, h, b],
            [h, c, b],
            [h, i, c],
            [i, d, c],
            [i, j, d],
            [j, e, d],
            [f, a, mid],
            [f, mid, left],
            [j, right, e],
        ]
    )
    raw = sh.polygons(fan[:, :, ::2])
    gap = sh.Polygon(border[:, ::2])
    top = sh.polygons(patch[:8, :, ::2])
    total = sh.union_all([*raw, gap])
    normals = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0])
    if (
        gap.area != 810000
        or not total.is_valid
        or total.area != sh.area(top).sum()
        or not total.equals(sh.union_all(top))
        or np.any(normals[:8, 1] <= 0)
        or np.any(normals[8:, 1])
        or np.any(~np.any(normals[8:], axis=1))
    ):
        raise ValueError("open, folded or overlapping Huijing verge")
    return patch


def check_opening(site, border):
    # Check all detail levels in the pre-fan export. A replacement at
    # street height, even when owned by a different page, precludes a fill.
    gap = sh.Polygon(2 * border[:5, ::2])
    lo, _, hi, _ = gap.bounds
    for i, (_, x, y, z, step, *_) in enumerate(site.frames):
        w = 32768 * step
        if x + w < lo / 2000 or x - w > hi / 2000 or z + w < 567.3 or z - w > 569.4:
            continue
        raw = site.faces[site.rows(i)]["p"]
        p = np.rint(raw.astype(float) * 2000)
        low, high = p.min(1), p.max(1)
        keep = (
            (low[:, 0] <= hi)
            & (high[:, 0] >= lo)
            & (low[:, 1] < -9000)
            & (high[:, 1] > -9900)
            & (low[:, 2] <= 1138800)
            & (high[:, 2] >= 1134600)
        )
        faces = sh.polygons(p[keep, :, ::2])
        if np.any(sh.area(sh.intersection(faces, gap)) > 0.1):
            raise ValueError("occupied Huijing seam")


def close_sides(site, spec):
    # The original command on 25 dropped 69 mm to the old soil at
    # (-228.2,569.4). The fine stone will meet 24 and 27 exactly.
    # Only the real 2 mm grass drop at the far end of 25 remains.
    (edge,) = [row for row in spec["groundEdges"] if tuple(row[:2]) == KERB]
    changes = {7: {3 * 25 + 2: ((-138, -3), (0, -4)), 3 * 27: ((1, -1), None)}}
    replace_sides(site, site.index[KERB], edge, {}, changes)


def fit(mesh, spec):
    site = Passage(mesh)
    (fan,) = [row for row in spec["fans"] if row[:2] == [PAGE, CHUNK]]
    plans = spec["entries"]
    (block,) = [
        row for row in plans["blocks"] if (row["page"], row["chunk"]) == (PAGE, CHUNK)
    ]
    if (
        SOURCE not in plans["recipes"]
        or block["before"] != 1084
        or any(q[0] in FACES for q in block["edits"])
    ):
        raise ValueError("unbound Huijing verge")
    old, split, border = read_sources(site, fan)
    check_opening(site, border)
    (edge,) = [row for row in spec["groundEdges"] if row[:2] == [PAGE, CHUNK]]
    if edge[2:5] != [FRAGMENT, 1070, 1084] or any(
        corner // 3 in FACES
        for index, step in ((6, 2), (7, 3))
        for corner in np.cumsum(edge[index][::step]) - 1
    ):
        raise ValueError("stale Huijing fan edge")
    f = site.meta["frame"]
    grid = site.grid.copy()
    for k, _, value in plans["coarse"]:
        grid[k] = value
    grade = Grade(mesh, f, grid.reshape(f["rows"], f["cols"]))
    targets = grade_targets(grade, border[-1])
    changed = []
    for face, before in old.items():
        p = split if face == HOST else np.reshape(before, (1, 3, 3)) + ORIGIN
        original = p.copy()
        for v in p.reshape(-1, 3):
            if tuple(v) in targets:
                v[1] = targets[tuple(v)]
        if np.array_equal(original, p):
            raise ValueError("missing Huijing corner")
        if face == HOST:
            p = zipper(p, border[:5])
        if abs(p[:, :, 1] - 1000 * grade(p * 0.001)).max() > 18:
            raise ValueError("Huijing turf detached from grade")
        changed.append([face, before, (p - ORIGIN).ravel().tolist()])
    close_sides(site, spec)
    edge[4] += 6
    fan[7] = changed
    fan[5] += 6
    block["before"] += 6
    welded = close_kerb(site, spec)
    return {
        "page": PAGE,
        "chunk": CHUNK,
        "parents": len(changed),
        "corners": len(targets),
        "sealedM2": 0.81,
        "fanExtra": 6,
        "sideExtra": 4,  # three asphalt returns, one retired stone return
        "weldedKnots": welded,
    }
