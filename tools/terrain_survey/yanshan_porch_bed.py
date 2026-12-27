# SPDX-License-Identifier: GPL-3.0-only
"""Recover the planted edge and flags at the YS-115 stairs.

Both pages already have their own approved edits. Consume the original
grade commands only on the subdivided parents, keeping all other faces,
including both ends of the neighbouring path, byte-for-byte.
"""

from collections import defaultdict
from itertools import pairwise

import numpy as np
from admin_bed import panel
from entrance_bake import Passage
from grade_surface import Grade
from road_openings import bind, deltas
from stair_paving import chain, interior, triangulate
from survey import ROOT, read
from yanshan_porch import FRONT, EAST, GROUND, SOURCE, HOST

INDEX = ROOT / "engine/src/content/yanshanPorchBed.json"
PLOTS = {
    FRONT: [49, 51, 52, 53, 55, 56, 57, 58, 60, 72, 76, 123, 142, 151, 153, 154, 156],
    EAST: [24, 25, 130, 131, 132, 133, 134, 135, 136, 137, 140, 141, 169, 369, 376],
}
FRAMES = {FRONT: (465, 465, 504, 2735161480), EAST: (662, 666, 12, 4212337016)}


def gather(site, spec):
    records = {tuple(r[:3]): r for r in spec["fans"]}
    blocks = {tuple(r[:3]): r for r in spec["groundEdges"]}
    deck = {}
    for key, indices in PLOTS.items():
        k = site.index[key[:2]]
        span = site.rows(k)
        frame = site.frames[k]
        size, before, extra, stamp = FRAMES[key]
        fan, edge = records[key], blocks[key]
        if (not np.array_equal(site.ids[span], np.arange(before)) or frame[6]
                or frame[4] != (.001 if key == FRONT else .002)
                or fan[3:7] != [size, before, extra, []]
                or edge[3:6] != [size, before + extra, stamp]
                or any(f in indices for f, *_ in fan[7])):
            raise ValueError("stale or occupied porch edge")
        moves, sides = deltas(edge[6], 2), deltas(edge[7], 3)
        if bind(site, k, moves, sides) != edge[5:]:
            raise ValueError("unverified old porch edge")
        for face in indices:
            _, j = site.face([*key, face])
            p = np.rint(site.faces[j]["p"].astype(float) * 1000).astype(int)
            for i in range(3):
                slot = 3 * face + i
                p[i, 1] += moves.pop(slot, [0])[0]
                sides.pop(slot, None)
            deck[key, face] = p
        edge[5:] = bind(site, k, moves, sides)
    return deck, records, blocks


def endpoints(a, b):
    return tuple(sorted([tuple(a[::2]), tuple(b[::2])]))


