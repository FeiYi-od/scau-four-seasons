# SPDX-License-Identifier: GPL-3.0-only
"""Return a long paving edge at an existing, shorter grass boundary.

The end of a clipped grass polygon is rounded to the local lattice. It
can miss the chord of an otherwise watertight pavement by one quantum.
Resplit the original stone, keeping all three of its corners. Only the
common interval touches the original clipped grass. At five signed
ends the remaining short span stands above a separate, continuous turf
course. Measure its entire section before returning the exposed stone.
Adjacent lawns have short upright returns. At the veterinary
entrance both sides of the corner share one turf layer and can instead
meet at the union of their native knots without any upright.
"""

from fractions import Fraction
from hashlib import sha256
from itertools import pairwise
from math import ceil, gcd

import numpy as np
import shapely as sh
from game_relief import packed
from profile_courses import check_sides
from rim_geometry import SCALE, Unbound, sample, split

# Native WSP address, stone face/edge, opposing grass face/edge, witness
# in metres, signature of both source triangles, materials and frame.
JOINS = (
    ("3b1e156dbffcd536", 16, 273, 1, 1963, 1, (-1196.91, -590.60), "a4cbef9ed3a21f971d361194"),
    ("50be594b8b6b083f", 20, 367, 0, 3327, 1, (-390.85, -189.94), "2b2cd037d40642d5a4ee1c72"),
    ("28c8e109d0d07c8d", 9, 472, 0, 2431, 1, (-961.25, -410.89), "f8ea79240f22e7885ba1f421"),
    ("4d7c450bc290119b", 0, 252, 2, 1824, 0, (-98.65, 42.39), "bd4dffb3dce3a0da5203ac3f"),
    ("7a6c8c514aba2cf5", 10, 413, 0, 1259, 1, (1138.49, 468.59), "8c6eb4a1c5728e36da1d58ea"),
    ("e26ddfe1439a26aa", 7, 254, 0, 1811, 0, (-192.815, 384.4), "dde3bdc18b6cfc48daafd2ed"),
    ("ebc531eed754f266", 3, 156, 2, 1305, 1, (-118.105, -561.25), "0ad1f5bda5c4de170f884b23"),
)


# Upright daylight gaps where the ground mesh changes resolution.
# Page, chunk, additive donor, fixed XYZ axis and value, station range
# (all half mm), opposing source count and complete native signatures.
# Same z=393 edge on either side of the change in turf resolution.
# Its high end sits above the coarse grid on both sides of the split.
SLOPE = ("e26ddfe1439a26aa", 7, 1820, 2, 786000, -390000, -386000, 5, "330146137c9a4f7141a3f6d7")
# East of the stairs at Qilin North 48. Five west edges meet two east
# edges at x=1141. Height order reverses twice before the paved walk.
QILIN48 = ("f2ae2015d07781e6", 13, 2430, 0, 2282000, -942000, -938000, 7, "7fdc6d595e80ff98824ba570")

# West of the same stair. At x=1133 only the lobe facing the walk
# is exposed. #2447 keeps the earlier #2427 and #2430 addresses stable.
QILIN48_WEST = ("f2ae2015d07781e6", 13, 2447, 0, 2266000, -941420, -938500, 7, "8a54d28e468c0aac789dcd56")

# The clipped turf at Yanshan meets the coarser half-metre course on
# z=-561. The two sides cross 80 mm from the western tip. Use both
# orientations and the same 2 mm lattice as the original lawn.
YANSHAN = ("ebc531eed754f266", 3, 1305, 2, -1122000, -236980, -236220, 2, "08318355b4480aefa43947a3")

LAWNS = (
    ("4d7c450bc290119b", 0, 1824, 0, -194000, 84152, 86000, 7, "f3358728bea253bb14a0162b"),
    ("e26ddfe1439a26aa", 7, 1810, 2, 770000, -386000, -382000, 4, "fa6f0d643ba0a7d79a48004f"),
    ("e26ddfe1439a26aa", 7, 1821, 2, 782000, -386000, -382000, 5, "f7a967ac8e047d571e0ee0cb"),
    ("7a6c8c514aba2cf5", 10, 1259, 0, 2278000, 937160, 942000, 8, "93d2bc70731dd197a57bd8e1"),
    ("7a6c8c514aba2cf5", 10, 1247, 2, 946000, 2282000, 2286000, 4, "01e93c501551db151e5ad868"),
    SLOPE,
    QILIN48,
    QILIN48_WEST,
    YANSHAN,
)

