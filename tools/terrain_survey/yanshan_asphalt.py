# SPDX-License-Identifier: GPL-3.0-only
"""Close surveyed gaps between two overlapping road meshes on Yanshan Road.

The opposing edges have the same endpoints. One midpoint was rounded to
a decimetre and its counterpart to a centimetre. WSP quantisation accounts
for a separate one-millimetre opening at the join of the two chunks.
"""
from hashlib import sha256

import numpy as np
import shapely as sh

from claims import reservations
from game_relief import ENGINE, FACES
from stair_paving import ASPHALT
from survey import read

PAGE = "cf5a2af8654481d1"
SIGNS = ENGINE / "src/content/yanshanRoad.json"
SOURCES = {
    10: (8254, [242, 243, 245, 1284, 1285, 1286, 1290, 1300],
         "216e10fb8331f37e22ede784c5e4cbfe7235515acc94cc4a01869c26ee39223e"),
    18: (13834, [122, 123, 124, 126, 127, 253, 254, 255, 256, 259, 285, 286],
         "bd6d5d8f0e19a0b2d9861ae015344bf2cae595931613c6301c7a57509c7cfdd1"),
}


def close_lane(before, patches, originals):
    """Check the open interior, not just the four corners. Do not cover an
    existing triangle or change a lane edge. All inputs are integer mm.
    """
    a, b, c, d = before
    faces = np.array([[a, d, b], [b, d, c]])
    normal = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
    if np.any(normal[:, 1] <= 0) or np.any(np.hypot(normal[:, 0], normal[:, 2]) > .1 * normal[:, 1]):
        raise ValueError("invalid Yanshan lane contour")
    tiles = sh.polygons(faces[:, :, ::2])
    if sh.area(tiles[0] & tiles[1]) or sh.area(sh.intersection(tiles, originals)).max() > 1e-6:
        raise ValueError("occupied Yanshan opening")
    if (tiles[0] | tiles[1]).boundary.difference(originals.boundary).length > 1e-6:
        raise ValueError("unbounded Yanshan lane")
    patches.extend(faces)


def align_joint(fine, coarse):
    """Match the coarse copy. Only the 1 mm page can encode both endpoints."""
    if not np.array_equal(fine[:, 0], coarse[:, 0]) or np.max(np.abs(fine - coarse)) > 1:
        raise ValueError("changed Yanshan road joint")
    return coarse


def tessellate(source, asphalt):
    left, right = source[10], source[18]
    extra = {10: {}, 18: {}}
    # Keep 258/259 available to the automatic weld pass. 123 shares
    # the common endpoint of the middle two openings on the 1 mm page.
    for face in (285, 286):
        extra[18][face] = [right[face].copy()]
    extra[18][285][0][[0, 2]] = align_joint(right[285][[0, 2]], left[1290][[1, 2]])
    extra[18][286][0][0:1] = align_joint(right[286][0:1], left[1300][1:2])
    # Each pocket links two copies of a midpoint, never a long diagonal.
    for host, face, vertices in (
        (10, 242, [left[242][1], left[242][2], left[243][1], left[1286][2]]),
        (18, 123, [left[245][0], left[245][1], right[122][1], left[1284][0]]),
        (18, 123, [right[123][0], right[123][1], right[124][0], right[256][2]]),
        (18, 126, [right[126][0], right[126][1], right[127][0], right[254][0]]),
    ):
        close_lane(vertices, extra[host].setdefault(face, [source[host][face]]), asphalt)
    return extra


def bake(mesh, spec):
    blocks = read(mesh / "visible.json")
    frames = read(mesh / "fragment-frames.json")["frames"]
    ends = np.cumsum([b[-1] for b in blocks])
    raw = np.memmap(mesh / "visible.bin", dtype=FACES, mode="r")
    ordinals = np.memmap(mesh / "ordinals.u32", dtype="<u4", mode="r")
    used = {(b["page"], b["chunk"]) for b in spec["entries"]["blocks"]}
    fans = {tuple(r[:2]): r for r in spec["fans"]}
    road, source, slots = [], {}, {}
    for chunk, (fragment, ids, stamp) in SOURCES.items():
        key = PAGE, chunk
        k, = [i for i, b in enumerate(blocks) if b[:4] == [PAGE, chunk, 0, fragment]]
        fan, frame = fans[key], frames[k]
        if frame[6] or frame[4] not in (.001, .002) or key in used or fan[2:5] != [fragment, frame[0], frame[5]]:
            raise ValueError("protected Yanshan road")
        if set(ids).intersection([v // 8 for v in fan[6]] + [v[0] for v in fan[7]]):
            raise ValueError("occupied Yanshan road parent")
        selection = np.arange(ends[k] - blocks[k][-1], ends[k])
        selection = selection[(raw["ink"][selection] == ASPHALT).all(1)]
        active = selection[np.isin(ordinals[selection], ids)]
        mm = np.rint(raw["p"][active].astype(float) * 1000).astype("<i4")
        if (not np.array_equal(ordinals[active], ids) or not np.array_equal(raw["face"][active], ids)
                or sha256(mm.tobytes()).hexdigest() != stamp):
            raise ValueError("changed Yanshan road source")
        source[chunk] = dict(zip(ids, mm.astype("i8"), strict=True))
        slots[chunk] = (fan, frame)
        road.append(np.rint(raw["p"][selection][:, :, ::2].astype(float) * 1000))

    bounds = np.vstack([p for group in source.values() for p in group.values()])[:, ::2] / 1000
    extent = sh.box(*bounds.min(0), *bounds.max(0))
    if any(PAGE in r["pages"] or sh.intersects(extent, sh.box(*r["bounds"])) for r in reservations()):
        raise ValueError("reserved Yanshan road")
    asphalt = sh.union_all(sh.polygons(np.vstack(road)))
    repairs = tessellate(source, asphalt)
    pending, seals = [], []
    for chunk, faces in repairs.items():
        fan, frame = slots[chunk]
        origin, step = np.asarray(frame[1:4]) * 1000, round(frame[4] * 1000)

        def local(points):
            ticks = np.asarray(points) - origin
            if np.any(ticks % step) or np.max(np.abs(ticks)) > 32767 * step:
                raise ValueError("unrepresentable Yanshan seam")
            return (ticks / step).astype(int).ravel().tolist()

        rows, signs = [], []
        for face, panels in sorted(faces.items()):
            old, patch = local(source[chunk][face]), local(panels)
            stamp = 2166136261
            for value in [*ASPHALT, *old, *patch]:
                stamp = ((stamp ^ value) * 16777619) & 0xffffffff
            rows.append([face, old, patch])
            signs.append([face, ASPHALT[3], stamp])
        pending.append((fan, rows))
        seals.append([*fan[:4], signs])
    return pending, seals


def fit_asphalt(mesh, spec):
    pending, seals = bake(mesh, spec)
    if seals != read(SIGNS):
        raise ValueError("unverified Yanshan asphalt")
    for fan, rows in pending:
        fan[5] += sum(len(patch) // 9 - 1 for _, _, patch in rows)
        fan[7].extend(rows)
        fan[7].sort()
    return dict(way="188244789.0", parents=sum(len(rows) for _, rows in pending), added=8)
