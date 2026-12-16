# SPDX-License-Identifier: MIT
"""Turn the procedural gym model into a DS01 geometry layer for the campus engine.

Pure functions over the dictionary returned by model.build(web=True): world-space
triangles grouped into cells (one large cell per room plus one detail cell), and
the "DS01" bundle used by web/source/web/src/gl.js.

Coordinates are campus metres: +X east, +Y north, +Z up.  The room placement
mirrors web/source/web/src/arena/interior.js and visit.js: rotate about Z by
origin[3] degrees, then translate by room["world"] (which already includes the
east-wing lift).  route.geometry is already in world coordinates.

Cell convention:
  * one cell per room (scope id) for large surfaces: boxes whose largest side
    is at least DETAIL_MAX_DIM metres and planar f records;
  * one cell per room with detail=True for everything small: seats and all
    prototype instances, rods, signs, and boxes smaller than DETAIL_MAX_DIM;
  * route geometry is split the same way per chunk, with room="route";
  * each cell stores lane 2 = rooms order / route chunk order, large first.
The detail flag lives in the sidecar (cells[*].detail); the per-vertex flag
byte at offset 13 stays 0 so a loader is free to reuse it for pane codes.
"""
from __future__ import annotations

from array import array
from math import ceil, cos, hypot, pi, radians, sin, sqrt
import json
import struct

# Finish -> shader kind from litFS in gl.js.
KIND = {
    "matte": 0, "paint": 0, "metal": 0, "plastic": 0,
    "tile": 2, "wood": 2,
    "glass": 6,
    "water": 3,
    "light": 30,
}
SIGN_KIND = 30
DETAIL_MAX_DIM = 1.0
ROD_SIDES = 6  # interior.js uses CylinderGeometry(..., web ? 6 : 12)

# Box corners indexed by (x>0)<<2 | (y>0)<<1 | (z>0); faces are CCW from outside.
_BOX_FACES = (
    ((1, 0, 0), (4, 6, 7, 5)),
    ((-1, 0, 0), (0, 1, 3, 2)),
    ((0, 1, 0), (2, 3, 7, 6)),
    ((0, -1, 0), (0, 4, 5, 1)),
    ((0, 0, 1), (1, 5, 7, 3)),
    ((0, 0, -1), (0, 2, 6, 4)),
)
_BOX_CORNERS = tuple(
    (1 if i & 4 else -1, 1 if i & 2 else -1, 1 if i & 1 else -1)
    for i in range(8)
)
_VERT = struct.Struct("<3h4B3bB")


class Cell:
    """Triangles for one culling cell: 18 floats (3 positions + 3 normals per
    vertex) and one RGBA/kind byte quadruple per triangle."""

    __slots__ = ("name", "room", "detail", "data", "paint", "lo", "hi",
                 "n", "centre", "scale", "radius", "maxErrorMm", "kinds")

    def __init__(self, name, room, detail):
        self.name = name
        self.room = room
        self.detail = detail
        self.data = array("f")
        self.paint = bytearray()
        self.lo = [float("inf")] * 3
        self.hi = [float("-inf")] * 3

    def tri(self, p0, p1, p2, n0, n1, n2, rgba):
        x0, y0, z0 = p0
        x1, y1, z1 = p1
        x2, y2, z2 = p2
        self.data.extend((
            x0, y0, z0, n0[0], n0[1], n0[2],
            x1, y1, z1, n1[0], n1[1], n1[2],
            x2, y2, z2, n2[0], n2[1], n2[2],
        ))
        self.paint.extend(rgba)
        lo, hi = self.lo, self.hi
        if x0 < lo[0]: lo[0] = x0
        if y0 < lo[1]: lo[1] = y0
        if z0 < lo[2]: lo[2] = z0
        if x0 > hi[0]: hi[0] = x0
        if y0 > hi[1]: hi[1] = y0
        if z0 > hi[2]: hi[2] = z0
        if x1 < lo[0]: lo[0] = x1
        if y1 < lo[1]: lo[1] = y1
        if z1 < lo[2]: lo[2] = z1
        if x1 > hi[0]: hi[0] = x1
        if y1 > hi[1]: hi[1] = y1
        if z1 > hi[2]: hi[2] = z1
        if x2 < lo[0]: lo[0] = x2
        if y2 < lo[1]: lo[1] = y2
        if z2 < lo[2]: lo[2] = z2
        if x2 > hi[0]: hi[0] = x2
        if y2 > hi[1]: hi[1] = y2
        if z2 > hi[2]: hi[2] = z2


