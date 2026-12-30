# SPDX-License-Identifier: GPL-3.0-only
"""Restore subdivided turf to the mounted grade at the edge of walks.

Legacy drapes lowered a whole triangle to clear a narrow flight. The same
clearance applied to each child can leave the exposed grass far below the
walker's support. Fit *one* height per vertex against both actual decks and
all signed neighbours. Neither terrain samples nor collisions are changed.
"""

from collections import Counter
from hashlib import sha256

import numpy as np
from grade_surface import Grade
from review_plantings import planes
from scipy.optimize import linprog
from street_clearance import constraints

from stair_paving import contact_cells, interior, on_chord, triangulate
from west_bank_grade import _boundary, refine
from west_walks import inner_walks, need, read, ticks

# Signed parent, resolved face ordinals and XZ. Subsequent changes to the
# terrain's Y remain rebuildable. A new drawing requires a fresh review.
REAR = ("7997b193e9d3e16b", 1, 0, 192)
TRACK = ("63a978b7546dacd5", 14, 0, 5964)
WEST = {80: "fb36f146d8e63d9e182eb0cc2d01f6783b0284646703427a2425aa0251608335"}
EAST = {
    162: "3de8cac69425361799b00966b798bf3e4ac7e394939e210be90d2b5ee0a0be78",
    167: "6ade0319a743d652b0012737fc5075a2e44a6c458b16d7347b91983d084213a1",
    173: "8899907d3299d4fb3f6ed8b38d4676bee4e058531ed864df836426bd88a85649",
}
OUTFIELD = {285: "160798dad9b2b2da49f41fa1735bd9a3945db0e164283e042c8812fc7d503b67"}


def _source(d, block, records, changes, moves, splits):
    b = d.lookup.get(block)
    need(b is not None and d.frames[b][4] == 0.001, "missing grass fragment")
    win = d.slots(b)
    all_ids = np.arange(win.start, win.stop)
    seed = np.isin(d.v["face"][win], list(records))
    for parent, expected in records.items():
        ids = all_ids[d.v["face"][win] == parent]
        xz = ticks(d.v["p"][ids])[:, :, ::2].reshape(-1, 6)
        signature = np.column_stack((d.order[ids], xz)).astype("<i4")
        need(sha256(signature.tobytes()).hexdigest() == expected, "grass footprint or ordinal changed")
    grass = (d.colours[win] == [153, 183, 97, 4]).all((1, 2))
    need(grass[seed].all(), "changed shoulder material")
    ids = all_ids[seed]
    if block == REAR:
        # A door can share a corner with another fragment, even another
        # WSP page. Include every incident triangle in the solve, not only
        # in the final copy of the displacements.
        from void_faces import BATCH

        corners = ticks(d.v["p"][ids])[:, :, ::2].reshape(-1, 2) / 2000
        x0, z0 = corners.min(0) - 0.0002
        x1, z1 = corners.max(0) + 0.0002
        near = []
        for start in range(0, len(d.v), BATCH):
            p = d.v["p"][start : start + BATCH]
            x, z = p[:, :, 0], p[:, :, 2]
            near.extend(start + np.flatnonzero(((x >= x0) & (x <= x1) & (z >= z0) & (z <= z1)).any(1)))
        nearby = np.asarray(near)
        nearby = nearby[(d.colours[nearby] == [153, 183, 97, 4]).all((1, 2))]
        core = np.isin(nearby, ids)
        ids = nearby
    else:
        core = np.ones(len(ids), dtype=bool)
    mesh = ticks(d.v["p"][ids])
    for i, slot in enumerate(ids):
        for j, v in enumerate(mesh[i]):
            v[1] = changes.get(3 * slot + j, v[1])
    keys = set(map(tuple, mesh[core].reshape(-1, 3)))
    keep = np.array([any(tuple(v) in keys for v in tri) for tri in mesh])
    ids, mesh, core = ids[keep], mesh[keep], core[keep]
    need(
        all(d.frames[d.block(i)][4] in (0.001, 0.002) and d.rows[d.block(i)][2] == 0 for i in ids),
        "different neighbouring turf grid",
    )
    need(not any(i in splits for i in ids), "another grade fan owns this face")
    # The coarser neighbour participates as a fixed constraint.
    locked = {
        tuple(v)
        for slot, tri in zip(ids, mesh, strict=True)
        if d.frames[d.block(slot)][4] != 0.001
        for v in tri
    }
    for v in mesh.reshape(-1, 3):
        if tuple(v) in moves:
            v[1] = moves[tuple(v)]
            locked.add(tuple(v))
    need(not (mesh % 2).any(), "mixed turf lattices")
    return ids, mesh, np.flatnonzero(core), keys - locked


