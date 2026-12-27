# SPDX-License-Identifier: GPL-3.0-only
"""Tie the original Taishan service drive to its installed road survey.

The express station owns a separate area on the same WSP page. Do not
release that page to automatic fitting. Work on named parents outside
the 2 m guard and keep the old Maker 18 approach as an independent sheet.
"""

from collections import defaultdict

import numpy as np
import shapely as sh
from admin_bed import append_panels
from entrance_bake import Passage
from game_relief import ENGINE
from grade_surface import Grade
from paving_grade import Q, key, profile, triangle
from stair_paving import chain, check_claims, contact_cells
from street_clearance import constraints
from survey import read

PAGE = "52fdcd7997f935ef"
FINE = "58f860ed6e6602ea"
INDEX = ENGINE / "src/content/taishanDriveway.json"
ROAD, PAVER, LAWN, SLOPE = 0x797B7705, 0xB5AD9900, 0x99B76104, 0x89936F09
# Source way 857689753.0. These 80 upward asphalt or paving parents
# exceed 15 mm against the support triangulation. Include the two
# collinear T-junctions and the interleaved L1 pavers.
PANELS = {
    10: (7160, [211, 295, 297, *range(304, 310), 313, 337, 338, 341, 349, 364, 377, 378, 388]),
    12: (7867, [365, 368, *range(371, 390), 391, *range(394, 400), *range(449, 462), 473, 474, 475]),
    26: (1364, [0, 1]),
    30: (1475, [3, 4, 5, 6, 7]),
    34: (1542, [14]),
    39: (1599, [0, 3, 6, 7, 14, 15, 18]),
    43: (1657, [0, 1, 2]),
}


def inventory(site):
    faces, colours, records = {}, {}, {}
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r").reshape(-1, 12)
    for chunk, (fragment, _) in PANELS.items():
        page = PAGE if chunk in (10, 12) else FINE
        i = site.index[page, chunk]
        _, x, y, z, q, _, mask = site.frames[i]
        if (mask or q != (.002 if page == PAGE else .0005)
                or site.blocks[i][2:4] != [int(page == FINE), fragment]):
            raise ValueError("changed driveway source frame")
        for k in range(*site.rows(i).indices(len(site.ids))):
            n = int(site.ids[k])
            if n != site.faces[k]["face"]:
                continue
            old, ink = site.sample(i, k)
            code = int.from_bytes(bytes(ink), "big")
            if code not in (ROAD, PAVER, LAWN, SLOPE):
                continue
            tri = np.reshape(old, (3, 3)) * q + [x, y, z]
            if np.cross(tri[1] - tri[0], tri[2] - tri[0])[1] <= 1e-6:
                continue
            faces[chunk, n] = tri
            colours[chunk, n] = code
            records[chunk, n] = i, old, corners[k].tolist()
    return faces, colours, records


def measure(grade, faces, changes, active):
    original = np.stack([faces[k] for k in sorted(active)])
    cells = contact_cells(grade, original)
    _, old, ids = constraints(cells, original)
    initial = np.zeros(len(active))
    np.maximum.at(initial, ids, abs(old))
    after = np.vstack([changes.get(k, faces[k][None]) for k in sorted(active)])
    _, residual, _ = constraints(cells, after)
    if initial.min() <= .015 or max(abs(residual)) > .010:
        raise ValueError("changed driveway support")
    return {"parents": len(active), "before": round(float(max(abs(old))), 6),
            "after": round(float(max(abs(residual))), 6)}


def east_bank(grade, faces, colours):
    """Close the #89936f margin against the three-piece lawn return.

    428 already owns two child ordinals. Read the actual seam along
    that cut, without replacing any of the three triangles. Keep all
    external edges fixed. Only one shared knot is interior to the bank.
    """
    ids = [205, 207, 209, 212, 225, 406, 414, 416, 417, 418, 419, 427, 429, 430, 432, 435]
    parents = {(12, n): faces[12, n] for n in ids}
    edges, height = defaultdict(list), {}
    for k, tri in parents.items():
        if colours[k] != (SLOPE if k[1] <= 419 else LAWN):
            raise ValueError("changed east bank paint")
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
            edges[tuple(sorted((key(a), key(b))))].append(k)
            height[key(a)] = a[1]
    for p in faces[12, 428]:
        if key(p) in height:
            height[key(p)] = p[1]
    inside = set(height) - {p for pair, ids in edges.items() if len(ids) == 1 for p in pair}
    if inside != {(2281800, 1360400)}:
        raise ValueError("changed east bank boundary")
    for x, z in inside:
        height[x, z] = round(grade(np.array([[x, 0, z]]) * .0005)[0] / Q) * Q
    seams = {}
    for (u, v), links in edges.items():
        if len(links) == 2:
            values = chain(u, v, grade)
            seams[u, v], seams[v, u] = values, values[::-1]
        elif len(links) > 2:
            raise ValueError("ambiguous east bank")
    changes = {}
    for k, tri in parents.items():
        ends, stations = tri.copy(), []
        for j, (a, b) in enumerate(zip(tri, np.roll(tri, -1, axis=0), strict=True)):
            ends[j, 1] = height[key(a)]
            stations.extend(seams.get((key(a), key(b)), []))
        changes[k] = triangle(grade, tri, ends, stations, True, bank=True)
    original, patch = np.stack(list(parents.values())), np.vstack(list(changes.values()))
    cells = contact_cells(grade, original)
    _, old, _ = constraints(cells, original)
    _, new, _ = constraints(cells, patch)
    if max(abs(old)) < .55 or max(abs(new)) > .084:
        raise ValueError("changed bank or adjoining protected cut")
    return changes, {"before": round(float(max(abs(old))), 6), "after": round(float(max(abs(new))), 6)}