# The two perpendicular edges of 1970 meet at (-1197, -587). Changing
# the sampling on just one leaves the other open to the distant ground.
VET_CORNER = (
    ("3b1e156dbffcd536", 16, 1964, 0, -2394000, -1178000, -1174000, 5, "63f437592b9061dcacc5f353"),
    ("3b1e156dbffcd536", 16, 1970, 2, -1174000, -2398000, -2394000, 5, "d0a15d0bdc7baa1f3995f0b9"),
)


def boundary(axis, level, lo, hi):
    return np.array([[level, lo], [level, hi]] if axis == 0 else [[lo, level], [hi, level]])


def regions():
    for *_, (x, z), _ in JOINS:
        yield sh.box(*((np.array([x, z, x, z]) + [-5, -5, 5, 5]) * SCALE))
    for _, _, _, axis, level, lo, hi, *_ in (*LAWNS, *VET_CORNER):
        start, end = boundary(axis, level, lo, hi)
        yield sh.box(*(start - 1), *(end + 1))


def join(stone, turf, step):
    a, b, c = stone
    end, start = turf[:2]
    left = np.array_equal(a[::2], start[::2])
    right = np.array_equal(b[::2], end[::2])
    if step not in (1, 2, 4) or left == right:
        raise Unbound("disconnected paving start")
    axis = (b - a)[::2]
    tip = end if left else start
    v = (tip - a)[::2]
    length = axis @ axis
    at = v @ axis
    extra = axis[0] * v[1] - axis[1] * v[0]
    if not 0 < at < length or extra <= 0 or extra**2 > length * step**2:
        raise Unbound("overlap or open end outside one quantum")
    # Use the stone grade for the new top, never the bed of the lawn.
    knot = tip.copy()
    knot[1] = a[1] + step * round((b[1] - a[1]) * (at / length) / step)
    u, w = (a, knot) if left else (knot, b)
    h, j = u[1] - start[1], w[1] - end[1]
    if h * j < 0 or max(abs(h), abs(j)) > SCALE * 0.06:
        raise Unbound("new crossing or different levels")
    pieces = [[a, knot, c], [knot, b, c]]
    if h:
        pieces.append([u, start, w])
    if j:
        pieces.append([w, start, end])
    patch = np.array(pieces)
    n = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0])
    area = np.cross(b - a, c - a)[1]
    if (
        area <= 0
        or (n[:2, 1] <= 0).any()
        or not n.any(1).all()
        or n[2:, 1].any()
        or n[:, 1].sum() != area + extra
    ):
        raise Unbound("invalid paving end")
    return patch


# Counts and digests include the complete intersected grass triangles, in
# order along the free part of the stone. The third field bounds burial in
# half mm. The last two rise sharply between widely spaced lattice stations
# (170 and 190 mm). Their minimax solutions need 2.33 and 5.77 mm locally.
BEDS = {
    ("50be594b8b6b083f", 20): (7, "6372484fcab79033101d0364", 4),
    ("28c8e109d0d07c8d", 9): (21, "59b041194dba0f753270157f", 4),
    ("4d7c450bc290119b", 0): (6, "33775b52a9994595f5384a24", 4),
    ("e26ddfe1439a26aa", 7): (11, "23c00e39d99971b89b2468b0", 5),
    ("7a6c8c514aba2cf5", 10): (45, "7407fc8bd6ba9ae443d066f3", 12),
}


def clipped(p, d, tri):
    """Clip p + t*d to an upward triangle, retaining exact intercepts."""
    lo, hi = Fraction(0), Fraction(1)
    for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
        x, z = (b - a)[::2]
        u = int((p[0] - a[0]) * z - (p[2] - a[2]) * x)
        v = int(d[0] * z - d[2] * x)
        if v > 0:
            lo = max(lo, Fraction(-u, v))
        elif v < 0:
            hi = min(hi, Fraction(-u, v))
        elif u < 0:
            return None
    if lo >= hi:
        return None
    n = np.cross(tri[1] - tri[0], tri[2] - tri[0])
    y = int(p[1]) - Fraction(int((p - tri[0]) @ n), int(n[1]))
    slope = int(d[1]) - Fraction(int(d @ n), int(n[1]))
    return (lo, y + slope * lo), (hi, y + slope * hi)