def _paving(work, folder):
    manifest = read(work / "manifest.json")
    _, west, east = inner_walks(folder)
    buf = (work / "covers.bin").read_bytes()
    need(sha256(buf).hexdigest() == manifest["coverSHA256"], "stale approach capture")
    raw = np.frombuffer(buf, "<f4").reshape(-1, 3, 3)
    start, apron = 0, []
    for owner, name, _, n in manifest["info"]:
        if owner == "west" and name.startswith("site.hslakeside3-") and name.endswith(".pavement"):
            apron.append(raw[start : start + n])
        start += n
    need(start == len(raw) and apron, "missing mounted courtyard")
    court = np.concatenate(apron).astype(float)
    up = np.cross(court[:, 1] - court[:, 0], court[:, 2] - court[:, 0])[:, 1]
    return np.vstack(
        (
            court[abs(up) > 1.0e-5],
            west,
            east,
        )
    )


def add_pegs(mesh, base, grade, eligible):
    """Paired stations keep a raise local where a coarse neighbour spans
    a second bend. Anchor the old plane at one and two metres on both
    sides. Only internal, metrically representable edges may be split.
    """
    permissions = set(map(tuple, mesh[base].reshape(-1, 3)))
    corners = np.array(sorted(permissions))
    need_fill = {
        tuple(k)
        for k, v in zip(corners, grade(corners / 2000), strict=True)
        if tuple(k) in eligible and v - k[1] / 2000 > 0.057
    }
    owners, pieces, added = [], [], set()
    edges = Counter(
        tuple(sorted((tuple(a), tuple(b))))
        for tri in mesh
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True)
    )
    knots = {}
    for (a, b), count in edges.items():
        if count != 2 or not ((a in need_fill) ^ (b in need_fill)):
            continue
        a, b = (a, b) if a in need_fill else (b, a)
        if b in permissions:
            continue
        p0, p1 = np.array([a[::2], b[::2]])
        length = np.linalg.norm(p0 - p1) / 2000
        if length < 2.8:
            continue
        t = 1.0 / length
        xz = on_chord(p0, p1, (p0 + np.array([t, 2 * t])[:, None] * (p1 - p0)) / 2000)
        if len(xz):
            y = a[1] + np.linalg.norm(xz - p0, axis=1) / (length * 2000) * (b[1] - a[1])
            pp = np.c_[xz[:, 0], np.rint(y / 2) * 2, xz[:, 1]].astype(int)
            knots[a, b] = pp
            knots[b, a] = pp[::-1]
    for i, face in enumerate(mesh):
        tri = face / 2000
        edge = tri[:, ::2]
        stations = interior(edge, inset=0.028) if i in base else ()
        extra = [
            v
            for a, b in zip(face, np.roll(face, -1, axis=0), strict=True)
            for v in knots.get((tuple(a), tuple(b)), [])
        ]
        if len(stations):
            xyz = np.column_stack((stations[:, 0], np.ones(len(stations)), stations[:, 1]))
            xyz[:, 1] = xyz[:, [0, 2, 1]] @ planes(tri[None])[0]
            xyz = xyz[(grade(xyz) - xyz[:, 1] > 0.12)]
            if len(xyz):
                quad = np.rint(xyz * 1000).astype(int) * 2
                added.update(map(tuple, quad))
                extra.extend(quad)
        if len(extra):
            vertices = np.vstack([face, extra])
            part = vertices[triangulate(edge, vertices[:, ::2] / 2000).simplices]
            owners.extend([i] * len(part))
            pieces.extend(part)
            continue
        owners.append(i)
        pieces.append(face)
    result, parents = np.array(pieces), np.array(owners)
    # The packed ray index depends on intact oriented source footprints.
    area = np.cross(result[:, 1] - result[:, 0], result[:, 2] - result[:, 0])[:, 1]
    old = np.cross(mesh[:, 1] - mesh[:, 0], mesh[:, 2] - mesh[:, 0])[:, 1]
    need(
        (area > 0).all() and np.array_equal(np.bincount(parents, weights=area), old),
        "invalid grass subdivision",
    )
    return result, parents, added