def junction(faces, changes):
    """Finish at the half-edge on the older, unmodified east-west road.

    The two asphalt parents share one extra knot. Their west endpoint
    differs from the Maker 18 stone by 2 mm. Match the knot, and close
    the resulting 2 mm triangle without moving either older surface.
    """
    (strip,) = changes[12, 126]
    a, b, c = strip
    (u, mid, _), (v, seat, _) = faces[12, 463], faces[12, 464]
    if (not np.allclose(b, u, rtol=0) or not np.allclose(mid, v, rtol=0)
            or not np.allclose(a - seat, [0, .002, 0], rtol=0)
            or not np.allclose(2 * mid[::2], a[::2] + b[::2], rtol=0)):
        raise ValueError("changed southern driveway junction")
    changes[12, 126] = np.array([[a, mid, c], [mid, b, c], [a, seat, mid]])


def edge_returns(site, faces, colours, changes):
    """Connect the verges to the two original patios and the T corner.

    The stone uses both 0.5 and 2 mm frames. Round the return outward
    on the 2 mm verge lattice. Keep all walking surfaces and the XZ edge
    fixed, including the two closed ends of the northern entrance.
    """
    patio = 0xAEAA9900
    for k, other, paint in [
        ((10, 279), (10, 150), patio), ((10, 280), (10, 149), patio),
        ((12, 94), (34, 8), PAVER), ((12, 100), (30, 0), patio),
        ((12, 108), (30, 1), patio), ((12, 443), (12, 189), patio),
        ((12, 364), (12, 390), ROAD), ((12, 370), (12, 392), ROAD),
    ]:
        page = PAGE if other[0] in (10, 12) else FINE
        i, n = site.face((page, other[0], PANELS[other[0]][0], other[1]))
        old, ink = site.sample(i, n)
        if colours[k] != (PAVER if paint == ROAD else LAWN) or int.from_bytes(bytes(ink), "big") != paint:
            raise ValueError("changed driveway patio paint")
        _, x, y, z, q, *_ = site.frames[i]
        stone = {key(p): p for p in np.reshape(old, (3, 3)) * q + [x, y, z]}
        (top,) = changes.get(k, faces[k][None])
        (edge,) = [(a, b) for a, b in zip(top, np.roll(top, -1, axis=0), strict=True)
                   if key(a) in stone and key(b) in stone]
        d = np.array([stone[key(p)][1] - p[1] for p in edge])
        height = np.sign(d) * Q * np.ceil(np.maximum(0., abs(d) - 1e-7) / Q)
        if np.prod(height) < 0 or not .004 <= max(abs(height)) <= .0361:
            raise ValueError("changed driveway patio limit")
        a, b = edge
        u, v = np.array(edge) + height[:, None] * [0, 1, 0]
        if height[0] == 0:
            mid = v - [0, Q * np.sign(height[1]), 0]
            walls = [[b, a, mid], [mid, a, v]]
        elif height[1] == 0:
            mid = u - [0, Q * np.sign(height[0]), 0]
            walls = [[b, a, mid], [b, mid, u]]
        else:
            walls = [[b, a, u], [b, u, v]]
        changes[k] = np.array([top, *walls])


def panels(site):
    frame = site.meta["frame"]
    grade = Grade(site.capture, frame, site.grid.reshape(frame["rows"], frame["cols"]))
    faces, colours, records = inventory(site)
    active = {(chunk, n) for chunk, (_, ids) in PANELS.items() for n in ids}
    hard = {k for k, code in colours.items() if code in (ROAD, PAVER)}
    asphalt = {k for k in hard if colours[k] == ROAD}
    if not active <= hard:
        raise ValueError("missing driveway source")
    corners = {key(p) for k in active for p in faces[k]}
    layer = {k: tri for k, tri in faces.items() if colours[k] != SLOPE and any(key(p) in corners for p in tri)}
    changes = profile(grade, layer, active, hard & layer.keys(), asphalt)
    result = measure(grade, faces, changes, active)
    junction(faces, changes)
    edge_returns(site, faces, colours, changes)
    bank, result["bank"] = east_bank(grade, faces, colours)
    if bank.keys() & changes.keys():
        raise ValueError("shared road and bank parent")
    changes.update(bank)
    rows = defaultdict(list)
    edits = []
    for k, patch in sorted(changes.items()):
        i, old, paint = records[k]
        if paint != (list(colours[k].to_bytes(4, "big")) * 3):
            raise ValueError("mixed driveway paint")
        local = site.local(i, patch)
        _, x, y, z, q, *_ = site.frames[i]
        if np.max(abs(local * q + [x, y, z] - patch)) > 1e-6:
            raise ValueError("different driveway lattice")
        edits.append((k, faces[k], patch))
        rows[i].append((k[1], paint, old, local.ravel().tolist()))
    check_claims(edits)
    before = sh.polygons(np.stack([t[:, ::2] for _, t, _ in edits]))
    after = sh.polygons(np.vstack([t[:, :, ::2] for _, _, t in edits]))
    outer = sh.union_all(before)
    merged = sh.union_all(after[sh.area(after) > 0])
    if (outer.symmetric_difference(merged).area > 1e-7 or abs(sh.area(after).sum() - merged.area) > 1e-7):
        raise ValueError("driveway footprint changed")
    result.update(area=round(outer.area, 6), extra=len(after) - len(before), source="857689753.0")
    return rows, result


def fit_driveway(mesh, spec):
    site = Passage(mesh)
    rows, result = panels(site)
    if append_panels(site, spec["fans"], rows) != read(INDEX):
        raise ValueError("unverified Taishan driveway")
    return result
