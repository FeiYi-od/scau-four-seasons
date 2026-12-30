# SPDX-License-Identifier: GPL-3.0-only
"""Rejoin two surveyed grass banks with unpaired, stepped source edges.

The archives and the east bank each have two very thin parents whose
short sides were already stitched. Their remaining chords pass up to 0.85 m
above or below the opposite contour. Do not widen the global weld tolerance.
"""

from hashlib import sha256

import numpy as np
import shapely as sh

from stitch import odd, retessellate


# Page, block, band, fragment, original count. The last block is the outer
# part of Chaohu Road's paving. Existing stone and asphalt remain fixed.
ARCH = ("50be594b8b6b083f", 12)
WEST = (ARCH[0], 11)
EAST = ("b13aefc34e50a8d2", 6)
TIP = ("3013b39ca3f00318", 18)
NORTH = (EAST[0], 3)
ROAD = ("488e06c8fcb834de", 4)
LAYOUT = {ARCH: (0, 6045, 2291), WEST: (0, 5799, 246), EAST: (0, 2557, 405),
          TIP: (0, 7727, 348), NORTH: (0, 674, 483), ROAD: (1, 51, 12)}
GRASS = bytes.fromhex("99b76104")
PAVING = bytes.fromhex("b5ad9900")
# Each chain follows parent corner 2 -> 0, opposite the named mesh edges.
CHAINS = {
    (*ARCH, 141): [(ROAD, [1, 0]), (ARCH, [314, 313]), (WEST, [129, 128, 126, 125])],
    (*ARCH, 157): [(ARCH, [130, 129, 128, 127, 125]), (WEST, [79, 78, 77])],
    (*EAST, 227): [(EAST, [218, 217, 216, 215, 213, 212, 211, 210])],
    (*EAST, 137): [(TIP, [208, 207]), (EAST, [225, 224, 221, 220, 219, 217])],
}
FOLD = (*EAST, 218)


def contour(before, children, chain):
    """Replace exactly one chord of the installed fan. Work in integer mm."""
    union = sh.union_all(sh.polygons(children[:, :, ::2]))
    if union.geom_type != "Polygon" or len(union.interiors):
        raise ValueError("bank parent no longer has one exterior")
    xyz = {tuple(p[::2]): p for p in children.reshape(-1, 3)}
    ring = [xyz[tuple(xz)] for xz in sh.get_coordinates(union.exterior)[:-1]]
    if len(ring) != len(xyz) or not all(np.array_equal(xyz[tuple(p[::2])], p) for p in children.reshape(-1, 3)):
        raise ValueError("bank fan has an interior or stacked vertex")
    # Walk 0 -> 1 -> 2 along the existing exterior, then its neighbour.
    start = next((i for i, p in enumerate(ring) if np.array_equal(p, before[0])), None)
    if start is None:
        raise ValueError("bank parent corner missing")
    ring = ring[start:] + ring[:start]
    if np.array_equal(ring[1], before[2]):
        ring = [ring[0], *ring[:0:-1]]
    if not np.array_equal(ring[-1], before[2]):
        raise ValueError("bank chord is already split")
    for edge in chain:
        hits = np.flatnonzero(np.all(edge[:, ::2] == ring[-1][::2], axis=1))
        if len(hits) != 1:
            raise ValueError("bank lost its opposite edge")
        ring.append(edge[hits[0] - 1])
    if not np.array_equal(ring[-1][::2], before[0, ::2]):
        raise ValueError("bank chain did not close")
    return np.stack(ring[:-1])


def follow_grade(grade, rings):
    """Sample the shared returns where they cross a measured grade break.

    Fixing the ends alone would leave a chord 27 cm inside the crest.
    Both neighbours take the same new point, including its rounded XZ.
    """
    knots = {}
    crossings = ((166, 167, 2, -282), (166, 176, 2, -282), (176, 173, 2, -282),
                 (173, 171, 2, -282), (171, 172, 2, -282), (196, 199, 2, -278),
                 (199, 200, 2, -278), (137, 221, 0, 14))
    for first, second, axis, line in crossings:
        a, b = rings[(*EAST, first)], rings[(*EAST, second)]
        common = set(map(tuple, a)) & set(map(tuple, b))
        if len(common) != 2:
            raise ValueError("bank slope faces no longer share a chord")
        lo, hi = np.asarray(sorted(common, key=lambda p: p[axis]))
        if not lo[axis] < line * 1000 < hi[axis]:
            raise ValueError("bank slope no longer crosses the bed")
        t = (line * 1000 - lo[axis]) / (hi[axis] - lo[axis])
        p = np.rint(lo + t * (hi - lo)).astype(int)
        p[1] = int(np.rint(grade(p[None, :] / 1000)[0] * 1000 - 5))
        knots[frozenset(common)] = p
    count = 0
    for key, ring in rings.items():
        revised = []
        for a, b in zip(ring, np.roll(ring, -1, axis=0)):
            revised.append(a)
            point = knots.get(frozenset([tuple(a), tuple(b)]))
            if point is not None:
                revised.append(point)
                count += 1
        rings[key] = np.stack(revised)
    if count != 2 * len(crossings):
        raise ValueError("bank break lacks two incident faces")
    return len(crossings)


