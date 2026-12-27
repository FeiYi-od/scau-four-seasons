# SPDX-License-Identifier: GPL-3.0-only
"""Yanshan 5, east of the fourth flight of 969710168.

The planted apron was drawn as long chords above the surveyed walking
surface. Reuse its stone/grass parents and corner weights, including the
fine strip beside the stair. Keep all treads and contact cells. Extend only the suspended plinth.
"""

from collections import defaultdict
from hashlib import sha256
from itertools import pairwise

import numpy as np
import shapely as sh
from admin_bed import append_panels
from claims import reservations
from entrance_bake import Passage
from game_relief import ENGINE
from grade_surface import Grade
from review_plantings import planes
from stair_paving import chain, check_claims, contact_cells, interior, triangulate
from street_clearance import constraints
from survey import read
from yanshan_bank import side
from yanshan_rim import close_rim

PAGE = "db327f2c07a2981a"
FINE = "e05d06181054e78f"
INDEX = ENGINE / "src/content/yanshanBed.json"
# The planted edge, immediately adjoining grass and the two blank stone
# triangles touching the stair. Upper and lower courses are separate.
PANELS = (
    (
        PAGE,
        3,
        306,
        [13, 15, 16, 18, 19, 25, 1919],
        [1, 2, 3, 1767, 1768, 1772, 1776, 1780, 1781, 1785, 1786],
    ),
    (PAGE, 10, 3273, [], [47]),
    (
        PAGE,
        11,
        3848,
        [27, 29, 30, 31, 33, 34, 35],
        [0, 1, 2, 3, 4, 5, 8, 9, 11, 16, 19, 24, 26],
    ),
    (PAGE, 14, 4644, [162], []),
    (FINE, 13, 168, [424, 426], []),
)
TURF = [153, 183, 97, 4]


def profile(grade, deck):
    """Tie into the unchanged perimeter behind the brick wall. The front
    of the wall is at Z -579.6 and the return at X 153.4. In all exposed
    areas the half-metre support, not the old apron, supplies the height.
    """
    rim = np.unique(deck.reshape(-1, 3), axis=0)
    rim = rim[(rim[:, 2] >= -578.1) & (rim[:, 2] <= -578) & (rim[:, 0] <= 151.5)]
    relief = rim[:, 1] - grade(rim)

    def surface(points):
        x, z = points[:, 0], points[:, 2]
        h = grade(points)
        hidden = np.clip((z + 579.25) / 1.15, 0.0, 1.0) * np.clip(
            (153.35 - x) / 1.85, 0.0, 1.0
        )
        h += hidden * np.clip(-577 - z, 0.0, 1.0) * np.interp(x, rim[:, 0], relief)
        # End on the original straight edge of the next unmodified panel.
        t = np.clip((z + 575.5) / 0.6, 0.0, 1.0) * np.clip((155.5 - x) / 0.4, 0.0, 1.0)
        return h + t * (np.interp(x, [151.5, 155.1], [3.740, 2.782]) - h)

    return surface


def corner(v, target):
    x, y, z = v
    if z >= -578.1 and x < 153.4 or z >= -574.9 or x > 156.8:
        return y
    # These copies were already welded by ground_edges. A signed cut
    # takes over the six automatic height edits on this chunk.
    if (x, z) == (140.6, -582.4):
        return 0.458
    if (
        x == 137
        and z < -583.09
        or z <= -582.08
        and x >= 140.1
        or (x, z) in ((147.9, -581.8), (151.5, -581.5))
    ):
        return y
    if (x, z) == (133.3, -581.2):
        return np.floor(target * 1000 + 0.5000001) / 1000
    return target


