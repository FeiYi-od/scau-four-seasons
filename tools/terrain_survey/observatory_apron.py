# SPDX-License-Identifier: GPL-3.0-only
"""Seat the original hseast forecourt under the surveyed observatory flight.

The flight's toe changes 35 support nodes. Re-evaluate the existing stone
courses on those nodes and keep the original nine-millimetre inlay reveal.
The new entry apron owns the overlap. No floor, edited contact or extra
triangle is produced here.
"""

from copy import copy
from hashlib import sha256

import numpy as np
import shapely as sh
from scipy.optimize import linprog

from claims import reservations
from game_relief import ENGINE, FACES
from lake_court import rows
from paved_walks import CLEARANCE, millimetres, settle
from review_plantings import planes
from shore_road import road_primitive
from street_clearance import constraints
from survey import read

# tools/gamekit/road_mesh.py::_observatory_apron, including the two returns
# beside the urns. All later streets belong to other parts of the district.
SOURCE = {
    "asset": "hseast",
    "part": "hseast-road_mesh-0",
    "sha256": "a9c1d1284bd36a81b69eabd2cbb72f388b206e0934a22197ba68c20841791de5",
}
END = 1952
BLOCK = ["c4d17d1313187fe9", 10, 5283]
APRON = "a7412408a5dc6c7c96bf1ddc2851de22f056aa859ce88fdf0f65f486357daa74"
TURF = "37b888b182ec4f81124da908084b0f031df3b96771a562510dd2c17a2bd44a95"


def signed(points, expected):
    if sha256(millimetres(points).astype("<i4").tobytes()).hexdigest() != expected:
        raise ValueError("changed observatory source")


def placed_grade(active, nodes):
    """Replay just the signed entrance node changes on a local copy."""
    result = copy(active)
    result.grid = active.grid.copy()
    count = 0
    f = active.frame
    for index, old, new in nodes:
        row, col = divmod(index, f["cols"])
        x, z = f["x"] + col * f["cell"], f["z"] + row * f["cell"]
        if -786 <= x <= -774 and -306 <= z <= -298:
            if result.grid.flat[index] != old:
                raise ValueError("stale observatory grade")
            result.grid.flat[index] = new
            count += 1
    if count != 35:
        raise ValueError("changed observatory grade extent")
    return result


def east_return(old, pts, stone, side):
    """Rejoin the urn return to the first course at the stair cheek.

    road_mesh._observatory_apron: the course has 1.75/3 m bays, the
    2.71 m return has five equal bays. Their original matching slopes
    separate when the entrance is graded. Re-use the four intermediate
    vertices, keeping the outside corner and the cheek endpoint in place.
    """
    rim = np.arange(1850, 1856)
    edge = np.array([0, 1, 2, 3, 156, 157])
    if (not np.isin(rim, side).all() or not np.isin(edge, stone).all()
            or not np.array_equal(pts[0], pts[rim[0]]) or not np.array_equal(pts[3], pts[155])):
        raise ValueError("changed observatory return")
    # A sub-millimetre rounding that generated no grade row leaves the
    # source float in the live buffer. Use that actual Y at each join.
    course = pts[edge].copy()
    unchanged = millimetres(course[:, 1]) == millimetres(old[edge, 1])
    course[unchanged, 1] = old[edge[unchanged], 1]
    direction = course[-1, ::2] - course[0, ::2]
    length = np.linalg.norm(direction)
    if abs(length - 5 * 1.75 / 3) > .0001:
        raise ValueError("changed observatory course length")
    direction /= length
    rail = course[:, ::2] - course[0, ::2]
    joint = pts[rim, ::2] - course[0, ::2]
    s, t = rail @ direction, joint @ direction
    if (np.max(abs(s - np.arange(6) * 1.75 / 3)) > .0001
            or np.max(abs(t - np.arange(6) * 2.71 / 5)) > .0001
            or np.max(abs(joint - t[:, None] * direction)) > .0001):
        raise ValueError("changed observatory courses")
    # Do not reshape a native ledge or a later already-connected layout.
    previous = np.interp(t[-1], s, old[edge, 1]) - old[rim[-1], 1]
    opening = np.interp(t[-1], s, course[:, 1]) - pts[rim[-1], 1]
    if abs(previous) > .001 or opening < .020:
        raise ValueError("unverified observatory gap")
    target = course[1:].copy()
    target[-1, ::2] = pts[rim[-1], ::2]
    target[-1, 1] = np.interp(t[-1], s, course[:, 1])
    ids = rim[1:]
    if (np.max(abs(pts[ids, 1] - target[:, 1])) > .05
            or np.max(abs(pts[ids, ::2] - target[:, ::2])) > .17):
        raise ValueError("changed observatory joint displacement")
    weld = np.column_stack([ids, millimetres(old[ids]), np.rint(target * 1e6)]).astype(int)
    pts[ids] = weld[:, 4:] * 1e-6
    a, b, c = pts[side].transpose(1, 0, 2)
    if np.min(np.cross(b - a, c - a)[:, 1]) <= 0:
        raise ValueError("inverted observatory joint")
    return weld.tolist()


