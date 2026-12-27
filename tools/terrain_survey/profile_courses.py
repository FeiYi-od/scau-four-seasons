# SPDX-License-Identifier: GPL-3.0-only
"""Recover signed, opposing street profiles from the post-fan survey.

The inventory stores directed plan chords in half millimetres and their WSP
parents. No stored heights, replacement faces or new support. Query the final
fans again after the dedicated rim owners have claimed their pieces.
"""

from hashlib import sha256
from itertools import pairwise
from pathlib import Path

import numpy as np
import qilin_grass
import qilin_posts
import shapely as sh
from game_relief import FACES, packed
from profile_returns import join_profiles
from rim_geometry import SCALE, Unbound, outside, sample, split
from survey import read

CATALOGUE = Path(__file__).with_name("profile_courses.json")
STONE, ASPHALT, GRASS = 0xB5AD9900, 0x797B7705, 0x99B76104
# Individually inspected shoulders. The first has a fractional chord
# station. At the second the last turf edge continues beyond the stone.
CHAOHU = {("50be594b8b6b083f", 19, 39), ("488e06c8fcb834de", 2, 6)}
EAST = ("84ee78a3b7b105c5", 27, 7)
UPRIGHTS = qilin_posts.DONORS


# These blocks have dedicated cut or retention contracts in groundRims.ts and
# ningyin_verge.retain. They cannot donate to an additive rim course.
EXCLUSIVE = {
    ("b13aefc34e50a8d2", 8),
    ("468c68157665a5e9", 11),
    ("30f61ee5cc8d8ed8", 11),
    ("32b924b78663932d", 47),
    ("2f8d169b3efd43a5", 16),
    ("e28c7efe0b05a4f0", 4),
    *(("954e7bfadafd651a", k) for k in (2, 7, 8)),
}


def shapes():
    # Append last in prepare_rims. The extra half mm includes touching
    # neighbours for inspection, not a tolerance for finding a match.
    windows = []
    for page, chunk, face, line, _stamp in read(CATALOGUE)["courses"]:
        points = np.array(line).reshape(2, 2)
        if (page, chunk, face) == EAST:
            points = np.vstack(
                [
                    points,
                    np.array(qilin_grass.PLAN).reshape(2, 2),
                    qilin_grass.BANK,
                    qilin_posts.WINDOW,
                ]
            )
        windows.append(sh.box(*np.r_[points.min(0) - 1, points.max(0) + 1]))
    return windows


def edges(tape, hits, line):
    """One whole directed edge, and a *unique* reverse tiling of it."""
    origin, end = np.asarray(line, "i8").reshape(2, 2)
    vector = end - origin
    length = vector @ vector
    if not SCALE**2 <= length <= (15 * SCALE) ** 2:
        raise Unbound("invalid profile span")
    pos = tape.p[hits][:, :, ::2] - origin
    station = pos @ vector
    on = pos[:, :, 0] * vector[1] == pos[:, :, 1] * vector[0]
    a, b = station, np.roll(station, -1, axis=1)
    touch = (
        on
        & np.roll(on, -1, axis=1)
        & (np.maximum(a, b) > 0)
        & (np.minimum(a, b) < length)
    )
    forward, backward = [], []
    for i, j in zip(*np.nonzero(touch), strict=True):
        row = (int(a[i, j]), int(b[i, j]), int(hits[i]), int(j))
        (forward if row[0] < row[1] else backward).append(row)
    full = [r for r in forward if r[:2] == (0, length)]
    if len(full) != 1 or not backward:
        raise Unbound("lost profile owner")
    owner = full[0][2]
    key = (*tape.rows[tape.chunk[owner]][:2], int(tape.parent[owner]))
    backward.sort(reverse=True)
    # The grass beneath the east stone continues across its vertical plane.
    # Verify both sides of every covered turf edge, including the final stub.
    inside = []
    if key == EAST:
        twins = sorted((v, u) for u, v, _, _ in forward if (u, v) != (0, length))
        if twins != sorted(r[:2] for r in backward[1:]) or len(twins) != 6:
            raise Unbound("changed continuous grass below the east lip")
        for u, v, i, j in forward:
            if i == owner:
                continue
            inside.append((i, j))
            _, _, k, m = next(r for r in backward if r[:2] == (v, u))
            if tape.colour[i] != GRASS or not np.array_equal(
                tape.p[i, [j, (j + 1) % 3]], tape.p[k, [(m + 1) % 3, m]]
            ):
                raise Unbound("split grass beneath east lip")
    elif len(forward) != 1:
        raise Unbound("ambiguous street edge")
    if (backward[0][0] != length or backward[-1][1] != 0) and not (
        key == EAST and backward[0][0] == length and backward[-1][1] < 0
    ):
        raise Unbound("missing reverse endpoint")
    if any(u[1] != v[0] for u, v in pairwise(backward)):
        raise Unbound("incomplete or overlapping reverse course")
    return (
        key,
        [(i, j) for _, _, i, j in [full[0], *backward]],
        sorted(inside, key=lambda e: int(tape.parent[e[0]])),
    )


