# SPDX-License-Identifier: GPL-3.0-only
"""Retessellate surveyed R74 stair approaches on the walkable road profile.

The 0.5 m contact lattice already includes the entrance apron. Long old
asphalt and concrete triangles skip that rise. Use their real footprints
and parent ordinals, including alternating fine-band sidewalk strips.
Keep all collision cells, treads, side walls and road markings intact.
"""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path

import numpy as np
import shapely as sh
import faculty_walk
from claims import reservations
from game_relief import ENGINE
from review_plantings import overlap
from scipy.spatial import Delaunay
from street_clearance import constraints
from survey import read

ASPHALT = [121, 123, 119, 5]
CONCRETE = [181, 173, 153, 0]
PATH = [170, 148, 122, 0]
TURF = [153, 183, 97, 4]
SOURCE = Path(__file__).with_suffix(".json")


def source(record, surface, blocks, index, reserved):
    """The tape is pre-fan, with the road and stair grade already installed."""
    mask = sh.box(*record.get("verge", record["bounds"])).buffer(1.25)
    road, turf, main = [], [], []
    for page, chunk, band, fragment, size, primary, adjacent, ground in record["fragments"]:
        k = index[page, chunk]
        a, b = surface.chunks.searchsorted([k, k + 1])
        step, _, masked = surface.frames[k][4:]
        if (blocks[k][:5] != [page, chunk, band, fragment, size] or band not in (0, 1)
                or page in reserved
                or masked or step not in (.0005, .001, .002)):
            raise ValueError("different stair approach frame " + page)
        order = surface.ordinal[a:b]
        ids = sorted(primary + adjacent)
        selected = a + order.searchsorted(ids)
        if (len(set(ids)) != len(ids) or np.any(selected >= b)
                or not np.array_equal(surface.ordinal[selected], ids)):
            raise ValueError("missing stair approach parent " + page)
        for i in selected:
            ink = surface.v["ink"][i].tolist()
            allowed = [PATH] if record.get("path") else ([CONCRETE] if band else [CONCRETE, ASPHALT])
            if ink not in allowed:
                raise ValueError("different stair approach paint " + page)
            road.append(int(i))
            main.append(surface.ordinal[i] in primary)
        if ground:
            ids = a + np.flatnonzero((surface.v["ink"][a:b] == TURF).all(1))
            tri = surface.v["p"][ids].astype(float)
            up = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])[:, 1]
            footprint = sh.polygons(np.rint(tri[:, :, ::2] * 2000) / 2000)
            turf.extend(ids[(up > 1.e-6) & sh.intersects(footprint, mask)])
    if not turf or not road or not any(main):
        raise ValueError("empty stair approach")
    return np.array(road), np.array(main), np.array(turf)


def chain(a, b, grade):
    """Retain slope breaks on all three axes of the support triangulation.

    Add an even number of edge stations: extra children share a parent in
    pairs in the pick index. Both incident pages receive one reversed chain.
    """
    begin, end = np.array([a, b], float) * .0005
    line = end - begin
    length = np.linalg.norm(line)
    axes = np.array([[1, 0], [0, 1], [1, 1]])
    stations = []
    for u, v in zip(axes @ begin, axes @ end, strict=True):
        if abs(u - v) > .01:
            knots = np.arange(np.ceil(min(u, v) * 2), max(u, v) * 2) * .5
            stations.extend((knots - u) / (v - u))
    t = np.unique(np.round(stations, 7))
    t = np.r_[0., t[(t > 0) & (t < 1)], 1.]
    xz = begin + t[:, None] * line
    y = grade(np.c_[xz[:, 0], np.zeros(len(xz)), xz[:, 1]])

    def split(lo, hi):
        if hi - lo < 2:
            return []
        mid = t[lo + 1:hi]
        error = abs(y[lo + 1:hi] - np.interp(mid, t[[lo, hi]], y[[lo, hi]]))
        error *= np.minimum(mid - t[lo], t[hi] - mid) * length > .045
        if error.max() < .003:
            return []
        k = lo + 1 + error.argmax()
        return split(lo, k) + [t[k]] + split(k, hi)

    active = split(0, len(t) - 1)
    if len(active) % 2:
        steps = np.r_[0, active, 1]
        i = np.diff(steps).argmax()
        active.insert(i, (steps[i] + steps[i + 1]) * .5)
    return [begin + u * line for u in active]


