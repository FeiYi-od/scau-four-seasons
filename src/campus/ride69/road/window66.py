# SPDX-License-Identifier: GPL-3.0-only
"""Wushan R66 · reversible street-scale window retrofit.

Design.py emits facade strips as disconnected triangle pairs, with the original
glass only 64 mm from an unbroken wall. Identify those exact pairs in the
working scene, cut apertures in their parent wall, fit deep returns and assemble
new frames, sashes and interiors in the original local coordinate system.
Neither a camera nor a render handler is used for visibility or placement.
All fit-out beyond the source dimensions is an interpretation for the film.
"""

import os, time, math, random
from collections import Counter, defaultdict
from math import sin, cos, pi, tau, sqrt
import numpy as np

_LABEL = "R66 · 窗洞与窗内"
_ORIGINAL = {"五山 / " + n for n in ("glassA", "glassB", "glassC", "curtain", "shade")}
_PREVIOUS = {"窗内24 / " + n for n in ("中空", "清片", "隔热")}
_NAMES = _ORIGINAL | _PREVIOUS
_FRAME = {"五山 | 铝窗框", "五山 / frame", "五山实景 ∙ 钢窗"}
_CLOTH = {"五山 / " + s for s in ("linen", "navy", "cotton", "clay")}
_CELL = ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))
_ROUTES = {
    "north": [
        (1077, 593),
        (1100, 593),
        (1130, 593),
        (1158, 593),
        (1183, 594),
        (1218, 624),
        (1216, 640),
    ],
    "south": [(811, 246), (839, 246), (867, 245), (895, 245), (923, 245), (951, 245)],
    "lane": [(-1100, 181), (-1126, 182), (-1152, 182), (-1178, 181), (-1204, 180), (-1230, 173)],
    "junction": [(-411, 193), (-430, 195), (-457, 200), (-481, 203), (-508, 199)],
    "circle": [(-535, 191), (-563, 191), (-593, 200), (-612, 181), (-609, 160), (-610, 130)],
    "river": [(1065, 515), (1043, 493), (1017, 471), (987, 436)],
    "deck": [
        (-1365, 114),
        (-1365, 139),
        (-1365, 164),
        (-1365, 189),
        (-1382, 146),
        (-1402, 151),
        (-1421, 151),
        (-1408, 177),
    ],
}
_ROUTES["pool"] = _ROUTES["deck"]


class Batch:
    """Local mesh buffers. Coordinates along the opening, into the room, up."""

    def __init__(self):
        self.vertices = []
        self.faces = []
        self.ids = []
        self.warp = None
        self.set_basis(0.0, 0.0, 1.0, 0.0)

    def set_basis(self, x, y, dx, dy):
        self.x = x
        self.y = y
        self.u = dx
        self.v = dy

    def xyz(self, x, y, z):
        if self.warp:
            cy, cz, c, s = self.warp
            y, z = cy + c * (y - cy) - s * (z - cz), cz + s * (y - cy) + c * (z - cz)
        return self.x + x * self.u - y * self.v, self.y + x * self.v + y * self.u, z

    def quad(self, k, a, b, c, d):
        n = len(self.vertices)
        self.vertices.extend((self.xyz(*a), self.xyz(*b), self.xyz(*c), self.xyz(*d)))
        self.faces.append((n, n + 1, n + 2, n + 3))
        self.ids.append(k)

    def flat(self, k, x0, x1, y, z0, z1):
        if x1 - x0 < 0.0002 or z1 - z0 < 0.0002:
            return
        self.quad(k, (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))

    def box(self, k, x0, x1, y0, y1, z0, z1):
        if x1 - x0 < 0.0002 or y1 - y0 < 0.0002 or z1 - z0 < 0.0002:
            return
        n = len(self.vertices)
        q = self.xyz
        self.vertices.extend(
            (
                q(x0, y0, z0),
                q(x1, y0, z0),
                q(x1, y1, z0),
                q(x0, y1, z0),
                q(x0, y0, z1),
                q(x1, y0, z1),
                q(x1, y1, z1),
                q(x0, y1, z1),
            )
        )
        self.faces.extend((a + n, b + n, c + n, d + n) for a, b, c, d in _CELL)
        self.ids.extend((k,) * 6)

    def frame(self, k, x0, x1, y0, y1, z0, z1, p):
        self.box(k, x0, x1, y0, y1, z0, z0 + p)
        self.box(k, x0, x1, y0, y1, z1 - p, z1)
        self.box(k, x0, x0 + p, y0, y1, z0 + p, z1 - p)
        self.box(k, x1 - p, x1, y0, y1, z0 + p, z1 - p)

    def mesh(self, ob, col, mats, label, bevel=False):
        if not self.faces:
            return None
        import bpy

        data = bpy.data.meshes.new("W66 · " + label + " ∙ " + ob.name)
        used = list(dict.fromkeys(self.ids))
        for k in used:
            data.materials.append(mats[k] if type(k) == str else ob.data.materials[int(k)])
        index = {k: i for i, k in enumerate(used)}
        v = np.asarray(self.vertices, dtype=np.float32).reshape(-1, 3)
        faces = np.asarray(self.faces, dtype=np.int32).reshape(-1, 4)
        ids = np.fromiter((index[k] for k in self.ids), np.int32, count=len(self.ids))
        data.vertices.add(len(v))
        data.vertices.foreach_set("co", v.ravel())
        data.loops.add(faces.size)
        data.loops.foreach_set("vertex_index", faces.ravel())
        data.polygons.add(len(faces))
        data.polygons.foreach_set("loop_start", np.arange(0, faces.size, 4, dtype=np.int32))
        data.polygons.foreach_set("material_index", ids)
        data.update(calc_edges=True)
        # A mesh built using .polygons.add() defaults to interpolated shading.
        # On a 5.2 mm closed lite, shared corner normals then form a strong
        # spherical lens across the entire front and back surface.
        data.polygons.foreach_set("use_smooth", np.zeros(len(faces), dtype=np.bool_))
        data.update()
        detail = bpy.data.objects.new(data.name, data)
        col.objects.link(detail)
        detail.parent = ob
        detail["制作说明"] = "窗洞以原玻璃面定位。开启状态、窗内进深、窗帘与家具为生活化推定。"
        if bevel and len(faces) < 82000:
            mod = detail.modifiers.new("毫米倒角", "BEVEL")
            mod.width = 0.00165
            mod.segments = 1
            mod.limit_method = "ANGLE"
            mod.angle_limit = 0.652
            mod.harden_normals = True
        return detail


