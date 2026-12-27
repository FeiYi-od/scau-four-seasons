# SPDX-License-Identifier: GPL-3.0-only
"""Fit the turf and blended apron at Qilin North 54 (OSM 969710181).

The old 2 mm turf sheet had two different heights at each of three
corners. Both belonged to a longer displaced contour around the west
corner of the building. Re-seat its complete incidence rings on the
existing dry survey. Neither the steps nor the walls are ground donors.
"""

from collections import defaultdict
from copy import deepcopy
from hashlib import sha256

import numpy as np
import shapely as sh
from admin_bed import panel
from claims import reservations
from entrance_bake import Passage
from game_relief import packed
from grade_surface import Grade
from lawn_faces import replace_sides
from scipy.spatial import Delaunay
from songshan_lawn import moves
from stair_paving import contact_cells
from street_clearance import constraints
from survey import ROOT, read

PAGE = "bf42f3f3bcc2ba45"
BLOCKS = ((PAGE, 11), (PAGE, 18), ("c36154ba7264d7cc", 2))
INDEX = ROOT / "engine/src/content/qilinBank.json"
SOURCE = "9798dfa93a11a5006999166cb93b458d117050b73f7ec9aa68fb2c60347413ad"

# All points here are integer mm. Existing child ordinals and the two
# crossing grass edges at z=-533 are retained, including their ends.
SPLITS = {2988: 3, 2990: 5, 2991: 5}
FIXED = {(18, i) for i in (*SPLITS, 2983, 2989)}
ENDPOINTS = {
    (11, 330): (2, 1, (1103500, -553000)),
    (2, 219): (0, 2, (1157300, -540300)),
}
# Shifts and returns are addressed by the ordinal of the starting corner.
# The three one-millimetre welds and 2985's upright cease to be needed.
# At the ends the existing returns follow the last segment of the same edge.
CHANGES = {
    10: {6: {}, 7: {}},
    11: {
        6: {i: ((-1,), None) for i in (8 * 3, 10 * 3 + 2, 13 * 3 + 1)},
        7: {
            330 * 3 + 1: ((24, -17), (24, 0)),
            382 * 3 + 2: ((-3, -19), (-3, 0)),
        },
    },
    18: {7: {2985 * 3 + 1: ((-106, 0), None)}},
    2: {7: {219 * 3 + 1: ((0, -9), (0, -9))}},
}
TURF = bytes.fromhex("99b76104")


def gather(site, spec, grade):
    """Bind the original corners, paint, tree children and prior fan splits."""
    if any(page in entry["pages"] for page, _ in BLOCKS for entry in reservations()):
        raise ValueError("protected Qilin frontage")
    colours = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r").reshape(
        -1, 12
    )
    decks, inks, targets = {}, {}, set()
    proof = []
    for key in BLOCKS:
        k = site.index[key]
        block = site.blocks[k]
        frame = site.frames[k]
        if frame[6] or block[2] != 0 or frame[4] not in (0.001, 0.002):
            raise ValueError("changed Qilin frame")
        rows = site.rows(k)
        data = site.faces[rows]
        xyz = np.rint(data["p"].astype(float) * 1000).astype("i8")
        palette = data["ink"].copy().view(">u4").ravel()
        active = np.isin(palette >> 8, [0x99B761, 0xAEAA99])
        x, y, z = xyz.transpose(2, 0, 1)
        front = (1088100 <= x) & (x <= 1157300) & (-540800 <= z) & (z <= -535900)
        turn = (1088000 <= x) & (x <= 1097800) & (-552900 <= z) & (z <= -540800)
        hits = (front | turn) & (abs(y - 1000 * grade(xyz / 1000)) > 35)
        # Sheet ends, split grass corners and the common foot of both
        # return faces. Also take the lower sheet when it is near grade.
        for u, v in (
            (1097800, -553000),
            (1103500, -535000),
            (1120800, -533600),
            (1126500, -535100),
            (1132300, -534500),
            (1124000, -533000),
        ):
            hits |= (x == u) & (z == v)
        hits &= active[:, None]
        targets.update(map(tuple, xyz[hits][:, ::2]))
        choose = hits.any(1)
        if key[1] == 11:
            # Close the fan around the original tree root (11112).
            choose[[0, 7]] = True
        previous = next((row for row in spec["fans"] if tuple(row[:2]) == key), None)
        split = {} if previous is None else {r[0]: r for r in previous[7]}
        proof.append([block, frame])
        for n in np.flatnonzero(choose):
            i = int(site.ids[rows][n])
            face = key[1], i
            ink = colours[rows][n].tolist()
            patch = xyz[n : n + 1]
            count = SPLITS.get(i) if key[1] == 18 else None
            if count:
                row = split.get(i)
                if (
                    not row
                    or len(row) != 3
                    or len(row[2]) != count * 9
                    or row[1] != site.local(k, patch / 1000).ravel().tolist()
                ):
                    raise ValueError("changed Qilin fan")
                patch = np.reshape(row[2], (-1, 3, 3)) * 2 + np.array(frame[1:4]) * 1000
            elif i in split:
                raise ValueError("occupied Qilin grass")
            if face in decks or not np.array_equal(
                colours[rows][n, :4], data[n]["ink"]
            ):
                raise ValueError("ambiguous Qilin owner")
            decks[face] = patch
            inks[face] = ink
            proof.append(
                [i, int(data[n]["face"]), xyz[n].tolist(), ink, patch.tolist()]
            )
    proof.append(sorted([list(map(int, p)) for p in targets]))
    stamp = sha256(packed(proof)).hexdigest()
    if stamp != SOURCE:
        raise ValueError("changed Qilin 54 contour " + stamp)
    return decks, inks, targets