def on_chord(a, b, stations):
    """Quantise without shifting the XZ footprint. Both ends use half-mm units.
    Interior children are stored in pairs, even on adjacent WSP fragments.
    """
    ticks = np.gcd.reduce(abs(b - a))
    step = ticks if ticks % 2 else ticks // 2
    if not len(stations) or step < 3:
        return np.empty((0, 2), int)
    axis = np.argmax(abs(b - a))
    loc = (np.asarray(stations) * 2000 - a)[:, axis] / (b - a)[axis] * step
    pick = np.unique(np.rint(loc).astype(int))
    pick = pick[(pick > 0) & (pick < step)]
    if len(pick) % 2:
        span = np.r_[0, pick, step]
        i = np.diff(span).argmax()
        if span[i+1] - span[i] == 1:
            # Odd number of available ticks and all were requested.
            pick = pick[:-1]
        else:
            pick = np.insert(pick, i, (span[i] + span[i + 1]) // 2)
    return a + pick[:, None] * ((b - a) // step)


def interior(edge, *, inset=.043):
    lo, hi = edge.min(0), edge.max(0)
    grid = np.meshgrid(*(np.arange(np.ceil(a * 2), b * 2) * .5 for a, b in zip(lo, hi, strict=True)))
    xz = np.column_stack([v.ravel() for v in grid])
    v = np.roll(edge, -1, axis=0) - edge
    delta = (xz[:, None] - edge) / np.linalg.norm(v, axis=1)[None, :, None]
    dist = delta[:, :, 0] * v[:, 1] - delta[:, :, 1] * v[:, 0]
    return xz[dist.min(1) > inset]


def path_weld(deck, steps, q):
    """Own the original half-mm welds on the affected boundary.

    The later ground-edge pass skips signed panels, so an untouched fine
    corner would reopen the former seam. Use the actual coarse endpoint
    at the identical XZ, including a read-only neighbour beyond the cut.
    """
    fitted = deck.copy()
    anchors = {}
    for v in deck[steps == q].reshape(-1, 3):
        if anchors.setdefault(tuple(v[::2]), v[1]) != v[1]:
            raise ValueError("ambiguous path endpoint")
    for i in np.flatnonzero(steps < q):
        for v in fitted[i]:
            target = anchors.get(tuple(v[::2]))
            if target is None:
                raise ValueError("missing path endpoint")
            if abs(target - v[1]) > .00050001:
                raise ValueError("different path levels")
            v[1] = target
    return fitted


def contact_cells(grade, deck):
    """The surveyed half-metre support triangles beneath a narrow path."""
    lo = np.floor(deck[:, :, ::2].min((0, 1)) * 2) / 2
    hi = np.ceil(deck[:, :, ::2].max((0, 1)) * 2) / 2
    x, z = np.meshgrid(*(np.arange(a, b, .5) for a, b in zip(lo, hi, strict=True)))
    origins = np.stack([x, np.zeros_like(x), z], axis=2).reshape(-1, 1, 1, 3)
    cells = (origins + [[[0, 0, 0], [0, 0, .5], [.5, 0, 0]],
                        [[.5, 0, 0], [0, 0, .5], [.5, 0, .5]]]).reshape(-1, 3, 3)
    cells[:, :, 1] = grade(cells)
    return cells


def path_stations(grade, edge, points, q):
    """Retain interior slope breaks missed by the long, thin path strips.

    Each maximum between two planar triangulations is at a cut vertex.
    Only add interior knots. The reversed edge chains still belong to both
    adjacent parents, including the transition into the finer WSP band.
    """
    cells = contact_cells(grade, np.c_[edge[:, 0], np.zeros(3), edge[:, 1]][None])
    inside = sh.Polygon(edge).buffer(-.011)
    for _ in range(18):
        fan = triangulate(edge, points)
        xz = np.rint(points / q) * q
        xyz = np.c_[xz[:, 0], np.zeros(len(points)), xz[:, 1]]
        xyz[:, 1] = np.rint(grade(xyz) / q) * q
        pos, delta, _ = constraints(cells, xyz[fan.simplices])
        errors = np.where(sh.contains_xy(inside, *pos.T), abs(delta), 0.)
        worst = pos[errors.argmax()]
        if errors.max() < .0025 or np.linalg.norm(points - worst, axis=1).min() < .006:
            break
        points = np.vstack([points, worst])
    return points


def triangulate(edge, points):
    # Same dyadic barycentric hull as paved_walks.split. Round shared
    # vertices only after arranging the triangle topology.
    axes = edge[1:] - edge[0]
    uv = np.rint((points - edge[0]) @ np.linalg.inv(axes) * 2**26) / 2**26
    return Delaunay(uv @ np.rint(axes * [1000, -1000]))


def subdivide(grade, deck, main, window, q, path=False):
    controls, joints = {}, set()

    def key(p):
        return tuple(np.rint(p[::2] * 2000).astype(int))

    for tri in deck[main]:
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
            u, v = sorted((key(a), key(b)))
            if (u, v) not in controls:
                values = chain(u, v, grade)
                controls[u, v], controls[v, u] = values, values[::-1]
            if sh.contains_xy(window.buffer(.3), *a[::2]) and abs(grade(a[None])[0] - a[1]) > .001:
                joints.add(key(a))

    mesh, parent = [], []
    for i, tri in enumerate(deck):
        edge = tri[:, ::2]
        add = []
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
            add.extend(controls.get((key(a), key(b)), []))
        if main[i]:
            add.extend(interior(edge))
        points = np.vstack([edge, add]) if add else edge
        if path and main[i]:
            points = path_stations(grade, edge, points, q)
        xyz = np.c_[points[:, 0], np.zeros(len(points)), points[:, 1]]
        xyz[:3, 1] = tri[:, 1]
        if len(points) > 3:
            fan = triangulate(edge, points)
            xyz[3:] = np.rint(xyz[3:] / q) * q
            xyz[3:, 1] = np.rint(grade(xyz[3:]) / q) * q
        for j, point in enumerate(tri):
            if key(point) in joints:
                xyz[j, 1] = np.rint(grade(point[None])[0] / q) * q
        patch = xyz[fan.simplices] if len(points) > 3 else xyz[None]
        normal = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0])
        if (len(patch) % 2 != 1 or len(patch) > 127 or np.any(normal[:, 1] < 1.e-6)
                or np.any(np.linalg.norm(normal[:, ::2], axis=1) > normal[:, 1])):
            raise ValueError("folded stair approach")
        mesh.extend(patch)
        parent.extend([i] * len(patch))
    return np.array(mesh), np.array(parent)


