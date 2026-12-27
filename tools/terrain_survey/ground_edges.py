# SPDX-License-Identifier: GPL-3.0-only
"""Close open edges of the rendered campus ground on its own WSP lattice.

Adjacent upward-facing edges run in opposite directions. Their endpoints
match exactly in plan, including both halves of a verified road split.
No search radius, new top surface or collision layer. The capture already
incorporates the road survey, district cuts and terrain drape.
"""

import struct
from collections import defaultdict
from itertools import groupby

import numpy as np

from claims import reservations
from earth_returns import EARTH, resolve as return_to_earth
from edge_cover import crossing, separates
from faculty_edge import FACULTY, anchors, split_sides
from game_relief import FACES
from grade_surface import Grade
from survey import ROOT, read
from tian_bed import gymnasium

# Exact signed swatches, not all untextured primitives. See groundPaint.ts,
# the paving palette and the soil codes. Do not include roofs or water.
GRASS = (0x99B76104, 0x637F4207)
PAVING = (0xB5AD9900, 0xAEAA9900, 0xAA947A00, 0xCFBFAC00, 0xB3AB9200,
          0xAEAA9964, 0xAEAA9965, 0xAEAA9966, 0xAEAA9967)
ROAD = (0x797B7705, 0x74777505, 0x72757505, 0x77777305)
SCALE = 2000  # half millimetres, the finest source quantum
LIMIT = 480  # stop below a full step pair, also check the surveyed bed


def pairs(vertices):
    """Exclude single edges, repeated faces, T junctions and ambiguous stacks."""
    a = vertices.ravel()
    b = np.roll(vertices, -1, axis=1).ravel()
    key = (np.minimum(a, b) << 32) | np.maximum(a, b)
    order = np.argsort(key)
    span = np.flatnonzero(np.r_[True, np.diff(key[order]) != 0, True])
    start = span[:-1][np.diff(span) == 2]
    i, j = order[start], order[start + 1]
    reverse = (a[i] == b[j]) & (a[j] == b[i]) & (a[i] != b[i])
    return i[reverse], j[reverse]


def existing_sides(raw, keys):
    """A few ground edges already carry a return, including on other bands.
    Reject both endpoints when a vertical face connects the same XZ pair.
    """
    found = []
    for start in range(0, len(raw), 131072):
        p = raw['p'][start:start + 131072]
        q = np.roll(p, -1, axis=1)
        two = np.flatnonzero((p[:, :, 0] == q[:, :, 0]) & (p[:, :, 2] == q[:, :, 2])
                             & (p[:, :, 1] != q[:, :, 1]))
        if not len(two):
            continue
        ends = np.c_[two, next_corner(next_corner(two))]
        xy = np.rint(p.reshape(-1, 3)[ends].astype(float) * SCALE).astype('i8')
        code = (xy[:, :, 0] << 32) | (xy[:, :, 2] & 0xffffffff)
        pos = keys.searchsorted(code).clip(0, len(keys)-1)
        pos = pos[np.all(code == keys[pos], axis=1)]
        if len(pos):
            found.append((pos.min(1) << 32) | pos.max(1))
    return np.unique(np.concatenate(found)) if found else np.empty(0, dtype='i8')


