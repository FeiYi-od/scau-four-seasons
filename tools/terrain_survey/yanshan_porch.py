# SPDX-License-Identifier: GPL-3.0-only
"""YS-115, the unnamed EAB plot between the two paths north of Liuyi.

Read the public footprint and the installed walls/detail pieces. In this
export only the *fronts* of the two outer risers, canopy and both columns
had followed the old hillside. The treads, jambs, side faces and closed
glass still share the original rigid datum. They define the repair.
"""

import json
from hashlib import sha256

import numpy as np
from survey import ROOT, read

KEY = "b5db98fd-5ff4-4f73-a903-9dd04d2cda2a"
HOST = "campus.plot." + KEY
SOURCE = "tools/terrain_survey/yanshan_porch.py#entrance"
FRONT = ("c78090533f3e60dc", 12, 6097)
EAST = ("08702ce57d5acbc0", 6, 971)
WEST_SIDE = ("63daae4a53747a5d", 25, 550)
WEST_POST = (WEST_SIDE[0], 26, 578)
EAST_SIDE = ("adcf20a865d16cf5", 41, 821)
EAST_POST = (EAST_SIDE[0], 42, 825)
ANCHOR = [*FRONT, 439]
# k, assembled survey cm, topsoil cm. Only nodes incident to the porch
# and the slope immediately opposite it. The two outer nodes soften the
# climb back up to the unchanged shoulder. The nearest path is untouched.
GROUND = [
    [509816, 477, 456], [511416, 516, 483], [511417, 488, 466], [511418, 483, 458],
    [513017, 576, 558], [513018, 528, 475], [513019, 491, 457], [513020, 485, 456],
    [514619, 600, 561], [514620, 554, 474], [514621, 506, 465], [516221, 594, 564],
]
CHECK = "5edc476efd4b17a4849eb6b75b1ac21f430f2a185307ca201e5648b4892ca364"


def sourced(site):
    # Raw WSP millimetres at the three slab tops, not the centroid of
    # the projection of their upright faces onto the sloping old ground.
    digest, points = sha256(), {}
    for address, faces in [
        (FRONT, [*range(391, 401), 437, 438, 439, 440, 443, 444, 447, 448,
                 451, 452, 457, 458, 459, 460]),
        (EAST, range(654, 658)),
        (WEST_SIDE, range(12, 24)),
        (WEST_POST, range(6, 12)),
        (EAST_SIDE, range(4)),
        (EAST_POST, range(12, 18)),
    ]:
        for face in faces:
            i, k = site.face([*address, face])
            old, ink = site.sample(i, k)
            digest.update(np.array(old, "<i2").tobytes() + bytes(ink))
            points[address, face] = site.faces[k]["p"].astype(float)
    if digest.hexdigest() != CHECK:
        raise ValueError("stale YS-115 entrance or its neighbours")

    def top(face):
        return np.round(points[FRONT, face], 3)

    # The EAB entry stores northing; the game's positive Z points south.
    records = read(ROOT / "src/campus/terrain74/inputs/terrain74/blocks.json")
    plot, = [row for row in records if row[0] == KEY]
    polygon = np.array(json.loads(plot[2])["coordinates"][0]) * [1, -1]
    a, b, _ = top(439)
    origin = ((a + b) * .5)[::2]
    tangent = (b - a)[::2]
    tangent /= np.linalg.norm(tangent)
    normal = tangent[::-1] * [-1, 1]
    front = polygon[:2] - origin
    if (not np.array_equal(np.rint(polygon * 1000), [
            [-189327, -500091], [-212224, -529296], [-200541, -538456], [-177644, -509251],
            [-189327, -500091]])
            or np.max(abs(front @ normal + 2.016)) > .004
            or np.max(abs(front @ tangent - [18.545, -18.566])) > .004
            or np.any((polygon - origin) @ normal > -2.01)):
        raise ValueError("unmatched YS-115 footprint")

    def row(face):
        l, r, _ = top(face)
        return float((r - l)[::2] @ tangent * .5), float((r[::2] - origin) @ normal), r[1]

    return origin, tangent, normal, [row(index) for index in (439, 443, 447)]


def fronts(site):
    # Panel corners in original order: low left, low right, high right,
    # low left, high right, high left. Reuse the XZ and face identity.
    for address, face, bottom, top in [
        (FRONT, 391, 7.848, 8.128),
        (WEST_SIDE, 15, 4.618, 4.818),
        (WEST_SIDE, 20, 4.548, 4.698),
        (WEST_POST, 8, 4.573, 7.843),
        (EAST_POST, 14, 4.573, 7.843),
    ]:
        for j, heights in enumerate(([bottom, bottom, top], [bottom, top, top])):
            addr = [*address, face + j]
            i, k = site.face(addr)
            old, _ = site.sample(i, k)
            q = site.faces[k]["p"].astype(float)
            q[:, 1] = heights
            yield [*addr, old, site.local(i, q).ravel().tolist()]


def entrance(site):
    origin, tangent, normal, steps = sourced(site)
    # A continuous sole between neighbouring tread centres. Each ring
    # also closes the exposed sides. Stop at the original backing wall,
    # behind the closed glass and short of the inside of the building.
    (w, d, h), (u, e, y), (v, f, z) = steps
    triangles = []
    previous = None
    for width, reach, level in [
        (w - .03, d - .06, h), (w + .03, d + .06, y),
        (u - .07, e - .10, y), (u + .07, e + .10, z), (v, f, z),
    ]:
        ring = []
        for s, offset in [(-1, -2.0), (-1, reach), (1, reach), (1, -2.0)]:
            x, b = origin + s * width * tangent + offset * normal
            ring.append([float(x), float(level), float(b)])
        if previous is None:
            triangles.extend([ring[:3], [ring[0], ring[2], ring[3]]])
        else:
            for j in range(3):
                a, b = previous[j:j+2]
                c, d1 = ring[j:j+2]
                triangles.extend([[a, b, d1], [a, d1, c]])
        previous = ring
    return dict(host=HOST, source=SOURCE, anchor=ANCHOR, triangles=triangles,
                coarse=GROUND, terrain=list(fronts(site)))


def verified_uuid(site, key, part):
    """Only accept a complete public key with its reproduced signed payload."""
    return key == KEY and part == entrance(site)