def _vertical_pairs(v, tr, m):
    # Quad pairs are written by drafting.Piece.surf; the first edge is horizontal.
    idx = np.flatnonzero((tr[:-1, 0] == tr[1:, 0]) & (tr[:-1, 2] == tr[1:, 1]) & (m[:-1] == m[1:]))
    if not len(idx):
        return idx
    a, b, c = v[tr[idx]].transpose(1, 0, 2)
    d = v[tr[idx + 1, 2]]
    keep = (
        (np.abs(a[:, 2] - b[:, 2]) < 0.0007)
        & (np.abs(c[:, 2] - d[:, 2]) < 0.0007)
        & (c[:, 2] > a[:, 2] + 0.014)
        & (np.max(np.abs(b[:, :2] - c[:, :2]), axis=1) < 0.0007)
        & (np.max(np.abs(a[:, :2] - d[:, :2]), axis=1) < 0.0007)
    )
    return idx[keep]


def _inside_depth(walls, wall, q):
    # Conservative intersection with the full wall ring, including court returns.
    x0, y0, z0, dx, dy, L, z1 = wall
    limit = 8.1
    for a, b, _, u, v, l, _ in walls.values():
        cross = dx * u + dy * v
        if abs(cross) < 0.01:
            continue
        along = (a - x0) * dx + (b - y0) * dy
        offset = (b - y0) * dx - (a - x0) * dy
        for x in (q["left"] - 0.061, q["mid"], q["right"] + 0.061):
            t = (x - along) / cross
            height = offset + t * (v * dx - u * dy)
            if -0.01 <= t <= l + 0.01 and height > 0.035:
                limit = min(limit, height)
    margin = min(q["left"], L - q["right"])
    return max(0.055, min(0.43 * limit, 0.739 * max(0.1, margin), 3.33))


def _find(v, tr, m, labels, path, radius=73.0):
    """Detect rectangular holes in original local facade coordinates, never view space."""
    idx = _vertical_pairs(v, tr, m)
    if not len(idx):
        return {}, {}, {}
    wallidx = idx[(np.abs(v[tr[idx, 0], 2] + 2.8) < 0.003) & (v[tr[idx, 2], 2] > 3.1)]
    walls = {}
    for i in wallidx:
        a, b, c = v[tr[i]]
        dx, dy = (b - a)[:2]
        length = math.hypot(dx, dy)
        if length > 2.30:
            walls[int(i)] = (
                float(a[0]),
                float(a[1]),
                float(a[2]),
                float(dx / length),
                float(dy / length),
                length,
                float(c[2]),
            )
    if not walls:
        return {}, {}, {}
    named = [k for k, n in enumerate(labels) if n in _NAMES]
    ids = idx[np.isin(m[idx], named)]
    a, b, c = v[tr[ids]].transpose(1, 0, 2)
    dxy = b[:, :2] - a[:, :2]
    width = np.linalg.norm(dxy, axis=1)
    height = c[:, 2] - a[:, 2]
    # Door backing is a 3.36 m plane. The two smaller swinging leaves are separate.
    door = (np.abs(height - 3.36) < 0.001) & (np.abs(a[:, 2] - 0.22) < 0.001)
    keep = (width > 1.19) & (width < 5.03) & (((height > 1.61) & (height < 2.789)) | door)
    anchors = (a[:, :2] + b[:, :2]) * 0.5
    candidates = defaultdict(list)
    for iw, f in walls.items():
        x, y, base, u, vv, length, h = f
        if min((x - xa) ** 2 + (y - ya) ** 2 for xa, ya in path) > (length + radius) ** 2:
            continue
        rel = anchors - (x, y)
        along = rel[:, 0] * u + rel[:, 1] * vv
        gap = rel[:, 0] * vv - rel[:, 1] * u
        residual = np.abs(gap - np.where(door, 0.077, 0.064))
        match = (
            keep
            & (residual < 0.0016)
            & (along - width * 0.5 > 0.01)
            & (along + width * 0.5 < length - 0.01)
            & (np.abs(dxy[:, 0] * u + dxy[:, 1] * vv - width) < 0.0005)
            & (c[:, 2] <= h + 0.003)
        )
        for j in np.flatnonzero(match):
            ux, uy = anchors[j]
            dist = math.sqrt(min((ux - xa) ** 2 + (uy - ya) ** 2 for xa, ya in path))
            if dist > radius:
                continue
            zlo = float(a[j, 2])
            zhi = float(c[j, 2])
            ix = int(ids[j])
            mid = float(along[j])
            w = float(width[j])
            q = dict(
                id=ix,
                mid=mid,
                left=mid - w * 0.5,
                right=mid + w * 0.5,
                lo=zlo,
                hi=zhi,
                width=w,
                height=zhi - zlo,
                isdoor=bool(door[j]),
                distance=dist,
                detail=2 if dist < 35 and zlo < 11.3 else 1 if dist < 57 and zlo < 16 else 0,
            )
            q["depth"] = _inside_depth(walls, f, q)
            if q["depth"] < 0.28:
                continue
            candidates[iw].append(q)
    return walls, candidates, idx


def _rectangle_mask(q, iw, wall, v, tr, m, labels, idx):
    """Select the old disconnected panes and thin frame strips, leaving masonry trim in place."""
    x, y, _, u, vv, L, _ = wall
    start = q["id"]
    width = q["width"]
    height = q["height"]
    left = q["left"]
    right = q["right"]
    lo = q["lo"]
    hi = q["hi"]
    drop = [start, start + 1]
    for j in idx[(idx >= start + 2) & (idx <= start + (130 if q["isdoor"] else 36))]:
        a, b, c = v[tr[j]]
        if a[2] < lo - 0.088 or c[2] > hi + 0.088:
            continue
        gap = (a[0] - x) * vv - (a[1] - y) * u
        gapb = (b[0] - x) * vv - (b[1] - y) * u
        if abs(gap - gapb) > 0.001:
            continue
        aa = (a[0] - x) * u + (a[1] - y) * vv
        bb = (b[0] - x) * u + (b[1] - y) * vv
        if aa < left - 0.028 or bb > right + 0.028 or bb - aa < 0.018:
            continue
        if q["isdoor"]:
            if (
                labels[m[j]] in _NAMES
                and abs(gap - 0.11) < 0.002
                and abs(c[2] - a[2] - 2.32) < 0.002
            ):
                drop.extend((int(j), int(j + 1)))
        elif labels[m[j]] in _FRAME and min(abs(gap - 0.085), abs(gap - 0.101)) < 0.002:
            drop.extend((int(j), int(j + 1)))
    # Keep the measured open-transom angle. Replace the old hovering sheet and sill with a hinged frame.
    if not q["isdoor"]:
        for j in range(start + 2, min(start + 36, len(tr) - 13), 2):
            if labels[m[j]] not in _NAMES or m[j] != m[j + 1] or labels[m[j + 2]] not in _FRAME:
                continue
            if tuple(tr[j + 1, :2]) != (tr[j, 0], tr[j, 2]):
                continue
            a, b, c = v[tr[j]]
            if abs(a[2] - (lo + 0.73 * height)) > 0.001 or abs(c[2] - (lo + 0.96 * height)) > 0.001:
                continue
            deep = (a[0] - x) * vv - (a[1] - y) * u
            if not 0.138 < deep < 0.444:
                continue
            if abs((a[0] - x) * u + (a[1] - y) * vv - (left + 0.04 * width)) > 0.002:
                continue
            if len(set(m[j + 2 : j + 14])) != 1:
                continue
            q["opening"] = float(deep - 0.099)
            drop.extend(range(j, j + 14))
            break
    return drop


