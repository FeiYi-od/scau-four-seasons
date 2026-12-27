# SPDX-License-Identifier: GPL-3.0-only
"""Walkable courses for both fronts of src/seasons/architecture.py#build_admin.

The south approach is two runs of eight steps. Its visible stone slabs are
32 mm above the slate core and sit on a different level of detail. Read all
256 caps, even the ones split across two fragments. Keep the landing, porch
and the north gallery's glass line at their original elevations and limits.
"""

import numpy as np

from admin_approaches import connect
from entry_planting import hall_palm
from historic_steps import strip

PAGE = "fb7d6d8e144dfdd6"
SLABS = "2f0117155162c7ae"
STONE = (172, 175, 174, 0)
X, Z = -491.270, 194.520


def finish(site, page):
    """Only the surviving, upward stone faces on the requested source page."""
    rows = []
    for i, block in enumerate(site.blocks):
        if block[0] == page:
            span = site.rows(i)
            data = site.faces[span]
            rows.append(data["p"][(site.ids[span] < block[4]) & np.all(data["ink"] == STONE, axis=1)])
    faces = np.concatenate(rows).astype(float) - [X, 0, Z]
    a, b, c = faces.transpose(1, 0, 2)
    return faces[np.cross(b-a, c-a)[:, 1] > .1]


def rectangles(faces, width, depth, us, ds):
    """Check both source triangles and the builder's footprint per rectangle.

    Return the original corners in order, near left, near right, far left,
    far right. Fragments may sort by material and move the diagonal mate.
    """
    plan = faces[:, :, [0, 2]]
    shape = np.array([width, depth])
    selected = faces[np.max(abs(np.ptp(plan, axis=1)-shape), axis=1) < .005]
    if len(selected) != 2*len(us)*len(ds):
        raise ValueError("changed administrative stair face count")
    plan = selected[:, :, [0, 2]]
    centres = (plan.min(axis=1) + plan.max(axis=1))*.5
    result = np.empty((len(ds), len(us), 2, 2, 3))
    for i, d in enumerate(ds):
        for j, u in enumerate(us):
            pair = selected[np.max(abs(centres-[u, d]), axis=1) < .005]
            expected = [[u + sx*width*.5, d + sz*depth*.5] for sz in (-1, 1) for sx in (-1, 1)]
            if len(pair) != 2:
                raise ValueError("missing administrative stair panel")
            # The two long porch triangles round their shared diagonal to
            # adjacent 2 mm lattice points. Require all four source corners
            # and both ends of the diagonal before welding those points.
            points = pair.reshape(-1, 3)
            corners = []
            multiplicity = []
            for point in expected:
                matches = points[np.max(abs(points[:, [0, 2]] - point), axis=1) < .005]
                if len(matches) not in (1, 2) or np.ptp(matches, axis=0).max() > .0021:
                    raise ValueError("changed administrative stair outline")
                multiplicity.append(len(matches))
                corners.append(matches.mean(axis=0))
            corners = np.array(corners)
            if multiplicity not in ([1, 2, 2, 1], [2, 1, 1, 2]) or np.ptp(corners[:, 1]) > .07:
                raise ValueError("changed administrative stair diagonal")
            result[i, j] = corners.reshape(2, 2, 3)
    return result


def row(us, d, elevations):
    return np.column_stack((X+us, elevations, np.full_like(us, Z+d)))


def boundary(us, corners):
    return row(us, corners[:, 2].mean(), np.interp(us, corners[:, 0], corners[:, 1]))