def court(part, active, grade, apron):
    old = part.positions()
    inside = part.index < END
    if len(old) != 6405 or np.any(inside.any(1) != inside.all(1)):
        raise ValueError("forecourt cut crosses a street")
    indices = part.index[inside.all(1)]
    ink = np.rint(part.attrib("COLOR_0")[:END, 0] * 255).astype(int)

    def faces(*tones):
        return indices[np.isin(ink[indices], tones).all(1)]

    stone, lines, side, rim = faces(100, 104), faces(62), faces(115), faces(87)
    if tuple(map(len, (stone, lines, side, rim))) != (1800, 240, 220, 154):
        raise ValueError("changed stone courses")
    pts = old[:END].copy()
    offsets = pts[:, 1] - active(pts)
    expected = np.array([{100: 0.055, 104: 0.055, 115: 0.055, 62: 0.064, 87: 0.071}.get(c, 0.0) for c in ink])
    if np.max(abs(offsets[ink != 48] - expected[ink != 48])) > 0.0001:
        raise ValueError("stale hseast stone elevation")
    pts[:, 1] = np.round(grade(pts) + offsets, 3)
    # Reserve the actual 9 mm inlay above the stone. Constrain every
    # projected crossing of the two triangulations, including thin slivers.
    ceiling = apron.copy()
    ceiling[:, :, 1] -= 0.009
    base = pts[stone]
    low = settle(np.empty((0, 3)), base, ceiling, lambda p: p[:, 1] + 0.005, [], slope_limit=0.36)
    # The generic turf solver rounds to 2 mm. Keep the original stone
    # precision where no lowering was needed.
    surface = base.copy()
    surface[:, :, 1] = np.where(low[:, :, 1] < base[:, :, 1] - 0.00101, low[:, :, 1], base[:, :, 1])
    pts[stone.ravel(), 1] = surface[:, :, 1].ravel()
    # Reuse the local stone plane rather than sampling the coarse grade a
    # second time under the narrow cross-joints.
    line = np.unique(lines)
    tree = sh.STRtree(sh.polygons(surface[:, :, ::2]))
    xy = pts[line, ::2]
    face = tree.nearest(sh.points(xy))
    y = np.einsum("ij,ij->i", planes(surface)[face], np.c_[xy, np.ones(len(xy))])
    pts[line, 1] = np.round(y + 0.009, 3)

    changes = rows(old[:END], pts)
    weld = east_return(old, pts, stone, side)
    occupied = {r[0] for r in weld}
    layout = np.vstack([stone, side, lines, rim])
    deck = pts[layout]
    gap = constraints(apron, deck)[1]
    reveal = constraints(surface, pts[lines])[1]
    if (
        gap.max() > -0.010
        or reveal.min() < 0.003
        or reveal.max() > 0.015
        or np.max(np.linalg.norm(planes(deck)[:, :2], axis=1)) > 0.55
    ):
        raise ValueError("intersecting observatory finishes")
    return deck, [r for r in changes if r[0] not in occupied], old[layout], weld