def _masonry(B, k, length, z0, z1, openings):
    """Re-tile a single wall face, leaving the union of the measured apertures free."""
    rows = defaultdict(list)
    for q in openings:
        lo = max(q["lo"] + 0.017, 0.472 if q["isdoor"] else z0)
        hi = q["hi"] - 0.017
        q["sill"] = lo
        q["lintel"] = hi
        rows[lo, hi].append((q["left"] + 0.019, q["right"] - 0.019))
    levels = sorted({z0, z1, *[x for k0 in rows for x in k0]})
    for a, b in zip(levels, levels[1:]):
        pivot = (a + b) * 0.5
        spans = sorted(
            pair for (lo, hi), pairs in rows.items() if lo <= pivot <= hi for pair in pairs
        )
        cursor = 0.0
        for x0, x1 in spans:
            B.flat(k, cursor, x0, 0.0, a, b)
            cursor = max(cursor, x1)
        B.flat(k, cursor, length, 0.0, a, b)
    for q in openings:
        l, r = q["left"] + 0.019, q["right"] - 0.019
        z, h = q["sill"], q["lintel"]
        t = 0.161
        B.quad("return", (l, 0, z), (l, t, z), (l, t, h), (l, 0, h))
        B.quad("return", (r, t, z), (r, 0, z), (r, 0, h), (r, t, h))
        B.quad("return", (l, t, h), (r, t, h), (r, 0, h), (l, 0, h))
        B.quad("stone", (l, 0, z), (r, 0, z), (r, t, z), (l, t, z))


def _folds(B, k, x0, x1, z0, z1, depth, amplitude, count, seed):
    if x1 - x0 < 0.089:
        return
    n = max(4, int(min(count, (x1 - x0) / 0.042)))
    previous = None
    for i in range(n + 1):
        piece = i / n
        x = x0 + (x1 - x0) * piece
        t = seed + piece * (n * 2.17 + sin(seed) * 0.54)
        y = depth + amplitude * (sin(t) * 0.82 + 0.37 * sin(0.511 * t))
        a, b = (
            (
                x + 0.012 * sin(seed * 3.0 + t * 0.24),
                y + 0.019 * cos(t * 0.314),
                z0 + 0.013 * sin(t),
            ),
            (x, y, z1),
        )
        if previous is not None:
            c, d = previous
            B.quad(k, c, a, b, d)
        previous = a, b


def _drape(B, xc, top, drop, material, cell, seed):
    """Keep the existing two pegs and drape the two hems over their rail."""
    r = random.Random(seed)
    shirt = cell % 3 == 1
    dye = ("tea", "denim", "oxide", "linen", "roll1", "weave")[(cell * 5 + r.randrange(3)) % 6]
    color = material if r.random() < 0.31 else dye
    tail = drop * (0.95 if shirt else r.uniform(0.34, 0.72))
    width = r.uniform(0.204, 0.228)
    phase = r.uniform(0, tau)
    skew = r.uniform(-0.018, 0.018)
    fg = []
    bg = []
    for i in range(9):
        u = (i - 4) * 0.25
        ripple = 0.016 * sin(u * 8.63 + phase) + 0.006 * cos(u * 5.2 - 2 * phase)
        # The rail centre is 924 mm out from the masonry. Fold it over the
        # upper surface at 910 mm above the window centre, in the two clips.
        x = xc + u * width
        a = [(x, -0.944, top)]
        b = [(x, -0.904, top)]
        for t in (0.18, 0.681, 0.777, 0.936, 1.0):
            flare = 1.0 + 0.136 * (shirt and 0.68 < t < 0.94)
            neck = 0.074 * max(0.0, 1.0 - abs(u) * 2.35) if shirt and t == 1.0 else 0.0
            xx = xc + u * width * flare + skew * t
            drift = ripple * t + 0.008 * sin(phase + t * pi)
            hem = t * (0.016 * sin(phase + u * 1.74) + u * skew)
            a.append((xx, -0.944 + drift, top - t * drop + hem + neck))
            b.append((xx, -0.902 + drift * 0.63, top - t * tail + hem + neck))
        if i:
            B.quad(color, fg[0], a[0], b[0], bg[0])
            for j in range(1, len(a)):
                k = "linen" if not shirt and cell % 2 and j == 4 else color
                B.quad(k, fg[j], a[j], a[j - 1], fg[j - 1])
                B.quad(color, bg[j - 1], b[j - 1], b[j], bg[j])
        fg, bg = a, b


def _wash(B, v, tr, m, labels, starts, windows, wall, drop, stats, name):
    """Only the early 8-strip placeholders on measured R24 drying rods."""
    if not len(starts):
        return
    x, y, _, dx, dy, _, _ = wall
    for q in windows:
        if not q.get("front") or q["detail"] != 2 or q["lo"] < 3.5:
            continue
        step = q["width"] / 0.67
        z = (q["lo"] + q["hi"]) * 0.5
        low, high = np.searchsorted(starts, (q["id"] + 2, q["id"] + 213))
        for j in starts[low:high]:
            if (
                j + 39 >= len(m)
                or labels[m[j + 16]] != "五山 / wood"
                or labels[m[j + 39]] != "五山 / wood"
            ):
                continue
            if not np.all(m[j : j + 16] == m[j]):
                continue
            a, b, c = v[tr[j]]
            if (
                abs(c[2] - z - 0.85) > 0.0014
                or abs((a[0] - x) * dy - (a[1] - y) * dx - 0.918) > 0.04
            ):
                continue
            cx = float((a[0] - x) * dx + (a[1] - y) * dy + 0.232)
            if abs(cx - q["mid"]) > step * 0.18:
                continue
            cell = (
                round(q["mid"] / step - 0.5)
                + int(round(z / 3.15)) * 2
                + round((cx - q["mid"]) / (step * 0.17))
            )
            length = min(0.939, max(0.56, float(c[2] - a[2]) + 0.06))
            _drape(B, cx, z + 0.911, length, int(m[j]), cell, name + "cloth" + str(j))
            drop.update(range(j, j + 16))
            stats["laundry"] += 1


