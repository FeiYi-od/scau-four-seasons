# SPDX-License-Identifier: GPL-3.0-only
"""Recover real mortar channels in a laid rectangular course.

Work only with visible, upward-facing stone tops. Preserve the exported
corners including half millimetre quantisation and grade variance between
the stones. Neither a second floor nor a backdrop under the path is needed.
"""

import numpy as np


def joints(site, blocks, colours, rows, cols, gap, grout, project=None):
    # Each corner is still owned by its adjoining original top face, even
    # on different fragments. All coordinates are in half millimetres.
    corners = {}
    count = 0
    for page, chunk, first in blocks:
        i = site.index[page, chunk]
        if site.blocks[i][3] != first or site.frames[i][4] != 0.0005:
            raise ValueError("changed paving origin or precision")
        section = site.rows(i)
        data = site.faces[section]
        idx = np.flatnonzero(np.isin(data["ink"].copy().view(">u4").ravel(), colours))
        t = data["p"][idx].astype(float)
        up = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1] > 0.001
        for j in idx[up]:
            face = int(data["face"][j])
            if face != site.ids[section.start + j]:
                raise ValueError("paving should be the parent, not a child")
            count += 1
            for p in np.rint(data["p"][j].astype(float) * 2000).astype(int):
                key = (int(p[0]), int(p[2]))
                old = corners.setdefault(key, (p, [page, chunk, first, face]))
                if not np.array_equal(p, old[0]):
                    raise ValueError("paver corners no longer meet")
    xs = sorted({x for x, _ in corners})
    zs = sorted({z for _, z in corners})
    if (
        len(xs) != 2 * cols
        or len(zs) != 2 * rows
        or len(corners) != 4 * rows * cols
        or count != 2 * rows * cols
        or any(np.any(np.diff(v)[1::2] != gap) or np.any(np.diff(v)[::2] <= gap) for v in (xs, zs))
    ):
        raise ValueError("recheck stone rhythm, module or missing pavers")
    result = []
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            if i % 2 == 0 and j % 2 == 0:
                continue
            quad = [corners[xs[i + u], zs[j + v]] for u, v in [(0, 0), (0, 1), (1, 1), (1, 0)]]
            # Always append the return to one of the bordering panels.
            # Source cells on a shared fragment edge share a render band.
            points = [a for a, _ in quad]
            if project:
                points = [project(v) for v in points]
                if any(v is None for v in points):
                    continue
            p = np.asarray(points) * 0.0005
            if np.ptp(p[:, 1]) > (0.19 if project else 0.16):
                raise ValueError("paving crosses a step")
            result.append((quad[0][1], p, grout))
    return result
