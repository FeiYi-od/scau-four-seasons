# SPDX-License-Identifier: GPL-3.0-only
"""Seat the two entrance posts of Qilin North 54 on the final dry bank."""

from hashlib import sha256

import numpy as np
import shapely as sh
from game_relief import packed
from qilin_grass import PAGE, STAIRS
from rim_geometry import SCALE, Unbound

SIDES = (PAGE, 18)
FRONT = (STAIRS, 48)
DONORS = ((SIDES, (3434, 3436, 3438, 3440)), (FRONT, (153, 157)))
WINDOW = [[2240400, -1071700], [2250400, -1070700]]
SOURCE = "2060f1420db28356a212650abd981efe1a347f05b48f200aefea56fff4a4a27d"


def columns(tape):
    """Keep each new panel on the corresponding half-mm or two-mm face."""
    signature = []
    indices = []
    for key, faces in DONORS:
        ids = [
            i
            for i in np.flatnonzero(np.isin(tape.order, faces))
            if tuple(tape.rows[tape.chunk[i]][:2]) == key
        ]
        if not ids or key[0] in tape.reserved:
            raise Unbound("missing Qilin entrance post")
        k = tape.chunk[ids[0]]
        if (
            tape.frames[k][6]
            or not np.array_equal(tape.parent[ids], faces)
            or not np.array_equal(tape.order[ids], faces)
            or any(i in tape.patches.get(k, {}) for i in ids)
        ):
            raise Unbound("occupied Qilin entrance post")
        signature.append(
            [
                tape.rows[k][:5],
                tape.frames[k][:5],
                faces,
                tape.p[ids].tolist(),
                tape.paint[ids].tolist(),
            ]
        )
        indices.extend(ids)
    if sha256(packed(signature)).hexdigest() != SOURCE:
        raise Unbound("renew Qilin 54 post survey")
    a, b, c, d, u, v = indices
    return ((a, u, b), (c, v, d))


def section(tape, hits, edge):
    """Sample every break of the actual post-fan grass on the post plane."""
    a, b = edge[:, ::2]
    v = b - a
    line = sh.LineString([a, b])
    if len(tape.zones.query(line, predicate="intersects")):
        raise Unbound("reserved Qilin post")
    y = edge[0, 1]
    pieces = []
    for i in hits:
        tri = tape.p[i]
        if tri[:, 1].min() > y + 240 or tri[:, 1].max() < y - 520:
            continue
        cut = line.intersection(sh.Polygon(tri[:, ::2]))
        if cut.length < 1e-6:
            continue
        if (
            tuple(tape.rows[tape.chunk[i]][:2]) != SIDES
            or tape.colour[i] != 0x99B76104
            or tape.parent[i] not in (22, 27, 28)
            or tape.normal[i, 1] <= 0
        ):
            raise Unbound("unexpected cover under Qilin post")
        xz = sh.get_coordinates(cut)
        n = tape.normal[i]
        height = tri[0, 1] - (xz - tri[0, ::2]) @ n[::2] / n[1]
        pts = np.c_[xz[:, 0], height, xz[:, 1]]
        if np.max(abs(tape.check(pts) - height)) > 80:
            raise Unbound("unseated Qilin post bed")
        pieces.append(sorted(zip((xz - a) @ v / (v @ v), height, strict=True)))
    if not pieces:
        raise Unbound("missing post bed")
    s = np.asarray(sorted(pieces))
    if (
        abs(s[0, 0, 0]) > 1e-8
        or abs(s[-1, 1, 0] - 1) > 1e-8
        or not np.allclose(s[:-1, 1], s[1:, 0], atol=1e-6, rtol=0)
    ):
        raise Unbound("split post bed")
    return np.vstack((s[:, 0], s[-1, 1]))


def footing(edges, sections):
    """Rear points are already buried. Find the shallowest pair of front
    feet covering the affine pieces of the bed with 1 mm of embedment."""
    a, face, b = edges
    west, front, east = sections
    if (
        west[0, 1] < a[0, 1] + 2
        or east[-1, 1] < b[1, 1] + 2
        or max(front[:, 1]) >= face[0, 1]
    ):
        raise Unbound("changed post exposure")
    left = a[0, 1] + np.min((west[1:, 1] - 2 - a[0, 1]) / west[1:, 0])
    right = b[1, 1] + np.min((east[:-1, 1] - 2 - b[1, 1]) / (1 - east[:-1, 0]))
    # Both side fragments have the coarser lattice. Quantise outwards
    # and use exactly those same two levels on the finer front.
    y = np.floor(np.array([left, right]) / 4).astype("i8") * 4
    over = np.max(y[0] + front[:, 0] * (y[1] - y[0]) + 2 - front[:, 1])
    y -= max(0, int(np.ceil(over / 4))) * 4
    if np.any(face[:, 1] - y > 480) or np.any(face[:, 1] <= y):
        raise Unbound("changed Qilin post depth")
    return y


def panels(tape, hits):
    pending = []
    for left, front, right in columns(tape):
        ids = [left, front, right]
        edges = tape.p[ids, :2]
        heights = footing(edges, [section(tape, hits, e) for e in edges])
        a, f, b = edges
        upper = None
        # The fine front projects 1 mm past one side. Return that short
        # corner on its own plane, never by moving a corner of either wall.
        for i, edge, bottom in (
            (left, a, [a[0, 1], heights[0]]),
            (front, np.array([a[1], f[0]]), [heights[0]] * 2),
            (front, f, heights),
            (front, np.array([f[1], b[0]]), [heights[1]] * 2),
            (right, b, [heights[1], b[1, 1]]),
        ):
            if np.array_equal(edge[0, ::2], edge[1, ::2]):
                continue
            low = edge.copy()
            low[:, 1] = bottom
            faces = np.array([[edge[0], low[0], edge[1]], [edge[1], low[0], low[1]]])
            faces = faces[edge[:, 1] != bottom]
            frame = tape.frames[tape.chunk[i]]
            unit = round(frame[4] * SCALE)
            local = faces - np.array(frame[1:4]) * SCALE
            if np.any(local % unit) or np.any(abs(local) > 32767 * unit):
                raise Unbound("Qilin post outside native frame")
            line = edge[:, ::2].ravel().tolist()
            pending.append(([line, SOURCE], i, local // unit, hits))
            if i == front and edge[0, 0] == edge[1, 0]:
                corner = section(tape, hits, edge)
                if min(corner[:, 1]) < bottom[0] + 2:
                    raise Unbound("unseated post corner")
                # The same one-mm opening continues up to the original
                # cap. Follow the height of each side, even at half-mm
                # offsets. Do not project either face across the other.
                parents = [left, front] if edge[0, 2] < edge[1, 2] else [front, right]
                high = edge.copy()
                high[:, 1] = tape.p[parents, 2, 1]
                upright = (
                    np.array([[edge[0], edge[1], high[0]], [high[0], edge[1], high[1]]])
                    - np.array(frame[1:4]) * SCALE
                )
                if (
                    unit != 1
                    or abs(edge[0, 2] - edge[1, 2]) != 2
                    or upper is not None
                    or np.any(abs(upright) > 32767)
                ):
                    raise Unbound("changed Qilin post corner")
                upper = [line, SOURCE], i, upright, hits
        if upper is None:
            raise Unbound("missing Qilin post corner")
        pending.append(upper)
    return pending