def _sections(openings, dorm):
    """Allow a 160 mm slab under the next storey, especially above tall lobby doors."""
    for q in openings:
        q["floor"] = q["sill"] if q["isdoor"] else q["sill"] - (0.862 if dorm else 0.954)
        q["ceiling"] = q["lintel"] + (0.30 if q["isdoor"] else 0.403 if dorm else 0.51)
    for q in openings:
        if not q["isdoor"]:
            continue
        for other in openings:
            if other["lo"] < q["hi"]:
                continue
            if other["left"] > q["right"] + 0.48 or other["right"] < q["left"] - 0.48:
                continue
            q["ceiling"] = min(q["ceiling"], other["floor"] - 0.16)


def _room(B, q, r, dorm, style):
    """A short part of the actual room section with side returns, bay and furniture."""
    l, u, w = q["left"], q["right"], q["width"]
    center = q["mid"]
    z = q["sill"]
    h = q["lintel"]
    level = q["detail"]
    door = q["isdoor"]
    d = q["depth"] * r.uniform(0.85, 0.995)
    inset = min(0.24, (d - 0.161) * 0.25)
    left = l - inset
    right = u + inset
    floor, top = q["floor"], q["ceiling"]
    # Opaque surfaces returning from revealed masonry to the adjacent internal partitions.
    wall = style[0]
    side = style[1]
    B.flat(wall, left, right, d, floor, top)
    B.quad(side, (left, 0.16, floor), (left, d, floor), (left, d, top), (left, 0.16, top))
    B.quad(side, (right, d, floor), (right, 0.16, floor), (right, 0.16, top), (right, d, top))
    B.quad("floor", (left, 0.16, floor), (right, 0.16, floor), (right, d, floor), (left, d, floor))
    B.quad("plaster", (left, d, top), (right, d, top), (right, 0.16, top), (left, 0.16, top))
    # Recessed returns rather than an edge-on view into the gap around the room.
    B.flat(side, left, l + 0.019, 0.16, floor, top)
    B.flat(side, u - 0.019, right, 0.16, floor, top)
    B.flat(side, l + 0.019, u - 0.019, 0.16, floor, z)
    B.flat(side, l + 0.019, u - 0.019, 0.16, min(h, top), max(h, top))
    # Partition glazing to the inner passage; the diffuser is a real surface.
    if d > 0.88 and r.random() < (0.44 if dorm else 0.56):
        x = r.uniform(l, u - 0.72)
        B.box("partition", x - 0.033, x + 0.79, d - 0.10, d - 0.009, floor, floor + 2.294)
        B.flat("borrowed", x, x + 0.758, d - 0.103, floor + 1.84, floor + 2.253)
        B.flat("partition", x + 0.41, x + 0.446, d - 0.1045, floor + 1.84, floor + 2.253)
        if level:
            B.flat("satin", x, x + 0.758, d - 0.105, floor + 1.959, floor + 1.98)
            B.flat("door", x, x + 0.758, d - 0.103, floor + 0.025, floor + 1.801)
            B.box("satin", x + 0.59, x + 0.731, d - 0.148, d - 0.101, floor + 1.025, floor + 1.067)
    if door:
        if d > 1.33:
            B.box("plaster", left + 0.081, left + 0.34, 0.711, d - 0.207, floor, floor + 0.927)
            B.box("stone", left + 0.058, left + 0.379, 0.69, d - 0.15, floor + 0.927, floor + 0.983)
            B.box("partition", right - 0.55, right - 0.176, 0.84, d - 0.235, floor, floor + 2.192)
            B.flat("roll0", right - 0.52, right - 0.197, 0.836, floor + 1.616, floor + 2.07)
            B.box("lit", center - 0.59, center + 0.59, 0.522, 0.834, top - 0.056, top - 0.009)
        return
    # Early classes occupy a few of the ground-floor rooms at each stair bay.
    # Keep their switches independent of the generator for furniture or blinds.
    normal_fixture = d > 1.21 and r.random() < (0.24 if dorm else 0.42)
    class_light = d > 1.48 and q.get("teaching") and int((center - 0.325) * 0.77 / w) % 4 == 1
    if normal_fixture or class_light:
        y = r.uniform(0.71, d - 0.176) if normal_fixture else d * 0.545
        B.box(
            "satin", center - 0.598, center + 0.598, y - 0.093, y + 0.093, top - 0.168, top - 0.112
        )
        lit = (normal_fixture and r.random() < 0.58) or class_light
        B.box(
            "lit" if lit else "plaster",
            center - 0.557,
            center + 0.557,
            y - 0.07,
            y + 0.07,
            top - 0.184,
            top - 0.167,
        )
        if (
            lit
            and (dorm or q.get("teaching"))
            and q.get("front")
            and q["distance"] < 32
            and q["lo"] < 6.2
        ):
            q["lamp"] = (B.xyz(center, y, top - 0.195), math.atan2(B.v, B.u))
    if level and d > 0.66:
        # Wardrobe or equipment shelf set back from the wall. Expose a narrow return, not a flat card.
        cupboard = r.random()
        if cupboard < 0.676:
            width = min(w * 0.51, r.uniform(0.482, 1.32))
            x = r.uniform(l, u - width)
            stop = floor + r.uniform(1.74, 2.63)
            y = max(0.206, d - r.uniform(0.313, 0.73))
            B.box("oak" if dorm else "shelf", x, x + width, y, d - 0.031, floor + 0.015, stop)
            B.box(
                "dark",
                x + width * 0.5 - 0.009,
                x + width * 0.5 + 0.009,
                y - 0.009,
                y,
                floor + 0.093,
                stop - 0.04,
            )
            if level > 1:
                B.box(
                    "satin",
                    x + width * 0.5 + 0.032,
                    x + width * 0.5 + 0.052,
                    y - 0.024,
                    y - 0.008,
                    floor + 0.923,
                    floor + 1.19,
                )
                if r.random() < 0.45:
                    B.box(
                        "linen",
                        x + 0.042,
                        x + width - 0.08,
                        y + 0.02,
                        d - 0.07,
                        stop,
                        stop + r.uniform(0.062, 0.193),
                    )
        if level > 1 and r.random() < 0.52:
            y = min(0.57, d * 0.422)
            x = r.uniform(l, u - w * 0.57)
            B.box("oak", x, x + w * 0.57, y - 0.112, min(d - 0.07, y + 0.27), z - 0.16, z - 0.089)
            if r.random() < 0.52:
                x += 0.127
                for j in range(r.randint(4, 8)):
                    wd = r.uniform(0.019, 0.066)
                    B.box(
                        r.choice(("book0", "book1", "book2", "linen")),
                        x,
                        x + wd,
                        y + 0.014,
                        y + 0.179,
                        z - 0.089,
                        z + r.uniform(0.096, 0.262),
                    )
                    x += wd + 0.0028
            else:
                B.box("dark", x + 0.047, x + 0.48, y + 0.025, y + 0.078, z + 0.039, z + 0.311)
                B.box("shelf", x + 0.25, x + 0.287, y + 0.034, y + 0.062, z - 0.089, z + 0.06)
    # Folded residential curtains and classroom rollers occupy the inside face of the opening.
    cloth = (
        style[2] if r.random() < 0.7 else r.choice(("roll0", "roll1", "roll2", "roll3", "roll4"))
    )
    cutoff = r.random()
    depth = min(0.308, 0.063 + d * 0.52)
    depth = min(depth, d - 0.04)
    if dorm and cutoff < 0.772:
        coverage = r.choice((0.104, 0.19, 0.23, 0.35, 0.38, 0.548, 0.675, 0.845, 0.903, 0.989))
        split = r.uniform(0.18, 0.84)
        for a, b in (
            (l + 0.023, l + w * split * coverage),
            (u - w * (1 - split) * coverage, u - 0.021),
        ):
            _folds(
                B,
                cloth,
                a,
                b,
                z + 0.036,
                h + 0.054,
                depth,
                0.039 if level else 0.019,
                24 if level else 7,
                r.random() * tau,
            )
        if level > 1:
            B.box("satin", l - 0.028, u + 0.028, depth - 0.018, depth + 0.018, h + 0.049, h + 0.106)
    elif not dorm and cutoff < 0.65:
        coverage = r.choice((0.115, 0.224, 0.29, 0.404, 0.51, 0.695, 0.773, 0.949))
        end = h - (h - z) * coverage
        B.flat(cloth, l + 0.024, u - 0.024, depth, end, h + 0.036)
        B.box("satin", l + 0.042, u - 0.042, depth - 0.016, depth + 0.011, end - 0.022, end + 0.005)
        if level > 1:
            B.box("linen", l + 0.021, u - 0.021, depth - 0.046, depth + 0.028, h + 0.006, h + 0.072)
            B.box("linen", u - 0.051, u - 0.047, depth - 0.029, depth - 0.023, z + 0.19, h)
            if r.random() < 0.21:
                for j in range(int((h - end) / 0.069)):
                    dz = end + 0.029 + j * 0.069
                    B.flat("seam", l + 0.024, u - 0.024, depth - 0.009, dz, dz + 0.0054)
    elif cutoff > 0.931 and d > 0.45:
        B.flat("screen", l + 0.036, u - 0.036, 0.123, z + 0.042, h - 0.037)