def settle(old, targets, grade):
    """Respect both *existing* unsplit diagonals. The 2990/2991 fans
    have hanging nodes halfway and two fifths along those edges. The
    common endpoint must place both nodes exactly on the 2 mm lattice.
    """
    a = old[18, 2983][0, 2]
    b = old[18, 2990][0, 0]
    c = old[18, 2991][2, 2]
    wanted = grade(a[None] / 1000)[0] * 1000 - 6
    possible = [
        h
        for h in range(round(wanted) - 10, round(wanted) + 11)
        if h % 2 == 0 and (h + b[1]) % 4 == 0 and (3 * h + 2 * c[1]) % 10 == 0
    ]
    h = min(possible, key=lambda v: abs(v - wanted))
    special = {
        tuple(a[::2]): h,
        (1122650, -533300): (h + b[1]) // 2,
        (1121280, -533360): (3 * h + 2 * c[1]) // 5,
    }
    result = {}
    for key, deck in old.items():
        tri = deck.copy()
        levels = np.rint((grade(tri / 1000) - 0.006) * 500).astype(int) * 2
        for i, row in enumerate(tri):
            for j, p in enumerate(row):
                xz = tuple(p[::2])
                if xz in special:
                    p[1] = special[xz]
                elif xz in targets:
                    p[1] = levels[i, j]
        if np.max(abs(tri[:, :, 1] - deck[:, :, 1])) > 760:
            raise ValueError("excess Qilin displacement")
        result[key] = tri
    return result


def links(parts):
    index = defaultdict(list)
    for key, deck in parts.items():
        for tri in deck:
            for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
                index[tuple(sorted((tuple(a[::2]), tuple(b[::2]))))].append((key, a, b))
    return index


def boundary(index, grade):
    # Fixed exterior chords can run above or below the survey. Taper
    # their residual at the inner samples, without touching either lip
    # of an unrelated path or moving the root inserted by planting.
    ext = np.array(
        [
            items[0][1:]
            for items in index.values()
            if len(items) == 1 or any(row[0] in FIXED for row in items)
        ]
    )
    v = ext[:, 1] - ext[:, 0]
    length = np.sum(v[:, ::2] ** 2, axis=1)

    def sample(pts):
        goal = grade(pts / 1000) * 1000 - 6
        offset = pts[:, None, ::2] - ext[None, :, 0, ::2]
        u = np.clip(np.einsum("nkj,kj->nk", offset, v[:, ::2]) / length, 0.0, 1.0)
        d2 = np.sum((offset - u[:, :, None] * v[:, ::2]) ** 2, axis=2)
        i = np.arange(len(pts))
        k = d2.argmin(1)
        d = np.sqrt(d2[i, k])
        point = ext[k, 0] + v[k] * u[i, k, None]
        dy = point[:, 1] - grade(point / 1000) * 1000 + 6
        width = np.clip(abs(dy) * 1.4, 155.0, 650.0)
        return goal + dy * np.maximum(1.0 - d / width, 0.0)

    return sample