def blocked_faces(spec, blocks, frames, ordinal, ids, chunk, points, *, beds=None):
    """Do not consume a face already changed by a preceding assembly pass."""
    claims = reservations()
    pages = {p for c in claims for p in c["pages"]}
    masks = read(ROOT / "engine/src/adapters/siteSprays.json")["pages"]
    stop = {(k, row[0]) for k, rows in masks.items() for row in rows}
    locked = np.array([
        q[0] in pages or (q[0], q[1]) in stop or f[6] or f[4] > .002
        for q, f in zip(blocks, frames)
    ])[chunk]
    low, high = points.min(1), points.max(1)
    for entry in claims:
        x0, z0, x1, z1 = np.rint(np.array(entry["bounds"]) * SCALE)
        locked |= (low[:, 0] <= x1) & (high[:, 0] >= x0) & (low[:, 2] <= z1) & (high[:, 2] >= z0)
    slots = {(q[0], q[1]): k for k, q in enumerate(blocks)}
    before = [f[5] for f in frames]
    for page, index, fragment, count, size, extra, edits, seams in spec.get("fans", []):
        k = slots[page, index]
        if blocks[k][3:5] != [fragment, count] or before[k] != size:
            raise ValueError("outdated ground-edge planning sample")
        before[k] += extra
        a, b = chunk.searchsorted([k, k + 1])
        taken = [v // 8 for v in edits] + [v[0] for v in seams]
        locked[a:b] |= np.isin(ordinal[ids[a:b]], taken)
    # Entry surfaces can share a WSP fragment with unrelated ground faces.
    # Protect only the affected triangles. The renderer appends the joint
    # and skirt triangles before stitching, preserving all original ordinals.
    for row in spec.get("entries", {}).get("blocks", []):
        k = slots[row["page"], row["chunk"]]
        if blocks[k][3:5] != [row["fragment"], row["size"]] or row["before"] != before[k]:
            raise ValueError("outdated entrance edge sample")
        before[k] += len(row["extension"])
        taken = [v[0] for v in row["edits"]] + row.get("parents", [])
        if row.get("anchor"):
            taken.append(row["anchor"][0])
        a, b = chunk.searchsorted([k, k + 1])
        if beds is not None:
            from pavement import apron_sides
            apron_sides(beds, spec["entries"], row, a, ordinal[ids[a:b]], locked)
        locked[a:b] |= np.isin(ordinal[ids[a:b]], taken)
    return locked, before


def next_corner(i):
    return np.where(i % 3 == 2, i - 2, i + 1)


def reunite(xz, points, ink, step, locked, grade, i, j, *, context=()):
    """Reunite copies in a single-colour, single-level ring.

    Large changes are confined to grass and must converge on an existing
    surveyed neighbour. A hard finish can only reconcile one rounding unit
    on pages of different precision. Do not move a material boundary.
    """
    y = points.reshape(-1, 3)[:, 1]
    m, n = next_corner(i), next_corner(j)
    a, b = xz.ravel()[i[y[i] != y[n]]], xz.ravel()[m[y[m] != y[j]]]
    candidates = np.unique(np.r_[a, b])
    hit = np.flatnonzero(np.isin(xz, candidates))
    _, group = np.unique(xz.ravel()[hit], return_inverse=True)
    k = hit // 3
    h = y[hit]
    q = step[k]
    def bounds(v):
        low = np.full(len(candidates), np.iinfo('i8').max, dtype='i8')
        high = -low
        np.minimum.at(low, group, v)
        np.maximum.at(high, group, v)
        return low, high
    lo, hi = bounds(h)
    fine, coarse = bounds(q)
    start, end = bounds(ink[k])
    single = (start == end) & (hi - lo <= LIMIT)
    single[group[locked[k]]] = False
    grass = np.isin(start, GRASS)
    rounding = (fine < coarse) & (2 * (hi - lo) <= coarse)
    # Use an actual source corner, representable in *every* incident frame.
    ref = points.reshape(-1, 3)[hit]
    target = (grade(ref / SCALE) - .005) * SCALE
    distance = np.abs(target - h)
    single[group[distance > LIMIT]] = False
    score = np.where(h % coarse[group] == 0, distance, np.inf)
    best = np.full(len(candidates), np.inf)
    np.minimum.at(best, group, score)
    allow = single & np.isfinite(best) & (rounding | (grass & (best <= 40)))
    choose = (score == best[group]) & allow[group]
    anchor = np.full(len(candidates), 1000000, dtype='i8')
    np.minimum.at(anchor, group[choose], h[choose])
    dy = anchor[group] - h
    # A short sliver must not turn into a vertical bank from a corner move.
    span = np.hypot(*(ref - points.reshape(-1, 3)[next_corner(hit)])[:, [0, 2]].T)
    allow[group[np.abs(dy) > .3 * span]] = False
    selected = allow[group] & (dy != 0)
    # A different surface can cross the inside of a triangle without
    # sharing a single corner. Keep both tops and close only their ends.
    guard = crossing(points, hit[selected], dy[selected], context=context)
    allow[group[selected & guard[k]]] = False
    # Check after removing all conflicting rings. If a group is held
    # back, recheck its neighbours with that displacement removed too.
    while True:
        selected = allow[group] & (dy != 0)
        unsupported = separates(points, hit[selected], dy[selected], grade, SCALE)
        if not len(unsupported):
            break
        allow[group[selected & np.isin(k, unsupported)]] = False
    y[hit[selected]] += dy[selected]
    return hit[selected], dy[selected] // q[selected], int(allow.sum())


def returns(points, step, locked, ink, grade, i, j):
    """Keep the two original courses and close only their exposed edge."""
    y = points.reshape(-1, 3)[:, 1]
    m, n = next_corner(i), next_corner(j)
    da, db = y[n] - y[i], y[j] - y[m]
    peak = np.maximum(np.abs(da), np.abs(db))
    use = (peak > 0) & (peak <= LIMIT) & ~locked[i // 3] & ~locked[j // 3]
    i, j, m, n, da, db = (v[use] for v in (i, j, m, n, da, db))
    a, b = i // 3, j // 3
    corners = points.reshape(-1, 3)[np.c_[i, m]]
    grade_y = grade(corners / SCALE) * SCALE
    old = corners[:, :, 1]
    near = (np.abs(grade_y - old) <= LIMIT).all(1)
    near &= (np.abs(grade_y - old - np.c_[da, db]) <= LIMIT).all(1)
    # Prefer the finer lattice. At equal precision attach to the paving,
    # then the higher course, independent of sort implementation.
    left, right = np.isin(ink[a], PAVING), np.isin(ink[b], PAVING)
    prefer = np.where(left != right, right, np.where(da + db == 0, j < i, da + db > 0))
    swap = np.where(step[a] == step[b], prefer, step[a] > step[b])
    origin = np.where(swap, j, i)
    u, v = np.where(swap, -db, da), np.where(swap, -da, db)
    q = step[origin // 3]
    if np.any(u % q) or np.any(v % q):
        raise ValueError("incompatible terrain lattices")
    return origin[near], (u // q)[near], (v // q)[near]


def commands(corners, values, ids, chunk, ordinal, frames, raw, beds=None):
    """Encode sorted corner deltas. Bind both XYZ endpoints and the swatch
    to the actual upstream packet so a stale drape or fit cannot be applied.
    """
    rows = defaultdict(list)
    if not len(corners):
        return rows
    order = np.argsort(corners)
    index = ids[corners[order] // 3]
    part = chunk[corners[order] // 3]
    local = ordinal[index].astype('i8') * 3 + corners[order] % 3
    origin = np.array([f[1:4] for f in frames])
    quantum = np.array([f[4] for f in frames])
    p = np.rint((raw['p'][index].astype(float) - origin[part, None]) / quantum[part, None, None]).astype('i8')
    if beds:
        # The renderer checks the source *after* the signed entrance edits.
        for at, face in enumerate(corners[order] // 3):
            if face in beds:
                p[at, :, 1] = beds[face][1]
    col = raw['ink'][index].view('>u4').ravel()
    prev = -1
    for slot, c, xyz, colour, params in zip(part.tolist(), local.tolist(), p.tolist(), col.tolist(), values[order].tolist()):
        row = rows[slot]
        if not row:
            row.extend([0, []])
            prev = -1
        if c <= prev:
            raise ValueError("duplicate edge origin")
        row[1].extend([c - prev, *params])
        prev = c
        for value in (c, colour, *xyz[c % 3], *xyz[(c + 1) % 3], *params):
            row[0] = (row[0] * 31 + value) & 0xffffffff
    return rows


def assemble_edges(header, mesh):
    spec = header["relief"]
    meta = read(mesh / "capture.json")
    blocks = read(mesh / "visible.json")
    frames = read(mesh / "fragment-frames.json")["frames"]
    raw = np.memmap(mesh / "visible.bin", dtype=FACES, mode="r")
    ordinal = np.memmap(mesh / "ordinals.u32", dtype="<u4", mode="r")
    if (meta["geometry"] != header["geometry"] or meta["contact"] != header["contact"]
        or len(blocks) != len(frames) or len(raw) != len(ordinal)
        or sum(b[-1] for b in blocks) != len(raw)):
        raise ValueError("incomplete ground-edge source")
    frame = meta["frame"]
    grid = np.fromfile(mesh / "survey.i16", "<i2").reshape(frame["rows"], frame["cols"])
    grade = Grade(mesh, frame, grid)
    west = gymnasium(spec, mesh, blocks, frames, ordinal, raw, grade)
    palette = raw["ink"].copy().view('>u4').ravel()
    ids = np.flatnonzero(np.isin(palette, GRASS + PAVING + ROAD))
    ends = np.cumsum([b[-1] for b in blocks])
    band = np.array([b[2] for b in blocks])[ends.searchsorted(ids, "right")]
    ids = ids[band <= 1]
    points = np.rint(raw["p"][ids].astype(float) * SCALE).astype('i8')
    normal = np.cross(points[:, 1] - points[:, 0], points[:, 2] - points[:, 0])
    up = normal[:, 1] > .5 * np.hypot(normal[:, 0], normal[:, 2])
    import fan_returns
    import pitch_bank

    pinned = {}
    if pitch_bank.SOURCE in spec.get("entries", {}).get("recipes", ()):
        pinned = fan_returns.bind(pitch_bank.inspected(spec["fans"]), blocks, frames, ends, ordinal, raw, ids, up, SCALE)
    ids, points = ids[up], points[up]
    chunk = ends.searchsorted(ids, "right")
    ink = palette[ids]
    step = np.rint(np.array([f[4] for f in frames]) * SCALE).astype('i8')[chunk]
    beds = {}
    locked, before = blocked_faces(spec, blocks, frames, ordinal, ids, chunk, points, beds=beds)
    xz = (points[:, :, 0] << 32) | (points[:, :, 2] & 0xffffffff)
    keys, inverse = np.unique(xz, return_inverse=True)
    vertex = inverse.reshape(-1, 3)
    i, j = pairs(vertex)
    walls = existing_sides(raw, keys)
    a, b = vertex.ravel()[i], vertex.ravel()[j]
    upright = np.isin((np.minimum(a, b) << 32) | np.maximum(a, b), walls)
    locked[i[upright] // 3] = locked[j[upright] // 3] = True
    # Keep the perimeter soil out of the weld. After it completes, the
    # immovable earth can witness a short return on an adjusted slab.
    soil = np.flatnonzero(palette == EARTH)
    soil_slots = ends.searchsorted(soil, "right")
    band = np.array([b[2] for b in blocks])[soil_slots]
    context = np.rint(raw["p"][soil[band <= 1]].astype(float) * SCALE).astype('i8')
    up = np.cross(context[:, 1] - context[:, 0], context[:, 2] - context[:, 0])[:, 1] > 0
    shifts, dy, count = reunite(vertex, points, ink, step, locked, grade, i, j, context=context[up])
    import xiyuan_grade
    shifts, dy = xiyuan_grade.apply(spec, blocks, chunk, ids, ordinal, points, step, locked, shifts, dy)
    # Only a side return may touch the fitted lawn. Its top stays locked
    # through both the vertex weld and the split-verge pass.
    sides_locked = locked
    if beds:
        sides_locked = locked.copy()
        for face, (old, heights) in beds.items():
            origin = np.rint(np.array(frames[chunk[face]][1:4]) * SCALE).astype('i8')
            if ink[face] != GRASS[0] or not np.array_equal(
                    points[face], origin + step[face] * np.reshape(old, (3, 3))):
                raise ValueError("stale apron corner")
            points[face, :, 1] = origin[1] + step[face] * np.asarray(heights)
            sides_locked[face] = False
        sides_locked[i[upright] // 3] = sides_locked[j[upright] // 3] = True
    import stone_rings
    ties, lift = stone_rings.bind(blocks, ends, ids, ordinal, raw, points, vertex, walls, locked, step, grade, mesh, SCALE)
    shifts, dy = np.r_[shifts, ties], np.r_[dy, lift]
    edges, u, v = returns(points, step, sides_locked, ink, grade, i, j)
    if pinned:
        curb = fan_returns.restore(pinned, ids, points, i, j, upright, step, sides_locked, ink, beds,
                                   grade, returns, pitch_bank.GRASS, 0xB5AD9900)
        edges, u, v = np.vstack((np.c_[edges, u, v], curb)).T
    # At five observed corners of the faculty junction the drive is split
    # at its crown midpoint while the verge has one continuous long edge.
    hosts = anchors(blocks, chunk, ordinal, ids, FACULTY)
    extra = split_sides(hosts, vertex, points, ink, chunk, step, locked, walls, grade, SCALE)
    if len(extra):
        edges, u, v = np.vstack((np.c_[edges, u, v], extra)).T
    # The surveyed Huijing apron fits both banks *after* this pass.
    # Its opposite paving may live in a different page. Keep the original
    # earth for multiplicity / overlap checks, but leave those lips to its
    # signed owner on both detail levels.
    from huijing_bed import KEY as apron
    claimed = np.array([tuple(b[:2]) == apron for b in blocks])[soil_slots[band <= 1][up]]
    earth_sides = return_to_earth(vertex, keys, context[up], walls, points, ink, sides_locked,
                                  step, grade, shifts, edges, mesh, SCALE, claimed=claimed)
    if len(earth_sides):
        edges, u, v = np.vstack((np.c_[edges, u, v], earth_sides)).T
    import turf_chord
    turf = turf_chord.close(blocks, ends, raw, ordinal, ids, chunk, vertex, points, ink,
                            step, locked, walls, grade, SCALE, returns)
    if len(turf):
        edges, u, v = np.vstack((np.c_[edges, u, v], turf)).T
    welds = commands(shifts, dy[:, None], ids, chunk, ordinal, frames, raw)
    sides = commands(edges, np.c_[u, v], ids, chunk, ordinal, frames, raw, beds)
    result = []
    for k in sorted(welds.keys() | sides.keys()):
        page, index, band, fragment, n, _ = blocks[k]
        a, move = welds.get(k, (0, []))
        b, join = sides.get(k, (0, []))
        result.append([page, index, fragment, n, before[k], (65537 * a + b) & 0xffffffff, move, join])
    spec["groundEdges"] = result
    return dict(gymnasium=west, blocks=len(result), earthSides=len(earth_sides), stoneTies=len(ties), existing=int(upright.sum()), opposite=len(i), vertices=count, copies=len(shifts),
                sides=len(edges), triangles=2 * len(edges), crossing=int(np.count_nonzero(u * v < 0)))


def pack_edges(spec):
    """Append this after the survey runs. Encode the existing integer commands
    exactly once, retaining both source addresses and every u32 stamp.
    """
    blocks = spec["groundEdges"]
    if not blocks:
        return b""
    out = bytearray()

    def write(v):
        if not 0 <= v < 1 << 28:
            raise ValueError("ground-edge integer outside packet")
        while v >= 128:
            out.append((v & 127) | 128)
            v >>= 7
        out.append(v)

    def signed(v):
        write(v * 2 if v >= 0 else -2 * v - 1)

    # Separate the incompressible stamps from recurring short commands.
    for row in blocks:
        out.extend(struct.pack("<I", row[5]))
    for page, rows in groupby(blocks, key=lambda r: r[0]):
        group = list(rows)
        out.extend(bytes.fromhex(page))
        write(len(group))
        start = first = 0
        for _, k, face, n, before, _, shifts, sides in group:
            write(k - start)
            write(face - first)
            write(n)
            write(before - n)
            write(len(shifts) // 2)
            write(len(sides) // 3)
            start, first = k + 1, face + n
    # Most changes reconcile one unit on pages with different precision.
    for row in blocks:
        shifts = row[6]
        for i in range(0, len(shifts), 2):
            step, y = shifts[i:i + 2]
            tag = 0 if y == 1 else 1 if y == -1 else 2
            write((step - 1) * 3 + tag)
            if tag == 2:
                signed(y)
    for row in blocks:
        sides = row[7]
        for i in range(0, len(sides), 3):
            write(sides[i])
            signed(sides[i + 1])
            signed(sides[i + 2])
    spec["groundEdges"] = dict(schema=1, blocks=len(blocks), bytes=len(out))
    spec["bytes"] += len(out)
    return bytes(out)