def _sash(frame, panes, x0, x1, z0, z1, y, metal, glass, level, trim=0.033, seal=True):
    if x1 - x0 < 0.112 or z1 - z0 < 0.106:
        return
    if level:
        frame.frame(metal, x0, x1, y - 0.019, y + 0.021, z0, z1, trim)
        if seal and level > 1:
            frame.frame(
                "gasket", x0 + trim, x1 - trim, y - 0.008, y + 0.008, z0 + trim, z1 - trim, 0.0102
            )
        q = trim - 0.003
    else:
        q = 0.001
    # 5.2 mm actual wall thickness. Refraction, tint and roughness are material properties.
    panes.box(glass, x0 + q, x1 - q, y - 0.0026, y + 0.0026, z0 + q, z1 - q)


def _window(B, F, G, q, r, dorm, style, stats):
    l, u, mid = q["left"], q["right"], q["mid"]
    w, h, z, z1 = q["width"], q["height"], q["lo"], q["hi"]
    level = q["detail"]
    metal = style[3]
    glass = style[4] if r.random() < 0.87 else "clear2"
    _room(B, q, r, dorm, style)
    if q["isdoor"]:
        k = "clear0"
        z = 0.473
        F.frame(metal, l, u, -0.118, 0.067, z, z1, 0.067)
        for x0, x1 in ((l + 0.068, mid - 0.038), (mid + 0.038, u - 0.068)):
            _sash(F, G, x0, x1, z, 2.728, -0.09, metal, k, max(1, level), 0.047)
            _sash(F, G, x0, x1, 2.758, z1 - 0.048, -0.09, metal, k, max(1, level), 0.039)
            if level > 0:
                F.box("etched", x0 + 0.066, x1 - 0.066, -0.095, -0.093, 1.42, 1.47)
        stats["doors"] += 1
        return
    F.frame(metal, l, u, -0.116, 0.039, z, z1, 0.046)
    bottom = z + 0.045
    top = z1 - 0.045
    horizon = z + 0.741 * h
    F.box(metal, l + 0.046, u - 0.046, -0.119, 0.047, horizon - 0.031, horizon + 0.031)
    F.box(metal, mid - 0.025, mid + 0.025, -0.115, 0.034, horizon + 0.031, top)
    if level:
        F.box("stone", l - 0.058, u + 0.058, -0.205, 0.142, z - 0.051, z - 0.015)
        F.box("seal", l - 0.047, u + 0.047, -0.207, -0.199, z - 0.046, z - 0.036)
        F.box(metal, l + 0.041, u - 0.041, -0.015, -0.007, bottom - 0.002, bottom + 0.015)
    openheight = q.get("opening", 0.0)
    for k, (left, right) in enumerate(((l + 0.045, mid - 0.025), (mid + 0.025, u - 0.045))):
        y = -0.078
        if k == 0 and openheight:
            # Upper hinge at fixed rail, panel turning outward. Includes glass, seals and both jambs.
            alpha = math.atan2(openheight, 0.23 * h)
            F.warp = G.warp = (y, top, cos(alpha), -sin(alpha))
            stats["tilting"] += 1
        _sash(
            F,
            G,
            left,
            right,
            horizon + 0.032,
            top,
            y,
            metal,
            glass,
            max(level, 1 if F.warp else 0),
            0.026,
            False,
        )
        F.warp = G.warp = None
    gap = 0.0
    if r.random() < (0.233 if dorm else 0.162) and level:
        gap = r.uniform(0.071, 0.335) * w
        stats["sliding"] += 1
    if level:
        gmin = bottom + 0.003
        gmax = horizon - 0.032
        _sash(F, G, l + 0.046, mid + 0.016, gmin, gmax, -0.076, metal, glass, level)
        _sash(F, G, mid - 0.017 - gap, u - 0.046 - gap, gmin, gmax, -0.026, metal, glass, level)
        if gap > 0.15 and r.random() < 0.51:
            G.flat("screen", u - 0.054 - gap, u - 0.034, 0.015, gmin, gmax)
        if level > 1:
            f = u - 0.11 - gap
            F.box(
                "latch",
                f - 0.011,
                f + 0.011,
                -0.023,
                -0.007,
                bottom + 0.39 * h,
                bottom + 0.39 * h + 0.092,
            )
            for x in (l + 0.172, u - 0.172):
                F.box("seal", x - 0.022, x + 0.022, -0.118, -0.113, z + 0.011, z + 0.022)
    else:
        F.box(metal, mid - 0.029, mid + 0.029, -0.099, -0.034, bottom, horizon - 0.031)
        G.box(glass, l + 0.041, u - 0.041, -0.0666, -0.0614, bottom, horizon - 0.029)
    stats["windows"] += 1


