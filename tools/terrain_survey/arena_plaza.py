# SPDX-License-Identifier: GPL-3.0-only
"""Recover the south arena forecourt against its existing ground contacts.

All parents belong to the single walk surface west of the bridge. Keep
both ends of the footpath, the lawn perimeter and each corner's blend
weight. No new sheet, support geometry, road grade or model offsets.
"""

from collections import defaultdict

import numpy as np
import shapely as sh
from admin_bed import append_panels
from entrance_bake import Passage
from game_relief import ENGINE
from grade_surface import Grade
from paving_grade import Q, key, triangle
from stair_paving import chain, check_claims, contact_cells
from street_clearance import constraints
from survey import read

INDEX = ENGINE / "src/content/arenaPlaza.json"

WEST = "2f8d169b3efd43a5"
EAST = "a934f986fa240438"
THIN = "2d26728a06e834c8"
GROUPS = [
    (WEST, 8, 2122, [18, 19, *range(55, 93)]),
    (WEST, 10, 3345, [*range(216, 231), *range(232, 244), 249, 251]),
    (WEST, 14, 5218, range(14)),
    (
        WEST,
        16,
        7609,
        [
            124,
            130,
            *range(132, 181),
            184,
            *range(186, 190),
            191,
            193,
            194,
            195,
            *range(202, 214),
            *range(216, 222),
        ],
    ),
    (WEST, 17, 10097, range(49)),
    (
        EAST,
        3,
        3701,
        [141, 143, 145, 146, *range(148, 155), *range(162, 174), *range(179, 190)],
    ),
    (EAST, 4, 4684, [2, *range(8, 12), *range(15, 41), 42, 46, 47, 48]),
    (THIN, 0, 0, [6, 8, *range(10, 16), 18]),
    (THIN, 9, 166, [0, 1]),
    (THIN, 10, 188, [0, 1]),
]


def collect(site):
    source, faces = {}, {}
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r").reshape(
        -1, 12
    )
    for page, chunk, first, ids in GROUPS:
        for face in ids:
            i, idx = site.face([page, chunk, first, face])
            old, _ = site.sample(i, idx)
            paint = corners[idx].tolist()
            _, x, y, z, q, _, mask = site.frames[i]
            if (
                mask
                or q not in (0.002, 0.001, 0.0005)
                or site.blocks[i][2] != int(page == THIN)
            ):
                raise ValueError("unexpected plaza frame")
            if not (
                paint == [153, 183, 97, 4] * 3
                or paint == [174, 170, 153, 0] * 3
                or all(
                    paint[j : j + 3] == [174, 170, 153] and 100 <= paint[j + 3] <= 103
                    for j in (0, 4, 8)
                )
            ):
                raise ValueError("unexpected plaza paint")
            k = (page, chunk, face)
            source[k] = i, old, paint
            faces[k] = np.reshape(old, (3, 3)) * q + [x, y, z]
    return source, faces


def profile(u, v, grade):
    points = chain(u, v, grade)
    if not points:
        return []
    # Only insert stations on visibly non-linear edges. Reversed owners
    # consume the same positions, including the L0/L1 interface.
    start, end = np.asarray([u, v]) * 0.0005
    d = end - start
    xz = np.vstack((start, points, end))
    along = ((xz - start) @ d) / (d @ d)
    height = grade(np.c_[xz[:, 0], np.zeros(len(xz)), xz[:, 1]])
    error = abs(height - np.interp(along, [0.0, 1.0], height[[0, -1]]))
    return [] if error.max() <= 0.014 else points


def ties(site, fixed, source, faces):
    """Match terminal corners even when two WSP frames round differently."""
    anchors = defaultdict(list)
    for k, tri in faces.items():
        i, _, paint = source[k]
        for p in tri:
            if key(p) in fixed:
                anchors[key(p)].append((site.frames[i][4], paint[0], p[1]))
    result = {}
    # At the grass tip the original paving stopped 63 mm below the bank.
    # Bind to the existing verge corner, also shared with the unedited slope.
    tip = (-26600, 1186000)
    for at, copies in anchors.items():
        _, _, y = max(copies)
        if at == tip:
            if {round(h * 1000) for _, _, h in copies} != {-1417, -1354}:
                raise ValueError("changed arena verge")
            (y,) = {h for _, red, h in copies if red == 153}
        elif max(abs(y - h) for _, _, h in copies) > 0.00101:
            raise ValueError("changed arena tie")
        result[at] = y
    return result


