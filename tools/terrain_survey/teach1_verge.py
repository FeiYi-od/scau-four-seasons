# SPDX-License-Identifier: GPL-3.0-only
"""Return the First Teaching Building's west verge to its stair and turf.

The oblique opening beside way 884012015 ran for 3 m. Native lawn 399
nearly followed the XZ edge of 67, but sat up to 145 mm above it. Retire
only 67. Keep the original step faces, surveyed bed and all contact data.
"""

from hashlib import sha256

import numpy as np
import shapely as sh
from arena_chords import signed_faces
from game_relief import FACES
from rim_geometry import SCALE, Unbound, outside, sample

PAGE, CHUNK = "468c68157665a5e9", 11
FRAME = [1079, -820, 12, -173, 0.002]
BOUNDS = (-827.41, -159.31, -826.49, -155.99)
SOURCE = "85ef022341c5f94242fb5e17ccc41f0f3a4003fffe32756a68d9a0a81622dbe3"
WALK = "cb327e5553830179606a706b1708c7fe9797f204f0fcca44d0c04e34ecf949de"
SEALED = "b660ffba8b978ce69a9fcc8fe8a80afc4d0f5ef2e5aa78296beec0e8ca0b871b"
PAVING = "89c2b31d814371c9"


def _walk(tape):
    # The plan index omits vertical risers. Read the actual two L1 sides
    # together with the underlying stone from this same scene capture.
    slots = [i for i, r in enumerate(tape.rows) if r[:2] == [PAVING, 8]]
    if len(slots) != 1:
        raise Unbound("lost west stair detail")
    slot = slots[0]
    row, frame = tape.rows[slot], tape.frames[slot]
    if (
        row[2:5] != [1, 1697, 55]
        or frame[:5] != [55, -825, 0, -158, 0.0005]
        or frame[5] < 55
        or frame[6]
    ):
        raise Unbound("changed west stair frame")
    start = sum(r[-1] for r in tape.rows[:slot])
    sequence = np.memmap(tape.folder / "ordinals.u32", mode="r", dtype="<u4")[
        start : start + row[-1]
    ]
    faces = [0, 47, 48]
    ids = np.flatnonzero(np.isin(sequence, faces))
    if sequence[ids].tolist() != faces:
        raise Unbound("lost west stair course")
    data = np.memmap(tape.folder / "visible.bin", mode="r", dtype=FACES)[start + ids]
    paint = np.memmap(tape.folder / "corners.bin", mode="r", dtype="u1").reshape(
        -1, 12
    )[start + ids]
    origin = np.array(frame[1:4]) * SCALE
    vertices = np.rint(data["p"].astype(float) * SCALE).astype("i8")
    if (
        data["face"].tolist() != faces
        or paint.tolist()
        != [[170, 148, 122, 0] * 3, [162, 158, 148, 40] * 3, [162, 158, 148, 40] * 3]
        or sha256((vertices - origin).astype("<i4").tobytes()).hexdigest() != WALK
    ):
        raise Unbound("changed paving or west riser")
    return vertices[0] - np.array(FRAME[1:4]) * SCALE