def _prepare(v, tr, m, labels, path, name, radius=71.0):
    walls, groups, idx = _find(v, tr, m, labels, path, radius)
    batches = [Batch(), Batch(), Batch()]
    drop = set()
    stats = Counter()
    dorm = any(k in name for k in ("住宅", "宿舍", "公寓"))
    school = any(k in name for k in ("教学", "科研", "实验", "学院"))
    laundry = np.empty(0, dtype=int)
    if dorm:
        raw = np.isin(m, [i for i, s in enumerate(labels) if s in _CLOTH])
        laundry = np.flatnonzero(raw & ~np.roll(raw, 1))
    for key, openings in groups.items():
        x, y, z, dx, dy, length, z1 = walls[key]
        for batch in batches:
            batch.set_basis(x, y, dx, dy)
        drop.update((key, key + 1))
        stats["walls"] += 1
        _masonry(batches[0], int(m[key]), length, z, z1, openings)
        _sections(openings, dorm)
        styles = {}
        for q in openings:
            r = random.Random("R66" + name + str(q["id"]))
            q["teaching"] = school and not dorm and q["lo"] < 2.0 and q["distance"] < 25.0
            if (dorm or q["teaching"]) and q["detail"] == 2:
                nearest = path - (x + dx * q["mid"], y + dy * q["mid"])
                sx, sy = nearest[np.argmin(np.einsum("ij,ij->i", nearest, nearest))]
                q["front"] = sx * dy - sy * dx > 0.43 * q["distance"]
            ix = (int(q["mid"] / 8.18), round(q["lo"], 2))
            if ix not in styles:
                styles[ix] = (
                    r.choice(("plaster", "ivory", "ash", "plaster")),
                    r.choice(("ivory", "plaster", "ash")),
                    r.choice(("roll0", "roll0", "roll1", "roll2", "roll3", "roll4")),
                    r.choice(("metal0", "metal0", "metal0", "metal2"))
                    if dorm
                    else r.choice(("metal0", "metal1", "metal1", "metal2")),
                    r.choice(("clear0", "clear0", "clear1", "clear2")),
                )
            drop.update(_rectangle_mask(q, key, walls[key], v, tr, m, labels, idx))
            _window(*batches, q, r, dorm, styles[ix], stats)
        _wash(batches[0], v, tr, m, labels, laundry, openings, walls[key], drop, stats, name)
    return batches, drop, stats, walls, groups