def stations(a, b, sample):
    """Only integer steps on the common chord. Keep added children paired."""
    n = np.gcd.reduce(abs(b[::2] - a[::2])) // 2
    if n < 3:
        return
    ticks = np.arange(n + 1)
    step = np.linalg.norm(b[::2] - a[::2]) / n
    nodes = a + (b - a) * ticks[:, None] / n
    eligible = np.flatnonzero((ticks * step >= 80) & ((n - ticks) * step >= 80))
    sub = eligible[:: max(1, int(10.0 / step))]
    if not len(sub):
        return
    heights = sample(nodes[sub])
    if np.max(abs(heights - nodes[sub, 1])) < 25:
        return
    nodes[sub, 1] = np.rint(heights / 2) * 2
    ids = [0, n]
    for _ in range(12):
        error = abs(np.interp(sub, ids, nodes[ids, 1]) - nodes[sub, 1])
        error[np.min(abs(sub[:, None] - ids), axis=1) * step < 80] = 0
        if error.max() < 25:
            break
        ids = sorted([*ids, int(sub[error.argmax()])])
    if len(ids) % 2:
        k = np.diff(ids).argmax()
        m = (ids[k + 1] + ids[k]) // 2
        if (m - ids[k]) * step < 50:
            return
        ids.insert(k + 1, m)
        nodes[m, 1] = np.rint(sample(nodes[m : m + 1])[0] / 2) * 2
    if len(ids) > 2:
        return np.rint(nodes[ids[1:-1]]).astype("i8")


def breaks(index, sample):
    result = {}
    for line, items in index.items():
        if len(items) != 2 or any(row[0] in FIXED for row in items):
            continue
        _, a, b = items[0]
        knots = stations(*sorted((a, b), key=lambda p: tuple(p[::2])), sample)
        if knots is not None:
            result[line] = knots
    return result


def interior(tri, points, cells, sample):
    zone = sh.Polygon(tri[:, ::2]).buffer(-70)
    for _ in range(12):
        if len(points) > 3:
            uv = points[:, ::2] - points[0, ::2]
            ids = Delaunay(uv @ np.array([[1000, 0], [1, 1000]])).simplices[:, ::-1]
            ordered = np.take_along_axis(
                ids, (ids.argmin(1)[:, None] + np.arange(3)) % 3, axis=1
            )
            row = points[sorted(ordered.tolist())]
        else:
            row = tri[None]
        xz, err, _ = constraints(cells, row / 1000)
        eligible = np.flatnonzero(
            (abs(err) > 0.025) & sh.contains_xy(zone, *(xz.T * 1000))
        )
        extra = []
        for j in eligible[np.argsort(-abs(err[eligible]), kind="stable")]:
            x = np.rint(xz[j] * 500).astype(int) * 2
            if np.linalg.norm(points[:, ::2] - x, axis=1).min() < 100:
                continue
            if extra and np.linalg.norm(np.array(extra) - x, axis=1).min() < 150:
                continue
            extra.append(x)
            if len(extra) >= 5:
                break
        if not extra:
            return row
        new = np.c_[
            np.array(extra)[:, 0], np.zeros(len(extra), int), np.array(extra)[:, 1]
        ]
        new[:, 1] = np.rint(sample(new) / 2).astype(int) * 2
        points = np.vstack([points, new])
    raise ValueError("unresolved Qilin interior")


def build(parts, grade, endpoints=ENDPOINTS):
    index = links(parts)
    sample = boundary(index, grade)
    knots = breaks(index, sample)
    support = contact_cells(grade, np.vstack(list(parts.values())) / 1000)
    tree = sh.STRtree(sh.polygons(support[:, :, ::2]))
    result = {}
    for key, deck in parts.items():
        if key in FIXED:
            result[key] = deck
            continue
        (a,) = deck
        ids = tree.query(sh.Polygon(a[:, ::2] / 1000), predicate="intersects")
        points = [a]
        for u, v in zip(a, np.roll(a, -1, axis=0), strict=True):
            line = tuple(sorted((tuple(u[::2]), tuple(v[::2]))))
            if line in knots:
                points.append(knots[line])
        row = interior(a, np.vstack(points), support[ids], sample)
        if key in endpoints:
            # The original edge must still be on the first child.
            axis, corner, xz = endpoints[key]
            for i, j in zip(*np.nonzero((row[:, :, ::2] == xz).all(2)), strict=True):
                if (
                    row[i, (j + 1 if corner == 1 else j - 1) % 3, axis]
                    == row[i, j, axis]
                ):
                    row[i] = np.roll(row[i], corner - j, axis=0)
                    row[[0, i]] = row[[i, 0]]
                    break
            else:
                raise ValueError("missing Qilin end return")
        result[key] = row
    return result, len(knots)


