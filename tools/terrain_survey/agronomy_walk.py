# SPDX-License-Identifier: GPL-3.0-only
"""Agronomy 76. Seat the east walk on its existing bed, up to the third stair.

The long upper paving skipped a hollow by 52 cm. A 2.22 mm slit at the
other end also separated two lawn edges by 7 cm. Keep the original step,
wall, survey, material gradients and all physical contacts. Use the
post-fan, post-edge tape; the stone and lawn share one millimetre frame.
"""

from hashlib import sha256
from itertools import pairwise

import agronomy_bed
import numpy as np
import shapely as sh
from game_relief import packed
from review_plantings import planes
from rim_geometry import SCALE, Unbound, outside, split
from stair_paving import chain, contact_cells, on_chord, triangulate
from street_clearance import constraints

PAGE, CHUNK = "b13aefc34e50a8d2", 8
FRAME = [3888, 73, -5, -355, 0.001]
BOUNDS = (49.595, -381.005, 59.105, -344.095)
SOURCE = "67b2e70ebe4d16e743bf36719a34db2ed83bd0a8551b21cd87babba8b6766410"
JOIN = "a2771a5e1dfd429f0cd904b2593842692929f636506355d9a0746a0dd6b8253e"
# Low and high native grass faces at the third and fourth stair foundations.
# In plan their edges coincide. A downhill view looks through both banks.
BANKS = (
    (7, 3521),
    (8, 3523),
    (14, 3527),
    (21, 3531),
    (25, 3533),
    (28, 3534),
    (38, 3552),
    (54, 3543),
    (55, 3550),
    (56, 3558),
    (65, 3556),
    (67, 3547),
)
BANK_SOURCE = "fcd441ed2c54c1a3eac6ede6f8520f30e1b0bf0557fa9e7b2d642231636c6df3"
BANK_JOIN = "fea5f766d8861dd4709866600987f9489e516da7186dac60945532aa68aae7ae"
# Five inner edges meet the 0.25 / 0.5 m lawn grid. The long and short
# courses have different knots. Each list follows increasing X or Z.
PROFILES = (
    (2, (3526,), (486, 487, 492, 493)),
    (2, (3529,), (1638, 1635, 1637, 1640, 1642)),
    (2, (3530, 3538, 3532), (1818, 1816, 1820)),
    (2, (3542, 3544), (3366, 3369)),
    (0, (3559, 3555), (2237, 2320)),
)
INNER_SOURCE = "c51598c6287df8a9e5663fff2b03c5591b54eb03792407cb458bdafaae7b2f2e"
INNER_JOIN = "84001a5d541d1d005710b9f6c22fdf4de9714333d71fbc8236badc465d655e10"
# Grass under the north stone edge, up to the original building footing.
NORTH_BED = (
    486,
    488,
    494,
    496,
    499,
    501,
    504,
    506,
    509,
    511,
    518,
    520,
    523,
    525,
    528,
    530,
    533,
    535,
    548,
    550,
    553,
    555,
    558,
    560,
    563,
    565,
    591,
    593,
    601,
    603,
    622,
    623,
    624,
    626,
    739,
    *range(742, 751),
    764,
    766,
    768,
    787,
    805,
    820,
    826,
    856,
    874,
    875,
    876,
    899,
    917,
    939,
    940,
    956,
    958,
    3526,
)
NORTH_SOURCE = "b5069ee65976c01eea8cc37afe16c5ebc678f56a5f226ccfb2d8eb91f3c6773e"
NORTH_JOIN = "35eb54b0fdf6147b544a96e3c7c5f1e040b1f3fe2915dcc10248ac56746c8827"
CORNER = "1c20188f5afea77a1f440ff4c2e01f654b2b3ea5ccc1da3ac073489c9f71bed2"
# Adjacent turf, including every surveyed triangle crossing either lip.
# Only the three high grid nodes and their complete star move at the foot.
STAR = (2403, 2468, 2469, 2502, 2504, 2548, 2550, 2591, 2592)
STONE = (5, 307, 308, 3873, 3874, 3876)
LAWN = (
    *range(1960, 1966),
    1967,
    1968,
    *range(1970, 1976),
    1978,
    1981,
    1983,
    *range(1989, 1993),
    2010,
    2011,
    2400,
    2401,
    2402,
    2434,
    2435,
    2436,
    *STAR,
    2691,
    2692,
    2693,
    2696,
    3540,
    3541,
)


