# SPDX-License-Identifier: GPL-3.0-only
"""Continue Qilin's old buried verge past the south parapet of Runhua.

The R74.3 deck on way 256585675 covers the original concrete beside the
carriageway. The second course behind the rail is also the top of a tall
retaining wall. Never sink that course or the grass on the building side.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from claims import reservations
from game_relief import packed
from qilin_verge import ASPHALT, CONCRETE, ROAD, collect, course
from review_plantings import planes

WEST, EAST = "a218cf2064908541", "b9f8f21d89714e2f"
STRIP = (
    (ROAD, 4, 1231, (270, 272, 273, 274, 275, 276)),
    (WEST, 12, 502, (44,)),
    (WEST, 19, 815, (*range(24, 34), 60, 61)),
    (EAST, 0, 0, (*range(21, 32), 36, 53, 56, 58, 59)),
    (EAST, 3, 160, (7, 8, 9, 10)),
    (EAST, 4, 182, (27,)),
)
# Entry rows retire the automatic half-mm side returns. Retain both ends of
# every such seam by welding these fine neighbours to the coarse original.
RIM = (
    (WEST, 12, 502, (38, 49)),
    (WEST, 19, 815, (37, 38, 39)),
    (EAST, 0, 0, (32,)),
    (EAST, 3, 160, (11,)),
    (EAST, 4, 182, (34, 35)),
)
JOINTS = ((6897, -2519), (6933, -2518), (7182, -2516), (7218, -2515))
DECK = (
    (ROAD, 4, 1231, (437, *range(477, 481), *range(517, 521), 597, 599, 617,
                     633, 634, 636, 639, 649, 650, 652, 655, 658)),
    (ROAD, 9, 3175, (590, 591, 849)),
)
# Read the two vertical walls, not the quantised, stepped cap between them.
RAIL = (
    (ROAD, 4, 1231, (544, 550, 556)),
    (ROAD, 9, 3175, (705,)),
    (ROAD, 4, 1231, (548, 554, 560)),
    (ROAD, 9, 3175, (708,)),
)
SIGNED = "fab57bcf0f260e74458ccde5673a969bce506006fd99b922d696410fe7ff94c1"
# Source XZ in decimetres. At 693.3 and 711.1 the cap touches the inner
# knot as well as the outer strip. These two joints show at low eye level.
KNOTS = (
    (6897, -2514), (6933, -2516), (6933, -2515), (6933, -2514), (6969, -2513),
    (7005, -2514), (7005, -2513), (7040, -2512), (7076, -2513),
    (7076, -2512), (7111, -2514), (7111, -2512), (7147, -2513),
    (7147, -2512), (7182, -2511), (7218, -2512), (7218, -2511),
)


def bed(road, strip, rail, knots):
    """Solve only inside the deck and carry matching corners to both LODs.

    Eight triangles have an unmoved back edge just inside the parapet.
    Every *moved* corner also belongs to a wholly covered paving triangle.
    Use only those complete triangles to derive its common millimetre Y.
    """
    asphalt = sh.polygons(road[:, :, ::2])
    concrete = sh.polygons(strip[:, :, ::2])
    top = sh.union_all(asphalt)
    if sh.union_all(concrete).difference(rail).difference(top).area > 1e-8:
        raise ValueError("Runhua concrete extends beyond the deck and railing")
    inside = sh.area(sh.difference(concrete, top)) < 1e-8
    level = course(road, strip[inside], knots)
    result = strip.copy()
    for point in np.array(knots) / 10:
        touched = (strip[:, :, ::2] == point).all(2)
        heights = level[:, :, 1][touched[inside]]
        if not len(heights) or np.ptp(heights) or np.max(abs(strip[:, :, 1][touched] - heights[0])) > 0.056:
            raise ValueError("Runhua verge copies belong to different levels")
        result[:, :, 1][touched] = heights[0]
    return result


def weld(faces, rail, joints):
    """Reuse the existing, exactly representable height inside the wall."""
    for point in np.array(joints) / 10:
        take = (faces[:, :, ::2] == point).all(2)
        levels = np.unique(np.rint(faces[:, :, 1][take] * 2000).astype(int))
        if len(levels) != 2 or np.ptp(levels) != 1 or not rail.contains(sh.Point(point)):
            raise ValueError("unpaired Runhua half-millimetre corner")
        faces[:, :, 1][take] = levels[levels % 2 == 0][0] / 2000


def clearance(road, strip, rail, end):
    """Largest protrusion at every clipped asphalt/concrete intersection.

    The height difference is affine over each polygon. Include all corners
    of the cuts, especially the long diagonal near the joint at X=689.7.
    """
    a = sh.polygons(road[:, :, ::2])
    b = sh.difference(sh.polygons(strip[:, :, ::2]), rail)
    cut = sh.box(strip[:, :, 0].min(), strip[:, :, 2].min(), end, strip[:, :, 2].max())
    b = sh.intersection(b, cut)
    i, j = sh.STRtree(a).query(b, predicate="intersects")
    cells = sh.intersection(b[i], a[j])
    ok = sh.area(cells) > 1e-10
    xz, k = sh.get_coordinates(cells[ok], return_index=True)
    diff = planes(strip)[i[ok][k]] - planes(road)[j[ok][k]]
    return (np.c_[xz, np.ones(len(xz))] * diff).sum(1).max()


def extend(site, prior):
    signed = []
    faces = collect(site, STRIP + RIM, CONCRETE, signed)
    count = sum(len(r[3]) for r in STRIP)
    road = collect(site, DECK, ASPHALT, signed)
    sides = collect(site, RAIL, [119, 124, 124, 0], signed)
    frames = sorted({
        (p, c, site.blocks[i][2], *site.frames[i])
        for p, c, *_ in signed
        for i in (site.index[p, c],)
    })
    rows = signed[:len(faces)]
    previous = {tuple(row[:4]): row for row in prior}
    owners = [previous[r[:4]] for r in rows if r[:4] in previous]
    if len(previous) != len(prior) or sha256(packed([signed, frames, owners])).hexdigest() != SIGNED:
        raise ValueError("changed Runhua paving, deck, parapet or previous Qilin toe")
    colours = np.memmap(site.capture / "corners.bin", "u1", "r", shape=(len(site.faces), 3, 4))
    for row in signed:
        _, idx = site.face(row[:4])
        if not np.all(colours[idx] == site.faces[idx]["ink"]):
            raise ValueError("mixed Runhua paving finish")

    def chain(side):
        return np.r_[side[:, 0, ::2], side[-1:, 1, ::2]]

    rail = sh.Polygon(np.r_[chain(sides[:4]), chain(sides[4:])[::-1]])
    bounds = sh.union_all(sh.polygons(faces[:, :, ::2]))
    pages = {r[0] for r in rows}
    if any(pages.intersection(r["pages"]) or bounds.intersects(sh.box(*r["bounds"])) for r in reservations()):
        raise ValueError("reserved Runhua verge")

    # Three shared parents already carry signed west corners from
    # qilin_verge.fit. Continue east from those levels, keep one edit per face.
    for j, row in enumerate(rows):
        if row[:4] in previous:
            _, x, y, z, step, *_ = site.frames[site.index[row[:2]]]
            old = np.asarray(previous[row[:4]][5]).reshape(3, 3)
            faces[j] = np.round(old * step + [x, y, z], 4)
    strip = faces[:count]
    revised = faces.copy()
    revised[:count] = bed(road, strip, rail, KNOTS)
    weld(revised, rail, JOINTS)
    # Keep the fixed 725.3 m station, including its original 2 mm reveal.
    if (
        clearance(road, strip, rail, 721.8) < 0.001
        or clearance(road, revised[:count], rail, 721.8) > -0.018
        or clearance(road, revised[:count], rail, 725.3) > -0.002
    ):
        raise ValueError("changed clearance along the Runhua parapet")
    for row, face in zip(rows, revised, strict=True):
        new = site.local(site.index[row[:2]], face).ravel().tolist()
        previous[row[:4]] = (*row, new)
    return list(previous.values())