def _finishes():
    """Material library used only by this branch's aperture assemblies."""
    from surface66 import Graph

    values = {
        "return": ("d9d4c3", 0.69, 0.0),
        "stone": ("a19d93", 0.526, 0.027),
        "plaster": ("e5e0cf", 0.83, 0.0),
        "ivory": ("eae3cd", 0.88, 0.0),
        "ash": ("b7c3bc", 0.87, 0.0),
        "floor": ("8e8d82", 0.55, 0.0),
        "shelf": ("a3a799", 0.46, 0.28),
        "partition": ("444c4d", 0.563, 0.37),
        "door": ("537673", 0.633, 0.14),
        "oak": ("83583e", 0.58, 0.0),
        "dark": ("202325", 0.411, 0.081),
        "roll0": ("d9d6c3", 0.883, 0.0),
        "roll1": ("abb7b3", 0.822, 0.0),
        "roll2": ("cfb589", 0.788, 0.0),
        "roll3": ("728d96", 0.83, 0.0),
        "roll4": ("867e73", 0.82, 0.0),
        "linen": ("efe6d8", 0.79, 0.0),
        "book0": ("9a3c33", 0.75, 0.0),
        "book1": ("3c6e7e", 0.83, 0.0),
        "book2": ("d6974a", 0.75, 0.0),
        "metal0": ("a9afae", 0.396, 0.689),
        "metal1": ("737e7e", 0.392, 0.655),
        "metal2": ("c6c9c1", 0.507, 0.462),
        "satin": ("b5bbb7", 0.345, 0.746),
        "latch": ("787a76", 0.378, 0.68),
        "gasket": ("252921", 0.668, 0.0),
        "seal": ("56564e", 0.642, 0.057),
        "seam": ("827b6f", 0.691, 0.0),
        "tea": ("beae87", 0.821, 0.0),
        "denim": ("455665", 0.866, 0.0),
        "oxide": ("ad6452", 0.813, 0.0),
        "weave": ("879581", 0.86, 0.0),
        "lit": ("fff5dc", 0.45, 0.0),
        "borrowed": ("c4ccc6", 0.483, 0.0),
        "etched": ("c7d4c9", 0.67, 0.0),
    }

    def color(h):
        return tuple((((n / 255) + 0.055) / 1.055) ** 2.4 for n in bytes.fromhex(h)) + (1.0,)

    result = {}
    for name, (h, rough, metal) in values.items():
        c = color(h)
        g = Graph("窗 · " + name)
        g.m.diffuse_color = c
        g.bsdf("Base Color", c)
        g.bsdf("Roughness", rough)
        g.bsdf("Metallic", metal)
        if name in ("lit", "borrowed"):
            g.bsdf("Emission Color", c)
            if name == "borrowed":
                # Broad, irregular variation from daylight beyond the inner
                # corridor. Diffuse integral over the frosted transom only.
                value = g.rem(g.noise(0.869, 2, 0.17), 0.239, 0.734, 0.066, 0.218, -511)
                g.bsdf("Emission Strength", value)
            else:
                g.bsdf("Emission Strength", 0.746)
            g.m.cycles.emission_sampling = "NONE"
        if name.startswith("roll") or name in ("tea", "denim", "oxide", "linen", "weave"):
            g.bsdf("Sheen Weight", 0.18)
        if name in (
            "metal0",
            "metal1",
            "metal2",
            "stone",
            "return",
            "roll0",
            "roll1",
            "roll2",
            "roll3",
            "roll4",
            "satin",
        ):
            patina = g.noise(3.17, 3, 0.106)
            grain = g.noise(159, 3, 0.014, x=-1128)
            g.bsdf(
                "Base Color",
                g.col("MULTIPLY", c, g.rem(patina, 0.26, 0.694, 0.772, 1.112, -590), 1.0, -215),
            )
            g.bsdf(
                "Roughness",
                g.rem(grain, 0.18, 0.795, rough * 0.757, min(0.949, rough * 1.26), -403),
            )
            g.bsdf("Normal", g.normal(grain, 0.00031 if metal else 0.00056, 0.273))
        result[name] = g.m

    def outputs(g, shader):
        out = next(n for n in g.t.nodes if n.type == "OUTPUT_MATERIAL")
        g.L(shader.outputs[0], out.inputs["Surface"])

    def glazing(label, hue, rough, single=False):
        g = Graph("窗 · " + label)
        g.m.diffuse_color = (*hue, 0.236)
        # Float glass must use the geometric plane normal on each interface.
        # A slight dust film varies roughness only, never the refracted ray.
        residual = g.noise(2.32, 3, 0.272, x=-1461)
        plane = g.node("NewGeometry", -751).outputs["True Normal"]
        polishing = g.rem(residual, 0.282, 0.717, rough * 0.53, rough * 1.06, -504)
        if single:
            # Unpaired sheet in the old dining hall: exact incoherent Fresnel
            # sum of the two parallel interfaces, R_sheet = 2R/(1+R).
            fr = g.node("Fresnel", -234)
            fr.inputs["IOR"].default_value = 1.517
            g.L(plane, fr.inputs["Normal"])
            R = fr.outputs[0]
            R2 = g.op("DIVIDE", g.op("MULTIPLY", R, 2.0, 0.0), g.op("ADD", R, 1.0, 0.0), 302)
            g.bsdf("Base Color", (0.977, 0.991, 0.992, 1.0))
            g.bsdf("Metallic", 1.0)
            g.bsdf("Roughness", polishing)
            g.bsdf("Normal", plane)
            g.p.location = (563, -277)
            through = g.node("BsdfTransparent", 574)
            through.inputs[0].default_value = (*hue, 1.0)
            pair = g.node("MixShader", 1005)
            g.L(R2, pair.inputs[0])
            g.L(through.outputs[0], pair.inputs[1])
            g.L(g.p.outputs[0], pair.inputs[2])
            outputs(g, pair)
        else:
            g.t.nodes.remove(g.p)
            actual = g.node("BsdfGlass", 726)
            actual.inputs["IOR"].default_value = 1.518
            actual.inputs["Color"].default_value = (*(sqrt(c) for c in hue), 1.0)
            g.L(polishing, actual.inputs["Roughness"])
            g.L(plane, actual.inputs["Normal"])
            # Diffuse daylight and shadow paths model ballistic transmission through
            # a flat uncoated sheet. Camera and specular rays trace both solid surfaces.
            path = g.node("LightPath", -279)
            daylight = g.op(
                "MAXIMUM", path.outputs["Is Shadow Ray"], path.outputs["Is Diffuse Ray"], 103
            )
            through = g.node("BsdfTransparent", 706)
            through.inputs[0].default_value = (*(sqrt(c * 0.915) for c in hue), 1.0)
            pair = g.node("MixShader", 1184)
            g.L(daylight, pair.inputs[0])
            g.L(actual.outputs[0], pair.inputs[1])
            g.L(through.outputs[0], pair.inputs[2])
            outputs(g, pair)
        result[label] = g.m

    glazing("clear0", (0.963, 0.986, 0.976), 0.047)
    glazing("clear1", (0.782, 0.909, 0.913), 0.076)
    glazing("clear2", (0.846, 0.902, 0.872), 0.056)
    glazing("passage", (0.927, 0.973, 0.949), 0.055, True)
    glazing("thermal", (0.728, 0.905, 0.928), 0.071, True)
    glazing("kitchen", (0.392, 0.76, 0.911), 0.061, True)
    g = Graph("窗 · 防蚊纱")
    g.bsdf("Base Color", (0.105, 0.129, 0.118, 1.0))
    g.bsdf("Roughness", 0.698)
    g.bsdf("Metallic", 0.332)
    weight = g.node("LayerWeight", -180)
    coverage = g.rem(weight.outputs["Facing"], 0.0, 0.986, 0.272, 0.604, 211)
    tr = g.node("BsdfTransparent", 750)
    g.p.location = (887, -285)
    p = g.node("MixShader", 1311)
    g.L(coverage, p.inputs[0])
    g.L(tr.outputs[0], p.inputs[1])
    g.L(g.p.outputs[0], p.inputs[2])
    outputs(g, p)
    result["screen"] = g.m
    # Background elevations which retain the ancient sealed shell. Keep a
    # low diffuse substrate behind a dielectric clear coat, not an azure metal.
    for i, key in enumerate(("glassA", "glassB", "glassC", "shade", "curtain")):
        g = Graph("窗 · 远区 " + key)
        hue = ("344440", "384440", "4b5c57", "313833", "777367")[i]
        g.bsdf("Base Color", color(hue))
        g.bsdf("Metallic", 0.0)
        g.bsdf("Specular IOR Level", 0.32)
        g.bsdf("Roughness", 0.363)
        g.bsdf("Coat Weight", 0.911)
        g.bsdf("Coat Roughness", 0.073)
        g.bsdf("Coat IOR", 1.513)
        g.m.diffuse_color = color(hue)
        result[key] = g.m
    return result


def _cut(mesh, indices):
    if not indices:
        return
    import bmesh

    bm = bmesh.new()
    try:
        bm.from_mesh(mesh)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in sorted(indices)], context="FACES")
        bm.to_mesh(mesh)
    finally:
        bm.free()
    mesh.update()


def _local_vertices(data):
    v = np.empty((len(data.vertices), 3), np.float32)
    data.vertices.foreach_get("co", v.ravel())
    return v


def _loop_data(data):
    ids = np.empty(len(data.polygons), np.int32)
    indices = np.empty(len(data.loops), np.int32)
    data.loops.foreach_get("vertex_index", indices)
    data.polygons.foreach_get("material_index", ids)
    return indices, ids


def _old_liners(items, owner, walls, groups):
    # R24 and R25 used shallow backing sheets. Remove only the faces that would
    # otherwise plug a deepened aperture. Preserve the remaining façades.
    count = 0
    for ob in items:
        # The pool upgrade groups a second, very thin layer of dark glass
        # with its balcony clothes and annexe drainpipes. Only replace the
        # glass and fabric immediately over an actual deepened opening.
        layer = ob.name.startswith("H66 · ")
        if layer:
            expected = "693341417" if "南侧住宅" in ob.name else "921932536"
            if not owner.name.endswith(expected):
                continue
        elif ob.parent != owner and not ob.name.endswith(owner.name):
            continue
        me = ob.data
        if not len(me.polygons):
            continue
        v = _local_vertices(me)
        T = np.array(owner.matrix_world.inverted_safe() @ ob.matrix_world)
        points = v @ T[:3, :3].T + T[:3, 3]
        loops, ids = _loop_data(me)
        ix = np.empty(len(ids), np.int32)
        me.polygons.foreach_get("loop_start", ix)
        size = np.diff(np.r_[ix, len(loops)])
        mid = np.add.reduceat(points[loops], ix, axis=0) / size[:, None]
        allowed = np.ones(len(ids), dtype=bool)
        if layer:
            slots = [
                i
                for i, a in enumerate(me.materials)
                if a
                and a.name in {"H66 / " + s for s in ("film", "shade", "sky", "blind", "steelblue")}
            ]
            local_y = np.abs(v[loops, 1])
            allowed = (
                np.isin(ids, slots)
                & (np.minimum.reduceat(local_y, ix) > 0.068)
                & (np.maximum.reduceat(local_y, ix) < 0.081)
            )
        cut = set()
        for j, windows in groups.items():
            x, y, _, dx, dy, length, _ = walls[j]
            delta = (mid[:, 0] - x) * dy - (mid[:, 1] - y) * dx
            select = np.flatnonzero(allowed & (delta > -0.006) & (delta < 0.093))
            if not len(select):
                continue
            u = (mid[select, 0] - x) * dx + (mid[select, 1] - y) * dy
            z = mid[select, 2]
            for q in windows:
                use = (
                    (u > q["left"] - 0.01)
                    & (u < q["right"] + 0.01)
                    & (z > q["lo"] - 0.03)
                    & (z < q["hi"] + 0.05)
                )
                cut.update(map(int, select[use]))
        if len(cut) == len(ids):
            ob.hide_render = True
            ob.hide_viewport = True
        elif cut:
            if me.users > 1:
                me = ob.data = me.copy()
            _cut(me, cut)
        count += len(cut)
    return count


