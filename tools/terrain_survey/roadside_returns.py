# SPDX-License-Identifier: GPL-3.0-only
"""Close the surveyed Yuezhou Road west verge without moving either bed.

Four signed paving strips follow 46 m of one continuous grass edge. A
nearest-rounded foot can stop half a lattice unit above that chord. Farther
west the 2 mm grass fan also meets a 1 mm page along two unsplit edges.
All operations here are vertical and use the final, post-fan courses.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from game_relief import FACES, packed
from profile_returns import join_profiles
from rim_geometry import SCALE, Unbound, outside, side_faces

PAGE = "86a67714ebd0017a"
BOUNDS = (-145.1, 225.9, -142.2, 272.1)
# Page, chunk, source face. The fan child's ordinal can move independently.
FAN = (PAGE, 20, 283)
LAWN = ((PAGE, 22, 84), (PAGE, 22, 82))
BANK = (PAGE, 27, 0)
CURBS = (
    (PAGE, 26, 2),
    (PAGE, 27, 1),
    (PAGE, 28, 2),
    ("cbf5a1c7cd3205a9", 24, 17),
    ("cc6dfd728da48cb8", 23, 0),
)
SOURCE = "098bd07df6a5b9f7b88ed3de0e2cc2c64e1a27a8e51a3be1761d8fd30027dfe5"


def recover(panels, chord, step):
    """Read the two actual heights of each wall from the same top and chord."""
    u, v = chord
    dx, dy, dz = v - u
    x, _, z = (panels - u).transpose(2, 0, 1)
    on = (x * dz == z * dx) & (z >= 0) & (z <= dz)
    a, b, c = panels.transpose(1, 0, 2)
    up = np.cross(b - a, c - a)[:, 1]
    top = {p[2]: p[1] for p in panels[on & (up[:, None] > 0)]}
    fitted = panels.copy()
    for i in np.flatnonzero(on.all(1) & (up == 0)):
        tri = fitted[i]
        if len(set(tri[:, 2])) != 2 or any(pt[2] not in top for pt in tri):
            raise Unbound("changed Yuezhou side")
        for p in tri:
            above = top[p[2]]
            if p[1] == above:
                continue
            desired = u[1] + (p[2] - u[2]) * dy / dz
            if p[1] >= above or abs(p[1] - desired) > step / 2 + 1e-8:
                raise Unbound("changed Yuezhou chord")
            p[1] = outside(desired, above, step)
    return fitted


def grass(upper, opposite):
    """One end meets on 84. On 82 the two heights exchange at the exact midpoint."""
    if not np.array_equal(upper[1:, ::2], opposite[:, ::2]):
        raise Unbound("shifted Yuezhou fan")
    d = opposite[:, 1] - upper[1:, 1]
    if max(abs(d)) != 1:
        raise Unbound("changed Yuezhou lip")
    out = upper[:, 1].copy()
    arriving = out.copy()
    out[1], arriving[2] = opposite[:, 1]
    sides = side_faces(upper, out, arriving)
    if d[0] * d[1] < 0 and not np.array_equal(sides[0, 2] * 2, upper[1] + upper[2]):
        raise Unbound("off-grid Yuezhou crossing")
    return sides


def sources(tape):
    frames = {}
    signature = []
    # Tape's spatial index only includes triangles with plan area. Refuse
    # any existing return, even when its vertical geometry was filtered.
    ends = np.cumsum([row[-1] for row in tape.rows])
    raw = np.memmap(tape.folder / "visible.bin", dtype=FACES, mode="r")
    for key in (FAN, *LAWN, BANK, *CURBS):
        page, chunk, face = key
        ids = [
            int(i)
            for i in np.flatnonzero(tape.parent == face)
            if tape.rows[tape.chunk[i]][:2] == [page, chunk]
            and (key != FAN or (tape.p[i, 1, ::2] == [-290000, 492400]).all())
        ]
        if len(ids) != 1 or page in tape.reserved:
            raise Unbound("unavailable Yuezhou course")
        i = ids[0]
        k = int(tape.chunk[i])
        frame = tape.frames[k]
        if key in (FAN, *LAWN, BANK):
            block = raw[ends[k] - tape.rows[k][-1] : ends[k]]
            if np.count_nonzero(block["face"] == face) != (5 if key == FAN else 1):
                raise Unbound("already split Yuezhou grass or prior return")
        p = tape.p[i]
        patch = tape.patches.get(k, {}).get(i, [])
        if (
            frame[6]
            or (key != FAN and tape.order[i] != face)
            or bool(patch) != (key in CURBS)
        ):
            raise Unbound("changed Yuezhou parent")
        step = round(frame[4] * SCALE)
        origin = np.array(frame[1:4]) * SCALE
        frames[key] = k, i, origin, step
        signature.append(
            [
                tape.rows[k][:5],
                face,
                frame[:5],
                p.tolist(),
                tape.paint[i].tolist(),
                patch,
            ]
        )
    if sha256(packed(signature)).hexdigest() != SOURCE:
        raise Unbound("recheck Yuezhou fan, bank and paving strips")
    return frames


def close(tape):
    """Run after Tape.stitch, before computing the final rim stamps and bounds."""
    frames = sources(tape)
    if len(
        tape.zones.query(sh.box(*(np.array(BOUNDS) * SCALE)), predicate="intersects")
    ):
        raise Unbound("reserved Yuezhou verge")
    _, i, _, _ = frames[BANK]
    chord = tape.p[i, [0, 2]]
    for key in CURBS:
        k, i, origin, step = frames[key]
        raw = np.asarray(tape.patches[k][i]).reshape(-1, 3, 3)
        patch = recover(origin + step * raw, chord, step)
        tape.patches[k][i] = ((patch - origin) // step).ravel().tolist()
    fan = tape.p[frames[FAN][1]]
    for key, pair in zip(LAWN, ([1, 0], [2, 1]), strict=True):
        k, i, origin, step = frames[key]
        pair = fan[pair] - origin
        if np.any(pair % step):
            raise Unbound("off-grid Yuezhou fan")
        sides = grass((tape.p[i] - origin) // step, pair // step)
        tape.add(i, sides)

    close_neighbours(tape, frames)


def clear_side(chord, faces):
    """The block may already have a wall turning away at one endpoint."""
    u, v = chord
    dx, _, dz = v - u
    x, _, z = (faces - u).transpose(2, 0, 1)
    along = x * dx + z * dz
    coplanar = (x * dz == z * dx).all(1)
    start, end = along.min(1), along.max(1)
    if np.any(coplanar & (start < end) & (start < dx * dx + dz * dz) & (end > 0)):
        raise Unbound("existing Yuezhou side")


def close_neighbours(tape, frames):
    # The fan also borders the bank along a second, 14.4 m chord.
    # Across the paving the asphalt changes height order four times.
    groups = []
    signature = []
    ends = np.cumsum([row[-1] for row in tape.rows])
    raw = np.memmap(tape.folder / "visible.bin", dtype=FACES, mode="r")

    def pick(block, face):
        ids = np.flatnonzero((tape.chunk == block) & (tape.order == face))
        if (
            len(ids) != 1
            or int(tape.parent[ids[0]]) != face
            or int(ids[0]) in tape.patches.get(block, {})
        ):
            raise Unbound("missing or occupied Yuezhou edge")
        return int(ids[0])

    for guest, first, host, owners in (
        (FAN, 283, BANK, (0,)),
        (CURBS[-2], 162, CURBS[-1], (4, 3)),
    ):
        slot = frames[guest][0]
        k, _, origin, step = frames[host]

        if guest == FAN:
            start = pick(slot, first)
            matches = [
                int(i)
                for i in np.flatnonzero((tape.chunk == slot) & (tape.parent == first))
                if np.array_equal(tape.p[i, 0], tape.p[start, 1])
            ]
            if len(matches) != 1 or matches[0] in tape.patches.get(slot, {}):
                raise Unbound("changed Yuezhou fan junction")
            short = [start, matches[0]]
        else:
            short = [pick(slot, face) for face in range(first, first + 2 * len(owners))]
        for i, face in enumerate(owners):
            long = pick(k, face)
            for block in (slot, k):
                rows = raw[ends[block] - tape.rows[block][-1] : ends[block]]
                clear_side(
                    tape.p[long, :2],
                    np.rint(rows["p"].astype(float) * SCALE).astype("i8"),
                )
            left, right = short[2 * i : 2 * i + 2]
            if not np.array_equal(tape.p[left, 1], tape.p[right, 0]):
                raise Unbound("detached Yuezhou midpoint")
            for item in (long, left, right):
                signature.append(
                    [
                        int(tape.parent[item]),
                        tape.p[item].tolist(),
                        tape.paint[item].tolist(),
                    ]
                )
            chain = np.vstack([tape.p[left, 0], tape.p[right, :2]])
            groups.append((long, chain, origin, step))
    if (
        sha256(packed(signature)).hexdigest()
        != "97bb71612131c72d733e23e32306ad35ce5082d57aff6ba914b599e40ae1b08a"
    ):
        raise Unbound("recheck Yuezhou asphalt and reverse fan")
    for long, chain, origin, step in groups:
        patch = join_profiles(tape.p[long, :2], chain, step)
        tape.add(long, (patch - origin) // step)