def fit_bank(mesh, deck, permitted, grade):
    vertices, index = np.unique(mesh.reshape(-1, 3), axis=0, return_inverse=True)
    index = index.reshape(-1, 3)
    allowed = np.array([tuple(v) in permitted for v in vertices])
    target = (grade(vertices / 2000) - 0.012) - vertices[:, 1] / 2000
    # When the old triangle already emerges above support, bounding only
    # the individual extrema can push the zero crossing farther downhill.
    # Preserve the whole affected triangle. Its incident neighbours must
    # agree at the same three vertices. This also covers mixed-sign slivers.
    turf = mesh / 2000
    bed = constraints(contact_cells(grade, turf), turf)
    _, excess, owner = bed
    allowed[index[owner[excess > 0.008]]] = False
    ids = np.flatnonzero(allowed & (target > 0.045))
    if not len(ids):
        return mesh.copy()
    # The No. 3 approach spans the former stair pit and the lower
    # return at the east end. Limit the deeper fills to the measured
    # contact points with 12 mm clearance under the new paving.
    rear_fill = {
        (-2304654, -6204, -609782): 0.64736,
        (-2215520, -4488, -584600): 0.685,
        (-2212000, -3700, -580200): 0.681,
        (-2212000, -3500, -580000): 0.668,
        (-2211944, -3684, -580116): 0.71234,
        (-2211800, -3672, -580000): 0.7245,
        (-2211000, -3830, -580000): 0.6855,
        (-2210000, -4028, -580000): 0.657,
    }
    deep = ids[target[ids] >= 0.64]
    need(
        all(
            tuple(vertices[k]) in rear_fill
            and abs(target[k] - rear_fill[tuple(vertices[k])]) < 0.0005
            for k in deep
        ),
        "different support or floor beneath the rear lawn",
    )
    # One variable per active XYZ, shared by all incident corners.
    matrix = (index[:, :, None] == ids).astype(float)

    def cap(intersections, reserve):
        pos, delta, j = intersections
        inv = np.linalg.inv(turf[j, 1:, ::2] - turf[j, :1, ::2])
        uv = np.einsum("ki,kij->kj", pos - turf[j, 0, ::2], inv)
        w = np.column_stack((1 - uv.sum(1), uv)).clip(0, 1)
        a = np.einsum("ki,kij->kj", w, matrix[j])
        return a, np.maximum(-delta - reserve, 0)

    # Directional caps on gradient, no increase on already steep faces.
    inv = np.linalg.inv(turf[:, 1:, ::2] - turf[:, :1, ::2])
    theta = np.arange(16) * np.pi / 8
    basis = np.stack((np.cos(theta), np.sin(theta)), axis=1)
    ray = basis @ inv
    tilt = (ray @ (turf[:, 1:, 1:2] - turf[:, :1, 1:2]))[:, :, 0]
    limit = np.maximum(tilt.max(1), 1.20)
    g = (ray @ (matrix[:, 1:] - matrix[:, :1])).reshape(-1, len(ids))
    r = np.maximum(limit[:, None] - tilt - 0.008, 0).ravel()
    a, b = cap(constraints(deck, turf), 0.012)
    # Cap interpolated grass at 8 mm over the two support triangles.
    # Existing higher bank edges are left intact.
    z, h = cap(bed, -0.008)
    # Maximise recovered height without crossing the clipped deck, bed,
    # or gradient envelopes. Downward rounding preserves both clearances.
    A, B = np.vstack((a, z, g)), np.r_[b, h, r]
    result = linprog(-np.ones(len(ids)), A_ub=A, b_ub=B, bounds=[(0, v) for v in target[ids]], method="highs")
    need(result.success, "no continuous fill under the courtyard")
    add = (np.floor(result.x * 1000 + 1.0e-8) * 2).astype(int)
    vertices[ids, 1] += add
    fitted = vertices[index]
    active = np.any(fitted != mesh, axis=(1, 2))
    if active.any():
        gap = constraints(deck, fitted[active] / 2000)[1]
        need(gap.max(initial=-1) < -0.008, "filled grass breaks through paving")
        pos, delta, j = bed
        check = active[j]
        # All XZ coordinates are unchanged during this solve. Check the
        # packed result over the same contact polygons after rounding.
        change = planes(fitted / 2000) - planes(turf)
        rise = (np.column_stack((pos, np.ones(len(pos)))) * change[j]).sum(1)
        need((delta[check] + rise[check] <= 0.008001).all(), "extended an existing turf crest")
        slopes = planes(fitted[active] / 2000)[:, :2]
        old = planes(turf[active])[:, :2]
        need(
            np.all(np.linalg.norm(slopes, axis=1) <= np.maximum(1.39, np.linalg.norm(old, axis=1) + 0.04)),
            "steep turf return",
        )
    return fitted


def seat(d, changes, moves, splits, work):
    frame = d.meta["frame"]
    need((frame["x"], frame["z"], frame["cell"]) == (-1600, -1152, 2), "different grass frame")
    grid = np.memmap(d.folder / "survey.i16", mode="r", dtype="<i2", shape=(frame["rows"], frame["cols"]))
    grade = Grade(d.folder, frame, grid)
    plates = _paving(work, d.folder)
    for group in (WEST, EAST):
        slots, raw, core, eligible = _source(d, REAR, group, changes, moves, splits)
        mesh, parents, added = add_pegs(raw, core, grade, eligible)
        need(_boundary(mesh) == _boundary(raw), "opened turf perimeter")
        fitted = fit_bank(mesh, plates, eligible | added, grade)
        need(_boundary(fitted) == _boundary(raw), "changed a grass boundary")
        for original, point in zip(mesh.reshape(-1, 3), fitted.reshape(-1, 3), strict=True):
            key = tuple(original)
            if key in eligible and point[1] != original[1]:
                need(moves.setdefault(key, int(point[1])) == point[1], "conflicting shared shoulder heights")
        for i in np.flatnonzero(np.bincount(parents) > 1):
            children = fitted[parents == i]
            need(
                d.frames[d.block(slots[i])][4] == 0.001 and len(children) % 2 and len(children) <= 127,
                "unpaired grass fan",
            )
            splits[int(slots[i])] = children
    slots, track, _, _ = _source(d, TRACK, OUTFIELD, changes, moves, splits)
    refine(track, slots, splits, grade)
