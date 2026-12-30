# SPDX-License-Identifier: GPL-3.0-only
"""Re-seat verified long paving chords on the same bed as feet and wheels.

This pass only consumes the pre-rim seam survey, after stalls, road grades,
tree fans and other owned edge edits. Keep every projected footprint, page,
colour and parent. Do not change the collider to match a sunken visual.
"""

import itertools
from collections import defaultdict
from hashlib import sha256
from math import gcd
from pathlib import Path

import numpy as np
import shapely as sh
from game_relief import FACES, packed
from paving_diagonals import ALTERNATE, stable_faces
from rim_geometry import SCALE, Unbound
from scipy.spatial import Delaunay
from survey import read

CATALOGUE = Path(__file__).with_name("paving_profiles.json")
TAG = 0x50524631


def stamp(value):
    result = 2166136261
    for byte in packed(value):
        result = (result ^ byte) * 16777619 & 0xFFFFFFFF
    return result


def inventory(scene, keys):
    from ground_rims import Tape

    rows = read(scene / "visible.json")
    frames = read(scene / "fragment-frames.json")["frames"]
    wanted = defaultdict(set)
    for page, chunk, face in keys:
        wanted[page, chunk].add(face)
    mm = np.memmap(scene / "visible.bin", mode="r", dtype=FACES)
    ids = np.memmap(scene / "ordinals.u32", mode="r", dtype="<u4")
    ink = np.memmap(scene / "corners.bin", mode="r", dtype="u1").reshape(-1, 12)
    ends = np.cumsum([r[-1] for r in rows])
    if len(mm) != len(ids) or len(ids) != len(ink) or ends[-1] != len(mm):
        raise Unbound("incomplete paving survey")
    selected = {}
    for i, row in enumerate(rows):
        page, k, lod, _, count, n = row
        faces = wanted.pop((page, k), None)
        if not faces:
            continue
        first = ends[i] - n
        at = np.flatnonzero(np.isin(ids[first : ends[i]], list(faces))) + first
        if (
            len(at) != len(faces)
            or lod not in (0, 1)
            or frames[i][6]
            or frames[i][4] not in (0.0005, 0.001, 0.002)
            or frames[i][0] != count
            or any(f < 0 or f >= count for f in faces)
            or not np.array_equal(ids[at], mm["face"][at])
        ):
            raise Unbound(f"changed paving source {page}/{k} ({len(at)}/{len(faces)})")
        selected.update({(page, k, int(ids[j])): j for j in at})
    if wanted or set(keys) != set(selected) or len(keys) != len(selected):
        raise Unbound("missing or occupied paving page")
    take = np.array([selected[key] for key in keys])
    data = {
        "p": mm["p"][take],
        "ink": ink[take],
        "parent": ids[take],
        "order": ids[take],
        "chunk": ends.searchsorted(take, "right"),
    }
    tape = Tape(scene, rows, frames, [], data)
    if not np.array_equal((tape.p / SCALE).astype("<f4"), data["p"]):
        raise Unbound("non-native paving lattice")
    if not np.array_equal(mm["ink"][take], tape.paint[:, :4]):
        raise Unbound("inconsistent paving paint")
    tape.lips = lips(tape, mm, ends)
    tape.seams = {}
    return tape


def normal(xz):
    a, b = xz[..., 1, :] - xz[..., 0, :], xz[..., 2, :] - xz[..., 0, :]
    return a[..., 1] * b[..., 0] - a[..., 0] * b[..., 1]


def station(a, b):
    return tuple(sorted((tuple(a[::2]), tuple(b[::2]))))


