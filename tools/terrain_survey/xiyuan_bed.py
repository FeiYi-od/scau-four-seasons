# SPDX-License-Identifier: GPL-3.0-only
"""HS-052. Keep lakeTower's first flight clear of the older hillside path.

The fine WSP tread winding is reflected. In models/xiyuan/architecture.js
the upper finish is ad9285, 19 mm above the body, not the upward-facing
947972 soffit. Do not change a single existing floor, land or rail contact.
"""
from collections import defaultdict

import numpy as np
import shapely as sh
from admin_bed import append_panels
from inlay import recess
from survey import ROOT, read

FLIGHT = ("71e29a91ebbbfa2b", 15, 8041)
PATH = ("eae1f3c59df19bc3", 19, 12713)
INDEX = ROOT / "engine/src/content/xiyuanBed.json"


def course(site):
    # plan.js#lakeTower: first run 4.52 -> 1.56 m, 15 steps of 2.35 m
    # total rise. Five finish boards cover the intrusion. A later flight
    # on this axis, 4.7 m higher, must remain completely independent.
    caps = []
    for j in range(5):
        for f in (1393, 1394):
            i, index = site.face([*FLIGHT, f + j * 36])
            old, ink = site.sample(i, index)
            _, x, y, z, q, _, mask = site.frames[i]
            t = np.array(old).reshape(3, 3) * q + [x, y, z]
            if (mask or ink != [173, 146, 133, 0] or
                    abs(t[:, 1] - (-2.398 + 2.35 * j / 15)).max() > .0015):
                raise ValueError("different Xiyuan tread finish")
            caps.append(t[:, ::2])
    start, end = caps[0], caps[-1]
    u = start[1] - start[0]
    length = np.linalg.norm(u)
    u /= length
    v = np.array([-u[1], u[0]])
    if (abs(length - (2.04 - .012)) > .002 or
            abs((end[-1] - start[0]) @ v - (5 * 2.96 / 15 - .004)) > .002):
        raise ValueError("different Xiyuan stair footprint")
    # Extend only to the actual 2.04 m body width and through its front
    # nosing. The slope beyond the rail has real surface.land support.
    shape = sh.Polygon([start[0] - .006*u - .012*v, start[1] + .006*u - .012*v,
                        end[1] + .006*u + .002*v, end[-1] - .006*u + .002*v])
    return sh.set_precision(shape, .002)


def close_cheek(site, output):
    """Join the retained side slope to its original vertical wall.

    Its final segment turns down to the tower floor before reaching the
    stair. Do not extend the higher path into the rail opening or leave a
    triangular slit. Split only the existing wall's terminal triangle.
    """
    rim = site.index[PATH[:2]]
    _, x, y, z, q, *_ = site.frames[rim]
    f = next(row for row in output[rim] if row[0] == 643)
    # The front of the exposed stone runs from the top corner on the
    # cut (shared with the lowered side) to the untouched outside corner.
    points = np.unique(np.array(f[3]).reshape(-1, 3), axis=0) * q + [x, y, z]
    outer = points[np.argmax(points[:, 0])]
    pairs = points[:, None] - points
    lip = points[np.any((pairs[:, :, ::2] == 0).all(2) & (pairs[:, :, 1] > 0), axis=1)]
    if len(lip) != 2:
        raise ValueError("changed Xiyuan cut")
    top = lip[np.argmin(lip[:, 2])]
    i, index = site.face([*FLIGHT, 958])
    old, ink = site.sample(i, index)
    _, x, y, z, q, *_ = site.frames[i]
    origin = [x, y, z]
    a, b, c = np.array(old).reshape(3, 3) * q + origin
    _, adjacent = site.face([*FLIGHT, 956])
    following, colour = site.sample(i, adjacent)
    _, start, end = np.array(following).reshape(3, 3) * q + origin
    if (colour != ink or ink != [149, 144, 129, 0] or not np.array_equal(start, c)
            or not b[0] < top[0] < c[0] < end[0] < outer[0]):
        raise ValueError("changed Xiyuan wall joint")

    def on(p, r, east):
        return p + (r-p) * ((east-p[0]) / (r[0]-p[0]))

    foot = on(b, c, top[0])
    edge = on(top, outer, c[0])
    # From this crossing onwards the existing retaining face already
    # projects above the path. Keep it and its side contact as authored.
    gap = edge[1] - c[1]
    back = end[1] - on(top, outer, end[0])[1]
    if not (.48 < top[1]-foot[1] < .56 and 0 < gap < .02 and 0 < back < .02):
        raise ValueError("unmeasured Xiyuan wall gap")
    corner = c + (end-c) * (gap / (gap+back))
    cover = site.local(i, [[a, b, foot], [a, foot, c], [foot, top, edge],
                           [foot, edge, c], [c, edge, corner]])
    output[i].append((958, ink * 3, old, cover.ravel().tolist()))