def source(tape, faces=STONE + LAWN, digest=SOURCE):
    slots = [i for i, r in enumerate(tape.rows) if r[:2] == [PAGE, CHUNK]]
    if (
        len(slots) != 1
        or PAGE in tape.reserved
        or len(
            tape.zones.query(
                sh.box(*(np.array(BOUNDS) * SCALE)), predicate="intersects"
            )
        )
    ):
        raise Unbound("reserved agronomy walk")
    k = slots[0]
    frame = tape.frames[k]
    if (
        tape.rows[k][2:5] != [0, 2980, 3888]
        or frame[:5] != FRAME
        or frame[5] < 3888
        or frame[6]
    ):
        raise Unbound("changed agronomy frame")
    ids = sorted(faces)
    hits = np.flatnonzero((tape.chunk == k) & np.isin(tape.order, ids))
    if tape.order[hits].tolist() != ids or tape.parent[hits].tolist() != ids:
        raise Unbound("lost agronomy parent")
    p = tape.p[hits]
    rows = np.column_stack([ids, (p // 2).reshape(-1, 9), tape.paint[hits]])
    if np.any(p % 2) or sha256(rows.astype("<i4").tobytes()).hexdigest() != digest:
        raise Unbound("changed agronomy geometry or corner weights")
    return dict(zip(ids, p / SCALE, strict=True))


def wall(xz):
    # Outside of the original stepped stone plinth, WSP 3751 and 3755.
    return xz[:, 0] - (51.51 + (xz[:, 1] + 352.956) * 0.265)


def rounded(x):
    return np.round(np.round(x, 8), 3)


def xyz(xz):
    return np.c_[xz[:, 0], np.zeros(len(xz)), xz[:, 1]]


def stations(a, b, level, exact=False):
    u, v = np.rint(np.array([a, b])[:, ::2] * SCALE).astype(int)
    axis = (b - a)[::2]

    def profile(points):
        t = (points[:, ::2] - a[::2]) @ axis / (axis @ axis)
        return level(points, a[1] + t * (b[1] - a[1]))

    pts = chain(u, v, profile)
    return list(on_chord(u, v, pts) / SCALE) if exact else pts


def fit(tri, extra, grade, level, *, zone=None):
    """Insert only extrema of the difference from the contact triangulation."""
    edge = tri[:, ::2]
    pts = np.array([*edge, *extra])
    cells = contact_cells(grade, tri[None])
    inset, minimum, spacing, batch, target = (
        (0.04, 0.038, 0.42, 6, 0.011)
        if zone is None
        else (0.021, 0.025, 0.32, 8, 0.015)
    )
    core = sh.Polygon(edge).buffer(-inset)
    for _ in range(14):
        pp = xyz(rounded(pts))
        old = np.c_[pp[:, ::2], np.ones(len(pp))] @ planes(tri[None])[0]
        pp[:, 1] = rounded(level(pp, old))
        facets = pp[triangulate(edge, pts).simplices]
        coords, dt, _ = constraints(cells, facets)
        visible = sh.contains_xy(core, *coords.T)
        if zone is None:
            visible &= (wall(coords) >= -0.025) & (coords[:, 1] > -354.54)
        else:
            visible &= zone(xyz(coords)) > 0.985
        error = np.where(visible, np.abs(dt - target), 0)
        start = len(pts)
        for j in np.lexsort((coords[:, 1], coords[:, 0], -error.round(7))):
            if error[j] < 0.006:
                break
            dist = np.linalg.norm(pts - coords[j], axis=1)
            if min(dist[:start]) < minimum or min(dist[start:], default=1) < spacing:
                continue
            pts = np.vstack([pts, coords[j]])
            if len(pts) >= start + batch:
                break
        if len(pts) == start:
            return facets
    raise Unbound("unresolved agronomy walk")


def course(src, grade):
    a, b, c = src[308]
    p, q, _ = src[3873]
    # Preserve the chord against 5 and the existing top behind the wall.
    # R is the exact 3D midpoint shared by 308 and 3874.
    r = rounded((c + a) * 0.5)

    def level(pts, old):
        x, z = pts[:, 0], pts[:, 2]
        dist = x - b[0] + (z - b[2]) * (b[0] - c[0]) / (c[2] - b[2])
        amount = np.clip((wall(pts[:, ::2]) + 0.29) / 0.22, 0, 1) * np.clip(
            dist / 0.48, 0, 1
        )
        return old + (grade(pts) + 0.011 - old) * amount

    # The grass tip is exactly on a lattice station in X, 8 mm off in Z.
    # Use the same new point on the path and both triangles underneath.
    frac = (src[3541][1, 0] - b[0]) / (a[0] - b[0])
    tip = rounded(b + (a - b) * frac)
    ba = stations(b, a, level, True) + [tip[::2]]
    ra = stations(r, a, level, True)
    ap = stations(a, p, level)
    pq = stations(p, q, level)
    qa = stations(q, a, level)
    return {
        308: fit(src[308], [*ba, *ra, r[::2]], grade, level),
        3874: np.vstack(
            [fit(np.array([p, a, r]), [*ra, *ap], grade, level), [[p, r, c]]]
        ),
        3873: fit(src[3873], [*ap, *pq, *qa], grade, level),
    }, tip


def edge(cover, a, b):
    """Return the actual vertex chain and require every directed edge."""
    points = np.unique(cover.reshape(-1, 3), axis=0)
    axis = (b - a)[::2]
    v = points[:, ::2] - a[::2]
    dist = np.abs(v @ np.array([-axis[1], axis[0]]) / np.linalg.norm(axis))
    u = v @ axis / (axis @ axis)
    candidates = np.flatnonzero((dist <= 0.00078) & (u >= -1e-6) & (u <= 1 + 1e-6))
    ring = points[candidates[np.argsort(u[candidates])]]
    links = {(*p, *q) for tri in cover for p, q in pairwise([*tri, tri[0]])}
    if (
        len(ring) < 2
        or not np.array_equal(ring[[0, -1]][:, ::2], [a[::2], b[::2]])
        or any((*p, *q) not in links for p, q in pairwise(ring))
    ):
        raise Unbound("open agronomy lip")
    return ring


def lawn(src, grade, rim):
    g, h, i = src[1961]
    turf = {
        3541: np.array([[a, b, g] for a, b in pairwise(rim[::-1])]),
        1961: np.array([[g, rim[0], i], [rim[0], h, i]]),
    }
    for index in STAR:
        tri = src[index].copy()
        move = (tri[:, 0] == 53) & (tri[:, 2] >= -350.5) & (tri[:, 2] <= -350.0)
        tri[move, 1] = rounded(grade(tri[move]) - 0.008)
        turf[index] = tri[None]
    return turf


def backing(tri, grade):
    # The original paving foundation emerges through 3873 in the hollow.
    # Reuse its outer edge at signed 5 x 18 mm stations. No expansion.
    a, b, _ = tri
    ticks = np.gcd.reduce(abs(np.rint((a - b)[::2] * 1000).astype(int)))
    stations = [b[::2] + i * (a - b)[::2] / ticks for i in (25, 40, 44, 48, 61, 80)]
    points = np.array(
        [
            *tri[:, ::2],
            *rounded(stations),
            [52.5, -349.5],
            [52.5, -350],
            [52.75, -350],
            [53, -350.5],
            [52.85, -350.75],
            [52.48, -349.31],
            [52.73, -349.5],
        ]
    )
    pp = xyz(points)
    old = np.c_[points, np.ones(len(pp))] @ planes(tri[None])[0]
    pp[:, 1] = np.minimum(rounded(old), rounded(grade(pp) - 0.036))
    pp[:3] = tri
    return pp[triangulate(tri[:, ::2], points).simplices]


def returns(path, under, tied=False):
    """Vertical cuts only. Cover the measured section through each base."""
    base = sh.polygons(under[:, :, ::2])
    plane = planes(under)
    thickness = np.zeros(len(path))
    for i, (u, v) in enumerate(pairwise(path)):
        line = sh.LineString(np.array([u, v])[:, ::2])
        coords, k = sh.get_coordinates(sh.intersection(base, line), return_index=True)
        if not len(k):
            raise Unbound("agronomy rim off its bed")
        axis = (v - u)[::2]
        t = (coords - u[::2]) @ axis / (axis @ axis)
        depth = (
            u[1]
            + t * (v[1] - u[1])
            - (np.c_[coords, np.ones(len(k))] * plane[k]).sum(1)
        )
        if tied and i == len(path) - 2:
            if np.any(depth[t >= 1.0 - 1e-8] > 0.0001):
                raise Unbound("lost agronomy tie")
            depth = depth[t < 1.0 - 1e-8] / (1.0 - t[t < 1.0 - 1e-8])
        low = np.ceil(depth.max() * 1000 + 1.0001) * 0.001
        thickness[i : i + 2] = np.maximum(thickness[i : i + 2], low)
    foot = path.copy()
    if tied:
        thickness[-1] = 0
    foot[:, 1] = rounded(path[:, 1] - thickness)
    side = []
    for (u, v), (k, j) in zip(pairwise(path), pairwise(foot), strict=True):
        if u[1] != k[1]:
            side.append([u, k, v])
        if v[1] != j[1]:
            side.append([v, k, j])
    return np.array(side)


def check(src, deck, lower, base, grade):
    old = np.array([src[k] for k in deck])
    top = np.vstack(list(deck.values()))
    cover = sh.polygons(top[:, :, ::2])
    merged = sh.union_all(cover)
    # The asymmetrical cut into the stone next to the first riser is
    # rounded once to the 1 mm source lattice. The full ground envelope
    # may grow only inside the measured wedge at the opposite end.
    old_area = sh.union_all(sh.polygons(np.array(list(src.values()))[:, :, ::2]))
    after = np.vstack([top, lower, base, src[5][None], src[3876][None]])
    new_area = sh.union_all(sh.polygons(after[:, :, ::2]))
    tip = src[3541][1]
    a, b, _ = src[308]
    point = b + (a - b) * (tip[2] - b[2]) / (a[2] - b[2])
    missing = sh.Polygon(np.array([tip, b, point])[:, ::2])
    if (
        abs(merged.area - sh.area(cover).sum()) > 1e-8
        or old_area.difference(new_area).area > 1e-8
        or new_area.difference(old_area).symmetric_difference(missing).area > 1e-8
    ):
        raise Unbound("changed agronomy footprint")
    # Keep the course above its old foundation but below the first
    # riser. Check the exposed width outside the wall and exclude only
    # the fixed 48 cm transition to the unchanged north apron.
    pos, dy, _ = constraints(top, np.vstack([lower, base]))
    if dy[wall(pos) >= -0.025].max() > 1e-7:
        raise Unbound("agronomy turf over stone")
    cells = contact_cells(grade, old)

    def peak(mesh):
        pos, dy, _ = constraints(cells, mesh)
        x, z = pos.T
        c = src[308][2]
        dist = x - b[0] + (z - b[2]) * (b[0] - c[0]) / (c[2] - b[2])
        return abs(dy[(dist >= 0.48) & (wall(pos) >= -0.025)]).max()

    if peak(old) < 0.52 or peak(top) > 0.021:
        raise Unbound("unexpected agronomy bed")


def profile(mm, fixed, low, high):
    """Triangulate the aperture in vertical section, keeping both polylines."""
    axis = 2 - fixed
    values, count = np.unique(mm[low[0]][:, fixed], return_counts=True)
    (seam,) = values[count == 2]

    def course(keys):
        points = np.vstack([mm[k] for k in keys])
        p = np.unique(points[points[:, fixed] == seam][:, [axis, 1]], axis=0)
        if len(p) != len(keys) + 1 or np.any(np.diff(p[:, 0]) <= 0):
            raise Unbound("changed stair bank contour")
        return p

    a, b = course(low), course(high)
    first, last = a[[0, -1], 0]
    if b[0, 0] > first or b[-1, 0] < last:
        raise Unbound("lost stair bank end")
    u = b[(b[:, 0] > first) & (b[:, 0] < last)]
    # Only three terminal grid cuts need rounding, all under one mm.
    top = outside(np.interp([first, last], *b.T), a[[0, -1], 1], 1)
    p = np.vstack([a, [last, top[1]], u[::-1], [first, top[0]]])
    p = p[np.any(p != np.roll(p, 1, axis=0), axis=1)]
    v = split(p, np.full(len(p), seam))[:, :, [0, 2, 1] if fixed == 2 else [1, 2, 0]]
    # Attribute each vertical triangle to the original grass face at
    # its centre and keep the front side facing downhill.
    owner = a[1:, 0].searchsorted(v[:, :, axis].mean(1))
    for j in np.unique(owner):
        strips = v[owner == j]
        direction = mm[low[j]][:, fixed].mean() - seam
        if direction * (fixed - 1) > 0:
            strips = strips[:, ::-1]
        yield low[j], strips


def inner_banks(tape):
    ids = {k for _, low, high in PROFILES for k in low + high}
    src = source(tape, ids, INNER_SOURCE)
    mm = {k: np.rint((v - FRAME[1:4]) * 1000).astype("i8") for k, v in src.items()}
    cuts = {k: v for args in PROFILES for k, v in profile(mm, *args)}
    rows = [(PAGE, CHUNK, k, v) for k, v in sorted(cuts.items())]
    tape.check(
        (np.vstack(list(cuts.values())).reshape(-1, 3) / 1000 + FRAME[1:4]) * SCALE
    )
    stamp = sha256(packed([[k, v.ravel().tolist()] for _, _, k, v in rows])).hexdigest()
    if stamp != INNER_JOIN:
        raise Unbound("changed grass profile")
    return rows


def banks(tape):
    """Add only vertical grass returns. Neither original lip is retired."""
    src = source(tape, [k for pair in BANKS for k in pair], BANK_SOURCE)
    mm = {k: np.rint((v - FRAME[1:4]) * 1000).astype("i8") for k, v in src.items()}
    rows = []
    for low, high in BANKS:
        a, b = mm[low], mm[high]
        i, j = np.nonzero(np.all(a[:, None, ::2] == b[None, :, ::2], axis=2))
        if len(i) != 2:
            raise Unbound("lost bank edge")
        if (i[1] - i[0]) % 3 != 1:
            i, j = i[::-1], j[::-1]
        lo, hi = a[i], b[j]
        if (j[1] - j[0]) % 3 != 2 or np.any(lo[:, 1] > hi[:, 1]):
            raise Unbound("reversed bank")
        p = np.vstack([lo, lo.mean(0)]) / 1000 + FRAME[1:4]
        tape.check(p * SCALE)  # Refuse cutouts and water at the lip.
        # Orient both halves towards the low face. End knots coincide
        # at the foot of each bank, leaving exactly one triangle there.
        verts = np.stack([hi[0], hi[1], lo[1], lo[0]])
        strip = verts[[[0, 1, 2], [0, 2, 3]]][hi[::-1, 1] > lo[::-1, 1]]
        rows.append((PAGE, CHUNK, low, strip))
    stamp = sha256(packed([[k, v.ravel().tolist()] for _, _, k, v in rows])).hexdigest()
    if stamp != BANK_JOIN:
        raise Unbound("changed grass returns")
    return rows


def north(tape, grade):
    """Keep both paving contacts. Return the hanging east edge to the lawn."""
    src = source(tape, (297, *NORTH_BED), NORTH_SOURCE)
    tri = src[297]
    a, b, c = tri
    soil = np.array([src[k] for k in NORTH_BED])

    def zone(points):
        # The high grass crosses the path at X=51.25..51.393,
        # Z=-373.003..-372.321. Fade before both untouched neighbours.
        x, z = points[:, 0], points[:, 2]
        start = z - c[2] - (x - c[0]) * (a[2] - c[2]) / (a[0] - c[0])
        end = b[2] - z + (x - b[0]) * (a[2] - b[2]) / (a[0] - b[0])
        return np.clip(
            np.minimum.reduce(
                [
                    (x - 50.4) / 0.665,
                    start / 0.48,
                    end / 0.265,
                    (z + 373.65) / 0.5,
                ]
            ),
            0,
            1,
        )

    def level(pts, old):
        return old + (grade(pts) + 0.015 - old) * zone(pts)

    # The source chord admits one native lattice station every 44 mm
    # in Z. All other knots are internal, leaving A-B and A-C intact.
    extra = stations(b, c, level, True) + [
        [50.4, -373.65],
        [50.4, -372.36],
        [50.86, -372.22],
        [51.05, -373.45],
        [51.085, -372.65],
        [51.086, -373.0],
        [51.074, -372.35],
    ]
    deck = fit(tri, extra, grade, level, zone=zone)
    side = returns(edge(deck, b, c), soil)
    covered = sh.union_all(sh.polygons(deck[:, :, ::2]))
    p, clearance, _ = constraints(soil, deck)
    coords, delta, _ = constraints(contact_cells(grade, tri[None]), deck)
    if (
        covered.symmetric_difference(sh.Polygon(tri[:, ::2])).area > 1e-10
        or clearance.min() < 0
        or clearance[p[:, 0] > 51.07].min() < 0.015
        or abs(delta[zone(xyz(coords)) > 0.985]).max() > 0.017
    ):
        raise Unbound("north walk left its course")
    rows = np.rint((np.vstack([deck, side]) - FRAME[1:4]) * 1000).astype("i8")
    if sha256(rows.astype("<i4").tobytes()).hexdigest() != NORTH_JOIN:
        raise Unbound("changed north paving")
    # The continuation to 293 ends on a single shared knot with 234.
    # Copy the first two corners in order to retain their 101/102 blend.
    turn = source(tape, (234, 293), CORNER)
    lip = np.array([[*turn[293][:2], turn[234][0]]])
    tape.check(lip[0] * SCALE)
    panel = np.rint((lip - FRAME[1:4]) * 1000).astype("i8")
    return [(PAGE, CHUNK, 297, rows), (PAGE, CHUNK, 293, panel)]


def panels(tape):
    src = source(tape)

    def grade(p):
        return tape.check(p.reshape(-1, 3) * SCALE).reshape(p.shape[:-1]) / SCALE

    deck, tip = course(src, grade)
    a, b, _ = src[308]
    p, q, _ = src[3873]
    turf = lawn(src, grade, edge(deck[308], tip, b))
    base = backing(src[307], grade)
    lower = np.vstack([turf.get(k, src[k][None]) for k in LAWN])
    check(src, deck, lower, base, grade)
    short = returns(edge(deck[308], a, tip), lower, True)
    start = edge(deck[3873], p, q)
    end = edge(deck[3873], q, a)
    long = returns(np.vstack([start[:-1], end]), np.vstack([lower, base]))
    result = {**turf, **deck, 307: base}
    result[308] = np.vstack([deck[308], short])
    result[3873] = np.vstack([deck[3873], long])
    rows = [
        (PAGE, CHUNK, k, np.rint((v - FRAME[1:4]) * 1000).astype("i8"))
        for k, v in sorted(result.items())
    ]
    stamp = sha256(packed([[k, v.ravel().tolist()] for _, _, k, v in rows])).hexdigest()
    tri = np.vstack([v for *_, v in rows])
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if stamp != JOIN or np.any(n[:, 1] < 0) or not n.any(1).all():
        raise Unbound("changed agronomy cut")
    soil = source(tape, (298, 315, *agronomy_bed.TURF), agronomy_bed.SOURCE)
    apron = [(PAGE, CHUNK, k, v) for k, v in agronomy_bed.tuck(tape, soil, FRAME[1:4])]
    return banks(tape) + rows + inner_banks(tape) + north(tape, grade) + apron
