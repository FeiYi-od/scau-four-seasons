#!/usr/bin/env python3.13
# SPDX-License-Identifier: MIT
"""Synthetic gym interior layer for the campus engine (DS01, absolute metres).

    python3.13 tools/arena/make-arena-fixture.py

Writes web/source/web/arena-layer.gz (same DS01 layout as districts.gz) and the
optional web/source/web/arena-lights.json sidecar. Both are stand-ins for the
real gym exporter and can be overwritten by its output unchanged.
"""
from __future__ import annotations

import gzip
import json
import struct
from math import dist, hypot
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
WEB = REPO / "web" / "source" / "web"

# Lobby footprint from src/campus/arena/indoor/model.py ("lobby" origin).
X0, X1 = 136.5, 156.5
Y0, Y1 = -530.0, -514.0
ZF, ZC = 0.08, 4.20


def unit(v):
    length = hypot(*v) or 1.0
    return tuple(c / length for c in v)


def quad(tris, a, b, c, d, normal, rgb, kind):
    n = unit(normal)
    tris.append(((a, b, c), n, rgb, kind))
    tris.append(((a, c, d), n, rgb, kind))


def box(tris, x0, x1, y0, y1, z0, z1, rgb, kind):
    """Five faces (no bottom): the renderer never culls, so one copy draws both sides."""
    quad(tris, (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), (0, 0, 1), rgb, kind)
    quad(tris, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (0, -1, 0), rgb, kind)
    quad(tris, (x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (0, 1, 0), rgb, kind)
    quad(tris, (x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (-1, 0, 0), rgb, kind)
    quad(tris, (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1), (1, 0, 0), rgb, kind)


def room_cell():
    tris = []
    wall = (198, 193, 181)
    # Shell. Floor and ceiling use kind 2 (variation only) so the campus
    # k==0 paving/gravel paths never engage indoors.
    quad(tris, (X0, Y0, ZF), (X1, Y0, ZF), (X1, Y1, ZF), (X0, Y1, ZF), (0, 0, 1), (150, 110, 74), 2)
    quad(tris, (X0, Y0, ZC), (X0, Y1, ZC), (X1, Y1, ZC), (X1, Y0, ZC), (0, 0, -1), (214, 210, 200), 2)
    quad(tris, (X0, Y0, ZF), (X0, Y1, ZF), (X0, Y1, ZC), (X0, Y0, ZC), (1, 0, 0), wall, 0)
    quad(tris, (X1, Y0, ZF), (X1, Y1, ZF), (X1, Y1, ZC), (X1, Y0, ZC), (-1, 0, 0), wall, 0)
    quad(tris, (X0, Y0, ZF), (X1, Y0, ZF), (X1, Y0, ZC), (X0, Y0, ZC), (0, 1, 0), (176, 186, 180), 0)
    quad(tris, (X0, Y1, ZF), (X1, Y1, ZF), (X1, Y1, ZC), (X0, Y1, ZC), (0, -1, 0), wall, 0)
    # Glass pane (kind 6) on the north wall; encodePanes() adds its pane code.
    y = Y1 - 0.04
    quad(tris, (149.0, y, 0.30), (155.0, y, 0.30), (155.0, y, 3.30), (149.0, y, 3.30),
         (0, -1, 0), (150, 190, 205), 6)
    # Water quad (kind 3), lifted just above the floor inside the detail rim.
    quad(tris, (148.2, -525.2, 0.30), (153.0, -525.2, 0.30), (153.0, -521.2, 0.30), (148.2, -521.2, 0.30),
         (0, 0, 1), (80, 160, 165), 3)
    # Two emissive ceiling panels (kind 30).
    for x0, x1 in ((140.0, 144.5), (149.0, 153.5)):
        quad(tris, (x0, -523.6, ZC - 0.03), (x1, -523.6, ZC - 0.03),
             (x1, -522.4, ZC - 0.03), (x0, -522.4, ZC - 0.03), (0, 0, -1), (250, 240, 220), 30)
    return tris


def detail_cell():
    tris = []
    wood = (120, 96, 78)
    # Reception counter, back cabinet, two columns, two benches and the pool rim.
    box(tris, 140.0, 145.2, -519.6, -518.6, 0.08, 1.10, wood, 2)
    box(tris, 136.7, 137.4, -521.5, -516.0, 0.08, 2.40, (92, 104, 110), 2)
    box(tris, 145.6, 146.2, -519.2, -518.6, 0.08, ZC, (226, 222, 212), 2)
    box(tris, 153.6, 154.2, -526.2, -525.6, 0.08, ZC, (226, 222, 212), 2)
    box(tris, 138.6, 141.6, -524.0, -523.4, 0.08, 0.50, (150, 92, 62), 2)
    box(tris, 149.0, 152.0, -527.4, -526.8, 0.08, 0.50, (150, 92, 62), 2)
    rim = (206, 202, 192)
    box(tris, 148.0, 148.2, -525.4, -521.0, 0.08, 0.38, rim, 2)
    box(tris, 153.0, 153.2, -525.4, -521.0, 0.08, 0.38, rim, 2)
    box(tris, 148.2, 153.0, -525.4, -525.2, 0.08, 0.38, rim, 2)
    box(tris, 148.2, 153.0, -521.2, -521.0, 0.08, 0.38, rim, 2)
    return tris


def pack_cell(tris):
    points = [p for tri in tris for p in tri[0]]
    lo = [min(p[i] for p in points) for i in range(3)]
    hi = [max(p[i] for p in points) for i in range(3)]
    centre = [(lo[i] + hi[i]) * 0.5 for i in range(3)]
    scale = [max(0.00005, (hi[i] - lo[i]) / 65530.0) for i in range(3)]
    radius = max(dist(centre, p) for p in points) + 0.01
    data = bytearray()
    for (a, b, c), normal, rgb, kind in tris:
        for p in (a, b, c):
            q = [max(-32767, min(32767, round((p[i] - centre[i]) / scale[i]))) for i in range(3)]
            data.extend(struct.pack("<3h", *q))
            data.extend(bytes((*rgb, kind)))
            data.extend(bytes(round(n * 127) & 255 for n in normal))
            data.extend(b"\x00")
    if len(data) % 42:
        raise ValueError("triangle payload is not a multiple of 42 bytes")
    row = [len(data) // 14, 0, *centre, *scale, *centre, radius]
    return row, data


def bundle(cells):
    header, payload = [], bytearray()
    for tris in cells:
        row, data = pack_cell(tris)
        header.append(row)
        payload.extend(data)
    raw_header = json.dumps(header, separators=(",", ":")).encode("ascii")
    # DS01 stores the 14-byte records column-major; districtBuffer() transposes.
    split = b"".join(payload[i::14] for i in range(14))
    return struct.pack("<4sI", b"DS01", len(raw_header)) + raw_header + split


def main():
    cells = [room_cell(), detail_cell()]
    layer = bundle(cells)
    out = WEB / "arena-layer.gz"
    out.write_bytes(gzip.compress(layer, compresslevel=9, mtime=0))
    triangles = sum(len(c) for c in cells)
    vertices = triangles * 3
    print(f"OK {out.relative_to(REPO)}: {len(cells)} cells, {triangles} triangles, "
          f"{vertices} vertices, {len(layer)} raw / {out.stat().st_size} gz bytes")
    for i, tris in enumerate(cells):
        row, _ = pack_cell(tris)
        print(f"  cell {i}: {len(tris)} triangles, centre={tuple(round(v, 2) for v in row[2:5])}, "
              f"radius={row[11]:.2f} m")
    lights = [
        [142.25, -523.0, 3.95, 1.0],
        [151.25, -523.0, 3.95, 1.0],
        [142.25, -518.0, 3.95, 0.85],
        [151.25, -518.0, 3.95, 0.85],
    ]
    sidecar = WEB / "arena-lights.json"
    sidecar.write_text(json.dumps(lights, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"OK {sidecar.relative_to(REPO)}: {len(lights)} lights")


if __name__ == "__main__":
    main()
