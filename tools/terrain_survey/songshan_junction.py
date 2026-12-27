# SPDX-License-Identifier: GPL-3.0-only
"""Reconnect the double-sided stone walk beside Songshan 56, way 884012016.0.

Run after assemble_edges, before pack_edges. Address the native WSP faces,
retaining the earlier 6–7 mm return on the asphalt side of parent 612.
"""

from hashlib import sha256

import numpy as np
import shapely as sh

from claims import reservations
from entrance_bake import Passage
from grade_surface import Grade
from songshan_lawn import EAST, LAWN, TURF, cells, revise_return, turf_panels
from songshan_root import tree_bed
from songshan_trough import verge_bed
from stair_paving import contact_cells
from street_clearance import constraints

BASE = "f6df3839cfb919c7"
FINE = "8d5f202716a9f7ca"
SLAB = [181, 173, 153, 0]
# page, chunk, fragment, native faces and digest of all three XYZs at half-mm resolution
STONE = (
    (
        BASE,
        19,
        14410,
        [526, 527, *range(576, 582), *range(607, 615)],
        "499a71dad87fac39f817405c23f3b3c49a4af801875b7b3c055af0a84643eadb",
    ),
    (
        FINE,
        18,
        1455,
        [0, 1, 7, 8, 9, 10],
        "616522fe7cff903bfb7a74b4050e8bc6609ac5b803f7f60420880785348d82d4",
    ),
    (
        FINE,
        38,
        2886,
        [9, 10],
        "0e489b34cb35bd071b3c4a3d7dfbc5410fa658ee503ff6d00a3d95d181cc9a30",
    ),
    (
        FINE,
        39,
        2897,
        [9, 10, 23, 24, 25],
        "aa021836193adb75b9b2343a43608771f44310453859a8bd5adfc05c326fd1b2",
    ),
    (
        FINE,
        40,
        2923,
        [18, 19, *range(33, 38)],
        "4fd883327cfc6131ce7a55c334e6e6c8a69f61847b9ad743c4bdfac537124424",
    ),
)


def sources(site, groups, ink):
    samples = {}
    for page, chunk, start, numbers, digest in groups:
        selected = []
        for number in numbers:
            tree_child = page == EAST and number in (5309, 5310)
            slot, row = site.face((page, chunk, start, number), derived=tree_child)
            if tree_child and site.faces[row]["face"] != 32:
                raise ValueError("changed market tree parent")
            if site.frames[slot][6] or site.faces[row]["ink"].tolist() != ink:
                raise ValueError("changed Songshan paving source")
            selected.append(row)
        tape = np.rint(site.faces["p"][selected].astype(float) * 2000).astype("<i4")
        if sha256(tape.tobytes()).hexdigest() != digest:
            raise ValueError(f"changed Songshan contour {page}/{chunk}")
        for face, xyz in zip(numbers, tape, strict=True):
            samples[chunk, face] = xyz / 2
    return samples


