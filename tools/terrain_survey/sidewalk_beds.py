# SPDX-License-Identifier: GPL-3.0-only
"""Seat measured grass intrusions under the paths and landings they cross.

landscape.py lays narrow paths, 1.65 m building aprons, service roads
and their concrete edges on separate triangles. The Qilin courtyard has
individual tile prisms from settle.py. Coordinates here select measured
intersections at authoring time, never a ground replacement rectangle.
"""
from hashlib import sha256
from pathlib import Path

import numpy as np
import shapely as sh
from review_plantings import planes
from southwest import level, lower
from street_clearance import constraints
from survey import read

SOURCE = "tools/terrain_survey/sidewalk_beds.py#fit"
SITES = read(Path(__file__).with_suffix(".json"))
GRASS = 0x99B76104
PAVING = (0xB5AD9900, 0x797B7705, 0xAA947A00, 0xAEAA9900, 0xAEAA9964)
TILES = (0xA49B8A00, 0x978F8200, 0x9C8E7E00, 0x72675A00)


def parents(site, record):
    """Find the source cells cut by the pavement and their incident ring."""
    hard, soil = [], []
    for page, chunk, lod, fragment, size, bed, ids in record["fragments"]:
        i = site.index[page, chunk]
        _, x, y, z, q, _, masked = site.frames[i]
        if (site.blocks[i][2:5] != [lod, fragment, size] or lod not in (0, 1)
                or masked or q not in (.0005, .001, .002) or (bed and lod)):
            raise ValueError("changed sidewalk frame")
        span = site.rows(i)
        rows = site.faces[span]
        ink = rows["ink"].copy().view(">u4").ravel()
        selected = np.isin(site.ids[span], ids)
        palette = TILES if record["site"] == "rice" else PAVING
        if not np.array_equal(site.ids[span][selected], ids) or not np.isin(ink[selected], palette).all():
            raise ValueError("changed sidewalk surface")
        use = selected | ((ink == GRASS) & bed)
        points = (site.local(i, rows["p"][use]) * q + [x, y, z]).round(4)
        up = np.cross(points[:, 1] - points[:, 0], points[:, 2] - points[:, 0])[:, 1]
        for j, p, dy in zip(np.flatnonzero(use), points, up, strict=True):
            if dy > 1.e-6:
                (hard if selected[j] else soil).append((i, span.start + j, p))
            elif selected[j]:
                raise ValueError("folded sidewalk")
    if not hard or not soil:
        raise ValueError("incomplete sidewalk")
    deck = np.array([t for _, _, t in hard])
    bed = np.array([t for _, _, t in soil])
    xz, delta, j = constraints(deck, bed)
    mask = sh.intersects_xy(sh.box(*record["bounds"]), *xz.T)
    hit = np.unique(j[mask & (delta > -.00400001)])
    if not len(hit):
        raise ValueError("missing sidewalk overlap")
    corners = set(map(tuple, bed[hit, :, ::2].reshape(-1, 2)))
    ring = [r for r in soil if any(tuple(v) in corners for v in r[2][:, ::2])]
    # Bind which parents are in the measured intersection as well as the
    # complete ring. Two different masks can share the same outer ring.
    signature = sha256(np.rint(bed[hit] * 2000).astype("<i4").tobytes())
    for i, k, p in hard + ring:
        signature.update(np.array([site.blocks[i][3], site.ids[k]], dtype="<i4").tobytes())
        signature.update(site.faces[k]["ink"].tobytes())
        signature.update(np.rint(p * 2000).astype("<i4").tobytes())
    if signature.hexdigest() != record["sha256"]:
        raise ValueError("changed sidewalk parents " + record["site"] + " " + signature.hexdigest())
    return deck, bed[hit], ring