# Rigid transforms are (cos, sin, tx, ty, tz) about Z plus translation.
IDENTITY = (1.0, 0.0, 0.0, 0.0, 0.0)


def local(x, y, z, angle):
    return (cos(angle), sin(angle), x, y, z)


def compose(a, b):
    ac, as_, atx, aty, atz = a
    bc, bs, btx, bty, btz = b
    return (ac * bc - as_ * bs, ac * bs + as_ * bc,
            atx + ac * btx - as_ * bty, aty + as_ * btx + ac * bty, atz + btz)


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0])


def _normalize(v):
    length = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    if length < 1e-12:
        return None
    return (v[0] / length, v[1] / length, v[2] / length)


def _emit_box(cell, A, w, d, h, rgba):
    c, s, tx, ty, tz = A
    hx, hy, hz = w * .5, d * .5, h * .5
    p = []
    for sx, sy, sz in _BOX_CORNERS:
        x, y, z = sx * hx, sy * hy, sz * hz
        p.append((tx + c * x - s * y, ty + s * x + c * y, tz + z))
    for axis, corners in _BOX_FACES:
        n = (c * axis[0] - s * axis[1], s * axis[0] + c * axis[1], axis[2])
        a, b, cc, dd = (p[i] for i in corners)
        cell.tri(a, b, cc, n, n, n, rgba)
        cell.tri(a, cc, dd, n, n, n, rgba)


def _emit_rod(cell, A, p, q, radius, rgba):
    c, s, tx, ty, tz = A
    def at(pt):
        x, y, z = pt
        return (tx + c * x - s * y, ty + s * x + c * y, tz + z)
    P, Q = at(p), at(q)
    d = (Q[0] - P[0], Q[1] - P[1], Q[2] - P[2])
    length = sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2])
    if length < 1e-9:
        return
    d = (d[0] / length, d[1] / length, d[2] / length)
    ref = (0.0, 0.0, 1.0) if abs(d[2]) < .9 else (1.0, 0.0, 0.0)
    u = _normalize(_cross(d, ref))
    if u is None:
        return
    v = _cross(d, u)
    start, end, normals = [], [], []
    for i in range(ROD_SIDES):
        a = 2 * pi * i / ROD_SIDES
        ca, sa = cos(a), sin(a)
        n = (ca * u[0] + sa * v[0], ca * u[1] + sa * v[1], ca * u[2] + sa * v[2])
        normals.append(n)
        start.append((P[0] + radius * n[0], P[1] + radius * n[1], P[2] + radius * n[2]))
        end.append((Q[0] + radius * n[0], Q[1] + radius * n[1], Q[2] + radius * n[2]))
    for i in range(ROD_SIDES):
        j = (i + 1) % ROD_SIDES
        ni, nj = normals[i], normals[j]
        cell.tri(start[i], start[j], end[j], ni, nj, nj, rgba)
        cell.tri(start[i], end[j], end[i], ni, nj, ni, rgba)
    cap_start = (-d[0], -d[1], -d[2])
    for i in range(1, ROD_SIDES - 1):
        cell.tri(start[0], start[i + 1], start[i], cap_start, cap_start, cap_start, rgba)
        cell.tri(end[0], end[i], end[i + 1], d, d, d, rgba)


def _emit_face(cell, A, pts, rgba):
    c, s, tx, ty, tz = A
    world = [(tx + c * x - s * y, ty + s * x + c * y, tz + z) for x, y, z in pts]
    seq = ((0, 1, 2),) if len(world) == 3 else ((0, 1, 2), (0, 2, 3))
    for i, j, k in seq:
        a, b, cc = world[i], world[j], world[k]
        n = _normalize(_cross(
            (b[0] - a[0], b[1] - a[1], b[2] - a[2]),
            (cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]),
        ))
        if n is None:
            continue
        cell.tri(a, b, cc, n, n, n, rgba)
        back = (-n[0], -n[1], -n[2])
        cell.tri(a, cc, b, back, back, back, rgba)


