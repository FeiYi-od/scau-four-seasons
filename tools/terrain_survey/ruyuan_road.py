# SPDX-License-Identifier: GPL-3.0-only
"""Replay south-ruyuan's west verge against the original road, not the lake.

The retired and corrected cuts have a common source. Keep the installed
districts packet byte-identical for older worlds. The ordinary entrance
compiler encodes only their difference, including its original contact Y.
"""

import gzip
import json
import sys
from hashlib import sha256

import numpy as np
from grade_surface import Grade
from survey import ROOT

sys.path.insert(0, str(ROOT / "engine/scripts/inspection/districts"))
try:
    from ruyuan_grade import grade_terrace
finally:
    sys.path.pop(0)


SOURCE = "tools/terrain_survey/ruyuan_road.py#fit"
PACK = "campus/districts.bin.gz"
STAMP = "c0a046f3e946ae7f4eb3e2738a9605532fd105d70ce36ac4c85a0d882ae3f001"
PAGE = "dc1a36ed1199ffc9"
WALK = "bb68c37bdcfa4328"
TURF, PATH, KERB = 0x99B76104, 0xAA947A00, 0xB5AD9900


def ledger(site):
    path = ROOT / "engine/public" / PACK
    data = path.read_bytes()
    stack = {r["path"]: r["sha256"] for r in site.meta["layers"]}
    if stack.get(PACK) != STAMP or sha256(data).hexdigest() != STAMP:
        raise ValueError("Ruyuan requires the signed south district")
    raw = gzip.decompress(data)
    head = json.loads(raw[4 : 4 + int.from_bytes(raw[:4], "little")])
    if any(head[key] != site.meta[key] for key in ("geometry", "contact")):
        raise ValueError("Ruyuan requires the matching survey")
    (cut,) = [r for r in head["placements"] if r["site"] == "south-ruyuan"]
    return cut


def ground_nodes(site, cut):
    f = site.meta["frame"]
    if [f[k] for k in ("x", "z", "cols", "rows", "cell")] != [
        -1600,
        -1152,
        1601,
        993,
        2,
    ]:
        raise ValueError("Ruyuan survey frame changed")
    k, initial, old = np.array(cut["grid"]).T
    x, z = k % f["cols"] * 2 + f["x"], k // f["cols"] * 2 + f["z"]
    raw = initial * 0.01
    if not np.array_equal(np.rint(grade_terrace(x, z, raw, legacy=True) * 100), old):
        raise ValueError("different original terrace")
    new = np.rint(grade_terrace(x, z, raw) * 100).astype(int)
    use = new != old
    if (
        len(k) != 412
        or use.sum() != 41
        or np.any(new < old)
        or np.any(new > initial)
        or not np.array_equal(site.grid[k[use]], old[use])
    ):
        raise ValueError("unbound west shoulder")
    return np.c_[k[use], old[use], new[use]].tolist()