def knots(deck, steps, surface):
    """Derive each pair of reversed chains once, in the coarser quantum.
    Keep the single-sided outer edges. Exceptions are the three controls
    joining the dense turf grid, the stair cheek and the exposed front.
    """
    vertices = np.rint(deck[:, :, ::2] * 2000).astype(int)
    lines = [
        [(tuple(x), tuple(y)) for x, y in zip(v, np.roll(v, -1, axis=0), strict=True)]
        for v in vertices
    ]
    pairs = defaultdict(list)
    for i, edges in enumerate(lines):
        for u, v in edges:
            pairs[tuple(sorted((u, v)))].append(i)
    tape = {}
    for (u, v), rows in pairs.items():
        a, b = np.array([u, v]) / 2000
        if len(rows) > 2:
            raise ValueError("overlapping Yanshan bed")
        pts = []
        if len(rows) == 2:
            pts = chain(u, v, surface)
        elif tuple(a) == (137., -583.33) and tuple(b) == (137., -583.09):
            # Back of the measured wall and the 20 mm coping overhang.
            pts = [[137., -583.217], [137., -583.197]]
            # Continue inside this triangle to its original far corner.
            far = vertices[rows[0]]
            peak, = far[far[:, 0] > u[0]]
            pts.extend(chain(np.rint(np.array(pts[0]) * 2000), peak, surface))
        elif a[0] == 137 == b[0] and a[1] < -582 < b[1]:
            pts = [[137.0, -582.0], [137.0, -581.75]]
        elif a[1] == b[1] == -581.2:
            pts = chain(u, v, surface)
        elif a[0] == 132.899 and b[0] == 132.9:
            pts = [a + (z - a[1]) / (b[1] - a[1]) * (b - a) for z in (-580.9, -581.0)]
        elif a[0] == 132.889 and b[0] == 132.899:
            pts = [
                a + (z - a[1]) / (b[1] - a[1]) * (b - a)
                for z in (-578.5, -579.0, -579.5, -580.0, -580.319, -580.5)
            ]
        seq = [(p, max(steps[rows])) for p in pts]
        tape[u, v], tape[v, u] = seq, seq[::-1]
    return [[k for e in row for k in tape[e]] for row in lines]


def cut(grade, surface, tri, q, extra, stone):
    edge = tri[:, ::2]
    inside = interior(edge) if edge[:, 1].max() > -582.4 else []
    pts = np.array([*edge, *(v for v, _ in extra), *inside])
    steps = [q] * 3 + [s for _, s in extra]

    def fan(pts):
        quantum = np.full(len(pts), q)
        quantum[: len(steps)] = steps
        xyz = np.c_[pts[:, 0], np.zeros(len(pts)), pts[:, 1]]
        xyz[3:] = np.rint(xyz[3:] / quantum[3:, None]) * quantum[3:, None]
        xyz[:, 1] = np.rint(surface(xyz) / quantum) * quantum
        for i, v in enumerate(tri):
            xyz[i, 1] = corner(v, xyz[i, 1])
        return xyz[triangulate(edge, pts).simplices] if len(pts) > 3 else xyz[None]

    out = fan(pts)
    if stone:
        # The worst discrepancy between planar triangulations occurs at
        # a crossing of edges. Refine interiors only, never one side of a join.
        cells = contact_cells(grade, tri[None])
        inside = sh.Polygon(edge).buffer(-0.020)
        for _ in range(14):
            xz, dy, _ = constraints(cells, out)
            use = (xz[:, 1] <= -579.5) & sh.contains_xy(inside, *xz.T)
            error = np.where(use, abs(dy), 0.0)
            v = xz[error.argmax()]
            if error.max() < 0.006 or np.min(np.linalg.norm(pts - v, axis=1)) < 0.010:
                break
            pts = np.vstack([pts, v])
            out = fan(pts)
    return out