def lower_turf(turf, deck, area):
    """Lower only original corners covered by a real paving triangle.
    Duplicate vertices receive one vertical displacement, even across a
    material split. All exterior corners and every XZ remain fixed.
    """
    loc, ids = np.unique(millimetres(turf[:, :, ::2].reshape(-1, 2)), axis=0, return_inverse=True)
    ids = ids.reshape(-1, 3)
    allowed = sh.contains_xy(area, loc[:, 0] * 0.001, loc[:, 1] * 0.001)
    points, gap, index = constraints(deck, turf)
    use = gap > -CLEARANCE
    selected = index[use]
    inverse = np.linalg.inv(turf[:, 1:, ::2] - turf[:, :1, ::2])
    uv = np.einsum("ki,kij->kj", points[use] - turf[selected, 0, ::2], inverse[selected])
    matrix = np.zeros((len(selected), len(loc)))
    matrix[np.arange(len(selected))[:, None], ids[selected]] = np.c_[1 - uv.sum(1), uv]
    result = linprog(
        np.ones(allowed.sum()), A_ub=-matrix[:, allowed], b_ub=-gap[use] - CLEARANCE, bounds=(0, 0.16)
    )
    if not result.success:
        raise ValueError("uncovered observatory turf corner")
    drop = np.zeros(len(loc))
    drop[allowed] = np.ceil(result.x * 1000) * 0.001
    adjusted = turf.copy()
    adjusted[:, :, 1] -= drop[ids]
    if (
        constraints(deck, adjusted)[1].max() > -0.010
        or np.max(np.linalg.norm(planes(adjusted)[:, :2], axis=1)) > 0.35
    ):
        raise ValueError("unsafe observatory turf")
    return adjusted


def bind_stone(parts, vertices, changes, weld=()):
    # Keep every pre-existing correction on the same co-packed road part.
    record = next((r for r in parts if r["part"] == SOURCE["part"]), None)
    if record is None:
        record = {**SOURCE, "vertices": vertices, "rows": []}
        parts.append(record)
    if (
        any(record.get(k) != v for k, v in SOURCE.items())
        or record["vertices"] != vertices
        or "retired" in record
        or "lamp" in record
        or any(r[0] < END for r in record.get("weld", []))
        or any(r[0] < END for r in record["rows"])
    ):
        raise ValueError("occupied observatory stone")
    record["rows"][:0] = changes
    if weld:
        record.setdefault("weld", [])[:0] = weld


def stone_joint(before, deck, pads):
    """Seat the one shared brick corner under the refitted right-hand plinth.

    The two old triangles sat below this GLB until the stair grade changed.
    The joint is inside the installed plinth, and neither outer edge needs
    to move. The height difference is affine over each clipped triangle,
    so the largest vertex request is sufficient, including along the lip.
    """
    joint = pads[0, 1]
    if not np.array_equal(pads[0, [1, 2]], pads[1, [0, 2]]):
        raise ValueError("broken observatory brick edge")
    previous = constraints(before, pads)[1]
    if not len(previous) or previous.max() >= -.10:
        raise ValueError("missing original plinth cover")
    area = sh.union_all(sh.polygons(deck[:, :, ::2]))
    if not sh.contains_xy(area, *joint[::2]) or sh.Point(joint[::2]).distance(area.boundary) < .09:
        raise ValueError("visible observatory brick corner")
    xz, gap, parent = constraints(deck, pads)
    exposed = gap > 0
    if set(parent[exposed]) != {0, 1}:
        raise ValueError("different observatory brick overlap")
    use = gap > -CLEARANCE
    # The shared point is vertex 1 of the first parent and 0 of the second.
    weights = np.linalg.inv(np.concatenate((pads[:, :, ::2], np.ones((2, 3, 1))), axis=2))
    bary = weights[parent[use], :, 1-parent[use]]
    share = (np.c_[xz[use], np.ones(use.sum())] * bary).sum(1)
    if share.min() <= 0:
        raise ValueError("exposed outside edge of observatory brick")
    depth = np.ceil(1000 * np.max((gap[use] + CLEARANCE) / share)) * .001
    moved = pads.copy()
    moved[[0, 1], [1, 0], 1] -= depth
    if (depth > .30 or constraints(deck, moved)[1].max() > -CLEARANCE
            or np.linalg.norm(planes(moved)[:, :2], axis=1).max() > .35):
        raise ValueError("unsafe observatory brick fit")
    return moved


