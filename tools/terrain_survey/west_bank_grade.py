# SPDX-License-Identifier: GPL-3.0-only
"""West bank of 860508658.0. Follow bends between the original soil corners.

The slope shares its perimeter with turf, the stone return and the old
shoulder. Never move those joints. Insert an identical chain on both sides
of an internal soil chord, in the final (already draped) WSP frame.
"""

from collections import Counter, defaultdict
from hashlib import sha256

import numpy as np
import shapely as sh

from grade_surface import Grade
from stair_paving import chain, contact_cells, on_chord, triangulate
from street_clearance import constraints
from west_walks import need, ticks

PAGE = "eae1f3c59df19bc3"
SOIL = [137, 147, 111, 9]
# Chunk, first face, signature of selected ordinals + original XZ in 0.5 mm.
# Keep the field local: a grade or a new building elsewhere can change.
SOURCES = (
    (6, 857, "4e231fac6705149e5f206130158706cbba2ee89e3fea52555339a9b49515909b"),
    (8, 1248, "be9bc87b07e87e669ba665d08824f1c0417ee16d4925499d3833303ef8398a17"),
    (9, 1858, "d38f2090d29164a308556167db9ed7656c4e225eaa89b7cf5b2d6b3f02e15bf0"),
)


def _source(d, changes, moves, splits):
    for chunk, start, signature in SOURCES:
        block = d.lookup.get((PAGE, chunk, 0, start))
        need(block is not None and d.frames[block][4] == 0.001, "missing west bank block")
        window = d.slots(block)
        slots = window.start + np.flatnonzero((d.colours[window] == SOIL).all((1, 2)))
        xyz = ticks(d.v["p"][slots])
        within = (
            (xyz[:, :, ::2] >= [-1220 * 2000, -512 * 2000]) & (xyz[:, :, ::2] <= [-1202 * 2000, -388 * 2000])
        ).all((1, 2))
        slots, xyz = slots[within], xyz[within]
        address = d.order[slots]
        stamp = np.column_stack((address, xyz[:, :, ::2].reshape(-1, 6))).astype("<i4")
        need(
            np.array_equal(d.v["face"][slots], address) and sha256(stamp.tobytes()).hexdigest() == signature,
            "changed west bank footprint or soil source",
        )
        for slot, tri in zip(slots, xyz, strict=True):
            for i, v in enumerate(tri):
                v[1] = changes.get(3 * slot + i, v[1])
                need(tuple(v) not in moves, "west bank conflicts with a walk")
            need(slot not in splits and not (tri % 2).any(), "occupied west bank face or wrong lattice")
            yield int(slot), tri


def _cuts(mesh, grade, *, north_lip=True):
    owners = defaultdict(list)
    for tri in mesh:
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
            owners[tuple(sorted((tuple(a), tuple(b))))].append((tuple(a), tuple(b)))
    need(all(len(v) <= 2 for v in owners.values()), "overbooked west bank edge")
    pairs = [edge for edge, rows in owners.items() if len(rows) == 2]
    if not pairs:
        return {}
    # Leave real underlaps alone. Require both a 19 cm mismatch and a
    # measurable bend of the support between the two fixed corner levels.
    edges = np.asarray(pairs) / 2000
    t = np.arange(1, 16) / 16
    weights = np.stack((1 - t, t), axis=1)
    stations = weights @ edges
    bed = grade(stations)
    bend = bed - grade(edges) @ weights.T
    delta = bed - 0.012 - stations[:, :, 1]
    # The north turn has a planted return seated 38 mm below grade.
    # Catch its dry lip before the soil rises through the new bank.
    lip = north_lip & (edges[:, :, 2].min(1) > -393) & (delta.min(1) < -0.145)
    active = ((abs(delta).max(1) > 0.19) | lip) & (abs(bend).max(1) > 0.05)
    cuts = {}
    for i in np.flatnonzero(active):
        a, b = pairs[i]
        need(owners[a, b][0] == owners[a, b][1][::-1], "unpaired west bank edge")
        u, v = np.array(a[::2]), np.array(b[::2])
        knots = chain(u, v, grade)
        if not knots:
            continue
        # Discard shallow ripples, then snap on the actual line, not on
        # independent X and Z axes. on_chord keeps paired child ordinals.
        xz = np.vstack((u / 2000, knots, v / 2000))
        s = np.linalg.norm(xz - xz[0], axis=1)
        h = grade(np.c_[xz[:, 0], np.zeros(len(xz)), xz[:, 1]])
        profile = sh.simplify(sh.LineString(np.c_[s, h]), 0.046, preserve_topology=False)
        points = on_chord(u, v, xz[np.isin(s, sh.get_coordinates(profile)[1:-1, 0])])
        cuts[a, b], cuts[b, a] = points, points[::-1]
    return cuts