def settle(record, deck, soil, window, steps):
    """Old turf chords can also cross the grade between fixed nodes.

    Evaluate all convex overlap corners, then distribute each residual by
    barycentric weight. Protect exposed verges and the separate stone pad.
    """
    unique, ids = np.unique(np.rint(soil.reshape(-1, 3) * 2000).astype(int), axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    xz, delta, j = constraints(deck, soil)
    active = (delta > -.004) & sh.contains_xy(window.buffer(.025), *xz.T)
    tri = soil[j[active]][:, :, ::2]
    uv = np.einsum("nk,nkj->nj", xz[active] - tri[:, 0], np.linalg.inv(tri[:, 1:] - tri[:, :1]))
    w = np.c_[1 - uv.sum(1), uv].clip(0, 1)
    links = ids[j[active]]
    fixed = {tuple(p) for p in record.get("fixed", [])}
    locked = np.array([tuple(p) in fixed for p in unique * .5])
    bed = sh.union_all(sh.polygons(deck[:, :, ::2]))
    dist = sh.distance(bed, sh.points(unique[:, ::2] * .0005))
    coeff = w * ~(locked | (dist > .25))[links] / (1 + 100 * dist[links]**2)
    norm = (coeff * w).sum(1)
    need = (delta[active] + .004)[:, None] * coeff / np.maximum(norm[:, None], 1.e-7)
    joint = (need.max(1) > .120) | (norm < .002)
    if joint.any() and not locked[links[joint]].any(1).all():
        raise ValueError("unanchored residual on stair approach")
    need[joint] = 0
    drop = np.zeros(len(unique))
    np.maximum.at(drop, links.ravel(), need.ravel())
    q = np.zeros(len(unique))
    np.maximum.at(q, ids.ravel(), np.repeat(steps, 3))
    drop = np.ceil(drop / q) * q
    if np.any(dist[drop > 0] > .25):
        raise ValueError("uncovered ground outside stair approach")
    result = soil.copy()
    result[:, :, 1] -= drop[ids]
    return result


def local(points, frame):
    _, x, y, z, step, *_ = frame
    value = np.rint((points - [x, y, z]) / step)
    if not np.isfinite(value).all() or np.any(abs(value) > 32767):
        raise ValueError("stair approach outside WSP frame")
    return value.astype(int).ravel().tolist()


def check_claims(edits):
    # Also protect crossing triangles from neighbouring, non-reserved pages.
    points = np.vstack([p.reshape(-1, 3) for _, old, new in edits for p in (old, new)])
    lo, hi = points[:, ::2].min(0), points[:, ::2].max(0)
    for claim in reservations():
        west, north, east, south = claim["bounds"]
        if lo[0] <= east + 2 and hi[0] >= west - 2 and lo[1] <= south + 2 and hi[1] >= north - 2:
            raise ValueError("stair approach intersects " + claim["owner"])


def bake(record, grade, surface, blocks, index, reserved):
    hard, main, turf = source(record, surface, blocks, index, reserved)
    # A half-mm lattice represents all active WSP vertex frames exactly.
    deck = np.rint(surface.v["p"][hard].astype(float) * 2000) * .0005
    soil = np.rint(surface.v["p"][turf].astype(float) * 2000) * .0005
    west, north, east, south = record["bounds"]
    window = sh.box(west, north, east, south)
    path = record.get("path", False)
    floor = deck
    if path:
        steps = np.array([surface.frames[i][4] for i in surface.chunks[hard]])
        floor = path_weld(deck, steps, record["quantum"])
        window = window.union(sh.MultiPoint(record["corners"]))
    final, parents = subdivide(grade, floor, main, window, record["quantum"], path)
    if path:
        cells = contact_cells(grade, deck[main])
        _, error, _ = constraints(cells, final[main[parents]])
        if abs(error).max() > .008:
            raise ValueError("path diverges from stair support")
    if "verge" in record:
        west, north, east, south = record["verge"]
        window = sh.box(west, north, east, south)
    steps = np.array([surface.frames[i][4] for i in surface.chunks[turf]])
    lawn = settle(record, final, soil, window, steps)

    # The east stone pad owns all twelve grass faces meeting its four
    # shared corners. Its entrance pass reads the adjacent fan heights.
    handed = np.isin(surface.ordinal[turf], record.get("joint", []))
    if int(handed.sum()) != len(record.get("joint", [])):
        raise ValueError("missing shared entrance corners")
    if record["entry"] == faculty_walk.ENTRY:
        faculty_walk.fit_fans(surface, index, turf, soil, lawn, handed)
    lo, hi = [west, -30, north], [east, 30, south]
    before = overlap(deck, soil[~handed], lo, hi)
    after = overlap(final, lawn[~handed], lo, hi)
    if before["aboveM2"] < 1. or after["highestM"] > -.001:
        raise ValueError(f"unresolved approach at {record['entry']}: {before} → {after}")
    edits = []
    for k, i in enumerate(hard):
        edits.append((i, deck[k], final[parents == k]))
    for k in np.flatnonzero((soil != lawn).any((1, 2)) & ~handed):
        edits.append((turf[k], soil[k], lawn[k]))
    grass_count = len(edits) - len(hard)
    sides = 0
    if "vergeEdges" in record:
        from approach_verge import close_verges
        for edit in close_verges(record, surface, index, hard, final, parents, turf, soil, lawn):
            edits.append(edit)
            sides += len(edit[2]) - 1
    check_claims(edits)
    changes, digest = defaultdict(list), sha256()
    for i, old, new in edits:
        j, face = int(surface.chunks[i]), int(surface.ordinal[i])
        frame = surface.frames[j]
        vertices, patch = local(old, frame), local(new, frame)
        if path and [blocks[j][0], blocks[j][1], face] == record["witness"] and vertices != patch:
            raise ValueError("moved path witness")
        digest.update(np.array([blocks[j][3], face, *vertices], dtype="<i4").tobytes())
        digest.update(surface.v["ink"][i].tobytes())
        if vertices != patch:
            changes[j].append([face, vertices, patch])
    info = {"before": before, "after": after, "parents": len(hard), "added": len(final) - len(hard) + sides,
            "grass": grass_count, "source": digest.hexdigest()}
    if sides:
        info["sides"] = sides
    return changes, info


def check_south_edges(seams, panels):
    """Each surveyed opening must end in one pair of reversed 3D edges."""
    shared = {tuple(edge): [] for edge in seams}
    if not shared or len(shared) != len(seams):
        raise ValueError("missing or repeated Maker 18 curb")
    for paint, triangles in panels:
        for tri in np.rint(triangles * 2000).astype(int):
            for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
                u, v = sorted((tuple(a[::2]), tuple(b[::2])))
                key = (*u, *v)
                if key in shared:
                    shared[key].append((paint, tuple(a), tuple(b)))
    for row in shared.values():
        if (len(row) != 2 or {p for p, _, _ in row} != {0, 5}
                or row[0][1:] != row[1][1:][::-1]):
            raise ValueError("unpaired Maker 18 curb")


def maker_south(record, grade, surface, blocks, index):
    """Replay only the surveyed south stair sheet. No fitting or edge search.

    The north depot on this WSP page owns its original terrain. Automatic
    passes still reject that whole page. This sheet is explicit in both
    bands, including unmodified asphalt witnesses at the boundary.
    """
    changes, edits = defaultdict(list), []
    source_stamp, target_stamp = sha256(), sha256()
    deck, final, soil, lawn, panels = [], [], [], [], []
    held = 0
    for page, chunk, band, fragment, size, frame, rows in record["fragments"]:
        k = index[page, chunk]
        if blocks[k][:5] != [page, chunk, band, fragment, size] or surface.frames[k] != frame:
            raise ValueError("changed Maker 18 south frame")
        _, x, y, z, scale, *_ = frame
        a, b = surface.chunks.searchsorted([k, k + 1])
        live = surface.v[a:b]
        after = np.rint(live["p"].astype(float) * 2000) * .0005
        for face, values in rows:
            i = surface.ordinal[a:b].searchsorted(face)
            if i >= b - a or surface.ordinal[a + i] != face or live["face"][i] != face or face >= size:
                raise ValueError("missing Maker 18 south parent")
            ink = live["ink"][i].tolist()
            before = after[i].copy()
            old = local(before, frame)
            patch = old.copy()
            if ink == TURF and not band and len(values) == 3:
                patch[1::3] = values
            elif ink == CONCRETE or (ink == ASPHALT and not band):
                patch = values or old
            else:
                raise ValueError("changed Maker 18 south paint")
            if len(patch) % 18 != 9 or max(map(abs, patch)) > 32767:
                raise ValueError("invalid Maker 18 patch")
            points = np.reshape(patch, (-1, 3, 3)) * scale + [x, y, z]
            edits.append((a + i, before, points))
            stamp = [chunk, band, fragment, size, face, *ink]
            source_stamp.update(np.array([*stamp, *old], dtype="<i4").tobytes())
            target_stamp.update(np.array([*stamp, *patch], dtype="<i4").tobytes())
            if ink != TURF:
                deck.append(before)
                panels.append((ink[3], points))
                held += not values
                final.extend(points)
                heights = grade(points.reshape(-1, 3))
                target_stamp.update(np.rint(heights * 10000).astype("<i4").tobytes())
            else:
                after[i] = points[0]
            if values:
                changes[k].append([face, old, patch])
        if not band:
            # Read the unchanged neighbours for the clearance audit only.
            ground = (live["ink"] == TURF).all(1)
            old = np.rint(live["p"][ground].astype(float) * 2000) * .0005
            up = np.cross(old[:, 1] - old[:, 0], old[:, 2] - old[:, 0])[:, 1] > 1.e-6
            soil.extend(old[up])
            lawn.extend(after[ground][up])
    check_claims(edits)
    if source_stamp.hexdigest() != record["source"] or target_stamp.hexdigest() != record["target"]:
        raise ValueError("changed Maker 18 geometry or support")
    check_south_edges(record["seams"], panels)
    x0, z0, x1, z1 = record["bounds"]
    lo, hi = [x0, -30, z0], [x1, 30, z1]
    before = overlap(np.array(deck), np.array(soil), lo, hi)
    after = overlap(np.array(final), np.array(lawn), lo, hi)
    if before["aboveM2"] != 9.11459 or after["highestM"] > -.0039:
        raise ValueError("changed Maker 18 clearance")
    return changes, {"before": before, "after": after, "parents": len(deck) - held, "curbs": len(record["seams"]),
                     "added": len(final) - len(deck), "grass": len(edits) - len(deck),
                     "source": source_stamp.hexdigest(), "target": target_stamp.hexdigest()}


def seals(changes, surface, blocks):
    """Compile the same pre/post witness checked on each WSP load."""
    result = []
    for k, rows in changes.items():
        a, b = surface.chunks.searchsorted([k, k + 1])
        page, chunk, _, fragment, size, _ = blocks[k]
        signed = []
        for face, old, patch in sorted(rows):
            parent = a + surface.ordinal[a:b].searchsorted(face)
            ink = surface.v["ink"][parent].tolist()
            if ink == TURF:
                continue
            stamp = 2166136261
            for value in (*ink, *old, *patch):
                stamp = ((stamp ^ value) * 16777619) & 0xFFFFFFFF
            # PATH and CONCRETE both have paint 0. Retain the original
            # path colour in its signed descriptor, never repaint the WSP.
            signed.append([face, 0xAA947A if ink == PATH else ink[-1], stamp])
        if signed:
            result.append([page, chunk, fragment, size, signed])
    return result


def query_index(record, changes, surface, blocks, origin):
    """Run lengths only. The Agent and QA read both layers from the real fans."""
    addresses = []
    for k, rows in changes.items():
        a, b = surface.chunks.searchsorted([k, k + 1])
        runs, stamp, sides = [], 2166136261, []
        for face, old, patch in sorted(rows):
            i = a + surface.ordinal[a:b].searchsorted(face)
            if surface.v["ink"][i].tolist() != TURF:
                continue
            edges = record.get("vergeEdges")
            edge = edges and edges[:2] == blocks[k][:2] and any(r[0] == face for r in edges[2])
            if face >= blocks[k][4] or (len(patch) != 9 and not (edge and patch[:9] == old)):
                raise ValueError("derived stair turf must keep its original parent")
            if edge:
                signature = 2166136261
                for value in (face, *old, *patch):
                    signature = ((signature ^ value) * 16777619) & 0xFFFFFFFF
                sides.append([face, len(patch) // 9 - 1, signature])
                continue
            if not runs or runs[-2] + runs[-1] != face:
                runs.extend([face, 1])
            else:
                runs[-1] += 1
            for value in (face, *old, *patch):
                stamp = ((stamp ^ value) * 16777619) & 0xFFFFFFFF
        addresses.append([*blocks[k][:2], *origin, record["entry"], record["way"], runs, stamp, *([sides] if sides else [])])
    return addresses


def fit_approaches(grade, surface, blocks, flags, reserved):
    report, occupied, panels, addresses = {}, defaultdict(set), [], []
    for i in flags:
        occupied[surface.chunks[i]].add(int(surface.ordinal[i]))
    index = {(page, chunk): i for i, (page, chunk, *_) in enumerate(blocks)}
    south = read(SOURCE.with_name("maker_south.json"))
    for record in [*read(SOURCE), south]:
        if record is south:
            changes, info = maker_south(record, grade, surface, blocks, index)
        else:
            changes, info = bake(record, grade, surface, blocks, index, reserved)
        if info["source"] != record["source"]:
            raise ValueError("stale approach geometry " + record["entry"])
        signed = seals(changes, surface, blocks)
        panels.extend(signed)
        addresses.extend(query_index(record, changes, surface, blocks, signed[0][:2]))
        for k, rows in changes.items():
            used = {r[0] for r in surface.repairs[k]}
            used.update(occupied[k])
            if used.intersection(row[0] for row in rows):
                raise ValueError("stair approach touches another accepted edit")
            surface.repairs[k].extend(rows)
        report[record["entry"]] = info
    if panels != read(ENGINE / "src/content/stairPaving.json"):
        raise ValueError("stale stair pavement or changed contact grade")
    if addresses != read(ENGINE / "src/adapters/mapStairPaving.json"):
        raise ValueError("stale stair approach query index")
    return report