def fit_bed(raw, ordinal, corners, origin, fans, taken, before, deck):
    """Original WSP brickwork only. Preserve the GLB, stair address and every XZ."""
    from admin_bed import panel

    keys = np.flatnonzero(np.isin(ordinal, [479, 480]))
    if (ordinal[keys].tolist() != [479, 480] or raw["face"][keys].tolist() != [479, 480]
            or taken.intersection((479, 480)) or not np.all(raw["ink"][keys] == [174, 170, 153, 0])
            or not np.all(corners[keys] == [174, 170, 153, 0] * 3)):
        raise ValueError("changed observatory brick address")
    pads = millimetres(raw["p"][keys].astype(float)) * .001
    if np.all(millimetres(raw["p"].astype(float)) == millimetres(pads[0, 1]), axis=2).sum() != 2:
        raise ValueError("unpaired observatory brick corner")
    new = stone_joint(before, deck, pads)
    rows = [(int(ordinal[k]), corners[k].tolist(), millimetres(a - origin).ravel().tolist(),
             millimetres(b - origin).ravel().tolist()) for k, a, b in zip(keys, pads, new, strict=True)]
    if [[*fans[:4], *panel(rows)]] != read(ENGINE / "src/content/observatoryBed.json"):
        raise ValueError("stale observatory brick signature")
    return [[i, old, patch] for i, _, old, patch in rows]


def fit_observatory(atlas, mesh, spec, active):
    if any(BLOCK[0] in r["pages"] for r in reservations()):
        raise ValueError("reserved observatory page")
    entries = spec["entries"]
    (entry,) = [a for a in entries["blocks"] if [a["page"], a["chunk"], a["fragment"]] == BLOCK]
    (fans,) = [a for a in spec["fans"] if a[:3] == BLOCK]
    if entry["anchor"][0] != 922 or entry["before"] != fans[4] + fans[5]:
        raise ValueError("changed observatory host")
    blocks = read(mesh / "visible.json")
    (i,) = [i for i, r in enumerate(blocks) if [r[0], r[1], r[3]] == BLOCK]
    size, x, y, z, q, count, masked = read(mesh / "fragment-frames.json")["frames"][i]
    if masked or blocks[i][2] or q != 0.001 or [size, count] != fans[3:5]:
        raise ValueError("changed observatory frame")
    origin = np.array([x, y, z])
    ext = np.array(entry["extension"])[:, :9].reshape(-1, 3, 3) * q + origin
    signed(ext, APRON)
    apron = ext[np.cross(ext[:, 1] - ext[:, 0], ext[:, 2] - ext[:, 0])[:, 1] > 1.0e-6]
    primitive = road_primitive(ENGINE, atlas, SOURCE)
    deck, changes, before, weld = court(primitive, active, placed_grade(active, entries["coarse"]), apron)

    start = sum(row[-1] for row in blocks[:i])
    sl = slice(start, start + blocks[i][-1])
    raw = np.memmap(mesh / "visible.bin", dtype=FACES, mode="r")[sl]
    ordinal = np.memmap(mesh / "ordinals.u32", dtype="<u4", mode="r")[sl]
    area = sh.union_all(sh.polygons(deck[:, :, ::2]), grid_size=0.001)
    candidates = np.flatnonzero(np.all(raw["ink"] == [153, 183, 97, 4], axis=1))
    keys = candidates[sh.intersects(sh.polygons(raw["p"][candidates][:, :, ::2]), area)]
    old = millimetres(raw["p"][keys].astype(float)) * 0.001
    signed(old, TURF)
    adjusted = lower_turf(old, deck, area)
    if constraints(apron, adjusted)[1].max() > -0.010:
        raise ValueError("grass crosses observatory apron")
    taken = {a[0] for a in fans[7] + entry["edits"]} | {k // 8 for k in fans[6]}
    corners = np.memmap(mesh / "corners.bin", dtype="u1", mode="r").reshape(-1, 12)[sl]
    bed = fit_bed(raw, ordinal, corners, origin, fans, taken, before, deck)
    edits = []
    for key, a, b in zip(keys, old, adjusted, strict=True):
        if np.array_equal(a, b):
            continue
        n = int(ordinal[key])
        if n >= size or n != raw["face"][key] or n in taken:
            raise ValueError("occupied observatory source face")
        edits.append([n, millimetres(a - origin).ravel().tolist(), millimetres(b - origin).ravel().tolist()])
    bind_stone(spec["graded"], len(primitive.local), changes, weld)
    fans[7].extend(bed)
    fans[7].extend(edits)
    fans[7].sort()
    return dict(
        vertices=len(changes),
        returnJoints=len(weld),
        brickFaces=len(bed),
        grassFaces=len(edits),
        clearanceM=round(-float(constraints(apron, deck)[1].max()), 6),
    )