def split(cells, stone):
    """Re-cut in the parent's 2 mm grid. Stone is in half-mm units."""
    a, b, c = cells[67]
    u, v, w = cells[399]
    _, tip, _ = cells[400]
    if (
        not np.array_equal(cells[72][:2], [b, a])
        or not np.array_equal(cells[66][1:], [a, c])
        or not np.array_equal(cells[401], [w, v, tip])
        or (v - b).tolist() != [0, 6, 0]
        or (stone[2] - 4 * c).tolist() != [0, 1, 0]
    ):
        raise Unbound("changed west verge neighbours")

    # Two original heights share the same XZ at the foot. End their
    # 12 mm return one eighth up the fan, rather than taking it all the
    # way across the visible slope. Both boundary edges stay unsplit.
    p = np.rint((a + u + 7 * b + 7 * v) / 16).astype("i8")
    # Follow the projected paving edge up to the stair, always rounding
    # inward on the grass side. Preserve the height of each opposing lip.
    step = (stone[0] - stone[2])[::2]
    dx, dz = step // np.gcd.reduce(abs(step))
    m = tip.copy()
    m[0] = c[0] + (tip[2] - c[2]) * dx // dz
    q = u.copy()
    q[::2] = c[::2] + np.array([dx, dz]) * round((u[2] - c[2]) / dz)
    lip = tip.copy()
    lip[2] = c[2] + (tip[0] - c[0]) * dz // dx
    # Return the raised course to the original stone edge. The two
    # lattices differ; only the buried end rounds away from the top.
    foot, end = stone[[2, 0]] / 4
    lower = np.stack([q, lip, m])
    along = (lower[:2, 2] - foot[2]) / (end[2] - foot[2])
    lower[:2, 1] = outside(foot[1] + along * (end[1] - foot[1]), lower[:2, 1], 1)
    across = (m[0] - w[0]) / (tip[0] - w[0])
    lower[2, 1] = outside(w[1] + across * (tip[1] - w[1]), m[1], 1)
    d, e, f = lower
    patch = np.array(
        [
            [a, b, p],
            [v, u, p],
            [u, a, p],
            [a, u, c],
            [u, w, lip],
            [w, m, lip],
            [u, lip, q],
            [u, q, c],
            [b, v, p],
            [q, d, c],
            [lip, e, d],
            [lip, d, q],
            [m, w, f],
            [m, f, e],
            [m, e, lip],
        ]
    )
    normal = np.cross(patch[:, 1] - patch[:, 0], patch[:, 2] - patch[:, 0])
    if (
        np.any(normal[:8, 1] <= 0)
        or normal[8:, 1].any()
        or not normal.any(1).all()
        or sha256(patch.astype("<i4").tobytes()).hexdigest() != SEALED
    ):
        raise Unbound("folded west verge")
    return patch


def panels(tape):
    colours = {i: [153, 183, 97, 4] for i in (66, 67, 72, 399, 400, 401)}
    colours.update({i: [162, 158, 148, 40] for i in (408, 410)})
    if (
        PAGE in tape.reserved
        or PAVING in tape.reserved
        or len(
            tape.zones.query(
                sh.box(*(np.array(BOUNDS) * SCALE)), predicate="intersects"
            )
        )
    ):
        raise Unbound("reserved teaching block verge")
    source = signed_faces(tape, PAGE, CHUNK, 6475, FRAME, SOURCE, colours)
    cells = {i: np.array(tri) // 2 for i, tri in source.items()}
    stone = _walk(tape)
    patch = split(cells, stone)
    # Preserve all previous turf cover. Reject self-overlap and any new
    # occupation of the adjoining grass or paving. The upper stair remains
    # above the verge and owns its own tread and physical landing.
    faces = sh.polygons(patch[:8, :, ::2])
    area = sh.union_all(faces)
    other = sh.union_all(
        [sh.Polygon(cells[i][:, ::2]) for i in (66, 72, 399, 400, 401)]
    )
    old = sh.Polygon(cells[67][:, ::2])
    # The native 2 mm lawn cannot reach the half-mm paving at the tip
    # without crossing it. The entire unresolved wedge, including its
    # bounding rectangle, must stay beneath the existing concrete tread.
    tip = cells[400][1]
    corner = np.array([patch[5, 1], patch[5, 2], tip])
    tread = cells[408]
    cover = sh.Polygon(corner[:, ::2]).envelope
    if (
        area.area != sh.area(faces).sum()
        or area.intersection(other).area
        or area.intersection(sh.Polygon(stone[:, ::2] / 4)).area
        or old.difference(area.union(other)).area
        or not sh.Polygon(tread[:, ::2]).contains(cover)
        or min(tread[:, 1]) <= max(corner[:, 1])
    ):
        raise Unbound("changed teaching block coverage")
    # The original low corner C meets buried paving. Check the exposed
    # recovered course separately, including the long chords and centres.
    world = patch * 4 + np.array(FRAME[1:4]) * SCALE
    top = world[[0, 1, 2, 4, 5, 6]]
    probes = np.vstack([sample(tri) for tri in top] + [top.mean(1)])
    if not np.max(np.abs(tape.check(probes) - probes[:, 1])) <= 0.021 * SCALE:
        raise Unbound("unsupported teaching block verge")
    return [(PAGE, CHUNK, 67, patch)]