def perimeter(site, source, changes):
    """Keep the original side joins that locked splits remove from ground_edges.

    Each pair is an actual opposed edge. Only the vertical edge is closed,
    never the surface, using the same paired triangles as groundEdges.ts.
    """
    north = "e21960288486c5a8"
    east = "ef8652b8a390df06"
    pairs = [
        ((WEST, 8, 18), (WEST, 10, 3345, 215)),
        ((WEST, 8, 19), (WEST, 8, 2122, 17)),
        ((WEST, 8, 59), (WEST, 8, 2122, 519)),
        ((WEST, 8, 79), ("55c2f347a3af042d", 19, 8528, 1)),
        ((WEST, 10, 251), (THIN, 0, 0, 19)),
        ((WEST, 14, 6), (north, 18, 3098, 35)),
        ((WEST, 14, 7), (north, 18, 3098, 33)),
        ((WEST, 14, 8), (north, 18, 3098, 32)),
        ((WEST, 16, 179), (WEST, 16, 7609, 15)),
        ((WEST, 16, 213), (THIN, 9, 166, 21)),
        ((EAST, 3, 169), (east, 0, 0, 19)),
        ((EAST, 3, 170), (east, 0, 0, 18)),
        ((THIN, 0, 10), (THIN, 0, 0, 9)),
        ((THIN, 0, 18), (THIN, 0, 0, 17)),
    ]
    for k, other in pairs:
        i, n = site.face(other)
        old, ink = site.sample(i, n)
        if int.from_bytes(bytes(ink), "big") not in (
            0xB5AD9900,
            0xAEAA9900,
            0x99B76104,
            0x89936F09,
        ):
            raise ValueError("changed plaza neighbour")
        _, x, y, z, step, *_ = site.frames[i]
        rim = np.reshape(old, (3, 3)) * step + [x, y, z]
        opposed = {
            (key(b), key(a)): (b[1], a[1])
            for a, b in zip(rim, np.roll(rim, -1, axis=0), strict=True)
        }
        patch = changes[k]
        (edge,) = [
            (a, b)
            for tri in patch
            for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True)
            if (key(a), key(b)) in opposed
        ]
        a, b = edge
        q = site.frames[source[k][0]][4]
        d = opposed[key(a), key(b)] - np.array(edge)[:, 1]
        if not 0.00049 <= max(abs(d)) <= 0.00401:
            raise ValueError("changed plaza joint")
        dy = np.sign(d) * np.ceil(np.maximum(0.0, abs(d) - 1e-7) / q) * q
        u, v = np.array(edge) + dy[:, None] * [0, 1, 0]
        if np.prod(dy) < 0:
            mid = a + (b - a) * dy[0] / (dy[0] - dy[1])
            mid[1] = np.rint(mid[1] / q) * q
            wall = [[a, u, mid], [b, v, mid]]
        else:
            wall = [[a, u, b], [b, v, u]]
        changes[k] = np.vstack((patch, wall))
    return len(pairs)


def panels(site):
    source, faces = collect(site)
    frame = site.meta["frame"]
    grade = Grade(site.capture, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    edges = defaultdict(int)
    for tri in faces.values():
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
            edges[tuple(sorted((key(a), key(b))))] += 1
    # Pin the outside to the existing neighbours. Propose cuts only on
    # shared edges, once for both the plaza and the matching turf.
    fixed = {k for edge, owners in edges.items() if owners == 1 for k in edge}
    pins = ties(site, fixed, source, faces)
    seams = {}
    for (u, v), owners in sorted(edges.items()):
        if owners > 2:
            raise ValueError("ambiguous plaza edge")
        if owners == 1:
            continue
        points = profile(u, v, grade)
        if points:
            seams[u, v], seams[v, u] = points, points[::-1]
    changes = {}
    for k, tri in faces.items():
        ends = tri.copy()
        samples = np.rint(grade(tri) / Q) * Q
        stations = []
        for j, (a, b) in enumerate(zip(tri, np.roll(tri, -1, axis=0), strict=True)):
            ends[j, 1] = pins.get(key(a), samples[j])
            stations.extend(seams.get((key(a), key(b)), []))
        try:
            patch = triangle(grade, tri, ends, stations, True, bank=True)
        except ValueError as exc:
            raise ValueError(f"plaza parent {k}: {exc}") from exc
        changes[k] = patch

    check_claims([(k, faces[k], patch) for k, patch in changes.items()])
    before = np.stack(list(faces.values()))
    after = np.vstack(list(changes.values()))
    footprint = sh.union_all(sh.polygons(before[:, :, ::2]))
    paving = sh.polygons(after[:, :, ::2])
    merged = sh.union_all(paving)
    if (
        footprint.symmetric_difference(merged).area > 1e-7
        or abs(sh.area(paving).sum() - merged.area) > 1e-7
    ):
        raise ValueError("plaza footprint changed")

    # Check the extrema on the full intersections with the contact grid.
    # The unchanged eastern tie-in already sits 160 mm above its bed.
    cells = contact_cells(grade, before)
    peak, residual = (
        float(abs(constraints(cells, t)[1]).max()) for t in (before, after)
    )
    if peak < 0.65 or residual > 0.161:
        raise ValueError(f"unexpected arena plaza grade {peak} -> {residual}")
    returns = perimeter(site, source, changes)
    groups = defaultdict(list)
    for k, patch in changes.items():
        i, old, paint = source[k]
        local = site.local(i, patch)
        _, x, y, z, q, *_ = site.frames[i]
        if len(patch) > 127 or np.max(abs(local * q + [x, y, z] - patch)) > 1e-6:
            raise ValueError(f"plaza off WSP frame {k}")
        groups[i].append((k[2], paint, old, local.ravel().tolist()))
    return groups, {
        "area": round(footprint.area, 6),
        "parents": len(before),
        "extra": len(after) - len(before) + 2 * returns,
        "joints": returns,
        "before": round(peak, 6),
        "after": round(residual, 6),
    }


def fit_plaza(mesh, spec):
    site = Passage(mesh)
    rows, result = panels(site)
    if append_panels(site, spec["fans"], rows) != read(INDEX):
        raise ValueError("unverified arena plaza")
    return result