def section(tape, hits, owner, p, q, receipt):
    """Take one continuous grass sheet. Reject competing faces or a fold."""
    count, signature, _ = receipt
    k = tape.chunk[owner]
    if len(tape.zones.query(sh.LineString([p[::2], q[::2]]), predicate="intersects")):
        raise Unbound("reserved paving end")
    spans = []
    for i in hits:
        if i == owner:
            continue
        tri = tape.p[i]
        pair = clipped(p, q - p, tri if tape.normal[i, 1] > 0 else tri[::-1])
        if pair is None:
            continue
        delta = [int(p[1]) + t * int(q[1] - p[1]) - y for t, y in pair]
        if max(delta) < -80 or min(delta) > 160:
            continue
        if (
            min(delta) <= 0 or max(delta) > 122 or tape.chunk[i] != k
            or tape.normal[i, 1] <= 0 or tape.colour[i] != 0x99B76104
            or tape.order[i] != tape.parent[i] or i in tape.patches.get(k, {})
        ):
            raise Unbound("changed, occupied or crossing grass under the paving end")
        spans.append((*pair, i))
    spans.sort()
    if (
        len(spans) != count or spans[0][0][0] != 0 or spans[-1][1][0] != 1
        or any(a[1] != b[0] for a, b in pairwise(spans))
    ):
        raise Unbound("disconnected paving bed")
    rows = [
        [int(tape.parent[i]), int(tape.order[i]), tape.p[i].tolist(), tape.paint[i].tolist()]
        for _, _, i in spans
    ]
    if sha256(packed(rows)).hexdigest()[:24] != signature:
        raise Unbound("resurvey the grass beneath the paving end")
    return [v[0] for v in spans] + [spans[-1][1]]


