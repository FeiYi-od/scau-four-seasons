# SPDX-License-Identifier: GPL-3.0-only
"""Dry turf and the terrace return at Qilin North residence 54 (969710181)."""

import itertools
from hashlib import sha256

import numpy as np
import shapely as sh
from game_relief import packed
from rim_geometry import SCALE, Unbound, sample, split

PAGE = "bf42f3f3bcc2ba45"
CHUNK = 18
FACES = (2983, 2989, 2529, 2530, 2532, 2536)
PLAN = [2238000, -1066000, 2242000, -1066000]
STAMP = "29963e391fa29112c4e839b33aaf1cc7663ecc675b2d0f7400942b22eef51076"


def envelope(sign, start, stop, one, two):
    """Tight integral cover of two crossing lines on a two-mm frame.

    The upper profile is convex between its neighbouring measured bends.
    Any chord of its outward-rounded samples covers the true upper lip.
    Its lower convex hull is the tightest such chain on this lattice.
    Negate the two heights to do the same at the foot. No samples
    become permanent vertices except for the corners of the two hulls.
    """
    x = np.arange(start, stop + 1)

    def level(p, q):
        return sign * p[1] - (-sign * (x - p[0]) * (q[1] - p[1]) // (q[0] - p[0]))

    height = np.maximum(level(*one), level(*two))
    hull = []
    for i, y in zip(x, height, strict=True):
        while len(hull) > 1:
            a, b = hull[-2:]
            if (b[0] - a[0]) * (y - a[1]) > (b[1] - a[1]) * (i - a[0]):
                break
            hull.pop()
        hull.append((i, y))
    return np.array(hull) * [1, sign]


def sides(a, b, c, d, e, f):
    # Forward A-D-E, reverse E-F-C-B-A. Only A-D and C-F cross.
    # Split along D-F to keep every addition within its parent's
    # horizontal span. The short tail fits entirely within 2536.
    high = envelope(1, c[0], d[0], (a, d), (c, f))
    low = envelope(-1, a[0], f[0], (a, d), (c, f))
    ring = np.vstack([a[:2], b[:2], high, low[:0:-1]])
    left = split(ring, np.full(len(ring), a[2]))[:, ::-1, [0, 2, 1]]
    return left, np.array([[d, e, f]])


def signed(tape, hits, faces, stamp):
    index = {}
    for i in hits:
        k = tape.chunk[i]
        if tape.rows[k][:2] != [PAGE, CHUNK]:
            continue
        face = int(tape.parent[i])
        if face not in faces:
            continue
        if face in index or face != tape.order[i] or i in tape.patches.get(k, {}):
            raise Unbound("occupied Qilin turf")
        index[face] = i
    if len(index) != len(faces) or PAGE in tape.reserved:
        raise Unbound("unavailable Qilin turf")
    ids = [index[key] for key in faces]
    k = tape.chunk[ids[0]]
    frame = tape.frames[k]
    points = tape.p[ids]
    evidence = [
        tape.rows[k][:5],
        frame[:5],
        faces,
        points.tolist(),
        tape.paint[ids].tolist(),
    ]
    if frame[6] or sha256(packed(evidence)).hexdigest() != stamp:
        raise Unbound("recheck Qilin grass corner")
    return index, points, frame


def bind(tape, hits):
    index, points, frame = signed(tape, hits, FACES, STAMP)
    ids = set(index.values())
    line = sh.LineString(np.reshape(PLAN, (2, 2)))
    if len(tape.zones.query(line, predicate="intersects")):
        raise Unbound("reserved Qilin turf")
    for i in hits:
        if i in ids:
            continue
        p = tape.p[i]
        if p[:, 1].max() < -27600 or p[:, 1].min() > -26700:
            continue
        if line.intersection(sh.Polygon(p[:, ::2])).length > 1e-6:
            raise Unbound("third sheet across the Qilin turf")

    a, d = points[0, :2]
    b, c = points[2:4, 2]
    e, f = points[5, :2]
    loop = np.array([a, b, c, f, e, d])
    probes = sample(loop)
    if np.max(abs(tape.check(probes) - probes[:, 1])) > 0.085 * SCALE:
        raise Unbound("unseated Qilin turf")
    origin = np.asarray(frame[1:4]) * SCALE
    first, second = sides(*((np.array([a, b, c, d, e, f]) - origin) // 4))
    return [
        ([PAGE, CHUNK, key, PLAN, STAMP], index[key], faces, hits)
        for key, faces in ((2983, first), (2536, second))
    ]


# Check the three former gaps on the final, post-fan surface. Each
# pair of neighbouring grass parents now meets at every 3D station.
BANK = [
    [2241600, -1067200],
    [2253000, -1070200],
    [2264600, -1069000],
    [2264600, -1065000],
]
COURSES = (2, 2975, 1, 2974, 7, 2978)
BED = "a4c07adf8be43ff336471c3008152ec570986558b53512922f5132153377abfa"
STAIRS = "84ee78a3b7b105c5"


def entrance(tape, hits, owners):
    boundary = sh.LineString(BANK)
    if len(tape.zones.query(boundary, predicate="intersects")):
        raise Unbound("reserved Qilin terrace")
    treads = set()
    for i in hits:
        if i in owners:
            continue
        p = tape.p[i]
        if p[:, 1].max() < -27500 or p[:, 1].min() > -23000:
            continue
        profile = sh.Polygon(p[:, ::2])
        section = profile.intersection(boundary)
        if section.length < 1e-6:
            continue
        n = tape.normal[i]
        height = p[0, 1] - (sh.get_coordinates(section) - p[0, ::2]) @ n[::2] / n[1]
        page, k = tape.rows[tape.chunk[i]][:2]
        # Keep the original ninth and tenth steps, the landing and the
        # railings. Walls perpendicular to this section have no plan area.
        if page != STAIRS or k not in (47, 48) or height.min() < -24400:
            raise Unbound("new cover at Qilin 54")
        if int(tape.colour[i]) == 0xA19F9728:
            treads.add((k, int(tape.parent[i])))
    if not {(47, 134), (48, 107)} <= treads:
        raise Unbound("missing Qilin 54 stairs")


def verify_bank(tape, hits):
    owners = {
        i
        for i in hits
        if tape.rows[tape.chunk[i]][:2] == [PAGE, CHUNK]
        and int(tape.parent[i]) in COURSES
    }
    if (
        not owners
        or PAGE in tape.reserved
        or any(
            tape.frames[tape.chunk[i]][6]
            or i in tape.patches.get(tape.chunk[i], {})
            or int(tape.colour[i]) != 0x99B76104
            for i in owners
        )
    ):
        raise Unbound("occupied Qilin frontage")
    entrance(tape, hits, owners)
    bed = []
    previous = None
    for j in range(3):
        a, b = np.array(BANK[j : j + 2])
        v = b - a
        runs = [[], []]
        for i in owners:
            which = COURSES.index(tape.parent[i])
            if which // 2 != j:
                continue
            tri = tape.p[i]
            for p, q in zip(tri, np.roll(tri, -1, axis=0), strict=True):
                x, z = (np.array([p, q])[:, ::2] - a).T
                if np.all(x * v[1] == z * v[0]):
                    runs[which % 2].append((tuple(p), tuple(q)))
        left, right = runs
        if not left or sorted(left) != sorted((q, p) for p, q in right):
            raise Unbound("Qilin opposite edge no longer meets")
        path = sorted(left, key=lambda r: (np.array(r[0][::2]) - a) @ v)
        start, end = path[0][0], path[-1][1]
        if (
            not np.array_equal([start[::2], end[::2]], [a, b])
            or any(q != r for (_, q), (r, _) in itertools.pairwise(path))
            or any((np.array(q[::2]) - p[::2]) @ v <= 0 for p, q in path)
            or previous is not None
            and previous != start
        ):
            raise Unbound("split Qilin bank")
        previous = end
        probes = sample(np.array([start, end, end, start]))
        bed.extend(np.rint(tape.check(probes)).astype("i8").tolist())
    if sha256(packed(bed)).hexdigest() != BED:
        raise Unbound("changed Qilin terrace support")