def apron(site, slab, depth, direction, stone):
    """Resolve a 26 cm first rise in two, without moving road or courtyard.

    The mounted north flight leaves daylight below its first stone. Return
    its new nosing and the south nosing into the paving at both ends.
    """
    outer = slab.copy()
    outer[:, 2] += direction*depth*1.5
    f = site.meta["frame"]
    i, j = (outer[:, [0, 2]] - [f["x"], f["z"]]).T / f["cell"]
    k = np.floor(j).astype(int)*f["cols"] + np.floor(i).astype(int)
    a, b = i % 1, j % 1
    g, c = site.grid, f["cols"]
    grade = (g[k] + a*(g[k+1]-g[k]) + b*(g[k+c]-g[k]) +
             np.maximum(a+b-1, 0)*(g[k]-g[k+1]-g[k+c]+g[k+c+1])) * .01
    delta = slab[:, 1]-grade
    if np.any((delta < .22) | (delta > .31)):
        raise ValueError("changed grade at administrative entrance")
    outer[:, 1] = grade + delta*.5
    inner = outer.copy()
    inner[:, 2] -= direction*(depth+.04)
    near, far = (inner, outer) if direction > 0 else (outer, inner)
    strip(stone, near, far, STONE)
    front = outer[::direction]
    strip(stone, front, front - [0, .22, 0], STONE)
    for end in (0, -1):
        side = np.array([near[end], far[end]])
        if end:
            side = side[::-1]
        strip(stone, side, side - [0, .22, 0], STONE)
    foot = outer.copy()
    foot[:, 1] = grade
    middle = outer.copy()
    middle[:, 2] -= direction*depth*.5
    return [foot, middle]


def administration(site):
    """Consume an entrance_bake.Passage. No edits to the campus height grid."""
    primary, fine = finish(site, PAGE), finish(site, SLABS)
    stone, mesh = [], []
    # gallery(): sixteen full-width north treads. End before the mullions.
    us = np.array([-4.638, 4.638])
    ns = -21.371 - np.arange(15, -1, -1)*.377
    north = rectangles(primary, 9.276, .377, [0], ns)[:, 0]
    steps = [pair.mean(axis=0) + [X, 0, Z] for pair in north]
    if np.max(abs(np.diff(np.asarray(steps)[:, :, 1], axis=0)-.15)) > .04:
        raise ValueError("changed north gallery rise")
    rows = [*apron(site, steps[0], .377, -1, stone), *steps, boundary(us, north[-1, 1])]
    for a, b in zip(rows[:-1], rows[1:], strict=True):
        strip(mesh, a, b)

    # portico(): traverse each paved landing at its real crossfall. Keep
    # the support inside the raised side stones at +/- (11.990 - .309/2).
    us = np.array([-11.83, -5.9, 0., 5.9, 11.83])
    centres = (np.arange(16)-7.5)*1.483
    ds = np.array([31-.225-.45*k-(2.3 if k >= 8 else 0)+.017 for k in range(16)])
    panels = rectangles(fine, 1.479, .472, centres, ds)
    heights = panels[:, :, :, :, 1].mean(axis=(2, 3))
    if np.max(abs(np.diff(heights, axis=0)-.15)) > .07:
        raise ValueError("changed south portico rise")
    steps = [row(us, d, np.interp(us, centres, y)) for d, y in zip(ds, heights, strict=True)]
    landing = rectangles(primary, 23.744, 2.305, [0], [26.25])[0, 0]
    porch = rectangles(primary, 24.281, 14.986, [0], [14.018])[0, 0]
    # Recover the whole portico without entering the glazed lobby.
    porch_x = np.array([-12.138, *us, 12.138])
    strip(mesh, boundary(porch_x, porch[0]), boundary(porch_x, porch[1]))
    foot, middle = apron(site, steps[0], .45, 1, stone)
    rows = [foot, middle, *steps[:8], boundary(us, landing[1]), boundary(us, landing[0]),
            *steps[8:], boundary(us, porch[1])]
    for a, b in zip(rows[:-1], rows[1:], strict=True):
        strip(mesh, b, a)
    # portico(): 2396 mm solid slate core, stone finish to 2400 mm
    # above datum. Include the measured fall from datum to the lawn.
    item = dict(host="campus.plot.614119172", key="614119172", fillCM=260,
                source="src/seasons/architecture.py#build_admin",
                anchor=[PAGE, 5, 1649, 445], triangles=mesh, apron=stone, trees=[hall_palm(site)])
    connect(site, item, porch)
    return item