def walk_rings(src, grade):
    """The imported long strokes on 607, 608 and 613 cut as much as
    517 mm below the support. Use the short paving stations on each side.
    The fine front on 18:8,9 actually runs backwards. Keep its footprint.
    """

    def station(a, b, z):
        p = np.rint(a + (b - a) * (z - a[2]) / (b[2] - a[2])).astype(int)
        p[1] = round(grade(p[None] / 1000)[0] * 1000)
        return p

    def tip(a, b, n, d):
        # Exact lattice points on the original edges on opposite sides
        # of each fractional intersection. Combined overrun <6 mm².
        return np.rint(a + (b - a) * n / d).astype(int)

    def v(face, k=0, chunk=19):
        return np.rint(src[chunk, face][k]).astype(int)

    a, b, start = src[19, 607].astype(int)
    s = v(609, 2)
    r = v(610, 1)
    end, u, w = src[19, 612].astype(int)
    west = [v(580, 2), v(579), v(578)]
    east = [v(0, 1, 18), v(1, 1, 18), v(9, 1, 39), v(526), v(526, 1), v(527), v(527, 1)]
    edge = [v(37, 0, 40), v(36, 0, 40)]
    # Intersections at (-33.16666…, -184.20) and (-26.18261, -146.53913).
    north = tip(v(9, 0, 18), v(9, 1, 18), 33, 600)
    junction = tip(v(9, 0, 18), v(9, 1, 18), 260, 600)
    outer = tip(src[18, 0][0], src[18, 0][1], 67, 100)
    south = [tip(edge[1], v(35, 0, 40), 73, 100), tip(east[6], v(19, 0, 40), 44, 200)]
    join = station(b, east[4], -157850)
    lower = [station(u, end, z) for z in (-170800, -169300, -165000)]
    middle = [station(a, b, z) for z in (-168000, -165000, -162000, -159300)]
    upper = [
        station(a, s, z) for z in (-168000, -165000, -162000, -159300, -156400, -155000)
    ]
    return {
        607: [
            north,
            junction,
            v(7, 0, 18),
            v(9, 0, 38),
            a,
            *middle,
            b,
            join,
            *east[4::-1],
            outer,
        ],
        608: [b, *edge, *south, east[6], east[5], east[4], join],
        609: [a, *middle, b, s, *upper[::-1]],
        610: [a, *upper, s, r],
        612: [end, *lower[::-1], u, west[2], w],
        613: [
            start,
            v(7, 1, 18),
            v(10, 0, 18),
            v(10, 1, 18),
            u,
            west[2],
            tip(west[1], west[2], 1, 3),
            west[1],
            west[0],
        ],
        614: [u, v(24, 1, 39), r, end, *lower[::-1]],
    }


def walk_panels(source, grade):
    panels = {i: cells(ring) for i, ring in walk_rings(source, grade).items()}
    seam = panels[612]
    # The precomputed side command addresses corner 2 followed by 0.
    (i,) = np.flatnonzero((seam[:, [2, 0]] == source[19, 612][[2, 0]]).all((1, 2)))
    seam[[0, i]] = seam[[i, 0]]
    tiles = np.vstack(list(panels.values()))
    top = sh.polygons(tiles[:, :, ::2])
    area = sh.union_all(top)
    if area.area != 10_038_962.5 or sh.area(top).sum() != area.area:
        raise ValueError("changed Songshan walk area")
    before = sh.union_all(sh.polygons(np.array(list(source.values()))[:, :, ::2]))
    kept = sh.union_all(
        sh.polygons(
            np.array([v for (c, i), v in source.items() if c != 19 or i not in panels])[
                :, :, ::2
            ]
        )
    )
    if (before - (area | kept)).area > 0.0001 or abs(
        (area - before).area - 2876927.114
    ) > 0.01:
        raise ValueError("changed Songshan walk coverage")
    deck = tiles / 1000
    _, gap, _ = constraints(contact_cells(grade, deck), deck)
    if abs(gap).max() > 0.020:
        raise ValueError("unsupported Songshan walk")
    return panels, round(float(abs(gap).max()), 6)