def shallows(profile, n, step, limit):
    """Minimum worst burial over every collinear lattice polyline.

    Between two grass intersections and two candidate positions both
    heights are affine, so extrema occur only at these exact stations.
    For a fixed right endpoint it suffices to retain the least buried
    prefix ending there. Prefer fewer corners at equal maximum depth.
    """
    knots = [(t * n, y) for t, y in profile]
    best = {}
    for j in range(n + 1):
        a, b = next((a, b) for a, b in pairwise(knots) if a[0] <= j <= b[0])
        top = a[1] + (b[1] - a[1]) * (j - a[0]) / (b[0] - a[0])
        for y in range(top // step * step, ceil(top - limit) - 1, -step):
            if not j:
                best[0, y] = top - y, 1, [(0, y)]
                continue
            choices = []
            for (i, v), (peak, size, path) in best.items():
                if i == j:
                    continue
                dips = [top - y]
                dips.extend(h - v - (y - v) * (t - i) / (j - i) for t, h in knots if i < t < j)
                if min(dips) >= 0 and max(dips) <= limit:
                    choices.append((max(peak, *dips), size + 1, [*path, (j, y)]))
            if choices:
                best[j, y] = min(choices)
    endings = [cost for (j, _), cost in best.items() if j == n]
    if not endings:
        raise Unbound("no watertight paving return within the burial budget")
    return min(endings)


def return_strip(p, q, profile, step, limit):
    """Keep the top edge unsplit and only add an upright in its own plane."""
    d = q - p
    n = gcd(*abs(d[::2])) // step
    if not 1 <= n <= 20 or np.any(d[::2] % (step * n)):
        raise Unbound("changed paving lattice")
    _, _, path = shallows(profile, n, step, limit)
    foot = np.array([[p[0] + j * d[0] // n, y, p[2] + j * d[2] // n] for j, y in path])
    outline = np.vstack(([p, q], foot[::-1]))
    axis = 2 * int(abs(d[2]) > abs(d[0]))
    sides = split(outline[:, [axis, 1]], outline[:, 2 - axis])
    return sides[:, :, [0, 2, 1] if axis == 0 else [1, 2, 0]]


def finish(tape, owner, stone, grass, patch, step, receipt):
    """Bind the unmatched section to its own surveyed lower course."""
    p = patch[0, 1]
    q = stone[1] if np.array_equal(stone[0, ::2], grass[1, ::2]) else stone[0]
    low, high = np.minimum(p, q), np.maximum(p, q)
    pts = tape.p[:, :, ::2]
    hits = np.flatnonzero(np.all((pts.max(1) >= low[::2]) & (pts.min(1) <= high[::2]), axis=1))
    profile = section(tape, hits, owner, p, q, receipt)
    support = np.array([[p[0] + t * (q[0] - p[0]), y, p[2] + t * (q[2] - p[2])] for t, y in profile], float)
    if np.max(abs(tape.check(support) - support[:, 1])) > SCALE * 0.03:
        raise Unbound("changed support beneath the paving end")
    side = return_strip(p, q, profile, step, receipt[2])
    dx, dz = (stone[1] - stone[0])[::2]
    normals = np.cross(side[:, 1] - side[:, 0], side[:, 2] - side[:, 0])
    heading = normals @ [-dz, 0, dx]
    if np.any(normals[:, 1]) or np.any(heading == 0):
        raise Unbound("folded paving return")
    side[heading < 0] = side[heading < 0, ::-1]
    frame = tape.frames[tape.chunk[owner]]
    local = (side - np.array(frame[1:4]) * SCALE) // step
    check_sides(tape, [(([*p[::2], *q[::2]], None), owner, local, hits)])
    return np.vstack((patch, side))


def lawn_profile(chains, lo, hi, step, *, slope=False):
    """Close only the intervals between two monotone, directed edges.

    Keep the corners of each side at their native heights. If the higher
    side swaps, the intercepted crossing may not have lattice coordinates.
    Split at the nearest station and enclose both heights there by at most
    one quantum. The faces on either side then have opposite normals.
    """
    for edges in chains:
        if (
            not edges or edges[0][0] > lo or edges[-1][1] < hi
            or any(a[1] != b[0] or a[3] != b[2] for a, b in pairwise(edges))
        ):
            raise Unbound("unpaired turf edges")

    def heights(x):
        values = []
        for edges in chains:
            a, b, u, v = next(edge for edge in edges if edge[0] <= x <= edge[1])
            values.append(u + Fraction((x - a) * (v - u), b - a))
        return values

    def end(x, above):
        values = heights(x)
        return x, step * (ceil(max(values) / step) if above else min(values) // step)

    stations = sorted({lo, hi, *(e[0] for chain in chains for e in chain[1:])})
    gaps = {}
    cuts = {lo, hi}
    for x in stations:
        back, front = heights(x)
        gaps[x] = front - back
        if front == back:
            cuts.add(x)
        if abs(gaps[x]) > (92 if slope else 32):
            raise Unbound("different turf elevations")
    for a, b in pairwise(stations):
        if gaps[a] * gaps[b] < 0:
            x = step * round((a + (b - a) * gaps[a] / (gaps[a] - gaps[b])) / step)
            low, high = sorted(heights(x))
            if not a < x < b or ceil(high / step) - low // step > 1:
                raise Unbound("unrepresentable turf crossing")
            cuts.add(x)

    for a, b in pairwise(sorted(cuts)):
        direction = {g > 0 for x, g in gaps.items() if a <= x <= b and g}
        if not direction:
            continue
        (positive,) = direction
        lower, upper = chains if positive else chains[::-1]
        ring = []
        for edges, x, y, top in ((upper, a, b, True), (lower, b, a, False)):
            corners = [(u, h) for u, _, h, _ in edges if a < u < b]
            ring.extend([end(x, top), *(corners if top else reversed(corners)), end(y, top)])
        # Joined vertices appear once on each side at a true pinch.
        yield positive, np.array(list(dict.fromkeys(ring)))


def lawn_survey(tape, page, chunk, donor, axis, level, lo, hi, count, signature):
    spec = (page, chunk, donor, axis, level, lo, hi, count, signature)
    slope = spec in (SLOPE, QILIN48, QILIN48_WEST)
    along = 2 - axis
    line = boundary(axis, level, lo, hi)
    segment = sh.LineString(line)
    if page in tape.reserved or len(tape.zones.query(segment, predicate="intersects")):
        raise Unbound("reserved turf boundary")
    pts = tape.p[:, :, ::2]
    hits = np.flatnonzero(np.all((pts.max(1) >= line[0]) & (pts.min(1) <= line[1]), axis=1))
    spans = []
    for i in hits:
        tri = tape.p[i]
        fixed = tri[:, axis] == level
        if fixed.sum() != 2:
            continue
        j = int(np.flatnonzero(fixed & np.roll(fixed, -1))[0])
        p, q = tri[[j, (j + 1) % 3]]
        forward = p[along] < q[along]
        if not forward:
            p, q = q, p
        if p[along] >= hi or q[along] <= lo:
            continue
        k = tape.chunk[i]
        claimed = tape.patches.get(k, {})
        if spec == QILIN48_WEST and tape.rows[k][1] == chunk and tape.parent[i] == 2427:
            # Opening 6b7225b1f9f26e25 already owns a tiny cap at
            # z=-469.09. Read this lip only with its exact cap intact.
            if sha256(packed(claimed.get(i))).hexdigest()[:24] != "e332be4b9beeef1f9c717e52":
                raise Unbound("changed Qilin west cap")
        elif i in claimed:
            raise Unbound("changed turf authority")
        if (
            tape.rows[k][0] != page or tape.rows[k][2] or tape.frames[k][6]
            or tape.normal[i, 1] <= 0 or tape.colour[i] != 0x99B76104
            or tape.order[i] != tape.parent[i]
        ):
            raise Unbound("changed turf authority")
        spans.append((forward, (int(p[along]), int(q[along]), int(p[1]), int(q[1])), i, j))
    spans.sort()
    rows = [
        [tape.rows[tape.chunk[i]][:5], tape.frames[tape.chunk[i]][:5],
         int(tape.parent[i]), j, tape.p[i].tolist(), tape.paint[i].tolist()]
        for _, _, i, j in spans
    ]
    owners = [i for _, _, i, _ in spans if tape.rows[tape.chunk[i]][1] == chunk and tape.parent[i] == donor]
    if len(owners) != 1 or len(rows) != count or sha256(packed(rows)).hexdigest()[:24] != signature:
        raise Unbound("resurvey the turf boundary")
    other = np.setdiff1d(hits, [i for _, _, i, _ in spans])
    if sh.length(sh.intersection(sh.polygons(pts[other]), segment)).any():
        raise Unbound("third sheet across turf boundary")
    owner = owners[0]
    frame = tape.frames[tape.chunk[owner]]
    step = round(frame[4] * SCALE)
    chains = [[edge for d, edge, _, _ in spans if d == forward] for forward in (False, True)]
    parts = []
    for positive, ring in lawn_profile(chains, lo, hi, step, slope=slope):
        # Stop at the two real changes of height order. Neither short
        # reverse-facing tail is part of the exposed western opening.
        if spec == QILIN48_WEST:
            if positive:
                continue
            # The second crossing lies 0.133 mm beyond the snapped end.
            # A single upright tip encloses it within the 1 mm lattice.
            j = int(ring[:, 0].argmax())
            ring = np.insert(ring, j + 1, ring[j] + [step, 0], axis=0)
        faces = split(ring, np.full(len(ring), level))
        side = faces[:, :, [1, 2, 0] if axis == 0 else [0, 2, 1]]
        n = np.cross(side[:, 1] - side[:, 0], side[:, 2] - side[:, 0])
        if not n[:, axis].all() or n[:, [1, along]].any():
            raise Unbound("invalid turf upright")
        flip = (n[:, axis] > 0) != (positive == (axis == 2))
        side[flip] = side[flip, ::-1]
        parts.append(side)
    if not parts:
        raise Unbound("no open turf interval")
    sides = np.vstack(parts)
    probes = np.vstack([sample(tri) for tri in sides])
    limit = .03
    if spec == SLOPE:
        # Sign the six dry survey nodes below both chains. At the eastern
        # endpoint both original grass edges are 149 mm above this grid.
        # No change to either top, the physical grade or other tolerances.
        nodes = np.array([[x, 0, z] for z in (392, 394) for x in (-196, -194, -192)]) * SCALE
        levels = [-4180, -4700, -5440, -5020, -5540, -5800]
        if not np.allclose(tape.check(nodes), levels, atol=1.e-7, rtol=0):
            raise Unbound("changed slope under Teaching 6")
        limit = .149
    elif spec == QILIN48:
        # At z=-471 both profiles meet 135 mm above the dry bed. Bind
        # the two surveyed cells, without lowering either original lip.
        nodes = np.array([[x, 0, z] for z in (-472, -470, -468) for x in (1140, 1142)]) * SCALE
        levels = [-31980, -31800, -32440, -32540, -32880, -32700]
        if not np.allclose(tape.check(nodes), levels, atol=1.e-7, rtol=0):
            raise Unbound("changed slope under Qilin North 48")
        limit = .135
    if np.max(abs(tape.check(probes) - probes[:, 1])) > SCALE * limit:
        raise Unbound("changed support along turf boundary")
    local = sides - np.rint(np.array(frame[1:4]) * SCALE).astype("i8")
    if (local % step).any() or np.max(abs(local)) > 32767 * step:
        raise Unbound("mismatched turf lattice")
    check_sides(tape, [((line, None), owner, local // step, hits)])
    return (page, chunk, donor, local // step), [i for _, _, i, _ in spans]


def lawn_panel(tape, *spec):
    return lawn_survey(tape, *spec)[0]


def corner_panels(tape):
    """Use the surveyed profiles to split the longer edges, never move a native vertex."""
    from huijing_margin import zipper

    for spec in VET_CORNER:
        page, chunk, _, axis, level, lo, hi, *_ = spec
        _, sources = lawn_survey(tape, *spec)
        k = tape.chunk[sources[0]]
        if tape.rows[k][1] != chunk or any(tape.chunk[i] != k for i in sources):
            raise Unbound("different veterinary lawn frames")
        cells = {int(tape.parent[i]): tape.p[i].tolist() for i in sources}
        origin = np.rint(np.array(tape.frames[k][1:4]) * SCALE).astype("i8")
        for face, pieces in zipper(cells, 2 - axis, level, lo, hi).items():
            tri, (a, b, c) = np.asarray(pieces), np.asarray(cells[face])
            areas = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])[:, 1]
            if (areas <= 0).any() or areas.sum() != np.cross(b - a, c - a)[1]:
                raise Unbound("changed veterinary lawn footprint")
            probes = np.vstack([sample(piece) for piece in tri])
            if np.max(abs(tape.check(probes) - probes[:, 1])) > SCALE * 0.03:
                raise Unbound("unsupported veterinary lawn")
            if tape.frames[k][4] != 0.002 or ((tri - origin) % 4).any():
                raise Unbound("changed veterinary lawn grid")
            yield page, chunk, face, (tri - origin) // 4


def panels(tape):
    groups = []
    for page, chunk, stone, side, lawn, back, _, signature in JOINS:
        key = [page, chunk]
        blocks = [k for k, row in enumerate(tape.rows) if row[:2] == key]
        if page in tape.reserved or len(blocks) != 1:
            raise Unbound("changed verge authority")
        k = blocks[0]
        frame = tape.frames[k]
        ids = np.flatnonzero(tape.chunk == k)
        stone_ids = ids[tape.order[ids] == stone]
        bed_ids = ids[tape.order[ids] == lawn]
        if len(stone_ids) != 1 or len(bed_ids) != 1 or frame[6] or tape.rows[k][2] != 0:
            raise Unbound("unavailable paving end")
        i, j = stone_ids[0], bed_ids[0]
        face = np.roll(tape.p[i], -side, axis=0)
        grass = np.roll(tape.p[j], -back, axis=0)
        inputs = [tape.rows[k][:5], frame[:5], face.tolist(), grass.tolist(), tape.paint[[i, j]].tolist()]
        if (
            tape.parent[i] != stone
            or tape.parent[j] != lawn
            or tape.colour[j] != 0x99B76104
            or sha256(packed(inputs)).hexdigest()[:24] != signature
        ):
            raise Unbound("resurvey the paving end and its verge")
        step = round(frame[4] * SCALE)
        patch = join(face, grass, step)
        # Sample the changed edge against the survey, including the
        # interior of both spans. The third corner remains stationary.
        pos = sample(np.array([face[0], patch[0, 1], face[1]]))
        if np.max(abs(tape.check(pos) - pos[:, 1])) > SCALE * 0.07:
            raise Unbound("recheck support on the short verge")
        if tuple(key) in BEDS:
            patch = finish(tape, i, face, grass, patch, step, BEDS[tuple(key)])
        local = patch - np.rint(np.array(frame[1:4]) * SCALE).astype("i8")
        if (local % step).any() or np.max(abs(local)) > 32767 * step:
            raise Unbound("mismatched paving lattice")
        groups.append((page, chunk, stone, local // step))
    groups.extend(lawn_panel(tape, *spec) for spec in LAWNS)
    groups.extend(corner_panels(tape))
    return groups