def check_links(old, new):
    """Check every paired station and the whole unsplit exterior.

    The two ends have a previously signed return and the two diagonals
    have one intermediate station on just *one* of their two sides.
    """
    original = links(old)
    revised = links(new)
    if {k for k, v in original.items() if len(v) == 1} != {
        k for k, v in revised.items() if len(v) == 1
    }:
        raise ValueError("changed Qilin perimeter")
    hanging = defaultdict(list)
    ends = set()
    for key, items in revised.items():
        if len(items) == 1:
            face, a, b = items[0]
            if np.array_equal([a, b], original[key][0][1:]):
                continue
            if face not in ((18, 2990), (18, 2991)):
                raise ValueError("moved Qilin perimeter")
            hanging[face].append((a, b))
            continue
        if len(items) != 2:
            raise ValueError("overlapping Qilin apron")
        i, a, b = items[0]
        j, c, d = items[1]
        if np.array_equal([a, b], [d, c]):
            continue
        if i not in ENDPOINTS:
            i, j, a, b, c, d = j, i, c, d, a, b
        if (
            i not in ENDPOINTS
            or i in ends
            or not np.array_equal(new[i][0, 1:], [a, b])
            or not np.array_equal([a[::2], b[::2]], [d[::2], c[::2]])
            or not np.array_equal(
                [d[1] - a[1], c[1] - b[1]], [24, 0] if i[0] == 11 else [0, -18]
            )
        ):
            raise ValueError("unpaired Qilin return")
        ends.add(i)
    if ends != ENDPOINTS.keys() or hanging.keys() != {(18, 2990), (18, 2991)}:
        raise ValueError("missing Qilin return")
    for edges in hanging.values():
        (a, b), (c, d), (e, f) = sorted(
            edges, key=lambda v: -np.linalg.norm(v[0] - v[1])
        )
        if not np.array_equal(c, b):
            c, d, e, f = e, f, c, d
        if not np.array_equal([c, d, f], [b, e, a]) or np.cross(b - a, d - a).any():
            raise ValueError("detached Qilin diagonal")


def verify_footprints(old, new):
    area = 0.0
    for key, faces in new.items():
        p = sh.polygons(faces[:, :, ::2])
        scope = sh.union_all(sh.polygons(old[key][:, :, ::2]))
        normal = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
        if (
            len(faces) % 2 == 0
            or len(faces) > 127
            or np.any(np.hypot(normal[:, 0], normal[:, 2]) >= 1.6 * normal[:, 1])
            or sh.area(p).sum() != scope.area
            or not sh.union_all(p).equals(scope)
        ):
            raise ValueError(f"changed Qilin footprint at {key}")
        area += scope.area / 1e6
    return area


def verify(old, new, grade):
    area = verify_footprints(old, new)
    check_links(old, new)
    # Evaluate both triangulations at their actual intersection vertices.
    # Unchanged outer chords at the opposite drive are outside the frontage.
    deck = np.vstack(list(new.values())) / 1000
    pt, error, _ = constraints(contact_cells(grade, deck), deck)
    x, z = pt.T
    street = (z <= -535.4) & (z >= -541)
    front = (x >= 1120) & (x <= 1133) & (z >= -538) & (z <= -533.6)
    peak = float(abs(error[street | front]).max())
    if peak > 0.042 or abs(area - 808.06) > 0.00001:
        raise ValueError("unsupported Qilin frontage")
    return round(peak, 6)


def weight(ink, raw, data):
    # Match pavingBed.edgeWeights before groundEdges hashes the first
    # swatch of the edited face. JS rounds ties towards positive infinity.
    a, b, c = ink[3::4]
    if min(a, b, c) < 100 or max(a, b, c) > 103:
        raise ValueError("changed Qilin edge weight")
    x, _, z, u, _, v, w, _, h = raw
    u, v, w, h = u - x, v - z, w - x, h - z
    dx, dz = data[0] - x, data[2] - z
    d = u * h - v * w
    n = (b - a) * (dx * h - dz * w) + (c - a) * (dz * u - dx * v)
    return a + (2 * n + d) // (2 * d)