def revisions(site, spec, page, chunk, panels, edges):
    """Prepare native child edits without changing the seam or entry addresses."""
    slot = site.index[page, chunk]
    block = next(r for r in spec["fans"] if r[:2] == [page, chunk])
    _, _, tier, start, size, _ = site.blocks[slot]
    used = {i // 8 for i in block[6]} | {r[0] for r in block[7]}
    if (
        tier
        or block[2:5] != [start, size, site.frames[slot][5]]
        or edges[2:5] != [start, size, block[4] + block[5]]
        or used.intersection(panels)
        or any(
            r["page"] == page and r["chunk"] == chunk for r in spec["entries"]["blocks"]
        )
    ):
        raise ValueError("occupied Songshan parents")
    rows = []
    for number, patch in sorted(panels.items()):
        _, row = site.face((page, chunk, start, number), derived=number >= size)
        old, _ = site.sample(slot, row)
        local = site.local(slot, patch / 1000)
        frame = site.frames[slot]
        restored = np.rint((np.asarray(frame[1:4]) + local * frame[4]) * 1000).astype(
            int
        )
        if (
            not np.array_equal(patch, restored)
            or len(patch) % 2 != 1
            or len(patch) > 127
        ):
            raise ValueError("inexact Songshan panel")
        rows.append([number, old, local.ravel().tolist()])
    for codes, stride in [(edges[6], 2), (edges[7], 3)]:
        for key in np.cumsum(codes[::stride]) - 1:
            number, corner = divmod(key, 3)
            if number not in panels:
                continue
            _, old, patch = next(r for r in rows if r[0] == number)
            for i in (corner, (corner + 1) % 3):
                if patch[3 * i : 3 * i + 3] != old[3 * i : 3 * i + 3]:
                    raise ValueError("changed Songshan return")
    return block, edges, rows


def open_area(site, groups, panels, allowance):
    """Reject another surface occupying the junction, including back faces.
    Check the whole contributing blocks, not just the known boundary edges.
    """
    proposed = sh.union_all(sh.polygons(np.vstack(list(panels.values()))[:, :, ::2]))
    occupied = 0
    for page, chunk, *_ in groups:
        span = site.rows(site.index[page, chunk])
        numbers = [n for c, n in panels if c == chunk]
        keep = ~np.isin(site.ids[span], numbers)
        raw = site.faces["p"][span][keep][:, :, ::2]
        x, z, u, v = proposed.bounds
        mm = np.rint(raw.astype(float) * 2000) / 2
        near = ((mm.max(1) > [x, z]) & (mm.min(1) < [u, v])).all(1)
        faces = sh.polygons(mm[near])
        occupied += sh.area(sh.intersection(faces[sh.area(faces) > 0], proposed)).sum()
    if occupied > allowance:
        raise ValueError("occupied Songshan opening")


def fit_songshan_junction(mesh, spec):
    site = Passage(mesh)
    frame = site.meta["frame"]
    grade = Grade(mesh, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    window = sh.union_all(
        [sh.box(-33.9, -188, -23.3, -142), sh.box(-10.4, -167.684, 25, -163.5)]
    )
    for claim in reservations():
        if {BASE, FINE, EAST}.intersection(claim["pages"]) or sh.box(
            *claim["bounds"]
        ).intersects(window):
            raise ValueError("reserved Songshan paving")
    paving, error = walk_panels(sources(site, STONE, SLAB), grade)
    lawn = turf_panels(sources(site, LAWN, TURF), grade)
    open_area(site, STONE, {(19, i): v for i, v in paving.items()}, 6)
    open_area(site, LAWN, lawn, 0)
    tree, replace, bed = tree_bed(site, grade, spec)
    open_area(site, LAWN[:1], {(19, i): v for i, v in bed.items()}, 0)
    verge, extension, strip = verge_bed(site, grade, spec)
    open_area(site, LAWN[:1], {(19, i): v for i, v in strip.items()}, 0)
    before = {(r[0], r[1]): r for r in spec["groundEdges"]}
    west = revise_return(site, before, lawn)
    edits = []
    for row in (west, before[EAST, 6]):
        page, chunk = row[:2]
        panels = {i: v for (c, i), v in lawn.items() if c == chunk}
        if page == BASE:
            panels.update(paving)
            panels.update(tree)
            panels.update(verge)
        edits.append(revisions(site, spec, page, chunk, panels, row))
    total = 0
    # Append without reordering the legacy children.
    for block, edges, rows in edits:
        added = sum(len(r[2]) // 9 - 1 for r in rows)
        block[7].extend(rows)
        block[5] += added
        edges[4] += added
        total += added
    for row, patch in [*replace, extension]:
        row[2] = patch
    before[BASE, 19][:] = west
    return {
        "way": "884012016.0",
        "stone": len(paving),
        "lawn": len(lawn),
        "tree2089": len(tree) + len(replace),
        "verge314": len(strip),
        "added": total,
        "maxStoneErrorM": error,
    }
