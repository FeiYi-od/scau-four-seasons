# SPDX-License-Identifier: GPL-3.0-only
"""Refit a laid stone course to the actual kerb and contact triangles.

Only intact box modules from the surveyed palette are accepted. Shared grout
lines carry a continuous collision sheet. The millimetre-wide joints and
vertical sides stay on their original detail pages and never become walls.
"""

import numpy as np
from street_clearance import constraints


# The road cells always split across NE–SW. The exported pavers use *both*
# diagonals. On a twisted grade swapping the split creates a phantom step
# even if the four visible corners match physics to the millimetre.
def surface(grid, alternate=None):
    a, b, c, d = grid[:-1, :-1], grid[:-1, 1:], grid[1:, 1:], grid[1:, :-1]
    cells = np.stack([a, b, c, d], axis=2).reshape(-1, 4, grid.shape[-1])
    out = cells[:, [[0, 1, 3], [3, 1, 2]]]
    if alternate is not None:
        mask = alternate.ravel()
        out[mask] = cells[mask][:, [[0, 1, 2], [2, 3, 0]]]
    return out.reshape(-1, 3, grid.shape[-1])


def splits(tops, xs, zs):
    # Each top must be exactly two complementary positive triangles of
    # a single module. Never infer a missing half from its neighbour.
    lookup = {(int(x), int(z)): (a, b) for a, (x, _) in enumerate(xs) for b, (z, _) in enumerate(zs)}
    masks = np.zeros((len(xs), len(zs)), dtype=np.uint8)
    for t in tops:
        x, z = t.min(axis=0)
        a, b = lookup[int(x), int(z)]
        if not np.isin(t[:, 0], xs[a]).all() or not np.isin(t[:, 1], zs[b]).all():
            raise ValueError("paving triangle leaves module")
        codes = (t[:, 0] != x).astype(int) + 2 * (t[:, 1] != z)
        missing = 6 - int(codes.sum())
        if len(np.unique(codes)) != 3 or masks[a, b] & (1 << missing):
            raise ValueError("invalid or duplicate paving triangle")
        masks[a, b] |= 1 << missing
    if not np.isin(masks, (6, 9)).all():
        raise ValueError("incomplete or overlapping paving top")
    return masks == 6


def axis(v):
    return np.r_[v[0, 0], (v[:-1, 1] + v[1:, 0]) * 0.5, v[-1, 1]]