def commit(site, spec, new, inks, lane):
    marks, verge = [], []
    rows = {}
    for key in (*BLOCKS, (PAGE, 10)):
        slot = site.index[key]
        page, part, tier, first, size, _ = site.blocks[slot]
        count = site.frames[slot][5]
        prior = next((r for r in spec["fans"] if tuple(r[:2]) == key), None)
        fan = deepcopy(prior or [page, part, first, size, count, 0, [], []])
        old = next(r for r in spec["groundEdges"] if tuple(r[:2]) == key)
        edge = deepcopy(old)
        if (
            tier
            or fan[2:5] != [first, size, count]
            or edge[2:5] != [first, size, count + fan[5]]
            or any((r["page"], r["chunk"]) == key for r in spec["entries"]["blocks"])
        ):
            raise ValueError("changed Qilin ownership")
        existing = {r[0]: r for r in fan[7]}
        patch = {i: tri for (c, i), tri in new.items() if c == part}
        if any(n // 8 in patch for n in fan[6]):
            raise ValueError("occupied Qilin turf")
        for column, changes in CHANGES[part].items():
            found = {
                int(n) for n, *_ in moves(edge[column], column - 4) if n // 3 in patch
            }
            if found != changes.keys():
                raise ValueError("unbound Qilin edges")
        before = fan[5]
        stone, lane_stone = [], []
        blend = {}
        # Append the adjacent 55 lane after all previously addressed
        # children of 54. Both sheets share chunk 11 but sign separately.
        for i in sorted(patch, key=lambda n: ((part, n) in lane, n)):
            tri = patch[i]
            _, n = site.face((page, part, first, i), derived=i >= size)
            raw, _ = site.sample(slot, n)
            local = site.local(slot, tri / 1000)
            step = round(site.frames[slot][4] * 1000)
            origin = np.array(site.frames[slot][1:4]) * 1000
            if not np.array_equal(origin + local * step, tri):
                raise ValueError("unrepresentable Qilin child")
            data = local.ravel().tolist()
            if i in existing:
                prior_edit = existing[i]
                if len(prior_edit[2]) != len(data):
                    raise ValueError("changed Qilin child addresses")
                prior_edit[2] = data
            elif raw != data:
                fan[7].append([i, raw, data])
                fan[5] += len(tri) - 1
            ink = inks[part, i]
            if bytes(ink[:4]) != TURF and raw != data:
                owner = lane_stone if (part, i) in lane else stone
                owner.append((i, ink, raw, data))
                if (part, i) in ENDPOINTS or (part, i) == (11, 382):
                    blend[i] = weight(ink, raw, data)
        if key in BLOCKS:
            marks.append([page, part, first, size, *panel(stone)])
        if lane_stone:
            verge.append([page, part, first, size, *panel(lane_stone)])
        edge[4] += fan[5] - before
        replace_sides(
            site, slot, edge, {i: p * 2 for i, p in patch.items()}, CHANGES[part], blend
        )
        rows[key] = prior, fan, old, edge
    if marks != read(INDEX) or verge != read(INDEX.with_name("qilinLane.json")):
        raise ValueError("changed Qilin paving panels")
    for prior, fan, old, edge in rows.values():
        if prior is not None:
            prior[:] = fan
        else:
            spec["fans"].append(fan)
        old[:] = edge


def fit_bank(mesh, spec):
    site = Passage(mesh)
    f = site.meta["frame"]
    grade = Grade(mesh, f, site.grid.reshape(f["rows"], f["cols"]))
    before, inks, targets = gather(site, spec, grade)
    after, stations = build(settle(before, targets, grade), grade)
    peak = verify(before, after, grade)
    root = np.rint(site.forest[11112, :3].astype(float) * 1000).astype(int)
    if not np.array_equal(root, [1095100, -14890, -534800]) or any(
        not np.any((after[11, i] == [root[0], root[1] + 11, root[2]]).all(2))
        for i in (7, 1384, 1385)
    ):
        raise ValueError("Qilin root no longer seated")
    from qilin_lane import prepare

    lane, paint, detail = prepare(site, grade)
    if lane.keys() & after.keys():
        raise ValueError("overlapping Qilin frontages")
    commit(site, spec, after | lane, inks | paint, lane)
    return {
        "corners": len(targets),
        "parents": len(before),
        "refined": stations,
        "added": sum(len(v) - len(before[k]) for k, v in after.items()),
        "maxFrontageErrorM": peak,
        "lane": detail,
        "source": SOURCE,
    }