def walk_return(site, out, corners):
    """Join the canteen's long stone return to both surveyed courses.

    The 45.27 m chord spans a curved slope. Its three corners are on the
    same recessed bed as the drive and the paving. Use the real intervals
    on both sides, including L1, without moving any support or lamp.
    """
    from stitch import signed

    panel = (PATH[0], 15, 5238)
    fine = ("0312c16fe8b1f6b9", 22, 2625)
    slot, face = site.face([*panel, 23])
    _, _, _, _, step, _, masked = site.frames[slot]
    old, paint = site.sample(slot, face)
    if step != .002 or masked or corners[face].tolist() != [181, 173, 153, 0] * 3:
        raise ValueError("changed Xiyuan roadside stone")

    def source(block, number, road=False):
        i, j = site.face([*block, number])
        _, x, y, z, q, _, mask = site.frames[i]
        ink = [121, 123, 119, 5] if road else paint
        if mask or corners[j].tolist() != ink * 3:
            raise ValueError("changed Xiyuan roadside edge")
        # Half-millimetre coordinates distinguish every L1 corner.
        p = np.reshape(site.sample(i, j)[0], (3, 3)) * q + [x, y, z]
        return np.rint(p * 2000).astype("i8")

    a, b, c = source(panel, 23)

    def follow(start, end, sides):
        ring = [start]
        for tri in sides:
            hits = np.flatnonzero((tri[:, ::2] == ring[-1][::2]).all(1))
            if len(hits) != 1 or abs(tri[hits[0], 1] - ring[-1][1]) > 2:
                raise ValueError("unpaired Xiyuan roadside edge")
            ring.append(tri[hits[0] - 1])
        if not np.array_equal(ring[-1][::2], end[::2]) or abs(ring[-1][1] - end[1]) > 2:
            raise ValueError("changed Xiyuan roadside endpoint")
        return ring[:-1]

    road = follow(a, b, [source(panel, i, True) for i in (39, 38, 37, 36)])
    stone = follow(c, a, [source(PATH, 326), source(PATH, 325),
                          *[source(panel, i) for i in (4, 3, 1)],
                          *[source(fine, i) for i in (5, 4, 3)]])
    rim = np.stack([*road, b, *stone])
    local = site.local(slot, rim / 2000)
    # Put the seam on or immediately below the L1 edge. The coarser
    # page's 2 mm vertical returns hide the 0.5–1 mm precision difference.
    local[:, 1] = (rim[:, 1] - round(site.frames[slot][2] * 2000)) // 4
    shape = sh.Polygon(local[:, ::2])
    if not shape.is_valid or shape.area != 910000 or len(local) != 13:
        raise ValueError("changed Xiyuan roadside contour")
    lookup = {tuple(p[::2]): p for p in local}
    panels = []
    for piece in sh.get_parts(sh.constrained_delaunay_triangles(shape)):
        tri = np.stack([lookup[tuple(p)] for p in sh.get_coordinates(piece)[:3]])
        if signed(tri) < 0:
            tri = tri[[0, 2, 1]]
        normal = np.cross(tri[1] - tri[0], tri[2] - tri[0])
        if normal[1] < .95 * np.linalg.norm(normal):
            raise ValueError("folded Xiyuan roadside panel")
        panels.append(np.roll(tri, -np.argmin(tri[:, 2]), axis=0))
    panels.sort(key=lambda tri: tuple(tri.ravel()))
    # Existing groundEdges already brings fine 5's terminal point to the
    # 2 mm lattice. The other three intervals need a vertical return.
    x, y, z, w = local[[-3, -2, -1, 0]]
    up = np.array([0, 1, 0])
    # Bisect the first return exactly so the WSP keeps paired children.
    mid = (x + y + up) // 2
    sides = [np.stack([x, y, mid]), np.stack([mid, y, y + up])]
    for u, v in ((y, z), (z, w)):
        sides.extend([np.stack([u, v, u + up]), np.stack([u + up, v, v + up])])
    if len(panels) != 11 or not np.array_equal(mid * 2, x + y + up):
        raise ValueError("unpaired Xiyuan roadside children")
    from xiyuan_grade import grade_return
    surface = grade_return(site, rim, np.stack(panels + sides))
    out[slot].append((23, paint * 3, old, surface.ravel().tolist()))


def carve(site):
    shape = course(site)
    out = defaultdict(list)
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 12))
    for page, chunk, fragment in (PATH, FLIGHT):
        i = site.index[page, chunk]
        _, x, _, z, q, _, masked = site.frames[i]
        if masked or site.blocks[i][3] != fragment or q > .002:
            raise ValueError("different Xiyuan path frame")
        profile = sh.transform(shape, lambda p, x=x, z=z, q=q: np.rint((p - [x, z]) / q))
        span = site.rows(i)
        faces = site.faces[span]
        for j in np.flatnonzero(np.all(faces["ink"][:, :3] == [174, 170, 153], axis=1)):
            k = span.start + j
            old, ink = site.sample(i, k)
            tri = np.array(old).reshape(3, 3)
            if not sh.Polygon(tri[:, ::2]).area:
                continue
            # Same drop on both WSP lattices. At the high end of the
            # intersection (-1.73 m) the original floor sits at -2.55 m.
            fit = recess(tri, profile, round(.84 / q))
            if fit is None:
                continue
            paint = corners[k].reshape(3, 4)
            if (not (paint[:, :3] == ink[:3]).all() or
                    not ((paint[:, 3] == 0).all() or np.isin(paint[:, 3], range(100, 104)).all())):
                raise ValueError("different Xiyuan path paint")
            out[i].append((int(site.ids[k]), paint.ravel().tolist(), old, fit.ravel().tolist()))
    close_cheek(site, out)
    walk_return(site, out, corners)
    return out


def verify(site, fans):
    if append_panels(site, fans, carve(site)) != read(INDEX):
        raise ValueError("changed Xiyuan stair or pavement")