def heights(grid, soil, grade, alternate, rim):
    # Match surveyed triangular cells (2 m) and their road refinement
    # (0.5 m). Include intersections between the two diagonals, not just
    # vertex samples. The approach is smaller than 24 x 10 metres.
    lo = np.floor(grid[:, :, :3:2].min((0, 1)) * 2)
    hi = np.ceil(grid[:, :, :3:2].max((0, 1)) * 2)
    x, z = np.meshgrid(*(np.arange(a, b + 1) * 0.5 for a, b in zip(lo, hi, strict=True)), indexing="ij")
    floor = np.stack([x, np.zeros_like(x), z], axis=2)
    floor[:, :, 1] = grade(floor)
    grid[:, :, 1] = np.ceil((grade(grid) + 0.008) * 100) * 0.01
    # Keep the real terminal elevation of the *cut* stones. Replacing this
    # datum with soil would pull the south side of the apron down by 75 mm.
    # Blend the return over whole modules, never over the narrow last cut.
    grid[-1, :, 1] = np.maximum(grid[-1, :, 1], np.rint(rim * 100) * 0.01)
    for i in range(len(grid) - 1, 0, -1):
        run = grid[i, :, 0] - grid[i - 1, :, 0]
        safe = np.floor(run * 13) * 0.01
        grid[i - 1, :, 1] = np.maximum(grid[i - 1, :, 1], grid[i, :, 1] - safe)
    ids = surface(np.arange(grid.size // 3).reshape(*grid.shape[:2], 1), alternate)[:, :, 0]
    top = surface(grid, alternate)
    lifts = np.zeros(grid.shape[:2])
    for bed, clearance in [(soil, 0.013), (surface(floor), 0.007)]:
        points, delta, faces = constraints(bed, top)
        i = delta < clearance
        q = top[faces[i]][:, :, [0, 2]]
        offset = points[i] - q[:, 0]
        basis = (q[:, 1:] - q[:, 0:1]).transpose(0, 2, 1)
        uv = np.linalg.solve(basis, offset[:, :, None])[:, :, 0]
        weights = np.clip(np.column_stack([1 - uv.sum(1), uv]), 0.0, 1.0)
        # Least vertical movement for this point. The maximum across
        # incident triangles is a conservative, order-independent fit.
        adjustment = weights * ((clearance - delta[i]) / (weights * weights).sum(1))[:, None]
        np.maximum.at(lifts.ravel(), ids[faces[i]], adjustment)
    grid[:, :, 1] += np.ceil((lifts - 1e-8) * 100) * 0.01
    # Preserve monotonic approach and limit local ridges. Only raise a knot
    # if the centre is substantially lower than the two adjacent samples.
    h = grid[:, :, 1]
    for _ in range(4):
        for a in (h, h.T):
            a[:, 1:-1] = np.maximum(a[:, 1:-1], np.rint((a[:, :-2] + a[:, 2:]) * 50 - 0.5) * 0.01)
    h[:] = np.round(h, 2)
    result = surface(grid, alternate)
    if (
        np.max(h - grade(grid)) > 0.18
        or np.abs(np.diff(h, axis=1)).max() > 0.138
        or np.min(constraints(surface(floor), result)[1]) < 0.006
        or np.min(constraints(soil, result)[1]) < 0.011
    ):
        raise ValueError("recheck approach grade, overlap or courtyard steps")
    return result


def pack_rows(site, selected, changed):
    """One move per shared column rather than per triangle corner."""
    batches = []
    for i, ids in selected.items():
        page, chunk, band, frag, size, _ = site.blocks[i]
        if band not in (1, 2) or site.frames[i][4] != 0.0005:
            raise ValueError("unrecognised stone course")
        spans = []
        bank = {}
        check = 0
        for index in ids:
            order = int(site.ids[index])
            if order >= size or order != int(site.faces[index]["face"]):
                raise ValueError("stone already subdivided")
            raw, ink = site.sample(i, index)
            for v in [order, *ink, *raw]:
                check = (check * 31 + v) & 0xFFFFFFFF
            points = site.faces[index]["p"].astype(float)
            keys = [tuple(v) for v in np.rint(points[:, ::2] * 2000).astype(int)]
            use = [key in changed for key in keys]
            if any(use) and not all(use):
                raise ValueError("street cuts an unmeasured paver")
            if not spans or spans[-1][0] + spans[-1][1] != order or spans[-1][2] != int(use[0]):
                spans.append([order, 0, int(use[0])])
            spans[-1][1] += 1
            if not use[0]:
                continue
            for j, key in enumerate(keys):
                a, _, b = raw[3 * j : 3 * j + 3]
                move = changed[key]
                if bank.setdefault((a, b), move) != move:
                    raise ValueError("ambiguous shared stone corner")
        batches.append(
            (
                page,
                chunk,
                frag,
                {"spans": spans, "stamp": check, "moves": [[a, b, *v] for (a, b), v in sorted(bank.items())]},
            )
        )
    return batches


def refit(site, blocks, colours, rows, columns, retained, kerb, soil, grade):
    selected = {}
    corners = {}
    tops = []
    for page, chunk, first in blocks:
        i = site.index[page, chunk]
        if site.blocks[i][3] != first:
            raise ValueError("stone page has moved")
        span = site.rows(i)
        data = site.faces[span]
        ids = np.flatnonzero(np.isin(data["ink"].copy().view(">u4").ravel(), colours))
        selected[i] = ids + span.start
        t = np.rint(data["p"][ids].astype(float) * 2000).astype(int)
        up = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 1] > 0
        tops.extend(t[up, :, ::2])
        for x, y, z in t.reshape(-1, 3):
            corners.setdefault((x, z), set()).add(y)
    if (
        sum(map(len, selected.values())) != 12 * rows * columns
        or len(corners) != 4 * rows * columns
        or any(len(v) != 2 or abs(max(v) - min(v) - 620) > 2 for v in corners.values())
    ):
        raise ValueError("incomplete 310 mm paving boxes")
    xs = np.array(sorted({x for x, _ in corners})).reshape(columns, 2)
    zs = np.array(sorted({z for _, z in corners})).reshape(rows, 2)
    alternate = splits(tops, xs, zs)[-retained:]
    xs = xs[-retained:]
    x, z = np.meshgrid(axis(xs), axis(zs), indexing="ij")
    # Leave the full footway outside the path. Round to the contact lattice
    # inwards, consuming less than a centimetre of the neighbouring kerb.
    x[0] = np.floor(np.interp(z[0] / 2000, kerb[:, 2], kerb[:, 0]) * 100) * 20
    grid = np.rint(np.stack([x, np.zeros_like(x), z], axis=2) / 20) * 0.01
    if np.diff(grid[:, :, 0], axis=0).min() < 0.1:
        raise ValueError("folded paving return")
    rim = np.array([max(corners[xs[-1, 1], z]) for z in zs.flat]).reshape(rows, 2)
    contacts = heights(grid, soil, grade, alternate, axis(rim) * 0.0005)
    changed = {}
    for a, xs0 in enumerate(xs):
        for b, zs0 in enumerate(zs):
            for dx, ox in enumerate(xs0):
                for dz, oz in enumerate(zs0):
                    x1, y, _ = grid[a + dx, b + dz]
                    if a == dx == 0:
                        x1 = np.interp(oz / 2000, kerb[:, 2], kerb[:, 0]) - 0.003
                    else:
                        x1 = ox / 2000
                    delta = [int(round(x1 * 2000) - ox), int(round(y * 2000) - max(corners[ox, oz]))]
                    if abs(delta[0]) > 1250 or abs(delta[1]) > 660:
                        raise ValueError("paving displacement exceeds its approach")
                    changed[ox, oz] = delta

    def project(p):
        key = tuple(p[::2])
        if key not in changed:
            return None
        return p + [*changed[key], 0]

    heights_by_z = {
        int(k[1]): (max(corners[k]) + v[1]) * 0.0005 for k, v in changed.items() if k[0] == xs[-1, 1]
    }
    return pack_rows(site, selected, changed), contacts.tolist(), project, heights_by_z


def obsolete_sides(site, key, batches, count):
    """Retire a page only if each wall matches a vertical edge of these boxes."""
    from survey import read

    rows = read(site.capture / "active.json")
    found = [n for n, row in enumerate(rows) if row[0] == key]
    if len(found) != 1 or rows[found[0]][1:] != [count, "wall-life", False]:
        raise ValueError("changed stone contact page")
    offset = sum(row[1] for row in rows[: found[0]])
    triangles = np.memmap(site.capture / "active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)[
        offset : offset + count
    ]
    old = np.rint(triangles.astype(float) * 100).astype(int)
    edges = {}
    for page, chunk, frag, block in batches:
        idx = site.index[page, chunk]
        faces = site.faces[site.rows(idx)]
        for start, n, keep in block["spans"]:
            if not keep:
                continue
            for tri in np.rint(faces["p"][start : start + n].astype(float) * 2000).astype(int):
                if np.ptp(tri[:, 2]) or np.ptp(tri[:, 0]) < 500:
                    continue
                for x, y, z in tri:
                    edges.setdefault((x, z), set()).add(y)
    # The collision tape uses centimetres, the visible asset uses half-mm.
    # Test all vertices, including bottom returns and the rising upper edge.
    points = np.array([(x, y, z) for (x, z), values in edges.items() for y in values])
    for a, b in old.reshape(-1, 2, 3, 3):
        tri = np.concatenate((a, b))
        if (
            np.ptp(tri[:, 0]) != 87
            or np.ptp(tri[:, 2])
            or len(np.unique(tri, axis=0)) != 4
            or not np.all(np.min(np.max(np.abs(tri[:, None, :] * 20 - points[None]), axis=2), axis=1) <= 12)
        ):
            raise ValueError("wall no longer belongs to the pavement " + str(tri.tolist()))
    check = 0
    for v in old.ravel():
        check = (31 * check + int(v)) & 0xFFFFFFFF
    return {"wall": key, "count": count, "stamp": check, "source": "src/campus/settle.py#tiled"}