def seat(deck, soil, pitch, limit):
    """Use millimetres so the solver preserves half-mm fragment corners.
    A shared corner with two pitches takes the lowest common lattice Y.
    No road, stair, tree well or collision vertex participates as a variable.
    """
    if pitch not in (.5, 1, 2) or not 0 < limit <= 400:
        raise ValueError("invalid sidewalk lattice or depth")
    points = (soil * 1000).reshape(-1, 3).round(2)
    _, ids = np.unique(points[:, ::2], axis=0, return_inverse=True)
    ids = ids.ravel()
    bottom = np.full(ids.max() + 1, np.inf)
    np.minimum.at(bottom, ids, points[:, 1])
    delta = points[:, 1] - bottom[ids]
    if delta.max() > pitch:
        raise ValueError("different sidewalk levels")
    shared = np.unique(ids[delta > 0])
    bottom[shared] = np.floor(bottom[shared] / pitch) * pitch
    points[:, 1] = bottom[ids]
    tops = (deck * 1000).round(2)

    def bounds(v):
        h = level(tops, v)
        paved = np.isfinite(h)
        need = np.maximum(v[:, 1] - h + 5, 0)
        return (np.where(paved, need, 0), np.minimum(limit, need + 40), np.where(paved, 1., 8.))

    return (lower(tops, points.reshape(soil.shape), pitch, limit, 4, bounds) / 1000).round(4)


def split_corner(before, after, ids, split):
    """Preserve the surveyed split of a straight lawn edge under the slab.

    Two native triangles meet along a spoke. Their other two endpoints
    determine the shared midpoint, even after one endpoint has dropped.
    The same signed parent ring contains both faces and their neighbours.
    """
    a, b = (ids.index(face) for face in split)
    p, q = np.rint(before[[a, b]] * 2000).astype("i8")
    if (
        not np.array_equal(p[[1, 2]], q[[0, 2]])
        or not np.array_equal(2 * p[2], p[0] + q[1])
        or np.count_nonzero(np.all(before[:, :, ::2] == before[a, 2, ::2], axis=2)) != 2
        or not np.array_equal(before[[a, b], 2], after[[a, b], 2])
    ):
        raise ValueError("changed sidewalk split")
    after[[a, b], 2, 1] = (after[a, 0, 1] + after[b, 1, 1]) / 2


def course(site, record):
    deck, selected, ring = parents(site, record)
    pitch = max(site.frames[i][4] for i, _, _ in ring) * 1000
    fitted = seat(deck, selected, pitch, record["limitMM"])
    if constraints(deck, fitted)[1].max() > -.003999:
        raise ValueError("exposed sidewalk grass")
    changes = {tuple(p[::2]): q[1] for p, q in zip(
        selected.reshape(-1, 3), fitted.reshape(-1, 3), strict=True) if p[1] != q[1]}
    before = np.array([t for _, _, t in ring])
    after = before.copy()
    for v in after.reshape(-1, 3):
        v[1] = changes.get(tuple(v[::2]), v[1])
    if "split" in record:
        if len({i for i, _, _ in ring}) != 1:
            raise ValueError("ambiguous sidewalk split")
        split_corner(before, after, [int(site.ids[k]) for _, k, _ in ring], record["split"])
    moved = (before != after).any((1, 2))
    if (not moved.any() or np.any(before[:, :, 1] < after[:, :, 1])
            or (before - after).max() * 1000 > record["limitMM"] + 1.e-6
            or np.linalg.norm(planes(after)[:, :2], axis=1).max()
            > np.linalg.norm(planes(before)[:, :2], axis=1).max()):
        raise ValueError("unstable sidewalk bed")
    out = []
    for j in np.flatnonzero(moved):
        i, k, _ = ring[j]
        page, chunk, _, fragment, *_ = site.blocks[i]
        _, x, y, z, q, *_ = site.frames[i]
        old, _ = site.sample(i, k)
        local = site.local(i, after[j])
        if not np.allclose(local * q + [x, y, z], after[j], atol=1.e-7, rtol=0):
            raise ValueError("unrepresentable sidewalk corner")
        out.append([page, chunk, fragment, int(site.ids[k]), old, local.ravel().tolist()])
    return out


def fit(site):
    return [row for record in SITES for row in course(site, record)]