def edge(site):
    """Both fine and coarse walk ribbons contain parts of the same edge.
    Keep the lower millimetre for the half-mm copies in the fine band."""
    points = {}
    for key in [(PAGE, 8), (PAGE, 9), (WALK, 1), (WALK, 3)]:
        block = site.rows(site.index[key])
        faces = site.faces[block]
        live = faces["ink"].copy().view(">u4").ravel() == KERB
        for x, y, z in np.rint(
            faces["p"][live].astype(float).reshape(-1, 3) * 2000
        ).astype(int):
            pos = (x // 2, z // 2)
            points[pos] = min(y // 2, points.get(pos, y // 2))
    return points


def corner_changes(site, cut):
    """The GLB cutter read float32 parent corners before the drape.
    Recompute every signed lower in these chunks. Preserve drape-only
    children elsewhere and reject a changed source instead of resnapping."""
    boundary = edge(site)
    touched = set()
    groups = {}
    checked = 0
    for block in cut["render"]:
        chunk = block["chunk"]
        if block["page"] != PAGE or chunk not in (8, 9):
            continue
        for pos, original, lowered in block["lower"]:
            checked += 1
            face, j = divmod(pos, 3)
            addr = PAGE, chunk, block["fragment"], face
            slot, i = site.face(addr)
            _, _, y, _, step, _, _ = site.frames[slot]
            if step != 0.001 or site.blocks[slot][4] != block["faces"]:
                raise ValueError("Ruyuan triangle layout changed")
            x, _, z = site.faces[i]["p"][j].astype(float)
            old_y = float(np.float32(y + step * original))
            before = grade_terrace(x, z, old_y, legacy=True)
            if round((before - y) / step) != lowered:
                raise ValueError("different district corner")
            after = grade_terrace(x, z, old_y)
            if before == after:
                continue
            p = round(x * 1000), round(z * 1000)
            target = round(after * 1000)
            if p in boundary:
                if abs(target - boundary[p]) > 11:
                    raise ValueError("terrace crossed the curb")
                touched.add(p)
                target = int(boundary[p])
            old, ink = site.sample(slot, i)
            if int.from_bytes(bytes(ink), "big") not in (TURF, PATH):
                raise ValueError("Ruyuan changed a non-soil source")
            _, revised = groups.setdefault(addr, (old, old.copy()))
            revised[j * 3 + 1] = target - y * 1000
    if checked != 503 or len(touched) != 10 or len(groups) != 49:
        raise ValueError("incomplete terrace edge")
    return groups


def step_corner(site, groups, grade, fans):
    """A single long chord would poke through the sixth tread and its
    anti-slip nosing. Split the two original grass parents together on
    their shared edge at the survey row and half-metre road station."""
    if any(item[:2] == [PAGE, 9] for item in fans):
        raise ValueError("Ruyuan already has a fan")
    slot = site.index[PAGE, 9]
    n, x, y, z, step, before, _ = site.frames[slot]
    first = site.blocks[slot][3]
    rows = []
    for idx in [296, 298]:
        addr = PAGE, 9, first, idx
        original, revised = groups.pop(addr)
        rows.append((idx, original, np.reshape(revised, (3, 3))))
    a, b = rows[0][2], rows[1][2]
    if not np.array_equal(a[1:], b[2:0:-1]) or a[1:, ::2].tolist() != [
        [7300, -19500],
        [4500, -16000],
    ]:
        raise ValueError("different southern stair toe")
    knots = np.array([3, 4])[:, None]
    p = a[1] + (a[2] - a[1]) * knots // 7
    p[:, 1] = np.rint((grade(p * step + [x, y, z]) - y - 0.006) / step).astype(int)
    seams = []
    for (idx, old, q), k in zip(rows, (p, p[::-1]), strict=True):
        rim = np.vstack([q[1], k, q[2]])
        parts = np.stack([np.repeat(q[:1], 3, axis=0), rim[:-1], rim[1:]], 1)
        seams.append([idx, old, parts.ravel().tolist()])
    fans.append([PAGE, 9, first, n, before, 4, [], seams])


def fit(site, fans):
    cut = ledger(site)
    nodes = ground_nodes(site, cut)
    grid = site.grid.copy()
    for key, _, y in nodes:
        grid[key] = y
    f = site.meta["frame"]
    grade = Grade(site.capture, f, grid.reshape(f["rows"], f["cols"]))
    groups = corner_changes(site, cut)
    step_corner(site, groups, grade, fans)
    return (
        [(*key, *rows) for key, rows in sorted(groups.items())],
        nodes,
        half_metres(cut, nodes),
    )


def half_metres(cut, nodes):
    """Reconstruct the west half metre of the 340..348 m terminal.

    Each retained east corner is lower than the pavement. The old diagonal
    gives that corner a quarter weight at x=-403.5 until the next row.
    Remove its contribution there, then taper the lift to zero across the
    1.5 m of garden before the stair. All four edges share their nodes.
    """
    grid = {i: (y, low) for i, y, low in cut["grid"]}
    active = {i: (before, after) for i, before, after in nodes}
    result = []
    for row in range(5):
        left = 1194944 + row * 1601
        for i in (left, left + 1):
            if (
                i not in grid
                or i not in active
                or grid[i][1] != active[i][0]
                or grid[i][0] < active[i][1]
            ):
                raise ValueError("unsigned Ruyuan profile")
        if grid[left][0] != active[left][1]:
            raise ValueError("incomplete west kerb")
        if row in (0, 4):
            continue
        depth = grid[left + 1][0] - active[left + 1][1]
        sample = (left // 1601 * 6401 + left % 1601) * 4
        for step in range(4):
            for east in range(1, 4):
                amount = (depth * (4 - east) + 6) // 12
                if not 0 < amount <= 14:
                    raise ValueError("Ruyuan profile outside measured shoulder")
                result.append([sample + step * 6401 + east, int(amount)])
    return result


def verify(before, frame, grid, bed):
    """Verify a delivered shoulder independently from the compiler packet."""
    from types import SimpleNamespace

    from survey import read

    site = SimpleNamespace(meta=read(before / "capture.json"), grid=grid.ravel())
    west = 1194944 + np.arange(5) * 1601
    if np.array_equal(grid.ravel()[west], bed.ravel()[west]):
        return []
    if frame != site.meta["frame"]:
        raise ValueError("Ruyuan frame mismatch")
    source = ledger(site)
    nodes = ground_nodes(site, source)
    if not all(bed.ravel()[i] == new for i, _, new in nodes):
        raise ValueError("different Ruyuan grade")
    return [[p, 0, d] for p, d in half_metres(source, nodes)]


def close(mesh, spec):
    """Close four triangle ends using the final grass and stone contours.

    These faces are locked out of ordinary welding by the west shoulder
    edits. Unlike the through-joint, one end of each side still has the
    original 1–8 mm material lip. Add the vertical triangle on the higher
    stone, without shifting either top or extending the collision layer.
    """
    from entrance_bake import Passage
    from lawn_faces import replace_sides

    site = Passage(mesh)
    entries = spec["entries"]
    owner = entries["recipes"].index(SOURCE)
    blocks = {r["chunk"]: r for r in entries["blocks"] if r["page"] == PAGE}
    (fan,) = [r for r in spec["fans"] if r[:2] == [PAGE, 9]]
    changes = {8: [(396, 0, 290)], 9: [(479, 0, 22), (430, 1, 29), (438, 2, 296)]}
    heights = []
    for chunk, pairs in changes.items():
        slot = site.index[PAGE, chunk]
        n, x, y, z, step, count, _ = site.frames[slot]
        fragment = site.blocks[slot][3]
        (seams,) = [r for r in spec["groundEdges"] if r[:2] == [PAGE, chunk]]
        if step != 0.001 or seams[2:5] != [
            fragment,
            n,
            count + (fan[5] if chunk == 9 else 0),
        ]:
            raise ValueError("Ruyuan seam source changed")
        edits = {
            k: (old, ys)
            for k, _, old, ys, recipe in blocks[chunk]["edits"]
            if recipe == owner
        }
        panels = {}
        for number in {i for p, _, g in pairs for i in (p, g)}:
            _, i = site.face((PAGE, chunk, fragment, number))
            raw, ink = site.sample(slot, i)
            colour = int.from_bytes(bytes(ink), "big")
            if colour != (
                KERB if number in (396, 479) else PATH if number in (430, 438) else TURF
            ):
                raise ValueError("Ruyuan seam material changed")
            old = revised = raw
            if number == 296:
                old, revised = next(r[1:] for r in fan[7] if r[0] == number)
            elif colour != KERB:
                old, ys = edits[number]
                revised = raw.copy()
                revised[1::3] = ys
            if old != raw:
                raise ValueError("Ruyuan seam parent changed")
            panels[number] = np.array([x, y, z]) * 2000 + 2 * np.reshape(
                revised, (-1, 3, 3)
            )
        sides = {}
        for stone, i, grass in pairs:
            a = panels[stone][0, [i, (i + 1) % 3]]
            (b,) = [
                tri[[(j + 1) % 3, j]]
                for tri in panels[grass]
                for j in range(3)
                if np.array_equal(a[:, ::2], tri[[(j + 1) % 3, j], ::2])
            ]
            dy = (b[:, 1] - a[:, 1]) // 2
            if max(dy) != 0 or not -8 <= min(dy) < 0:
                raise ValueError("Ruyuan stone edge no longer triangular")
            sides[stone * 3 + i] = (None, tuple(dy.tolist()))
            heights.append(int(-min(dy)))
        replace_sides(site, slot, seams, panels, {7: sides})
    return {"page": PAGE, "stoneReturnsMM": heights}