def dense_bank(lawn, stone, grade):
    """Only lower contacts that would show through the new wearing course.
    Apply the same correction to every occurrence of a shared turf corner.
    """
    _, delta, j = constraints(stone, lawn)
    verts, ids = np.unique(lawn.reshape(-1, 3), axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    x, h, z = verts.T
    adjust = np.zeros(len(verts), dtype=bool)
    adjust[ids[j[delta > -0.015]]] = True
    adjust &= (x >= 132.875) & (z >= -581.5) & (z < -578.1)
    h[adjust] = (
        np.rint(np.minimum(h[adjust], grade(verts[adjust]) - 0.023) * 1000) / 1000
    )
    ridge = (x == 137) & (z == -583)
    h[ridge] = np.rint(grade(verts[ridge]) * 1000) / 1000
    h[(z == -582) & (x == 137)] = 0.785
    return verts[ids]


def tie(row, studs):
    """Split X 137 on the knots already present in the adjoining page."""
    a, b, c = np.roll(row, -np.argmax(row[:, 0] < 137), axis=0)
    support = [[137, h, z] for z, h in studs]
    rail = [b, *sorted(support, key=lambda v: abs(v[2] - b[2])), c]
    return np.array([[a, u, v] for u, v in pairwise(rail)])


def underlay(stone, under):
    """Two earlier faces below the stair reach under this course. Move
    only their buried eastern endpoints, preserving the stair end exactly.
    """
    pos, dy, j = constraints(stone, under)
    result = under.copy()
    for k, v in enumerate(under):
        t = v[:, ::2]
        uv = (pos[j == k] - t[0]) @ np.linalg.inv(t[1:] - t[0])
        weight = np.c_[1 - uv.sum(1), uv][:, t[:, 0] == 133.3].sum(1)
        if min(weight) <= 0:
            raise ValueError("old stair course moved")
        drop = np.ceil(((dy[j == k] + 0.008) / weight).max() * 1000) / 1000
        if not 0 < drop < 0.35:
            raise ValueError("unmeasured old stair course")
        result[k, t[:, 0] == 133.3, 1] -= drop
    return result


def read_source(site):
    slots, points, hard = {}, {}, set()
    for page, chunk, start, stone, grass in PANELS:
        for number in stone + grass:
            i, row = site.face((page, chunk, start, number))
            ink = site.faces[row]["ink"].tolist()
            if number in stone:
                if ink[:3] != [174, 170, 153] or ink[3] not in (0, 100, 101, 102, 103):
                    raise ValueError("different planted apron")
                hard.add(row)
            elif ink != TURF:
                raise ValueError("different Yanshan bank")
            slots[chunk, number] = row
            points[row] = i
    return slots, points, hard


def bake(site):
    f = site.meta["frame"]
    grade = Grade(site.capture, f, site.grid.reshape(f["rows"], f["cols"]))
    slots, points, hard = read_source(site)

    def world(ids):
        return np.rint(site.faces["p"][ids].astype(float) * 2000) / 2000

    deck = world(list(points))
    steps = np.array([site.frames[i][4] for i in points.values()])
    surface = profile(grade, deck)
    cuts = knots(deck, steps, surface)
    patches = {
        k: cut(grade, surface, tri, q, extra, k in hard)
        for k, tri, q, extra in zip(points, deck, steps, cuts, strict=True)
    }
    stone = np.vstack([patches[k] for k in sorted(hard)])
    slot = site.index[PAGE, 3]
    rows = site.rows(slot)
    ix = np.arange(rows.start, rows.stop)
    mask = (
        (site.ids[ix] > 100)
        & (site.ids[ix] < 1767)
        & (site.faces["ink"][ix] == TURF).all(1)
    )
    dense = ix[mask]
    soil = world(dense)
    lawn = dense_bank(soil, stone, surface)
    for k, v in zip(dense, lawn, strict=True):
        if not np.array_equal(v, world(k)):
            points[k] = slot
            patches[k] = v[None]
            slots[3, int(site.ids[k])] = k
    seam = np.array([[137., 0., -582.8], [137., 0., -582.1]])
    for number, levels in (
        (1408, list(zip(seam[:, 2], np.round(surface(seam), 3), strict=True))),
        (1434, [(-581.75, 0.849), (-581.5, 0.912), (-581.2, 0.989), (-581.1, 1.003)]),
    ):
        k = slots[3, number]
        patches[k] = tie(patches[k][0], levels)
    stacked = np.vstack(
        [patches.get(k, v[None]) for k, v in zip(dense, soil, strict=True)]
    )
    under = [site.face((PAGE, 3, 306, n))[1] for n in (20, 23)]
    inside = underlay(stone, world(under))
    for k, v in zip(under, inside, strict=True):
        points[k] = slot
        patches[k] = v[None]
    return points, patches, slots, hard, stacked, inside, grade


def front(patch, lawn, q):
    """Turn down the exposed stone edge to the real intersecting lawn.
    Keep all of its original breakpoints. At the eastern tip both courses
    converge and a final pair of triangles closes the tapered return.
    """
    vertices = np.unique(patch.reshape(-1, 3), axis=0)
    rim = vertices[np.abs(vertices[:, 2] + 581.2) < 1.0e-8]
    line = sh.LineString(rim[:, ::2])
    hits = sh.intersection(sh.polygons(lawn[:, :, ::2]), line)
    xz, indices = sh.get_coordinates(hits, return_index=True)
    h = (planes(lawn)[indices] * np.c_[xz, np.ones(len(xz))]).sum(1)
    unique, which = np.unique(np.round(xz[:, 0], 6), return_index=True)
    cover = np.interp(unique, rim[:, 0], rim[:, 1]) - h[which]
    if (
        min(cover) < -1.0e-6
        or max(cover) > 0.035
        or abs(unique[0] - rim[0, 0]) > 1.0e-6
        or abs(unique[-1] - rim[-1, 0]) > 1.0e-6
    ):
        raise ValueError("disconnected Yanshan front")
    # Round down on the inner face. Split at the actual lawn kink
    # before the last interval to preserve a closed taper.
    x = np.unique(np.r_[rim[:, 0], unique[(unique > 136) & (unique < 137)]])
    top = np.c_[x, np.interp(x, rim[:, 0], rim[:, 1]), np.full(len(x), -581.2)]
    low = top.copy()
    low[:, 1] = np.interp(x, unique, h[which])
    low[:-1, 1] -= 0.001
    low[-1, 1] -= 0.001 if x[-1] < 137 else 0.0
    high = np.rint(top / q).astype(int)
    bottom = np.rint(low / q).astype(int)
    result = []
    for i in range(1, len(x)):
        result.extend(side(bottom[i - 1], bottom[i], high[i - 1], high[i]))
    return np.array(result) * q


def cheek(site, patch):
    """Return to the existing upper planted lip behind the stair. This is
    the measured gap between the outside of 428 and the refitted 426.
    """
    _, row = site.face((FINE, 13, 168, 428))
    old = site.faces[row]
    _, b, a = np.rint(old["p"].astype(float) * 2000).astype(int)
    if (
        old["ink"].tolist() != [174, 170, 153, 0]
        or not np.array_equal(a, [265794, 4056, -1160638])
        or not np.array_equal(b, [265778, 6292, -1156200])
    ):
        raise ValueError("changed stair cheek")
    line = np.unique(np.rint(patch.reshape(-1, 3) * 2000).astype(int), axis=0)
    rim = line[(line[:, 0] <= a[0]) & (line[:, 2] >= a[2])][::-1]
    if not np.array_equal(rim[-1], b) or rim[0, 2] != a[2]:
        raise ValueError("open stair cheek")
    top = np.rint(a + (b - a) * (rim[:, 2:3] - a[2]) / (b[2] - a[2])).astype(int)
    output = []
    for i in range(1, len(rim)):
        output.extend(side(rim[i - 1], rim[i], top[i - 1], top[i]))
    return np.array(output) / 2000


def validate(site, points, patches, hard, stacked, inside, grade):
    stone = np.vstack([patches[k] for k in sorted(hard)])
    cells = contact_cells(grade, stone)
    xz, dy, _ = constraints(cells, stone)
    active = (
        ((xz[:, 1] <= -579.6) | (xz[:, 0] >= 153.4))
        & (xz[:, 1] >= -581.2)
        & (xz[:, 1] <= -578.1)
    )
    if not active.any() or abs(dy[active]).max() > 0.008:
        raise ValueError("floating Yanshan apron")
    for soil in (stacked, inside):
        _, gap, _ = constraints(stone, soil)
        if gap.max() > 1.0e-6:
            raise ValueError("uncovered Yanshan bed")
    # Subdivision may round a shared edge on its common lattice. Check
    # union and total area separately so overlaps cannot cancel holes.
    result = np.vstack(list(patches.values()))
    old = np.rint(site.faces["p"][list(points)].astype(float) * 2000) / 2000
    check_claims([(0, old, result)])
    for tri in patches.values():
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        if n[:, 1].min() < 1.0e-7:
            raise ValueError("folded Yanshan bed")
    panels = np.vstack([patches[k] for k in sorted(hard)])
    original = np.rint(site.faces["p"][sorted(hard)].astype(float) * 2000) / 2000
    tiles = sh.polygons(panels[:, :, ::2])
    before, after = sh.union_all(sh.polygons(original[:, :, ::2])), sh.union_all(tiles)
    if (before ^ after).area > 0.001 or sh.area(tiles).sum() - after.area > 1e-6:
        raise ValueError("broken Yanshan pavement")
    return float(abs(dy[active]).max())


def footings(site, grade, points, patches):
    """Continue only the planted plinth which now has daylight below it.

    src/campus/terrain743/footings.py#walls segments the ring at 2.04 m.
    Each beam extends 7 mm past its centreline at either end. Use a
    single return across each 14 mm joint, not two coplanar slivers.
    """

    def source(page, chunk, fragment, number):
        i, row = site.face((page, chunk, fragment, number))
        if site.faces[row]["ink"].tolist() != [126, 119, 106, 41]:
            raise ValueError("different Yanshan plinth")
        points[row] = i
        return row, np.rint(site.faces[row]["p"].astype(float) * 1000).astype(int)

    back = [source(PAGE, 3, 306, n) for n in (1859, 1863, 1867)]
    front = [source(PAGE, 3, 306, n) for n in (1861, 1865, 1869)]
    end = source(FINE, 13, 168, 172)
    inner = np.array([p[:2] for _, p in back])
    outer = np.array([p[1::-1] for _, p in front])
    if (
        np.any(inner - outer != [0, 0, 102])
        or np.any(inner[:, 1, 0] - inner[:, 0, 0] != 2044)
        or np.any(inner[:-1, 1, 0] - inner[1:, 0, 0] != 14)
        or not np.array_equal(end[1][:2], [inner[-1, 1], outer[-1, 1]])
    ):
        raise ValueError("changed Yanshan footing width")
    axis = (inner + outer) // 2
    axis[:, 0, 0] += 7
    axis[:, 1, 0] -= 7
    if not np.array_equal(axis[:-1, 1, ::2], axis[1:, 0, ::2]):
        raise ValueError("broken Yanshan footing")
    height = np.rint(grade(axis.astype(float) / 1000) * 1000).astype(int) - 310
    if not np.array_equal(height, [[1197, 1094], [1094, 996], [996, 947]]):
        raise ValueError("changed Yanshan foundation")
    for beams, flip in [(back, False), (front, True), ([end], False)]:
        for j, (row, old) in enumerate(beams):
            top = old[:2].copy()
            if row != end[0]:
                # End on the preceding panel's exact outside corner.
                top[int(flip), 0] += 14
                ys = height[j, ::-1] if flip else height[j]
            else:
                ys = height[-1, 1]
            base = top.copy()
            base[:, 1] = ys
            patches[row] = (
                np.array([old, [*base, top[1]], [base[0], top[1], top[0]]]) / 1000
            )


def rear_joint(site, spec, patches):
    """Join the shared turf edge behind the toe wall to the signed verge.

    Keep the already baked sidewalk, its six upright returns and its
    frontage. Only the exposed cut at X 137 runs back up to the lawn.
    Parent 650 passes to the final bed signature with its original vertices.
    """
    slot, row = site.face((PAGE, 3, 306, 650))
    fan = next(b for b in spec["fans"] if b[:3] == [PAGE, 3, 306])
    prior = next((r for r in fan[7] if r[0] == 650), None)
    old, ink = site.sample(slot, row)
    if (not prior or len(prior) != 3 or prior[1] != old or ink != TURF
            or site.frames[slot][4] != .001 or row not in patches
            or sha256(np.array(old + prior[2], "<i2").tobytes()).hexdigest()
            != "04c8c1adfa263d7dfe8e6f9bc4297633f139aed47bd5b3bd59839111ba6fb7da"):
        raise ValueError("changed Yanshan verge return")
    edges = []
    for n in (1781, 1786):
        _, k = site.face((PAGE, 3, 306, n))
        edges.append(site.local(slot, patches[k]))
    east = np.unique(np.vstack(edges).reshape(-1, 3), axis=0)
    east = east[east[:, 0] == old[0]]
    east = east[np.argsort(east[:, 2])]
    if (east[:, 2].tolist() != [16670, 16783, 16803, 16910, 17000]
            or not np.array_equal(site.local(slot, patches[row])[0, 0], east[-1])):
        raise ValueError("missing Yanshan rear edge")
    faces = np.array(prior[2]).reshape(-1, 3, 3)
    a, b = faces[1, :2]
    c, tip, toe = faces[0, 2], faces[7, 2], faces[6, 2]
    crest = [[a, b, tip], [a, tip, toe], [a, toe, c]]
    crest.extend([b, end, start] for start, end in pairwise(np.vstack([tip, east])))
    crest = np.asarray(crest)
    dh = crest[:, 1] - crest[:, 0]
    normal = np.cross(dh, crest[:, 2] - crest[:, 0])
    before = sh.union_all(sh.polygons(faces[1:3, :, ::2]))
    if (min(normal[:, 1]) <= 0 or not sh.union_all(sh.polygons(crest[:, :, ::2])).equals(before)
            or normal[:, 1].sum() != 2 * before.area):
        raise ValueError("folded Yanshan rear joint")
    # Preserve the existing child numbers of the front and side strips.
    mesh = np.vstack([faces[:1], crest[:2], faces[3:], crest[2:]])
    patches[row] = mesh * .001 + site.frames[slot][1:4]
    fan[7].remove(prior)
    fan[5] -= len(faces) - 1


def panels(site, spec):
    locked = {(b["page"], b["chunk"]) for b in spec["entries"]["blocks"]}
    blocked = {p for claim in reservations() for p in claim["pages"]}
    for page, chunk, _, _, _ in PANELS:
        i = site.index[page, chunk]
        if page in blocked or (page, chunk) in locked or site.frames[i][6]:
            raise ValueError("protected Yanshan bank")
    points, patches, slots, hard, stacked, inside, grade = bake(site)
    error = validate(site, points, patches, hard, stacked, inside, grade)
    for key in ((13, 424), (3, 19)):
        row = slots[key]
        faces = front(patches[row], stacked, site.frames[points[row]][4])
        patches[row] = np.vstack([patches[row], faces])
    row = slots[13, 426]
    patches[row] = np.vstack([patches[row], cheek(site, patches[row])])
    footings(site, grade, points, patches)
    close_rim(site, spec, PAGE, TURF, points, patches)
    rear_joint(site, spec, patches)
    corners = np.memmap(
        site.capture / "corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 12)
    )
    result = defaultdict(list)
    for k, i in points.items():
        old, ink = site.sample(i, k)
        patch = site.local(i, patches[k]).ravel().tolist()
        paint = corners[k].tolist()
        if (
            len(patch) % 18 != 9
            or len(patch) > 127 * 9
            or paint[:4] != ink
            or any(paint[t : t + 3] != ink[:3] for t in (4, 8))
            or site.ids[k] != site.faces[k]["face"]
        ):
            raise ValueError("invalid Yanshan bed source")
        if old != patch:
            result[i].append((int(site.ids[k]), paint, old, patch))
    return result, error


def fit_bed(mesh, spec):
    site = Passage(mesh)
    patches, error = panels(site, spec)
    if append_panels(site, spec["fans"], patches) != read(INDEX):
        raise ValueError("unverified Yanshan apron")
    return {
        "plot": "969710168",
        "parents": sum(map(len, patches.values())),
        "added": sum(len(r[3]) // 9 - 1 for rows in patches.values() for r in rows),
        "maxErrorM": round(error, 6),
    }