def identity(tape, spans):
    # Ordinals may be renumbered when an unrelated fan splits. Bind its
    # parent, winding, projected triangle, material and native lattice.
    records = []
    for i, j in spans:
        k = tape.chunk[i]
        records.append(
            [
                *tape.rows[k][:5],
                int(tape.parent[i]),
                j,
                int(tape.colour[i]),
                tape.frames[k][4],
                tape.p[i, :, ::2].tolist(),
            ]
        )
    return sha256(packed(records)).hexdigest()[:16]


def profile(key, chord, pieces, step):
    """Use the true stations. The shared end of two short edges must meet."""
    detached = np.flatnonzero(np.any(pieces[:-1, 1] != pieces[1:, 0], axis=1))
    chain = np.vstack([pieces[:, 0], pieces[-1, 1]])
    if key == EAST:
        # At x=1119 the two authored grass levels differ by 2 mm. Keep
        # that short vertical transition. Clip the far edge to the exact
        # stone endpoint, rounding only its vertical foot toward the turf.
        if (
            step != 1
            or detached.tolist() != [0]
            or len(pieces) != 7
            or pieces[0, 1, 1] - pieces[1, 0, 1] != 4
        ):
            raise Unbound("changed east turf step")
        chain = np.insert(chain, 1, pieces[0, 1], axis=0)
        a, b = pieces[-1]
        t = (chord[0, 0] - a[0]) / (b[0] - a[0])
        if not 0 < t < 1 or a[2] != b[2]:
            raise Unbound("changed east turf end")
        chain[-1] = chord[0]
        chain[-1, 1] = outside(a[1] + t * (b[1] - a[1]), chord[0, 1], step)
    elif len(detached):
        raise Unbound("detached reverse course")
    a, b = chord
    v = b - a
    s = (chain[:, ::2] - a[::2]) @ v[::2]
    size = v[::2] @ v[::2]
    gap = (a[1] - chain[:, 1]) * size + s * v[1]
    limit = 40 if key in CHAOHU else 26 if key == EAST else 24
    if np.max(abs(gap)) > limit * size or not np.any(gap):
        raise Unbound("street heights outside the signed range")
    if key in CHAOHU or key == EAST:
        # Strict height order permits one polygon triangulated along the
        # entire original stone chord, even at a fractional intermediate Y.
        if step != 1 or min(gap) <= 0:
            raise Unbound("changed stone shoulder")
        ring = np.vstack((chord, chain))
        axis = 2 * int(abs(v[2]) > abs(v[0]))
        other = 2 - axis
        side = split(ring[:, [axis, 1]], ring[:, other])
        patch = side[:, :, [0, 2, 1] if axis == 0 else [1, 2, 0]]
        if v[axis] > 0:
            patch = patch[:, ::-1]
    else:
        patch = join_profiles(chord, chain, step)
    return chain, patch


def supported(tape, hits, spans, chord, chain):
    points = sample(np.vstack([chord, chain]))
    if np.max(abs(tape.check(points) - points[:, 1])) > 0.04 * SCALE:
        raise Unbound("profile beyond its street bed")
    line = sh.LineString(chord[:, ::2])
    if len(tape.zones.query(line, predicate="intersects")):
        raise Unbound("reserved street course")
    # Test an actual third sheet against the band, not just its Y bounds.
    # A pole above the paving or a grass layer below the asphalt is legal.
    a, b = chord
    v = b - a
    along = v[::2] / (v[::2] @ v[::2])
    stations = (chain[::-1, ::2] - a[::2]) @ along
    claimed = {i for i, _ in spans}
    for i in hits:
        if i in claimed:
            continue
        p = tape.p[i]
        if (
            max(p[:, 1]) < min(chord[:, 1]) - 200
            or min(p[:, 1]) > max(chord[:, 1]) + 200
        ):
            continue
        segment = line.intersection(sh.Polygon(p[:, ::2]))
        if segment.length < 1e-6:
            continue
        uv = np.asarray(segment.coords)
        t = np.sort((uv - a[::2]) @ along)
        t = np.r_[t, stations[(stations > t[0]) & (stations < t[-1])]]
        n = tape.normal[i]
        level = p[0, 1] - (a[::2] + t[:, None] * v[::2] - p[0, ::2]) @ n[::2] / n[1]
        top = a[1] + t * v[1]
        base = np.interp(t, stations, chain[::-1, 1])
        if np.all(level > np.maximum(top, base) + 160) or np.all(
            level < np.minimum(top, base) - 2
        ):
            continue
        raise Unbound("third sheet across street lip")


