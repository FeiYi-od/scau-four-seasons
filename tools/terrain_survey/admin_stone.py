# SPDX-License-Identifier: GPL-3.0-only
"""Seat the original east passage flags on the measured ground.

Masonry, the road decks and the walkable ground have different datums. Fit
only the flags between the wall feet, leaving the building floor, kerbs,
asphalt and the inset for the lower end of the drive at their own levels.
"""

import numpy as np
import shapely as sh
from grade_surface import Grade
from inlay import area2
from stitch import odd

PAGE = "fb7d6d8e144dfdd6"
FRAMES = {
    5: (1649, [2971, -500, -1, 207, 0.002, 2975, False]),
    16: (11299, [2341, -456, -1, 215, 0.001, 2345, False]),
}
STONE = [174, 170, 153, 0]
SOUTH = ("2f0117155162c7ae", 40)
# Millimetres. All three returns are within the masonry. The rear wall on
# chunk 16 at Z=207327 must also seal to the 2 mm lattice of chunk 5.
WEST, BACK, EAST = -479122, 207326, -443616
TOE = 217600
BEARING = 216880


def cells(source):
    """Partition oversized flags at the wall feet and field stations."""
    x, _, z = source.min(0)
    u, _, v = source.max(0)
    xs = [x, *(a for a in (WEST-6, WEST, EAST, EAST+6) if x < a < u), u]
    stations = (BACK-6, BACK, 208000, 210000, 212000, 214000, 216000, 216800)
    zs = [z, *(a for a in stations if z < a < v), v]
    if len(xs) == len(zs) == 2:
        yield source
        return
    normal = np.cross(source[1] - source[0], source[2] - source[0])
    poly = sh.Polygon(source[:, ::2])
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            part = sh.intersection(poly, sh.box(a, c, b, d), grid_size=1)
            if not part.area:
                continue
            for tri in sh.get_parts(sh.constrained_delaunay_triangles(part)):
                p = sh.get_coordinates(tri)[:3].astype(np.int64)
                dy = (p - source[0, ::2]) @ normal[::2]
                h = np.rint(source[0, 1] - dy / normal[1]).astype(np.int64)
                t = np.column_stack((p[:, 0], h, p[:, 1]))
                yield t if area2(t) > 0 else t[[0, 2, 1]]


def bearing(source, prior):
    """Keep the first child of each old face in its original slot.
    Subdivide the two exposed upper faces only; no toe, kerb or return
    may move, even if the terrain below the drive changes.
    """
    rows = np.array(prior).reshape(-1, 3, 3) + np.array(FRAMES[16][1][1:4])*1000
    take = np.where(np.any(rows[:, :, 2] < BEARING, axis=1))[0]
    if take.tolist() != [2, 4] or np.any(source[1] != [-453000, -1610, 213100]):
        raise ValueError("changed ramp bearing corner")
    result = list(rows)
    for t in take:
        main, *tail = cells(rows[t])
        result[t] = main
        result.extend(tail)
    return np.array(result)


