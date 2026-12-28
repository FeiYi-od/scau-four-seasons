# SPDX-License-Identifier: GPL-3.0-only
"""Two buried turf tips under the paving at Mechanical Engineering (34)."""

from hashlib import sha256

import numpy as np
import shapely as sh

from lawn_faces import Lawn
from paving_profiles import CATALOGUE, inventory, ledger, patches, station
from paving_soil import prepare, top
from rim_geometry import SCALE, Unbound
from songshan_lawn import moves
from street_clearance import constraints
from survey import read

KEY = "742f82cc879ff8e8", 10
WALK = "b8135c171f3817ee", 28
# Five surfaces break through. Keep the copies on the other fourteen faces
# at the exact same height without extending the solve onto the roadside.
TIPS = (923, 926, 962, 1323, 1539)
SOURCE = (
    6506,
    [923, 926, 962, 1257, 1259, 1260, 1288, 1290, 1317, 1320, 1321,
     1323, 1324, 1508, 1510, 1539, 1541, 1564, 1565],
    [],
    "c2295fbc4c225ef8109c0ea582bb2f955fdad692c74573f3f196b18cd7d395e7",
)
PROFILE = "f6628323b836da197cbb08b7d7023f5e7c1502191fdf5489f9c0ede0ce36e6fd"
TIP_ROWS = [SOURCE[1].index(i) for i in TIPS]


def paving(scene, edges):
    """Replay the later rim pass before packing the fans, including the
    joint shared by the old L1 return on face 3 and the L0 road on 271."""
    source, = [s for s in read(CATALOGUE) if s["site"] == "mechanical-34"]
    keys = [(p, k, n) for p, k, faces in source["blocks"] for n in faces]
    tape = inventory(scene, keys)
    ids = np.arange(len(keys))
    wall, = [r for r in edges if tuple(r[:2]) == WALK]
    if (
        ledger(tape, ids) != source["sha256"]
        or wall[2:6] != [744, 91, 91, 230471145]
        or (10, 1, -1) not in map(tuple, moves(wall[7], 3))
    ):
        raise Unbound("changed Mechanical paving or return")
    # Corner 10 starts the edge from vertex 1 of face 3. Equal opposite
    # half-mm rises meet exactly halfway in joinGroundEdges.
    a, b = tape.p[keys.index((*WALK, 3)), 1:]
    if np.any((a + b) % 2) or station(a, b) in tape.junctions:
        raise Unbound("ambiguous Mechanical wall crossing")
    mid = (a + b) // 2
    tape.junctions[station(a, b)] = {tuple(mid[::2]): mid[1]}
    patches(tape, ids, source["box"])
    deck = top(tape, ids)
    if sha256(np.rint(deck * SCALE).astype("<i4").tobytes()).hexdigest() != PROFILE:
        raise Unbound("changed Mechanical paving tops")
    return deck


def settle(deck, soil, forest, grade):
    """All coordinates of soil are in mm. No uncovered triangle may move."""
    cover = sh.union_all(sh.polygons(deck[:, :, ::2]))
    footprint = sh.union_all(sh.polygons(soil[:, :, ::2] / 1000))
    if not cover.covers(footprint) or sh.dwithin(footprint, sh.points(forest[:, [0, 2]]), 1).any():
        raise Unbound("exposed Mechanical bank or planting")
    before = soil[TIP_ROWS]
    target = prepare(deck, before, grade).solve()
    changed = (target != before).any(2)
    after = soil.copy()
    for point, new in zip(before[changed], target[changed], strict=True):
        after[:, :, 1][(soil == point).all(2)] = new[1]
    if not (after != soil).any((1, 2)).all() or not np.array_equal(after[TIP_ROWS], target):
        raise Unbound("unexpected Mechanical turf copies")
    return after


def fit(site, spec, grade):
    lawn = Lawn(site, spec, KEY, SOURCE)
    deck = paving(site.capture, spec["groundEdges"])
    soil = np.vstack(list(lawn.old.values())) // lawn.step
    after = settle(deck, soil, site.forest, grade)
    changed = (after != soil).any(2)
    # A source change on an unlisted neighbour must not strand a new corner.
    block = site.faces[site.rows(lawn.slot)]
    points = np.rint(block["p"].astype(float) * 1000).astype("i8")
    vertices, counts = np.unique(soil[changed], axis=0, return_counts=True)
    for point, count in zip(vertices, counts, strict=True):
        if (points == point).all(2).sum() != count:
            raise Unbound("missing Mechanical turf neighbour")
    for i, face in zip(lawn.panels, after, strict=True):
        lawn.panels[i] = face[None] * lawn.step
    if lawn.finish(None):
        raise Unbound("unexpected Mechanical fan expansion")
    peaks = [round(float(constraints(deck, p[TIP_ROWS] / 1000)[1].max()) * 1000, 4) for p in (soil, after)]
    lawn.commit(spec)
    return dict(faces=len(soil), vertices=len(vertices), maxDropMM=int((soil - after).max()),
                beforeMM=peaks[0], afterMM=peaks[1])