def _fan(tri, extra, grade):
    edge = tri[:, ::2] / 2000
    inside = sh.Polygon(edge).buffer(-0.10)
    cells = contact_cells(grade, tri[None] / 2000)
    xz = np.vstack((edge, np.asarray(extra) / 2000))
    # Only add an interior point where a child still skips a crest.
    for attempt in range(5):
        fan = triangulate(edge, xz).simplices
        p = np.zeros((len(xz), 3), dtype=np.int64)
        p[:, ::2] = np.rint(xz * 2000)
        p[:, 1] = np.rint((grade(p / 2000) - 0.012) * 1000).astype(int) * 2
        p[:3] = tri
        result = p[fan]
        pos, diff, _ = constraints(cells, result / 2000)
        errors = np.where(sh.contains_xy(inside, *pos.T), abs(diff), 0)
        if attempt == 4 or errors.max(initial=0) < 0.165:
            break
        knot = np.round(pos[errors.argmax()], 3)
        if np.linalg.norm(xz - knot, axis=1).min() < 0.10:
            break
        xz = np.vstack((xz, knot))
    area = np.cross(result[:, 1] - result[:, 0], result[:, 2] - result[:, 0])[:, 1]
    need(
        len(result) % 2
        and len(result) <= 127
        and (area > 0).all()
        and area.sum() == np.cross(tri[1] - tri[0], tri[2] - tri[0])[1],
        "invalid west bank fan",
    )
    return result


def _limit(mesh, parents):
    # Narrow shoulders can turn a new station into a spike. Ease only new
    # vertices back toward the parent plane, on both sides at once. Preserve
    # every old endpoint and stay below the original bank's steepest slope.
    def axes(v):
        return np.concatenate((v[:, :, ::2], np.ones((*v.shape[:2], 1))), axis=2)

    prior = (axes(mesh) @ np.linalg.solve(axes(parents), parents[:, :, 1, None]))[:, :, 0]
    _, ids = np.unique(mesh.reshape(-1, 3), axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    for _ in range(12):
        n = np.cross(mesh[:, 1] - mesh[:, 0], mesh[:, 2] - mesh[:, 0])
        steep = np.linalg.norm(n[:, ::2], axis=1) > 1.41 * n[:, 1]
        if not steep.any():
            return
        at = np.isin(ids, ids[steep])
        y = mesh[:, :, 1]
        y[at] = np.rint((prior[at] + 0.7 * (y[at] - prior[at])) / 2).astype(int) * 2
    raise ValueError("steep west bank fan")


def _boundary(mesh):
    edges = Counter(
        (tuple(a), tuple(b)) for tri in mesh for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True)
    )
    return edges - Counter({(b, a): n for (a, b), n in edges.items()})


def seat(d, changes, moves, splits):
    frame = d.meta["frame"]
    need((frame["x"], frame["z"], frame["cell"]) == (-1600, -1152, 2), "different west bank grid")
    grid = np.memmap(d.folder / "survey.i16", mode="r", dtype="<i2", shape=(frame["rows"], frame["cols"]))
    grade = Grade(d.folder, frame, grid)
    slots, mesh = zip(*_source(d, changes, moves, splits), strict=True)
    mesh = np.array(mesh)
    need(abs(grade(mesh / 2000) - mesh[:, :, 1] / 2000).max() <= 0.25, "missing west bank drape")
    # Verify the dry contact cells covered by this signed plot.
    j, i = np.mgrid[320:383, 190:200]
    for name, width in (("water.u8", frame["cols"]), ("gaps.u8", frame["cols"] - 1)):
        data = np.memmap(d.folder / name, mode="r", dtype="u1")
        k = j * width + i
        need(not np.any(data[k >> 3] & (1 << (k & 7))), "wet or cut west bank")
    refine(mesh, slots, splits, grade, north_lip=True)


def refine(mesh, slots, splits, grade, *, north_lip=False):
    """Bend paired chords over the mounted contact, preserving the full outline."""
    cuts = _cuts(mesh, grade, north_lip=north_lip)
    faces, owners = [], []
    for i, tri in enumerate(mesh):
        extra = []
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
            extra.extend(cuts.get((tuple(a), tuple(b)), ()))
        if extra:
            fan = _fan(tri, extra, grade)
            faces.extend(fan)
            owners.extend([i] * len(fan))
    if not faces and not north_lip:
        return
    need(faces, "missing west bank bends")
    output, ids = np.array(faces), np.array(owners)
    _limit(output, mesh[ids])
    selected = np.unique(ids)
    need(_boundary(mesh[selected]) == _boundary(output), "opened west bank seam")
    for i in selected:
        splits[slots[i]] = output[ids == i]
