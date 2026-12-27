# SPDX-License-Identifier: GPL-3.0-only
"""Restore the buried parts of two old concrete strips on Qilin's east rise.

landscape.py excludes way 256585675 from the flat road buffer, then builds
the through deck. The previous end cap and a narrow toe at the north wall
still meet the asphalt surface. R74.3 defines the two course elevations in
roads74.road(). Apply their difference only to corners covered by the deck.
"""

import json
from hashlib import sha256

import numpy as np
import shapely as sh
from review_plantings import planes

SOURCE = "src/campus/terrain743/roads74.py#road"
ROAD = "6a014eaeda065c35"
ASPHALT, CONCRETE = [121, 123, 119, 5], [181, 173, 153, 0]
COURSE = 116 - 67  # mm, the drive and verge grades above their common base
# Original XZ in decimetres. The unmoved corners tie back to the footway
# outside the retaining wall. Face numbers are local to each WSP fragment.
TOE = (
    ((6791, -2515), (6791, -2516), (6826, -2515), (6826, -2517), (6862, -2515), (6862, -2516)),
    ((ROAD, 4, 1231, (270,)), ("a218cf2064908541", 12, 502, (*range(38, 49), 53, 76, 79, 81, 82))),
    (
        345,
        354,
        356,
        363,
        *range(367, 371),
        *range(373, 376),
        *range(437, 441),
        480,
        590,
        592,
        594,
        597,
        599,
        602,
        607,
        617,
        618,
        620,
        623,
        634,
    ),
    "b2620e38560443dbc508759addc84cfc4b760a492b2a3a84079314100a59e0fd",
)
# Only the old round-ended cap is wholly below the ramp in plan. Where
# its last four corners meet a through sidewalk, end the cap beneath the
# asphalt. Keep the adjoining sidewalk's own copies at their original Y.
CAP = (
    (
        (7562, -2465),
        (7566, -2448),
        (7566, -2487),
        (7571, -2467),
        (7574, -2453),
        (7577, -2501),
        (7582, -2493),
        (7588, -2425),
        (7593, -2434),
        (7600, -2511),
        (7608, -2503),
    ),
    ((ROAD, 9, 3175, (469, 470, 471, 472, 473, 475, 476, 477)), ("b9f8f21d89714e2f", 9, 856, (33,))),
    (*range(526, 533), *range(535, 540), 544, 548, 549, *range(664, 670), *range(673, 676), *range(682, 685)),
    "53869136fe53467b5f87b986cc2b74cecf28682f6d231b85b9212803c3ccd443",
)


def course(road, edge, knots):
    """Resolve each shared corner once, using the true upper road envelope."""
    rp = sh.polygons(road[:, :, ::2])
    bank = sh.union_all(sh.polygons(edge[:, :, ::2]))
    if bank.difference(sh.union_all(rp)).area > 1.0e-8:
        raise ValueError("Qilin curb no longer covered by the carriageway")
    xz = np.array(knots, dtype=float) * 0.1
    i, j = sh.STRtree(rp).query(sh.points(xz), predicate="dwithin", distance=1.0e-7)
    top = np.full(len(knots), -np.inf)
    np.maximum.at(top, i, (planes(road)[j] * np.c_[xz[i], np.ones(len(i))]).sum(1))
    if not np.isfinite(top).all():
        raise ValueError("Missing Qilin wearing course")
    target = edge.copy()
    for p, h in zip(xz, top, strict=True):
        sel = (abs(edge[:, :, ::2] - p) < 1.0e-7).all(2)
        if not sel.any() or np.max(abs(edge[:, :, 1][sel] - h)) > 0.007:
            raise ValueError("Qilin curb is no longer a surface conflict")
        target[:, :, 1][sel] = (round(h * 1000) - COURSE) * 0.001
    return target


def collect(site, parts, colour, signed):
    selected = []
    for page, chunk, fragment, faces in parts:
        for face in faces:
            ref = (page, chunk, fragment, face)
            i, k = site.face(ref)
            old, ink = site.sample(i, k)
            if ink != colour:
                raise ValueError("Qilin verge material changed")
            _, x, y, z, step, *_ = site.frames[i]
            selected.append(np.asarray(old).reshape(3, 3) * step + [x, y, z])
            signed.append((*ref, old))
    return np.round(selected, 4)


def fit(site):
    edits = []
    for knots, groups, asphalt, expected in (TOE, CAP):
        signed = []
        edge = collect(site, groups, CONCRETE, signed)
        road = collect(site, [(*groups[0][:3], asphalt)], ASPHALT, signed)
        digest = sha256(json.dumps(signed, separators=(",", ":")).encode()).hexdigest()
        if digest != expected:
            raise ValueError("Stale Qilin curb or deck " + digest)
        for row, vertices in zip(signed[: len(edge)], course(road, edge, knots), strict=True):
            frame = site.index[row[:2]]
            new = site.local(frame, vertices).ravel().tolist()
            edits.append((*row, new))
    return edits