def shape(deck, grade):
    neighbours = defaultdict(list)
    for addr, p in deck.items():
        for a, b in pairwise([*p, p[0]]):
            neighbours[endpoints(a, b)].append((addr, a, b))
    locks, edges = set(), {}
    for edge, rows in neighbours.items():
        if len(rows) == 1:
            locks.update(edge)
        elif len(rows) == 2:
            edges[edge] = chain(*(np.array(p) * 2 for p in edge), grade)
        else:
            raise ValueError("overlapping porch boundary")

    fixed = np.array([r[0][1:] for r in neighbours.values() if len(r) == 1])
    start = fixed[:, 0]
    delta = fixed[:, 1] - start
    # Quantise every new shared vertex on the coarser (2 mm) lattice
    # first. The two copies coincide even at the z=-512 page boundary.
    parts = {}
    for addr, p in deck.items():
        base = p[:, ::2] / 1000
        vertices = [*base]
        for a, b in pairwise([*p, p[0]]):
            vertices.extend(edges.get(endpoints(a, b), []))
        vertices.extend(interior(base))
        pts = np.array(vertices)
        xyz = np.zeros((len(pts), 3), dtype=int)
        xyz[:, ::2] = np.rint(pts * 500).astype(int) * 2
        xyz[:, 1] = np.rint(grade(xyz / 1000) * 500).astype(int) * 2
        # At a retained outer edge the pre-existing triangle is still a
        # single chord over several height cells. Blend the nearest stations
        # to that chord instead of leaving a spike on the adjacent slope.
        v = xyz[:, None, ::2] - start[:, ::2]
        t = ((v * delta[:, ::2]).sum(2) / (delta[:, ::2] ** 2).sum(1)).clip(0, 1)
        line = start + t[:, :, None] * delta
        radius = .53 * np.linalg.norm(xyz[:, None, ::2] - line[:, :, ::2], axis=2)
        lower = (line[:, :, 1] - radius).max(1)
        upper = (line[:, :, 1] + radius).min(1)
        xyz[:, 1] = np.rint(np.clip(xyz[:, 1], lower, upper) / 2).astype(int) * 2
        for i, corner in enumerate(p):
            if tuple(corner[::2]) in locks:
                xyz[i] = corner
        pieces = triangulate(base, pts).simplices if len(pts) > 3 else [[0, 1, 2]]
        parts[addr] = list(xyz[pieces])

    # The two fixed courses terminate at different elevations (35 and
    # 4 mm). Return each stone to the turf only up to the first shared
    # node, where the two new courses already meet exactly.
    for stone, grass, start in [
        ((FRONT, 151), (FRONT, 53), (-204900, -517400)),
        ((EAST, 376), (EAST, 25), (-196000, -505900)),
    ]:
        def around(addr):
            return {tuple(c) for t in parts[addr] if start in [tuple(a[::2]) for a in t] for c in t}
        high, low = around(stone), around(grass)
        (last,) = high & low
        (a,) = (p for p in high if p[::2] == start)
        (b,) = (p for p in low if p[::2] == start)
        mid = (np.array(a) + b) // 2
        parts[stone].extend([np.array([a, mid, last]), np.array([mid, b, last])])
    return parts


def assemble(site, spec):
    entry = spec["entries"]
    if (not any(b["host"] == HOST and b["source"] == SOURCE for b in entry["sites"])
            or not all(g in entry["coarse"] for g in GROUND)):
        raise ValueError("missing signed porch")
    grid = site.grid.copy()
    for k, old, new in GROUND:
        if grid[k] != old:
            raise ValueError("stale porch node")
        grid[k] = new
    frame = site.meta["frame"]
    grade = Grade(site.capture, frame, grid.reshape(frame["rows"], frame["cols"]))
    deck, records, edges = gather(site, spec)
    fitted = shape(deck, grade)
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 12))
    sheet = []
    for key, faces in PLOTS.items():
        record = records[key]
        edits = []
        for face in faces:
            i, j = site.face([*key, face])
            old, rgba = site.sample(i, j)
            paint = corners[j].tolist()
            xyz = np.array(fitted[key, face])
            normals = np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0])
            tops = normals[normals[:, 1] > 0]
            if (not len(tops) or np.any(np.linalg.norm(tops[:, ::2], axis=1) > tops[:, 1])
                    or np.any(normals[:, 1] < 0) or not normals.any(1).all()
                    or len(xyz) % 2 != 1 or len(xyz) > 127 or paint != rgba * 3
                    or bytes(rgba).hex() not in ("99b76104", "aeaa9900")):
                raise ValueError(f"folded porch bed {key} {face}")
            patch = site.local(i, xyz / 1000).ravel().tolist()
            edits.append((face, paint, old, patch))
        # The existing approach on FRONT keeps all its signed parents,
        # in its existing order, before the optional new supplement.
        base = []
        if key == FRONT:
            for face, old, patch in record[7]:
                _, j = site.face([*key, face])
                base.append((face, corners[j].tolist(), old, patch))
        added = sum(len(patch) // 9 - 1 for _, _, _, patch in edits)
        record[5] += added
        record[7].extend([[face, old, patch] for face, _, old, patch in edits])
        record[7].sort()
        edges[key][4] += added
        if key == FRONT:
            owner, = [b for b in entry["blocks"] if (b["page"], b["chunk"]) == key[:2]]
            owner["before"] = edges[key][4]
        sheet.append([*key, record[3], panel(base + edits)[0], panel(edits)[1]])
    return sheet


def fit_bed(mesh, spec):
    sheet = assemble(Passage(mesh), spec)
    if sheet != read(INDEX):
        raise ValueError("unverified YS-115 bed")
    return {"parents": sum(map(len, PLOTS.values())), "pages": len(PLOTS)}