def _emit_sign(cell, A, w, h, rgba):
    c, s, tx, ty, tz = A
    hx, hz = w * .5, h * .5
    corners = [(-hx, 0.0, -hz), (hx, 0.0, -hz), (hx, 0.0, hz), (-hx, 0.0, hz)]
    q = [(tx + c * x - s * y, ty + s * x + c * y, tz + z) for x, y, z in corners]
    n = (s, -c, 0.0)  # rotate model-south (0, -1, 0) by A
    back = (-s, c, 0.0)
    cell.tri(q[0], q[1], q[2], n, n, n, rgba)
    cell.tri(q[0], q[2], q[3], n, n, n, rgba)
    cell.tri(q[0], q[2], q[1], back, back, back, rgba)
    cell.tri(q[0], q[3], q[2], back, back, back, rgba)


def selected_layers(room_id, room, layout):
    """Mirror roomParts() in interior.js for a non-match load."""
    variants = room.get("variants")
    result = []
    for key, rows in room["layers"].items():
        if variants and key not in ("building", "access") \
                and key != (variants.get(layout) or variants[room["sports"][0]]):
            continue
        if room_id == "main" and key in ("basketball", "volleyball", "teaching") and key != layout:
            continue
        if room_id == "main" and layout == "teaching" and key in ("sideline", "retractable"):
            continue
        result.append((key, rows))
    return result