def flags(site, i, apron, grade, corners):
    block = site.blocks[i][1]
    frame = site.frames[i]
    origin = np.array(frame[1:4])*1000
    step = round(frame[4]*1000)
    span = site.rows(i)
    owned = {t[0]: t for t in apron}
    extra = []
    for pos in np.flatnonzero(np.all(site.faces[span]["ink"] == STONE, axis=1)):
        k = span.start + pos
        face = int(site.ids[k])
        old, _ = site.sample(i, k)
        source = np.array(old).reshape(3, 3)*step + origin
        x, _, z = source.min(axis=0)
        u, _, v = source.max(axis=0)
        if u <= WEST-6 or x >= EAST+6 or v <= BACK-6 or z >= TOE:
            continue
        if face >= frame[0] or corners[k].tolist() != STONE*3 or area2(source) <= 0:
            raise ValueError("unexpected east passage parent")
        if face in owned:
            if (block, face) != (16, 123) or owned[face][2] != old:
                raise ValueError("overlapping east passage")
            pieces = bearing(source, owned[face][3])
        else:
            pieces = np.array(list(cells(source)))
        p = pieces.reshape(-1, 3)
        use = (p[:, 0] >= WEST) & (p[:, 0] <= EAST) & (p[:, 2] >= BACK) & (p[:, 2] < TOE)
        if not use.any():
            continue
        if face in owned:
            use &= p[:, 2] < BEARING
        # Both owners of the west joint need the same 2 mm rounding.
        # Apply it to the plan before asking the measured field for Y.
        common = p[:, 0] <= -477700
        p[common] = np.rint(p[common]/2)*2
        target = np.rint(grade(p[use]/1000)*1000).astype(np.int64)
        if np.any(target < p[use, 1]) or np.any(target - p[use, 1] > 230):
            raise ValueError("different east passage elevation")
        p[use, 1] = target
        p[common, 1] = np.rint(p[common, 1]/2)*2
        if np.any((pieces - origin) % step):
            raise ValueError("unrepresentable east passage corner")
        local = (pieces - origin)//step
        if face in owned:
            if len(local) % 2 != 1 or len(local) > 127:
                raise ValueError("invalid bearing split")
            owned[face][3][:] = local.ravel().tolist()
        else:
            triangles = list(local)
            if not odd(triangles) or len(triangles) > 127 or min(map(area2, triangles)) <= 0:
                raise ValueError("invalid east flagstone cut")
            extra.append((face, STONE*3, old, np.array(triangles).ravel().tolist()))
    apron.extend(extra)
    return extra


def south_edge(site, beds, corners):
    """Retain the pre-existing half-millimetre join to the south flags.

    ground_edges no longer owns a corner once a fan uses either parent.
    Snap to the same coarse source, using the finer neighbour's own units.
    """
    i = site.index[SOUTH]
    if site.frames[i] != [537, -472, -1, 219, 0.0005, 537, False]:
        raise ValueError("changed south flagstone frame")
    _, at = site.face((PAGE, 16, 11299, 250))
    line = site.local(i, site.faces[at]["p"][1:])
    extra = []
    for face, slots in ((2, [2]), (3, [1, 2])):
        _, k = site.face((*SOUTH, 49918, face))
        old, _ = site.sample(i, k)
        p = np.array(old).reshape(3, 3)
        if corners[k].tolist() != STONE*3:
            raise ValueError("changed south flagstone finish")
        for slot in slots:
            x, y, z = p[slot]
            if [x, y-1, z] not in line.tolist():
                raise ValueError("changed south flagstone join")
            p[slot, 1] -= 1
        extra.append((face, STONE*3, old, p.ravel().tolist()))
    beds[i].extend(extra)
    return i, extra


def fit(site, beds):
    for block, (fragment, frame) in FRAMES.items():
        i = site.index[PAGE, block]
        if site.blocks[i][2:5] != [0, fragment, frame[0]] or site.frames[i] != frame:
            raise ValueError("different administration east flagstone frame")
    # Bind the exact edges used to select the masonry footprint. Moving a
    # wall independently of the flags must cause a survey review too.
    walls = [
        (5, 322, [[-503420, -1474, 201264], [WEST, -1506, 216034], [-503420, -1500, 216034]]),
        (16, 666, [[-480874, -1500, BACK+1], [-441554, -1512, BACK+1], [-441554, 886, BACK+1]]),
        (16, 595, [[EAST, -1505, 196062], [-428025, -1994, 214178], [EAST, -1585, 214178]]),
    ]
    for block, face, reference in walls:
        _, at = site.face((PAGE, block, FRAMES[block][0], face))
        q = site.faces[at]
        mm = np.rint(q["p"].astype(float)*1000)
        if q["ink"].tolist() != [150, 145, 133, 0] or not np.array_equal(mm, reference):
            raise ValueError("changed passage wall")
    h = site.meta["frame"]
    grade = Grade(site.capture, h, site.grid.reshape(h["rows"], h["cols"]))
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 12))
    output = {}
    for block in FRAMES:
        i = site.index[PAGE, block]
        output[i] = flags(site, i, beds[i], grade, corners)
    i, rows = south_edge(site, beds, corners)
    output[i] = rows
    return output