def fit(grade, surface, blocks, flagged, reserved):
    v = surface.v
    lookup, current, pages = {}, {}, {}
    for i, block in enumerate(blocks):
        key = tuple(block[:2])
        if key not in LAYOUT:
            continue
        if tuple(block[2:5]) != LAYOUT[key] or block[0] in reserved or surface.frames[i][6]:
            raise ValueError("bank source changed or reserved")
        pages[key] = i
        lo, hi = surface.chunks.searchsorted([i, i + 1])
        for k in range(lo, hi):
            lookup[(*key, int(surface.ordinal[k]))] = k
        for row in surface.repairs.get(i, ()):
            current[(*key, row[0])] = row
    if pages.keys() != LAYOUT.keys():
        raise ValueError("bank survey needs all source blocks")

    touched = set()

    def read(key, ink=GRASS):
        if key not in lookup:
            raise ValueError(f"missing bank ordinal {key}")
        k = lookup[key]
        if k in flagged or bytes(v["ink"][k]) != ink or key in current and key not in CHAINS:
            raise ValueError("bank face has a different owner or palette")
        touched.add(key)
        return np.rint(v["p"][k].astype(float) * 1000).astype("i8")

    def frame(key):
        _, x, y, z, step, *_ = surface.frames[pages[key[:2]]]
        return np.array([x, y, z]), step

    # East 218 has zero projected area. It folds back from 34 to 28.3 m
    # along z=-280. Keep its intermediate corner on both banks, remove the
    # vertical sliver only after confirming both parents share this edge.
    fold = read(FOLD)
    if np.ptp(fold[:, 2]) or not fold[2, 0] < fold[0, 0] < fold[1, 0]:
        raise ValueError("east bank fold changed")
    rings = {}
    for key, route in CHAINS.items():
        origin, step = frame(key)
        old = current.get(key)
        if not old or len(old) != 3 or not old[2]:
            raise ValueError("bank fan already retired or repainted")
        children = np.reshape(old[2], (-1, 3, 3)) * step + origin
        ink = PAVING if key == (*ARCH, 141) else GRASS
        path = [read((*block, n), ink) for block, ns in route for n in ns]
        if key == (*EAST, 137):
            path.append(fold[[1, 0, 2]])
        rings[key] = contour(read(key), np.rint(children * 1000).astype("i8"), path)

    # Move only the outlying shared corners to the existing physical field.
    # The last corner is the continuation of the fold across the page seam.
    candidates = np.unique(np.vstack([*rings.values(), read((*TIP, 139))[0]]), axis=0)
    heights = grade(candidates * 0.001) * 1000
    off = abs(candidates[:, 1] - heights)
    # The same corner can be rounded to different heights on the 1 mm
    # west page and the 2 mm archives page. Match only that 1 mm rounding.
    levels = {tuple(p[::2]): (p[1], int(np.rint((h - 5) / 2)) * 2)
              for p, h, err in zip(candidates, heights, off) if err > 40}

    # Face 167 previously joined the 1 mm and 2 mm page lattices with
    # block 3. Ownership of that vertex moves to this fan. Keep the seven
    # former groundEdges corrections exactly, including face 174's next
    # corner, so its other neighbours still see byte-identical triangles.
    seam = {tuple(p[::2]): p[1] for p in read((*NORTH, 140))[1:]}

    def settle(points):
        out = points.copy()
        for p in out:
            if tuple(p[::2]) in levels:
                old, target = levels[tuple(p[::2])]
                if abs(old - p[1]) > 1:
                    raise ValueError("bank vertex has a second level")
                p[1] = target
            if tuple(p[::2]) in seam:
                y = seam[tuple(p[::2])]
                if p[1] != y + 1:
                    raise ValueError("changed precision at the northern bank")
                p[1] = y
        return out

    # Follow the same corners into all incident faces, including draped
    # children with separate ordinals. Two opposites on the outer slope
    # share a grade break but have no displaced original corner.
    for key, k in lookup.items():
        if key in rings or key == FOLD or key[:2] in (NORTH, ROAD):
            continue
        tri = np.rint(v["p"][k].astype(float) * 1000).astype("i8")
        if key == (*EAST, 200) or any(tuple(p[::2]) in levels or tuple(p[::2]) in seam for p in tri):
            rings[key] = read(key)

    digest = sha256()
    for key in sorted(touched):
        digest.update(f"{key[0]}/{key[1]}/{key[2]}".encode())
        tri = v["p"][lookup[key]].astype(float)
        digest.update(np.rint(tri * 1000).astype("<i4").tobytes())
        if key in current:
            digest.update(np.unique(np.reshape(current[key][2], (-1, 3)), axis=0).astype("<i4").tobytes())
    if digest.hexdigest() != "43cc7eb5cba47ee7360a52ae6dd54e6d01eb4be140f30f0923162e21f1655aa5":
        raise ValueError("signed bank contour changed")
    if len(levels) != 27 or not np.isfinite(off).all() or off.max() > 750:
        raise ValueError("review the installed bank grade")
    rings = {key: settle(ring) for key, ring in rings.items()}
    refined = follow_grade(grade, rings)
    patches = {FOLD: []}
    for key, ring in rings.items():
        k = lookup[key]
        if len(ring) == 3:
            patches[key] = surface.local(k, ring / 1000).ravel().tolist()
            continue
        source = surface.local(k, v["p"][k].astype(float))
        origin, step = frame(key)
        data, error = retessellate(ring / 1000, origin, step, source)
        if error:
            raise ValueError(f"cannot join bank {key}: {error}")
        mesh = list(np.reshape(data, (-1, 3, 3)))
        if not odd(mesh):
            raise ValueError("unpaired bank fan")
        patches[key] = np.stack(mesh).ravel().tolist()
    before = {key: surface.local(lookup[key], v["p"][lookup[key]].astype(float)).ravel().tolist() for key in patches}
    if any(current[key][1] != before[key] for key in CHAINS):
        raise ValueError("changed bank parent")
    for key, patch in patches.items():
        if key in current:
            current[key][2] = patch
        else:
            surface.repairs[pages[key[:2]]].append([key[2], before[key], patch])
    return {"crossings": refined, "parents": len(patches), "corners": len(levels),
            "beforeMm": round(float(max(off))), "source": digest.hexdigest()}