class _Builder:
    def __init__(self, model):
        self.model = model
        self.palette = {}
        for name, spec in model["palette"].items():
            hexcode, finish = spec[0], spec[1]
            if finish not in KIND:
                raise ValueError("Unknown finish " + finish)
            self.palette[name] = (
                int(hexcode[0:2], 16), int(hexcode[2:4], 16), int(hexcode[4:6], 16),
                KIND[finish],
            )
        self.cells = {}
        self.signs = []
        self._prototypes = {}

    def rgba(self, mat, sign=False):
        r, g, b, k = self.palette[mat]
        return (r, g, b, SIGN_KIND if sign else k)

    def cell(self, scope, room, detail):
        key = (scope, detail)
        cell = self.cells.get(key)
        if cell is None:
            name = scope + (":detail" if detail else "")
            cell = self.cells[key] = Cell(name, room, detail)
        return cell

    def add(self, rec, scope, room, A):
        kind = rec[0]
        if kind == "b":
            _, mat, x, y, z, w, d, h, angle = rec
            detail = max(w, d, h) < DETAIL_MAX_DIM
            cell = self.cell(scope, room, detail)
            _emit_box(cell, compose(A, local(x, y, z, angle)), w, d, h, self.rgba(mat))
        elif kind == "r":
            _, mat, px, py, pz, qx, qy, qz, radius = rec
            cell = self.cell(scope, room, True)
            _emit_rod(cell, A, (px, py, pz), (qx, qy, qz), radius, self.rgba(mat))
        elif kind == "f":
            _, mat, pts = rec
            cell = self.cell(scope, room, False)
            _emit_face(cell, A, pts, self.rgba(mat))
        elif kind == "t":
            _, mat, text, x, y, z, w, h, angle = rec
            cell = self.cell(scope, room, True)
            T = compose(A, local(x, y, z, angle))
            _emit_sign(cell, T, w, h, self.rgba(mat, sign=True))
            c, s, tx, ty, tz = A
            self.signs.append({
                "text": text,
                "material": mat,
                "room": room,
                "cell": cell.name,
                "position": [round(tx + c * x - s * y, 4),
                             round(ty + s * x + c * y, 4),
                             round(tz + z, 4)],
                "width": w,
                "height": h,
            })
        elif kind == "@":
            _, _, key, x, y, z, angle = rec
            A2 = compose(A, local(x, y, z, angle))
            if key.startswith("seat."):
                cell = self.cell(scope, room, True)
                self.emit_prototype(cell, key, A2)
            else:
                for part in self.model["library"][key]:
                    self.add(part, scope, room, A2)
        else:
            raise ValueError("Unknown record kind " + kind)

    def prototype(self, key):
        cached = self._prototypes.get(key)
        if cached is not None:
            return cached
        saved_cells, saved_signs = self.cells, self.signs
        self.cells, self.signs = {}, []
        try:
            for rec in self.model["library"][key]:
                self.add(rec, key, "", IDENTITY)
            temps = list(self.cells.values())
        finally:
            self.cells, self.signs = saved_cells, saved_signs
        tris = []
        for temp in temps:
            data, paint = temp.data, temp.paint
            for t in range(len(paint) // 4):
                o = t * 18
                tris.append((
                    (data[o], data[o + 1], data[o + 2]),
                    (data[o + 6], data[o + 7], data[o + 8]),
                    (data[o + 12], data[o + 13], data[o + 14]),
                    (data[o + 3], data[o + 4], data[o + 5]),
                    (data[o + 9], data[o + 10], data[o + 11]),
                    (data[o + 15], data[o + 16], data[o + 17]),
                    tuple(paint[t * 4:t * 4 + 4]),
                ))
        cached = self._prototypes[key] = tris
        return cached

    def emit_prototype(self, cell, key, A):
        c, s, tx, ty, tz = A
        tri = cell.tri
        for p0, p1, p2, n0, n1, n2, rgba in self.prototype(key):
            x0, y0, z0 = p0
            x1, y1, z1 = p1
            x2, y2, z2 = p2
            tri(
                (tx + c * x0 - s * y0, ty + s * x0 + c * y0, tz + z0),
                (tx + c * x1 - s * y1, ty + s * x1 + c * y1, tz + z1),
                (tx + c * x2 - s * y2, ty + s * x2 + c * y2, tz + z2),
                (c * n0[0] - s * n0[1], s * n0[0] + c * n0[1], n0[2]),
                (c * n1[0] - s * n1[1], s * n1[0] + c * n1[1], n1[2]),
                (c * n2[0] - s * n2[1], s * n2[0] + c * n2[1], n2[2]),
                rgba,
            )


def build(model):
    """Return (cells, signs) for model.build(web=True)."""
    builder = _Builder(model)
    room_order = []
    for room_id, room in model["rooms"].items():
        layout = room["sports"][0] if room["sports"] else ""
        wx, wy, wz = room["world"]
        angle = radians(room["origin"][3])
        A = (cos(angle), sin(angle), wx, wy, wz)
        for _, rows in selected_layers(room_id, room, layout):
            for rec in rows:
                builder.add(rec, room_id, room_id, A)
        room_order.append(room_id)
    route = model["route"]["geometry"]
    for chunk, rows in route.items():
        scope = "route/" + chunk
        for rec in rows:
            builder.add(rec, scope, "route", IDENTITY)
    order = []
    for room_id in room_order:
        order += [(room_id, False), (room_id, True)]
    for chunk in route:
        scope = "route/" + chunk
        order += [(scope, False), (scope, True)]
    cells = [builder.cells[key] for key in order
             if key in builder.cells and builder.cells[key].paint]
    return cells, builder.signs


def encode(cells):
    """Quantise cells and return the DS01 bundle bytes."""
    rows, chunks = [], []
    for cell in cells:
        data, paint = cell.data, cell.paint
        n_tris = len(paint) // 4
        if len(data) != n_tris * 18:
            raise ValueError("Malformed cell " + cell.name)
        lo, hi = cell.lo, cell.hi
        centre = [(lo[i] + hi[i]) * .5 for i in range(3)]
        scale = [max(0.00005, (hi[i] - lo[i]) / 65530.0) for i in range(3)]
        cx, cy, cz = centre
        sx, sy, sz = scale
        out = bytearray(n_tris * 42)
        pack_into = _VERT.pack_into
        kinds = {}
        far = 0.0
        for t in range(n_tris):
            o = t * 18
            r, g, b, k = paint[t * 4:t * 4 + 4]
            kinds[k] = kinds.get(k, 0) + 1
            for j in range(3):
                v = o + j * 6
                x = data[v]; y = data[v + 1]; z = data[v + 2]
                nx = data[v + 3]; ny = data[v + 4]; nz = data[v + 5]
                dx, dy, dz = x - cx, y - cy, z - cz
                d2 = dx * dx + dy * dy + dz * dz
                if d2 > far:
                    far = d2
                qx = round(dx / sx); qy = round(dy / sy); qz = round(dz / sz)
                if qx < -32768: qx = -32768
                elif qx > 32767: qx = 32767
                if qy < -32768: qy = -32768
                elif qy > 32767: qy = 32767
                if qz < -32768: qz = -32768
                elif qz > 32767: qz = 32767
                ix = round(nx * 127); iy = round(ny * 127); iz = round(nz * 127)
                if ix < -127: ix = -127
                elif ix > 127: ix = 127
                if iy < -127: iy = -127
                elif iy > 127: iy = 127
                if iz < -127: iz = -127
                elif iz > 127: iz = 127
                if ix == 0 and iy == 0 and iz == 0:
                    iz = 127
                pack_into(out, (t * 3 + j) * 14, qx, qy, qz, r, g, b, k, ix, iy, iz, 0)
        n = n_tris * 3
        radius = sqrt(far) + .01
        cell.n = n
        cell.centre = centre
        cell.scale = scale
        cell.radius = radius
        cell.kinds = kinds
        cell.maxErrorMm = round(500.0 * hypot(sx, sy, sz), 3)
        rows.append([n, 0, cx, cy, cz, sx, sy, sz, cx, cy, cz, radius])
        chunks.append(out)
    header = json.dumps(rows, separators=(",", ":"), allow_nan=False).encode("ascii")
    payload = b"".join(chunks)
    split = b"".join(payload[i::14] for i in range(14))
    return struct.pack("<4sI", b"DS01", len(header)) + header + split


def report(cells, signs, gzip_bytes):
    rows = []
    total_v = total_t = 0
    max_error = 0.0
    for cell in cells:
        max_error = max(max_error, cell.maxErrorMm)
        rows.append({
            "name": cell.name,
            "room": cell.room,
            "vertices": cell.n,
            "triangles": cell.n // 3,
            "centre": [round(v, 4) for v in cell.centre],
            "radius": round(cell.radius, 4),
            "detail": cell.detail,
            "maxErrorMm": cell.maxErrorMm,
            "kinds": {str(k): cell.kinds[k] for k in sorted(cell.kinds)},
        })
        total_v += cell.n
        total_t += cell.n // 3
    return {
        "format": "DS01",
        "version": 1,
        "axis": "ENU",
        "units": "m",
        "vertices": total_v,
        "triangles": total_t,
        "gzipBytes": gzip_bytes,
        "maxErrorMm": round(max_error, 3),
        "cells": rows,
        "signs": signs,
    }


# Ceiling lights for the engine's 12 m lamp grid, as [x, y, z, intensity].
# Heights are metres above the room floor. The engine's bulbs reach 14 m, so
# tall halls hang their lights well below the roof instead of at the truss.
# This is a game fit, not a lighting design: the rooms get an even grid over
# their walkable rectangle, and indoor corridors get one row along each deck.
LIGHT_HEIGHT = {
    "main": 9.0, "pool": 8.0, "short": 8.0, "hoops": 8.0, "bird": 8.0,
    "net": 7.0, "upper": 7.0, "lobby": 4.0, "cafe": 3.2,
}
LIGHT_SPACING = 11.0
DECK_LIGHT_HEIGHT = 3.0
# The engine keeps four bulbs per 12 m tile. Adjoining deck rectangles would
# otherwise fill a tile with near-duplicates, so lights closer than this
# horizontally are merged and the brighter one is kept.
LIGHT_MERGE = 6.0


def lights(model):
    """Return [[x, y, z, intensity], ...] in campus metres for model.build(web=True)."""
    out = []
    for key, room in model["rooms"].items():
        if room.get("wing") == "PLAZA":
            continue
        x0, y0, x1, y1 = room["walk"]
        angle = radians(room["origin"][3])
        c, s = cos(angle), sin(angle)
        wx, wy, wz = room["world"]
        nx = max(1, ceil((x1 - x0) / LIGHT_SPACING))
        ny = max(1, ceil((y1 - y0) / LIGHT_SPACING))
        for i in range(nx):
            for j in range(ny):
                lx = x0 + (i + .5) * (x1 - x0) / nx
                ly = y0 + (j + .5) * (y1 - y0) / ny
                out.append([round(wx + c * lx - s * ly, 3),
                            round(wy + s * lx + c * ly, 3),
                            round(wz + LIGHT_HEIGHT.get(key, 3.4), 3), .9])
    for deck in model["route"]["decks"]:
        if deck.get("outdoor"):
            continue
        for a, b, c2, d in deck["rects"]:
            nx = max(1, ceil((c2 - a) / LIGHT_SPACING))
            ny = max(1, ceil((d - b) / LIGHT_SPACING))
            for i in range(nx):
                for j in range(ny):
                    out.append([round(a + (i + .5) * (c2 - a) / nx, 3),
                                round(b + (j + .5) * (d - b) / ny, 3),
                                round(deck["z"] + DECK_LIGHT_HEIGHT, 3), .6])
    kept = []
    for bulb in sorted(out, key=lambda b: (-b[3], b[2], b[1], b[0])):
        if all(hypot(bulb[0] - k[0], bulb[1] - k[1]) >= LIGHT_MERGE or abs(bulb[2] - k[2]) > 4.5
               for k in kept):
            kept.append(bulb)
    return kept