def _kitchen(owner, col, stats):
    """Place small downward emitters immediately beneath existing physical lamp diffusers."""
    import bpy

    me = owner.data
    slots = {i for i, k in enumerate(me.materials) if k and k.name.startswith("窗内24 / 乳罩")}
    if not slots:
        return
    for p in me.polygons:
        if p.material_index not in slots or p.normal.z > -0.87 or p.area < 0.098:
            continue
        x, y, z = p.center
        if abs(x) > 16.0:
            continue
        light = bpy.data.lights.new("W66 · 饭堂日光灯", "AREA")
        light.shape = "RECTANGLE"
        light.size = 1.36
        light.size_y = 0.148
        light.energy = 9.71
        light.color = (0.977, 0.991, 0.945)
        lum = bpy.data.objects.new(light.name, light)
        col.objects.link(lum)
        lum.parent = owner
        lum.location = (x, y, z - 0.014)
        stats["dining_leds"] += 1


def _occupied_bays(col, candidates, stats):
    """A few occupied bays. Only below an existing low-storey diffuser."""
    import bpy

    chosen = []
    for owner, q in sorted(candidates, key=lambda x: (round(x[1]["lo"]), x[0].name, x[1]["id"])):
        point, angle = q["lamp"]
        wx, wy, _ = np.asarray(owner.matrix_world)[:3, :] @ np.array((*point, 1.0))
        if any((wx - x) ** 2 + (wy - y) ** 2 < 8.66**2 for x, y in chosen):
            continue
        r = random.Random(owner.name + "fixture" + str(q["id"]))
        school = q.get("teaching")
        light = bpy.data.lights.new("W66 · 教室顶灯" if school else "W66 · 宿舍顶灯", "AREA")
        light.shape = "RECTANGLE"
        light.size = 1.09
        light.size_y = 0.134
        light.energy = r.uniform(2.18, 3.37) if school else r.uniform(1.17, 2.14)
        light.color = (
            (0.955, 1.0, 0.982)
            if school
            else r.choice(((1.0, 0.897, 0.762), (0.965, 1.0, 0.969), (1.0, 0.961, 0.879)))
        )
        lum = bpy.data.objects.new(light.name, light)
        col.objects.link(lum)
        lum.parent = owner
        lum.location = point
        lum.rotation_euler.z = angle
        chosen.append((wx, wy))
        stats["teaching_leds" if school else "dorm_leds"] += 1
        if len(chosen) >= 10:
            break


def build(w):
    import bpy

    if w.key not in _ROUTES or os.getenv("WINDOW66", "1") == "0":
        return
    if bpy.data.collections.get(_LABEL):
        return
    started = time.monotonic()
    col = bpy.data.collections.new(_LABEL)
    w.extra.children.link(col)
    col["说明"] = "窗洞按原窗网格对齐。窗后起居、桌椅、灯具与开启状态为推定。"
    route = np.asarray(_ROUTES[w.key], dtype=float)
    rayon = float(os.getenv("WINDOW_RADIUS66", "71"))
    bevel = os.getenv("WINDOW_BEVEL66", "0") == "1"
    mats = _finishes()
    totals = Counter()
    lights = []
    objects = [o for o in w.s.objects if o.type == "MESH" and not o.hide_render]
    liners = [
        o
        for o in objects
        if o.name.startswith(
            ("帘后25 ｜", "窗内24 / 遮光与内衬", "H66 · 南侧住宅 · 晾衣杆", "H66 · 配套房 · 百叶")
        )
    ]
    bpy.context.view_layer.update()
    for obj in objects:
        if obj.name.startswith("窗内24 / 稻香园"):
            _kitchen(obj, col, totals)
            for i, a in enumerate(list(obj.data.materials)):
                if not a:
                    continue
                id_ = {
                    "窗内24 / 清片": "passage",
                    "窗内24 / 中空": "thermal",
                    "窗内24 / 水青": "kitchen",
                }.get(a.name)
                if id_:
                    obj.data.materials[i] = mats[id_]
            continue
        me = obj.data
        if (
            " ｜ " not in obj.name
            or len(me.polygons) > 142000
            or len(me.loops) != 3 * len(me.polygons)
        ):
            continue
        labels = [x.name if x else "" for x in me.materials]
        if not any(x in _NAMES for x in labels):
            continue
        if not any(x in _ORIGINAL for x in labels):
            continue
        T = np.asarray(obj.matrix_world.inverted_safe())
        path = route @ T[:2, :2].T + T[:2, 3]
        v = _local_vertices(me)
        tr, ids = _loop_data(me)
        tr = tr.reshape(-1, 3)
        batches, drop, stats, walls, groups = _prepare(v, tr, ids, labels, path, obj.name, rayon)
        if me.users > 1:
            me = obj.data = me.copy()
        if drop:
            totals["buildings"] += 1
            for label, batch in zip(("窗洞与生活", "铝框与胶条", "实体玻璃"), batches):
                batch.mesh(obj, col, mats, label, bevel=bevel and label == "铝框与胶条")
                totals["faces"] += len(batch.faces)
            _cut(me, drop)
            # The original building stream stores rectangular masonry and
            # balcony elements in the same smooth cube convention.
            me.polygons.foreach_set("use_smooth", np.zeros(len(me.polygons), dtype=np.bool_))
            me.update()
            totals["liners"] = totals["liners"] + _old_liners(liners, obj, walls, groups)
            totals.update(stats)
            lights.extend((obj, q) for openings in groups.values() for q in openings if "lamp" in q)
        for i, label in enumerate(labels):
            if label in _ORIGINAL:
                me.materials[i] = mats[label.split(" / ")[1]]
    _occupied_bays(col, lights, totals)
    w.report["windows66"] = dict(totals)
    print("WINDOW66", dict(totals), round(time.monotonic() - started, 2), flush=True)
    return dict(totals)