def ring(tape, indices):
    corners = {}
    incident = defaultdict(list)
    for i in indices:
        p = tape.p[i]
        for a, b in zip(p, p[[1, 2, 0]], strict=True):
            key = tuple(a[::2])
            lo, hi = corners.get(key, (a[1], a[1]))
            lo, hi = min(lo, a[1]), max(hi, a[1])
            if hi - lo > 80:
                raise Unbound("multiple pavement levels at one station")
            corners[key] = (lo, hi)
            k = station(a, b)
            sign = 1 if tuple(a[::2]) == k[0] else -1
            owners = incident[k]
            if len(owners) > 1 or sign in owners:
                raise Unbound("overlapping pavement owners")
            owners.append(sign)
    return {k: v[1] for k, v in corners.items()}, incident


def profile(target, old, xz, box):
    reach = np.maximum(np.asarray(box[:2]) * SCALE - xz, xz - np.asarray(box[2:]) * SCALE).max(axis=1)
    weight = np.clip(1 - reach / (1.35 * SCALE), 0, 1)
    return old + weight * np.maximum(0, target + 6 - old)


def reduce_stations(t, level):
    """Keep real changes of grade, not every .5 m cut of a flat segment."""
    keep = [0, len(t) - 1]
    stack = [(0, len(t) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        interp = level[a] + (level[b] - level[a]) * (t[a + 1 : b] - t[a]) / (t[b] - t[a])
        errors = np.abs(interp - level[a + 1 : b])
        if errors.max() > 3:
            cut = int(errors.argmax()) + a + 1
            keep.append(cut)
            stack.extend([(a, cut), (cut, b)])
    return sorted(keep)


def covered_crossings(tape, ids, unit, incident):
    """A fine return can cross between two coarse, jointly replaced tops.

    Keep that old wall exactly where it is. Only an interior, opposed pair
    can cover it, and only if the wall reproduces both old chords. Exterior
    boundaries must still hit every original station on the common lattice.
    """
    hidden = {
        key
        for key, uses in incident.items()
        if len(uses) == 2 and any(x % unit for mark in tape.junctions.get(key, {}) for x in mark)
    }
    if not hidden:
        return hidden, set()
    chords = defaultdict(list)
    for i in ids:
        p = tape.p[i]
        for a, b in zip(p, p[[1, 2, 0]], strict=True):
            key = station(a, b)
            chords[key].append((a[1], b[1]) if tuple(a[::2]) == key[0] else (b[1], a[1]))
    for key in hidden:
        a, b = sorted(chords[key])
        limits = ((a[0], b[0]), (b[1], a[1]))
        left, right = b[0] - a[0], a[1] - b[1]
        marks = tape.junctions[key]
        if min(left, right) <= 0 or tape.lips.get(key) != limits or len(marks) != 1 or key in tape.seams:
            raise Unbound("unpaired paving crossover")
        # Bind the measured knot to the intersection rounded in half-mm
        # ticks. The new edge interpolates the higher endpoint at each end,
        # so the whole old return, including the knot, must lie below it.
        xz, y = next(iter(marks.items()))
        denominator = left + right
        u, v = (np.array([*point, h]) for point, h in zip(key, a, strict=True))
        error = denominator * np.array([*xz, y]) - (right * u + left * v)
        axis = 0 if u[0] != v[0] else 1
        length, distance = v[axis] - u[axis], xz[axis] - u[axis]
        if (
            np.any(2 * abs(error) > denominator)
            or not 0 < distance < length
            or (y - b[0]) * length >= (a[1] - b[0]) * distance
        ):
            raise Unbound("changed paving crossover")
    # At a joined corner the taller stone controls the endpoint, not
    # the entire adjoining, continuous asphalt chord.
    ends = {v for key in hidden for v in key}
    tapers = {
        key
        for key, pair in chords.items()
        if len(pair) == 2 and pair[0] == pair[1]
        and key not in tape.lips and key not in tape.seams and ends.intersection(key)
    }
    return hidden, tapers


def triangulate(p, unit, tape, box, corners, crossings, block):
    # Integer half millimetres. Subdivide an undirected edge once, with
    # identical stations for both incident triangles, even across pages.
    boundary = []
    elevations = []
    edges = []
    hidden, tapers = crossings
    for a, b in zip(p, p[[1, 2, 0]], strict=True):
        reverse = tuple(b[::2]) < tuple(a[::2])
        lo, hi = (b, a) if reverse else (a, b)
        dx, dz = (hi - lo)[::2]
        m = gcd(int(dx), int(dz)) // unit
        if m < 1 or dx % unit or dz % unit:
            raise Unbound("invalid paving edge lattice")
        # Intersection stations at both axes and the diagonal of the
        # contact triangulation. Snap along the native edge, never in X or
        # Z separately. Keep only real changes of the contact plane later.
        seq = {0, m}
        for u, v in ((lo[0], hi[0]), (lo[2], hi[2]), (lo[0] + lo[2], hi[0] + hi[2])):
            for point in range((int(min(u, v)) // 1000 + 1) * 1000, int(max(u, v)), 1000):
                seq.add(round((point - u) * m / (v - u)))
        reserved = set()
        step = (hi - lo)[::2] // m
        axis = 0 if step[0] else 1
        line = station(a, b)
        knots = () if line in hidden else tape.junctions.get(line, {})
        for mark in (*tape.seams.get(line, {}), *knots):
            at = (mark[axis] - lo[axis * 2]) // step[axis]
            if tuple(lo[::2] + step * at) != mark:
                raise Unbound("adjacent rim station off lattice")
            reserved.add(int(at))
        t = np.array(sorted(seq | reserved), dtype="i8")
        points = lo[::2] + np.outer(t, (hi - lo)[::2] // m)
        left, right = (corners[k] for k in station(a, b))
        yref = (left * (m - t) + right * t) / m
        if line in tapers:
            s = t[1:-1]
            yref[1:-1] = (lo[1] * (m - s) + hi[1] * s) / m
        elevation = profile(tape.bed(points), yref, points, box)
        keep = sorted(set(reduce_stations(t, elevation)) | set(t.searchsorted(list(reserved))))
        t, points, elevation = t[keep], points[keep], elevation[keep]
        begin = len(boundary)
        boundary.extend((points[::-1] if reverse else points)[:-1])
        elevations.extend((elevation[::-1] if reverse else elevation)[:-1])
        edges.append(np.arange(begin, begin + len(t)))
    edges[-1][-1] = 0
    xz = np.array(boundary)
    shape = sh.Polygon(p[:, ::2])
    if shape.area > 64 * SCALE**2 or np.ptp(xz, axis=0).max() > 18 * SCALE:
        raise Unbound("outsize paving profile")
    if shape.area > 0.09 * SCALE**2:
        x, z, u, v = map(int, shape.bounds)
        grid = np.mgrid[x // 1000 * 1000 : u : 1000, z // 1000 * 1000 : v : 1000].reshape(2, -1).T
        centre = sh.contains_xy(shape.buffer(-110), *grid.T)
        xz = np.vstack([xz, grid[centre]])
    if len(xz) == 3:
        return xz, np.array([[0, 1, 2]]), edges, elevations
    path = Delaunay(xz - xz.min(0)).simplices[:, ::-1]
    area = normal(xz[path])
    if (area <= 0).any() or area.sum() != normal(p[:, ::2]) or len(np.unique(path)) != len(xz):
        raise Unbound("incomplete paving tessellation")
    frame = tape.frames[block]
    origin = np.rint(np.asarray(frame[1:4:2]) * SCALE).astype("i8")
    step = round(frame[4] * SCALE)
    if np.any((xz - origin) % step):
        raise Unbound("paving vertex off page grid")
    alternate = ALTERNATE.get(tuple(tape.rows[block][:2]), ())
    path = stable_faces((xz - origin) // step, path, alternate)
    path = np.take_along_axis(path, (path.argmin(1)[:, None] + np.arange(3)) % 3, axis=1)
    return xz, np.array(sorted(path.tolist())), edges, elevations


def lips(tape, mm, ends):
    # Bind old walls by their full 3D profiles. Two edges can exchange
    # which one is higher. In that case the old wall is two triangles
    # that meet at a single station rather than a rectangular strip.
    found = defaultdict(list)
    targets = defaultdict(set)
    for p in tape.p:
        for a, b in zip(p, p[[1, 2, 0]], strict=True):
            targets[sight(a[::2], b[::2])].add(station(a, b))
    for i in np.unique(tape.chunk):
        start = ends[i] - tape.rows[i][-1]
        p = np.rint(mm["p"][start : ends[i]].astype(float) * SCALE).astype("i8")
        for f in p[normal(p[:, :, ::2]) == 0]:
            points = sorted(set(map(tuple, f[:, ::2])))
            if len(points) != 2:
                continue
            left, right = points
            for a, b in targets.get(sight(np.array(left), np.array(right)), ()):
                if a <= left < right <= b:
                    found[a, b].append(f)
    result = {}
    tape.junctions = {}
    for k, faces in found.items():
        walls = np.asarray(faces)
        pts = walls.reshape(-1, 3)
        positions = sorted(set(map(tuple, pts[:, ::2])))
        if positions[0] != k[0] or positions[-1] != k[-1]:
            raise Unbound("partial native paving return")
        levels = [pts[(pts[:, ::2] == v).all(1), 1] for v in positions]
        ax = 0 if k[0][0] != k[1][0] else 2
        projected = walls[:, :, [ax, 1]]
        width = np.diff(np.array(positions)[:, ax // 2])
        thickness = np.array([np.ptp(a) for a in levels])
        if abs(normal(projected)).sum() != width @ (thickness[1:] + thickness[:-1]):
            raise Unbound("ambiguous prior paving returns")
        if len(positions) > 2:
            if any(thickness[1:-1]):
                raise Unbound("multiple native paving steps")
            tape.junctions[k] = {u: z[0] for u, z in zip(positions[1:-1], levels[1:-1], strict=True)}
        result[k] = tuple((np.min(a), np.max(a)) for a in (levels[0], levels[-1]))
    return result


def return_base(tape, ids, corners, incident):
    floors = {}
    for i in ids:
        p = tape.p[i]
        for a, b in zip(p, p[[1, 2, 0]], strict=True):
            key = station(a, b)
            if len(incident[key]) > 1:
                continue
            for pt in (a, b):
                u = tuple(pt[::2])
                y = pt[1]
                floor = y
                if key in tape.lips:
                    lo, hi = tape.lips[key][int(u == key[1])]
                    if lo <= y <= hi:
                        # Continue from the *top* of the old wall. Weld
                        # that station on every touching top, too.
                        floor = hi
                        corners[u] = max(corners[u], hi)
                    elif y < lo:
                        raise Unbound("unrelated wall over paving")
                floors[key, u] = floor
    return floors


def sight(a, b):
    dx, dz = map(int, b - a)
    n = gcd(dx, dz)
    if dx < 0 or dx == 0 and dz < 0:
        n = -n
    ux, uz = dx // n, dz // n
    return ux, uz, ux * a[1] - uz * a[0]


def occupied(tape, edits):
    """Collect previous additive walls, including those on another LOD.
    Reuse their whole closed interval instead of drawing a second side
    through the neighbour. No changes to pre-existing signed commands.
    """
    targets = defaultdict(set)
    for p in tape.p:
        for a, b in zip(p, p[[1, 2, 0]], strict=True):
            targets[sight(a[::2], b[::2])].add(station(a, b))
    blocks = {tuple(r[:2]): i for i, r in enumerate(tape.rows)}
    spans = defaultdict(list)
    for page, k, _, _, _, unit, commands in edits:
        fr = tape.frames[blocks[page, k]]
        origin = np.rint(np.array(fr[1:4]) * SCALE).astype("i8")
        for _, _, _, xyz in commands:
            p = np.array(xyz).reshape(-1, 3, 3) * (unit // 500) + origin
            for f in p[normal(p[:, :, ::2]) == 0]:
                ends = sorted(set(map(tuple, f[:, ::2])))
                if len(ends) != 2:
                    continue
                a, b = ends
                for left, right in targets.get(sight(np.array(a), np.array(b)), ()):
                    if left <= a < b <= right:
                        spans[(left, right), a, b].append(f)
    seams = defaultdict(dict)
    for (edge, a, b), walls in spans.items():
        tri = np.asarray(walls)
        ax = 0 if a[0] != b[0] else 2
        pts = tri.reshape(-1, 3)
        levels = [pts[(pts[:, ::2] == xz).all(1), 1] for xz in (a, b)]
        height = sum(np.ptp(v) for v in levels)
        if not height:
            continue
        if abs(normal(tri[:, :, [ax, 1]])).sum() != height * abs(a[ax // 2] - b[ax // 2]):
            raise Unbound("incomplete adjacent paving wall")
        if edge in seams:
            raise Unbound("multiple adjacent paving spans")
        seams[edge] = {p: (int(v.min()), int(v.max())) for p, v in zip([a, b], levels, strict=True)}
    return seams


def exposed(points, low, limits):
    if not limits:
        return skirt(points, low)
    marks = [i for i, p in enumerate(points) if tuple(p[::2]) in limits]
    if len(marks) != 2:
        raise Unbound("unbound adjacent wall")
    a, b = marks
    left, right = [limits[tuple(points[j, ::2])] for j in marks]
    # All extrema occur at interval endpoints. A reused wall must fill
    # the complete side; a mere crossing of the supporting line is not
    # evidence of coverage.
    axis = 0 if points[a, 0] != points[b, 0] else 2
    distances = abs(points[a : b + 1, axis] - points[a, axis])
    length = distances[-1]
    lo, hi = np.outer(length - distances, left).T + np.outer(distances, right).T
    h = points[a : b + 1, 1] * length
    if np.any(h < lo) or np.any(h > hi) and np.any(h < hi):
        raise Unbound("paving crosses an adjacent wall")
    faces = []
    if np.any(h > hi):
        faces.extend(skirt(points[a : b + 1], (left[1], right[1])))
    if a:
        faces.extend(skirt(points[: a + 1], (low[0], left[0])))
    if b + 1 < len(points):
        faces.extend(skirt(points[b:], (right[0], low[1])))
    return faces


def skirt(points, low):
    """The original chord stays a single edge. Rounding intermediate
    ordinates down would create duplicate walls; rounding up leaves cracks.
    Triangulate the vertical strip in its own exact integer plane instead.
    """
    axis = 0 if abs(points[-1, 0] - points[0, 0]) >= abs(points[-1, 2] - points[0, 2]) else 2
    u = points[:, axis] - points[0, axis]
    u = u if u[-1] > 0 else -u
    delta = (points[:, 1] - low[0]) * u[-1] - (low[1] - low[0]) * u
    if np.any(delta < 0) or np.any(np.diff(u) <= 0):
        raise Unbound("inverted paving return")
    splits = np.unique(np.r_[0, np.flatnonzero(delta == 0), len(points) - 1])
    out = []
    for i, j in itertools.pairwise(splits):
        if not delta[i : j + 1].any():
            continue
        ring = list(points[i : j + 1])
        if delta[j]:
            ring.append([*points[j, :1], low[1], points[j, 2]])
        if delta[i]:
            ring.append([*points[i, :1], low[0], points[i, 2]])
        vertices = {(int(x[axis]), int(x[1])): tuple(map(int, x)) for x in ring}
        shape = sh.Polygon(list(vertices))
        if not shape.area or not shape.is_valid:
            raise Unbound("crossed paving return")
        tris = sh.get_parts(sh.constrained_delaunay_triangles(shape))
        if sh.area(tris).sum() != shape.area:
            raise Unbound("incomplete paving return")
        for tri in tris:
            face = [vertices[tuple(v)] for v in sh.get_coordinates(tri)[:-1]]
            if (points[-1, axis] > points[0, axis]) != bool(sh.is_ccw(tri.exterior)):
                face.reverse()
            k = face.index(min(face))
            out.append(face[k:] + face[:k])
    return sorted(out)


def panel(tape, i, q, box, corners, crossings):
    p = tape.p[i]
    xz, path, edges, elev = triangulate(p, q, tape, box, corners, crossings, tape.chunk[i])
    target = tape.bed(xz)
    n = np.cross(p[1] - p[0], p[2] - p[0])
    y = p[0, 1] - (xz - p[0, ::2]) @ n[::2] / n[1]
    desired = profile(target, y, xz, box)
    desired[: len(elev)] = elev
    height = np.ceil(desired / q - 1.0e-9).astype("i8") * q
    if max(height - y) > 500 or max(y - target) > 160:
        raise Unbound(
            f"unsafe paving level {tape.rows[tape.chunk[i]][:2]} {tape.parent[i]} {max(height - y) / 2} {max(y - target) / 2}"
        )
    pts = np.column_stack((xz[:, 0], height, xz[:, 1]))
    return pts, path, edges


def ledger(tape, ids):
    records = []
    for i in ids:
        b = tape.chunk[i]
        records.append(
            [
                *tape.rows[b][:5],
                tape.frames[b][1:5],
                int(tape.order[i]),
                tape.p[i].tolist(),
                tape.paint[i].tolist(),
            ]
        )
    return sha256(packed(records)).hexdigest()


def patches(tape, ids, box):
    from ground_rims import ROAD, STONE

    q = max(round(tape.frames[tape.chunk[i]][4] * SCALE) for i in ids)
    if (
        len(box) != 4
        or not np.isfinite(box).all()
        or not (0 < box[2] - box[0] < 26 and 0 < box[3] - box[1] < 26)
    ):
        raise Unbound("invalid paving work area")
    # Refuse to use two partially overlapping faces as a single street.
    shapes = sh.polygons(tape.p[ids][:, :, ::2])
    j, k = sh.STRtree(shapes).query(shapes, predicate="intersects")
    keep = j < k
    if (sh.area(sh.intersection(shapes[j[keep]], shapes[k[keep]])) > 0).any():
        raise Unbound("overlapping pavement footprints")
    corners, incident = ring(tape, ids)
    floors = return_base(tape, ids, corners, incident)
    crossings = covered_crossings(tape, ids, q, incident)
    for i in ids:
        k = tape.chunk[i]
        page, chunk, _, _, _, _ = tape.rows[k]
        p = tape.p[i]
        if (
            page in tape.reserved
            or len(tape.zones.query(sh.Polygon(p[:, ::2]), predicate="intersects"))
            or tape.normal[i, 1] <= 0
            or tape.colour[i] not in ROAD + STONE
            or tape.colour[i] == 0xB3AB9200
            or np.any(p[:, ::2] % q)
        ):
            raise Unbound(f"invalid or reserved paving surface {page}/{chunk}/{tape.order[i]}")
        ink = tape.paint[i].reshape(3, 4)
        if not np.all(ink == ink[0]) and not (
            np.all(ink[:, :3] == [174, 170, 153]) and np.all((ink[:, 3] >= 100) & (ink[:, 3] <= 103))
        ):
            raise Unbound("unsupported paving blend")
        pts, path, edges = panel(tape, i, q, box, corners, crossings)
        top = pts[path]
        faces = top.tolist()
        for j, indices in enumerate(edges):
            if len(incident[station(p[j], p[(j + 1) % 3])]) == 1:
                a, b = p[j], p[(j + 1) % 3]
                edge = station(a, b)
                floor = [floors[edge, tuple(s[::2])] for s in (a, b)]
                if edge in tape.junctions:
                    if edge in tape.seams:
                        raise Unbound("competing side coverage")
                    breaks = tape.junctions[edge]
                    span = pts[indices]
                    cuts = [j for j, pt in enumerate(span) if tuple(pt[::2]) in breaks]
                    heights = [floor[0], *[breaks[tuple(span[j, ::2])] for j in cuts], floor[1]]
                    cuts = [0, *cuts, len(span) - 1]
                    if len(cuts) != len(breaks) + 2:
                        raise Unbound("missing old wall station")
                    for j, (u, v) in enumerate(itertools.pairwise(cuts)):
                        faces.extend(skirt(span[u : v + 1], heights[j : j + 2]))
                else:
                    faces.extend(exposed(pts[indices], floor, tape.seams.get(edge)))
        if not 0 < len(faces) <= 512:
            raise Unbound("excessive paving profile")
        if not sh.intersects(sh.box(*box).buffer(1.35), sh.Polygon(p[:, ::2] / SCALE)):
            raise Unbound("paving owner outside its survey")
        frame = tape.frames[k]
        origin = np.array(frame[1:4]) * SCALE
        step = round(frame[4] * SCALE)
        vertices = np.asarray(faces) - origin
        local = (vertices // step).astype("i8")
        if (vertices != local * step).any() or local.min() < -32768 or local.max() > 32767:
            raise Unbound("paving profile outside its stream frame")
        tape.patches[k][i] = local.ravel().tolist()


def merge(edits, additions):
    table = {(r[0], r[1]): r for r in edits}
    for new in additions:
        key = tuple(new[:2])
        old = table.get(key)
        if old is None:
            old = table[key] = [*new[:6], []]
        wanted = [p[1] for p in new[6]]
        if (
            len(old) != 7
            or old[:6] != new[:6]
            or set(wanted) & {p[1] for p in old[6]}
            or any(p[0] != p[1] for p in new[6])
            or wanted != sorted(set(wanted))
        ):
            raise Unbound(f"paving face already owned {key}")
        merged = sorted([*old[6], *[[i, j, s ^ TAG, coords] for i, j, s, coords in new[6]]])
        code = [*old[:6], merged]
        table[key] = [*code, [stamp(code), *wanted]]
    updates = [v for k, v in sorted(table.items())]
    if sum(2 * ((len(c) + 17) // 18) for r in updates for _, _, _, c in r[6]) > 65536:
        raise Unbound("exceeded streamed paving budget")
    return updates


def addresses(catalogue=CATALOGUE):
    return [(p, k, f) for site in read(catalogue) for p, k, parents in site["blocks"] for f in parents]


def assemble(scene, edits, courses, report, catalogue=CATALOGUE):
    sites = read(catalogue)
    keys = addresses(catalogue)
    tape = inventory(scene, keys)
    tape.seams = occupied(tape, edits)
    start = 0
    for site in sites:
        limit = start + sum(len(parents) for p, k, parents in site["blocks"])
        ids = np.arange(start, limit)
        if limit == start or ledger(tape, ids) != site["sha256"]:
            raise Unbound(f"changed paving deck {site['site']}")
        patches(tape, ids, site["box"])
        if site["site"] == "hongze-18":
            from hongze_soil import fit as check_hongze

            check_hongze(tape, ids)
        if site["site"] == "engineering-33":
            from paving_fillets import attach

            attach(scene, edits, tape, ids)
        start = limit
    additions = tape.commands()
    edits[:] = merge(edits, additions)
    report.update(
        stamp=sha256(packed([edits, courses])).hexdigest(),
        blocks=len(edits),
        parents=sum(len(r[6]) for r in edits),
        faces=sum(len(p[3]) // 9 for r in edits for p in r[6]),
        profiles={
            "sources": sha256(packed(sites)).hexdigest(),
            "sites": len(sites),
            "parents": len(keys),
            "blocks": len(additions),
            "faces": sum(len(p[3]) // 9 for r in additions for p in r[6]),
        },
    )
