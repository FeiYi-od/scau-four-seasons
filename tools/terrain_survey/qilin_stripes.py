# SPDX-License-Identifier: GPL-3.0-only
"""Seat the original unbroken Qilin trench stripe on its own carriageway.

The deck strand and centre paint were draped separately. Their crossfall
and, on the east incline, their reference heights are different. Preserve
the old XZ, the paint's two cut ends and all road and collision surfaces.
"""

import json
from hashlib import sha256

import numpy as np
import qilin_portal
import shapely as sh
from grade_surface import Grade
from qilin_road import CHUNKS, LINE, PAGES
from review_plantings import planes
from scipy.optimize import linprog
from scipy.sparse import csr_matrix, hstack, vstack
from street_clearance import constraints

SOURCE = "src/campus/landscape.py#strand"
RAW = "cbdd5728a41f0fd45da139e4ce8ab1d2d2438c8f68c47c5d6328237f08d9a649"
STRAND = {
    "66835c9e895ccf22",
    "a2c88298209db128",
    "a53d40eb878be310",
    "976262985509a4d9",
    "17d87272d8b1c901",
    "a218cf2064908541",
    "b9f8f21d89714e2f",
}
CAPS = {"81ff5783968f4060", "c1d9f44d1be697b7"}
ASPHALT = {**CHUNKS, PAGES[0]: (*CHUNKS[PAGES[0]], 6)}
PAINT = [226, 223, 169, 0]
STEP = 0.0005


def source(site):
    frame = site.meta["frame"]
    grade = Grade(site.capture, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    road, track, ends = [], [], []
    for i, (page, chunk, band, fragment, size, _) in enumerate(site.blocks):
        lane = chunk in ASPHALT.get(page, ()) and band == 0
        if not lane and not (page in STRAND and band == 1 or page in CAPS and band == 2):
            continue
        span = site.rows(i)
        rows = site.faces[span]
        p = rows["p"].astype(float)
        c = p.mean(1)
        path = sh.points(c[:, ::2])
        dist = sh.distance(path, LINE)
        if lane:
            # Same grade test as the adjoining trench. Reject the flyover,
            # its underside and the old earthwork beneath the bend.
            station = sh.line_locate_point(LINE, path)
            sample = c.copy()
            sample[:, ::2] = sh.get_coordinates(sh.line_interpolate_point(LINE, station))
            up = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1]
            use = (rows["ink"] == [121, 123, 119, 5]).all(1) & (up > 0.001)
            qilin_portal.carry(site, i, p)
            road.extend(p[use & (dist < 4.1) & (abs(c[:, 1] - grade(sample)) < 0.133)])
            continue
        # Only the continuous deck strand is on this decimetre lattice.
        # Exclude short transverse dashes even where they cross the line.
        xz = p[:, :, ::2] * 10
        lattice = np.max(abs(xz - np.rint(xz)), axis=(1, 2)) < 0.0005
        use = (rows["ink"] == PAINT).all(1) & lattice & (dist < 1.1) & (abs(c[:, 1] - grade(c)) < 0.5)
        for k in np.flatnonzero(use):
            index = span.start + k
            face = int(site.ids[index])
            if face >= size or rows["face"][k] != face or site.frames[i][4] != STEP or site.frames[i][6]:
                raise ValueError("unavailable Qilin paint")
            ref = [page, chunk, fragment, face]
            old, ink = site.sample(i, index)
            (track if band == 1 else ends).append((ref, old, ink, i, p[k]))
    signed = sorted(row[:3] for row in track + ends)
    digest = sha256(json.dumps(signed, separators=(",", ":")).encode()).hexdigest()
    if digest != RAW or (len(track), len(ends)) != (336, 4):
        raise ValueError("changed Qilin stripe " + digest)
    return np.round(road, 4), track, ends


def drape(road, paint):
    """Minimise the largest visible lift, then keep the rest close to asphalt.

    At every corner of the triangle intersections the difference in heights
    is affine. Test *all* corners even along thin wedges. Multiple layers of
    asphalt can cover a point. Only the highest is visible from the lane.
    """
    a, b = sh.polygons(road[:, :, ::2]), sh.polygons(paint[:, :, ::2])
    if sh.area(sh.difference(sh.union_all(b), sh.union_all(a))) > 1e-8:
        raise ValueError("unsupported Qilin stripe")
    xz, _, j = constraints(road, paint)
    at, k = sh.STRtree(a).query(sh.points(xz), predicate="dwithin", distance=1e-8)
    top = np.full(len(xz), -np.inf)
    np.maximum.at(top, at, (planes(road)[k] * np.c_[xz[at], np.ones(len(at))]).sum(1))

    # One variable per XZ, including joins between different WSP pages.
    corners, ids = np.unique(paint[:, :, ::2].reshape(-1, 2), axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    old = np.full(len(corners), -np.inf)
    np.maximum.at(old, ids.ravel(), paint[:, :, 1].ravel())
    t = paint[j][:, :, ::2]
    uv = np.einsum("nk,nkj->nj", xz - t[:, 0], np.linalg.inv(t[:, 1:] - t[:, :1]))
    w = np.column_stack([1 - uv.sum(1), uv]).clip(0, 1)
    matrix = csr_matrix(
        (w.ravel(), (np.arange(len(xz)).repeat(3), ids[j].ravel())), shape=(len(xz), len(old))
    )
    target = top + 0.006 - matrix @ old
    A = vstack([hstack([-matrix, np.zeros((len(xz), 1))]), hstack([matrix, -np.ones((len(xz), 1))])])
    result = linprog(
        np.r_[np.full(len(old), 0.001), 1.0],
        A_ub=A,
        b_ub=np.r_[-target, target],
        bounds=[(-0.28, 0)] * len(old) + [(0, 0.030)],
    )
    if not result.success:
        raise ValueError("changed Qilin deck surface")
    new = np.rint((old + result.x[:-1]) / STEP) * STEP
    gap = matrix @ new - top
    if gap.min() < 0.0057 or gap.max() > 0.0363:
        raise ValueError("Qilin stripe outside measured clearance")
    return new[ids]


def finish(paint, heights, ends):
    """Carry both original end caps along with their upper edge."""
    join = {tuple(p[::2]): y for p, y in zip(paint.reshape(-1, 3), heights.ravel())}
    old = {}
    for p in ends.reshape(-1, 3):
        xz = tuple(p[::2])
        old[xz] = max(old.get(xz, -np.inf), p[1])
    if not old.keys() <= join.keys():
        raise ValueError("detached Qilin cap")
    result = ends[:, :, 1].copy()
    for i, tri in enumerate(ends):
        for k, p in enumerate(tri):
            xz = tuple(p[::2])
            result[i, k] += join[xz] - old[xz]
    return result


def fit(site):
    road, track, ends = source(site)
    paint = np.round([r[-1] for r in track], 4)
    caps = np.round([r[-1] for r in ends], 4)
    heights = drape(road, paint)
    cap = finish(paint, heights, caps)
    edits = []
    for (ref, old, _, i, p), y in zip(track + ends, np.vstack((heights, cap)), strict=True):
        p[:, 1] = y
        new = site.local(i, p).ravel().tolist()
        if old != new:
            edits.append([*ref, old, new])
    return edits