def plan(tape, hits, line, expected=None):
    key, spans, back = edges(tape, hits, line)
    stamp = identity(tape, spans + back)
    entry = [*key, line, stamp]
    if expected is not None and entry != expected:
        raise Unbound("changed street profile identity")
    inks = set()
    for i, _ in spans + back:
        k = tape.chunk[i]
        n = tape.normal[i]
        if tuple(tape.rows[k][:2]) in EXCLUSIVE:
            raise Unbound("exclusive cut or detail course")
        if (
            tape.rows[k][0] in tape.reserved
            or tape.frames[k][6]
            or i in tape.patches.get(k, {})
            or not np.all(tape.paint[i].reshape(3, 4) == tape.paint[i, :4])
            or n[1] <= 0
            or np.hypot(*n[::2]) > n[1] * 0.5
        ):
            raise Unbound("occupied, hidden or steep course")
        inks.add(int(tape.colour[i]))
    if inks not in ({STONE, ASPHALT}, {STONE, GRASS}, {GRASS}):
        raise Unbound("changed street material")
    owner = spans[0][0]
    frame = tape.frames[tape.chunk[owner]]
    step = round(frame[4] * SCALE)
    origin = np.array(frame[1:4]) * SCALE
    pts = np.asarray([tape.p[i, [j, (j + 1) % 3]] for i, j in spans])
    chord = pts[0]
    chain, patch = profile(key, chord, pts[1:], step)
    supported(tape, hits, spans + back, chord, chain)
    delta = patch - origin
    if (
        not len(patch)
        or np.any(delta % step)
        or np.any(delta // step < -32768)
        or np.any(delta // step >= 32768)
    ):
        raise Unbound("unrepresentable street panel")
    return entry, owner, (delta // step).astype("i8")


def check_sides(tape, pending):
    """Do not duplicate an upright, even one omitted from the top index."""
    ends = np.cumsum([row[-1] for row in tape.rows])
    raw = np.memmap(tape.folder / "visible.bin", dtype=FACES, mode="r")
    # Each turn can include a real wall terminating at its end. Test
    # positive-area overlap in the upright plane, not its world box.
    for entry, owner, patch, hits in pending:
        a, b = np.array(entry[-2]).reshape(2, 2)
        v = b - a
        axis = 2 * int(abs(v[1]) > abs(v[0]))
        frame = tape.frames[tape.chunk[owner]]
        panels = np.array(frame[1:4]) * SCALE + patch * round(frame[4] * SCALE)
        profile = sh.union_all(sh.polygons(panels[:, :, [axis, 1]]))
        for k in np.unique(tape.chunk[hits]):
            data = raw[ends[k] - tape.rows[k][-1] : ends[k]]
            faces = np.rint(data["p"].astype(float) * SCALE).astype("i8")
            if tape.patches.get(k):
                f = tape.frames[k]
                prior = np.concatenate(
                    [np.asarray(p).reshape(-1, 3, 3) for p in tape.patches[k].values()]
                )
                faces = np.vstack(
                    [faces, prior * round(f[4] * SCALE) + np.array(f[1:4]) * SCALE]
                )
            x, z = faces[:, :, 0] - a[0], faces[:, :, 2] - a[1]
            wall = faces[np.all(x * v[1] == z * v[0], axis=1)]
            for sheet in sh.polygons(wall[:, :, [axis, 1]]):
                if sheet.area and profile.intersection(sheet).area > 1e-6:
                    raise Unbound("existing upright across street course")


def close(tape):
    source = read(CATALOGUE)
    if (
        source["schema"] != 1
        or source["geometry"] != read(tape.folder / "fragment-frames.json")["geometry"]
    ):
        raise Unbound("renew the street course inventory")
    courses = source["courses"]
    if not 0 < len(courses) <= min(4096, len(tape.hits)):
        raise Unbound("missing street inspection windows")
    pending = []
    posts = []
    for entry, hits in zip(courses, tape.hits[-len(courses) :], strict=True):
        try:
            pending.append((*plan(tape, hits, entry[-2], entry), hits))
            if tuple(entry[:3]) == EAST:
                pending.extend(qilin_grass.bind(tape, hits))
                qilin_grass.verify_bank(tape, hits)
                posts = qilin_posts.panels(tape, hits)
        except Unbound as exc:
            raise Unbound(f"recheck street course {entry[:3]}: {exc}") from exc
    if len({owner for _, owner, _, _ in pending}) != len(pending):
        raise Unbound("reused street parent")
    if not posts:
        raise Unbound("missing Qilin 54 post course")
    pending.extend(posts)
    check_sides(tape, pending)
    for _, owner, patch, _ in pending:
        tape.add(owner, patch)
    # The two fronts share one fine fragment. Retain it with the sides.
    page, block = qilin_posts.FRONT
    tape.courses[page].add(block)
