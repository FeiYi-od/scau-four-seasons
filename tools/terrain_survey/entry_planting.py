# SPDX-License-Identifier: GPL-3.0-only
"""Root a retained instance on its own authored pavement or planter.

Tree keys are forest rows on the pre-entry tape. The small WSP addresses
below are local to the source chunks, not global face IDs or nearest hits.
XZ in the instance table uses centimetres; the signed seat uses millimetres.
"""

import numpy as np
import shapely as sh


def panel(site, address, ink):
    _, at = site.face(address)
    face = site.faces[at]
    p = np.rint(face["p"].astype(float) * 1000).astype("i8")
    if bytes(face["ink"]).hex() != ink or np.cross(p[1] - p[0], p[2] - p[0])[1] <= 0:
        raise ValueError("changed planting surface")
    return p


def seat(soil, target, radius_mm):
    """Validate the whole trunk at the actual soil level, not the paving below."""
    if not np.all(soil[:, 1] == soil[0, 1]):
        raise ValueError("sloping planter")
    footprint = sh.Polygon(soil[:, ::2])
    centre = sh.Point(np.array(target) * 10)
    if not footprint.contains(centre) or centre.distance(footprint.boundary) < radius_mm:
        raise ValueError("tree over planter edge")
    return int(soil[0, 1])


def hall_palm(site):
    # South of the red wing the head of the row fell inside the east
    # asphalt arc. Retain X and line up with the very next palm in Z.
    tree = 16060
    before = [-46720, -142, 21040]
    source = ["fb7d6d8e144dfdd6", 16, 11299]
    a, b = (panel(site, [*source, i], "aeaa9900") for i in (213, 194))
    other = site.forest[tree + 1]
    if tuple(np.rint(other[[0, 2]] * 100)) != (-46450, 20910) or other[5] != 5 or site.forest[tree, 5] != 5:
        raise ValueError("changed east palm row")
    target = [before[0], round(float(other[2]) * 100)]
    area = sh.union_all([sh.Polygon(p[:, ::2]) for p in (a, b)])
    if not area.contains(sh.Point(np.array(target) * 10).buffer(275)):
        raise ValueError("palm outside footway")
    return tree, before, target


def west_planter(site):
    # TS-007 palm_box(...,-8.354,...), first of the two white planters.
    # Move off the ceramic corner, staying south of the last nursery palm.
    source = ["928831d579b90848", 15, 14163, 2105]
    soil = panel(site, source, "56423200")
    low, high = soil.min(0), soil.max(0)
    if tuple(high - low) != (1362, 0, 4044):
        raise ValueError("changed west planter")
    target = [round((high[0] + low[0]) / 20), round((high[2] - 550) / 10)]
    y = seat(soil, target, 275)
    return (10675, [74590, -250, 44050], target), {"address": source, "mm": soil.ravel().tolist(), "y": y}
