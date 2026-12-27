# SPDX-License-Identifier: GPL-3.0-only
"""The two opposed asphalt courses on the Songshan service lane.

An older opening stopped at the first buried soil triangle. Trace the actual
road to the end of the same slit and solve the soil clearance once against
the final courses, before packing the existing ground-edge commands.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from claims import reservations
from game_relief import packed
from lawn_faces import replace_sides
from rim_geometry import SCALE, Unbound, sample
from street_clearance import constraints, lower

KEY = "adf2197a42edc0e2", 13
FINE = "4351b8a8f49c40d2", 58
CUT = (205, 208, 209)
LIPS = (*CUT, 3089, 3090, 3091, 3092, 3097)
OPEN = "a098a9a0621591c2"
SOURCE = "3a62ec36c56ecaddd39d8b064af95de930e15cdffd269b8ebc8073ea3b5522b6"
STAMP = 944009436


def lane(points):
    """Keep the existing two endpoints. The middle knots in 205/208/209
    were 50 and 56 mm away from their counterparts across the join.
    """
    a, b, _ = points[3097]
    c, d, e, f = (points[i][0] for i in (3092, 3091, 3090, 3089))
    x = points[205][0]
    return np.array([[a, c, b], [c, d, b], [b, d, x], [d, e, x], [e, f, x]])


def fit(site, spec, grade):
    slot = site.index[KEY]
    span = site.rows(slot)
    raw = site.faces[span]
    ids = site.ids[span]
    edge, = [r for r in spec["groundEdges"] if tuple(r[:2]) == KEY]
    fan, = [r for r in spec["fans"] if tuple(r[:2]) == KEY]
    if (site.frames[slot] != [4259, -320, 16, -170, .002, 4271, False]
            or not np.array_equal(ids, np.arange(4271))
            or edge[2:6] != [14959, 4259, 4277, 589311238]
            or fan[2:6] != [14959, 4259, 4271, 6] or fan[6]
            or [r[0] for r in fan[7]] != [3033, 3047]
            or any((r["page"], r["chunk"]) == KEY for r in spec["entries"]["blocks"])):
        raise Unbound("changed Songshan service lane")

    # Include the actual shoulder, including its fine half-millimetre
    # stones, but leave the separate uphill grass and the entrance alone.
    stones = [site.face((*FINE, 4763, j))[1] for j in (4, 5, 9, 10, 17, 18, 19, 8)]
    fine = np.rint(site.faces["p"][stones].astype(float) * SCALE) / SCALE
    p = np.rint(raw["p"].astype(float) * 500).astype(int) * 2
    swatch = raw["ink"].copy().view(">u4").ravel()
    lo, hi = p[:, :, ::2].min(1), p[:, :, ::2].max(1)
    active = ((hi[:, 0] >= -334001) & (lo[:, 0] <= -320500)
              & (hi[:, 1] >= -179500) & (lo[:, 1] <= -173000))
    active &= np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1] > 0
    road = np.flatnonzero(active & (swatch == 0x797B7705))
    soil = np.flatnonzero(active & (swatch == 0x99B76104))
    apron = [165, 166, 167]
    mesh = np.vstack([p[np.setdiff1d(road, CUT)], lane(p), p[apron]]) / 1000
    deck = np.vstack((mesh, fine[:-1]))
    signature = sha256(packed([road.tolist(), p[road].tolist(), p[apron + [169]].tolist(), fine.tolist()])).hexdigest()
    if (signature != SOURCE or not np.all(swatch[apron + [169]] == 0xB5AD9900)
            or not np.all(site.faces["ink"][stones] == [181, 173, 153, 0])):
        raise Unbound(f"changed Songshan shoulder {signature}")

    # Keep every unmatched edge that is not completely covered by paving,
    # including the exposed soil break at (-327,-179). A T junction hidden
    # under an unbroken deck does not require a new face.
    soil_mm = p[soil]
    vertices, keys = np.unique(soil_mm.reshape(-1, 3), axis=0, return_inverse=True)
    adjacent = np.roll(keys.reshape(-1, 3), -1, axis=1)
    edges = np.c_[keys.ravel(), adjacent.ravel()]
    pairs, counts = np.unique(np.sort(edges, axis=1), axis=0, return_counts=True)
    # Include the two outer paving terminals in the enclosure. Their
    # exposed ends are outside the interference, not new grading targets.
    envelope = np.vstack((deck, fine[-1:], p[[169]] / 1000))
    footprint = sh.union_all(sh.polygons(envelope[:, :, ::2]))
    boundary = vertices[pairs[counts != 2]]
    exposed = boundary[~sh.covers(footprint.buffer(1e-8), sh.linestrings(boundary[:, :, ::2] / 1000))]
    fixed = set(map(tuple, exposed.reshape(-1, 3)[:, ::2]))
    fixed.update(map(tuple, vertices[abs(grade(vertices / 1000) * 1000 - vertices[:, 1]) > 50, ::2]))
    out, stats = lower(deck, soil_mm / 1000, fixed, -320.5)

    delta = np.rint(out[:, :, 1] * 1000).astype(int) - soil_mm[:, :, 1]
    i, j = np.nonzero(delta)
    moved = np.unique(soil_mm[i, j], axis=0)
    # Every copy must belong to this exact set, in this block, at the
    # same elevation. No tree anchor, prior opening or wall may be moved.
    corners = soil[i] * 3 + j
    changed = sh.union_all(sh.polygons(soil_mm[np.unique(i), :, ::2] / 1000))
    tips = np.unique(p.reshape(-1, 3), axis=0, return_inverse=True)[1].ravel()
    copies = np.flatnonzero(np.isin(tips, tips[corners]))
    gap = -constraints(deck, out)[1].max()
    if (len(moved) != 441 or not np.array_equal(corners, copies) or np.any(delta % 2)
            or delta.min() < -32 or delta.max() > 0 or gap < .008 - 1e-8
            or np.any(np.abs(grade(out[i, j]) - out[i, j, 1]) > .034)
            or np.any(sh.dwithin(changed, sh.points(site.forest[:, ::2]), 4))
            or any(KEY[0] in c["pages"] or changed.intersects(sh.box(*c["bounds"])) for c in reservations())):
        raise Unbound("unverified Songshan lane clearance")
    edits = {int(q): (None, (int(d),)) for q, d in zip(corners, delta[i, j] // 2, strict=True)}
    replace_sides(site, slot, edge, {}, {6: edits})
    if edge[5] != STAMP:
        raise Unbound(f"changed Songshan lane shifts {edge[5]}")
    return {**stats, "corners": len(corners), "clearanceMm": round(float(gap) * 1000, 3)}


def join(tape, lawn, bank, sites, done, encode):
    from ground_rims import outline

    if done[OPEN]["parent"] != [*KEY, 3097] or any(lawn[i] in tape.patches[bank] for i in CUT):
        raise Unbound("occupied Songshan asphalt")
    before = tape.patches[bank][lawn[3097]]
    source = {i: tape.p[lawn[i]] for i in LIPS}
    panels = lane(source)
    old = sh.union_all(sh.polygons(np.array([source[i] for i in CUT])[:, :, ::2]))
    faces = sh.polygons(panels[:, :, ::2])
    new = sh.union_all(faces)
    free = new.difference(old)
    listed = outline(next(row for row in sites if row[0] == OPEN))
    if (not new.covers(old) or sh.area(faces).sum() != new.area or free.area != 280000 * 4
            or listed.difference(free).area > .01):
        raise Unbound("changed Songshan lane footprint")
    # The earlier opening traced a real void until the first soil triangle.
    # The remainder must cover only this buried lawn. In particular, reject
    # a second asphalt sheet, a landing or a different road slab in the slit.
    lo, hi = free.bounds[:2], free.bounds[2:]
    p = tape.p
    near = np.flatnonzero(((p[:, :, ::2].min(1) <= hi) & (p[:, :, ::2].max(1) >= lo)).all(1)
                          & (p[:, :, 1].min(1) < panels[:, :, 1].max() + SCALE / 2)
                          & (p[:, :, 1].max(1) > panels[:, :, 1].min() - SCALE / 2))
    area = sh.area(sh.intersection(free, sh.polygons(p[near, :, ::2])))
    covered = near[area > .01]
    if (not np.all(tape.chunk[covered] == bank) or not np.all(tape.colour[covered] == 0x99B76104)
            or abs(area.sum() + listed.area - free.area) > .02
            or constraints(panels / SCALE, p[covered] / SCALE)[1].max() > -.008 + 1e-8):
        raise Unbound("unexpected Songshan lane underlay")
    probes = np.vstack([sample(t) for t in panels])
    drift = float(np.max(abs(tape.check(probes) - probes[:, 1])) / SCALE)
    if drift > .03:
        raise Unbound("unsupported Songshan course")
    before[:] = encode(bank, panels[:2]).ravel().tolist()
    for id_, tri in zip(CUT, panels[2:], strict=True):
        tape.add(lawn[id_], encode(bank, [tri]))
    done[OPEN].update(faces=len(panels), missing=listed.difference(free).area / SCALE**2,
                      soilArea=float(area.sum() / SCALE**2), drift=drift)
    tape.courses[FINE[0]].add(FINE[1])
