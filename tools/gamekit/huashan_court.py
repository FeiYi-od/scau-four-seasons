# SPDX-License-Identifier: MIT
"""West-facing lobby and cycle parking at the Xiyuan junction.

Local axes follow the south wall of No. 15. Positive v goes into the building.
Road and building vertices are pinned to the native atlas. Undercroft depths
and the crossfall are estimates from the oblique view at 4.5–8.5 seconds.
"""

import math
import struct
from itertools import pairwise

import huashan_dorms as dorm
import huashan_pages as pages
from huashan import footprints
from huashan_scene import Scene, tint

PLOT = 317145478
HOST = "campus.plot.317145478"
FRONT = dorm.Edge(None, (-1091.502, 459.546), (-1067.694, 464.33))
ANGLE = FRONT.yaw
# The street-side landing at Xiyuan is 6 cm below the dining room.
XIYUAN_DOOR = 2.13
THRESHOLD = XIYUAN_DOOR + 1.50
UPPER = THRESHOLD + 3.24
REAR = 8.36
# Local source datum of the undercroft kit before fitting to the site.
PORTAL_SILL = 4.415
PITCH = 2.90
PAVING = 0.094
TILE = "e8e6df"
RED = "bc7566"
GREEN = "adbfba"
IRON = "777976"


def xyz(u, v, h=0):
    return FRONT.p(u, -v, h)


def uv(x, y):
    u, d = FRONT.local((x, y))
    return u, -d


def reach(u, v):
    # Perpendicular distances to the two outer lane axes, on the court side.
    return 0.803 * (u - 5.29) + 0.596 * (v + 23.29), 0.525 * (u - 5.29) + 0.851 * (
        v + 23.29
    )


def edge(u, margin):
    return (
        max(
            (margin - 0.803 * (u - 5.29)) / 0.596, (margin - 0.525 * (u - 5.29)) / 0.851
        )
        - 23.29
    )


def grade(change):
    # Keep both lanes untouched. The original fill ran right up to the
    # building datum at 7.92 and left a fictitious mound outside the lobby.
    def softmin(a, b, k):
        return min(a, b) - max(0, k - abs(a - b)) ** 2 / (4 * k)

    for ix in range(-2200, -2091):
        for iy in range(856, 944):
            x, y = ix * 0.5, iy * 0.5
            u, v = uv(x, y)
            west, east = reach(u, v)
            depth = min(west, east)
            side = max(
                (u - (28.55 if v < -16 else 27.24)) / 2.5,
                (v - 4.8) / 3.9,
                (-u - 2) / 3.4,
            )
            t = min(1, 1 - side, (depth - 2.28) / 1.85)
            if t <= 0:
                continue
            # Use the full run from each kerb to the level forecourt.
            # Reducing the rise also reduces the grade, including crossfall.
            landing = THRESHOLD - PAVING
            a = 2.375 + (landing - 2.375) * max(0, west - 2.85) / 13.35
            b = 2.37 + (landing - 2.37) * (
                max(0, east - 2.7) / 17.25 + max(0, u - 5.3) / 31.4
            )
            z = softmin(softmin(a, b, 0.26), landing, 0.23)
            change(x, y, z, t * t * (3 - 2 * t))


def runs(indices):
    out = []
    for i in sorted(indices):
        if out and sum(out[-1]) == i:
            out[-1][1] += 1
        else:
            out.append([i, 1])
    return out


def mask(site, placements, bed):
    """Remove the old entry as a unit, including its detached rails and
    support. Only open the four original foundation faces by the two bays.
    """
    from road_preview import _read

    at = site.world["atlas"]
    arch, raw = _read(
        site, next(r for r in at["layers"] if r["path"] == "campus/architecture.bin.gz")
    )
    yard = placements["hsyard"]
    cuts, boxes = pages._entry_cuts(site, at, arch, raw, {(HOST, "entry-3")})
    cuts.extend(
        [
            {"id": "surface.wall-ground.-34.-15", "faces": 179, "drop": [[2, 4]]},
            {"id": "surface.wall-ground.-34.-14", "faces": 4, "drop": [[2, 2]]},
            {"id": "surface.wall-ground.-33.-14", "faces": 117, "drop": [[0, 2]]},
        ]
    )
    for item in cuts:
        old = next((r for r in yard["physical"] if r["id"] == item["id"]), None)
        if old is None:
            yard["physical"].append(item)
        else:
            if old["faces"] != item["faces"]:
                raise ValueError("No. 15 contact page changed")
            old["drop"] = runs(
                {i for a, n in old["drop"] + item["drop"] for i in range(a, a + n)}
            )
    elev = arch["elevation"]
    ix = {i for i, part in enumerate(elev["parts"]) if part[:2] == [HOST, "entry-3"]}
    offset = sum(row[3] for row in arch["pages"]) * 18
    visual = pages._fragments(
        raw[offset : offset + elev["mesh"][0] * 8], at["pages"], ix, 10
    )
    by_key = {
        (r["page"], r["chunk"]): r for p in placements.values() for r in p["render"]
    }
    for i, row in enumerate(at["pages"]):
        if row[4] > -1047 or row[7] < -1098 or row[6] > -425 or row[9] < -469:
            continue
        chunks, data = pages._page(site, row)
        drops = visual[i]
        drops.update(pages._surfaces(row, chunks, data, None, {}, boxes, []))
        first = offset = 0
        for j, (n, x, h, z, step, tex) in enumerate(chunks):
            discard = {k - first for k in drops if first <= k < first + n}
            ink = offset + 18 * n
            if tex < 2:
                # The old 1 m pavement skirt followed the massive base and
                # otherwise remains suspended even after its wall is removed.
                for k in range(n):
                    if data[ink + 3 * n + k] not in (0, 5, 40, 41):
                        continue
                    xs = pages._axis(data, offset, n, k, x, step, 0)
                    zs = pages._axis(data, offset, n, k, z, step, 2)
                    u, v = uv(sum(xs) / 3, -sum(zs) / 3)
                    if -2.4 < u < 28.2 and -31.6 < v < 5.6 and min(reach(u, v)) > 3.6:
                        y = sum(pages._axis(data, offset, n, k, h, step, 1)) / 3
                        if 2.5 < y < 9:
                            discard.add(k)
            if discard:
                key = row[11], j
                r = by_key.get(key)
                if not r:
                    if any((s["page"], s["chunk"]) == key for s in bed["render"]):
                        raise ValueError("No. 15 shares roadbed page")
                    r = {
                        "page": row[11],
                        "chunk": j,
                        "faces": n,
                        "fragment": first,
                        "lower": [],
                        "drop": [],
                    }
                    yard["render"].append(r)
                discard.update(i for a, count in r["drop"] for i in range(a, a + count))
                r["drop"] = runs(discard)
                r["lower"] = [v for v in r["lower"] if v[0] // 3 not in discard]
            first += n
            offset = ink + n * (4 if tex < 2 else 9)


def facade(e, base, floors, deck):
    # Three double bays, the left pier with the blue 15 plaque, six ranges
    # of projecting balconies, a yellow kickboard only on the lowest row.
    w = e.length / 3
    e.wall(0, base, deck - base, "a46a5d")

    def disk(u, d, z, r, c):
        points = [
            e.p(u + r * math.cos(k * math.pi / 8), d, z + r * math.sin(k * math.pi / 8))
            for k in range(16)
        ]
        e.m.mesh(points, [list(range(16))], c)

    for j in range(4):
        e.box(w * j, 1.16, (deck + base) / 2, 0.62, 0.68, deck - base, TILE)
    for level in range(floors):
        h = base + level * dorm.FLOOR
        e.box(e.length / 2, 0.68, h - 0.11, e.length + 0.4, 1.68, 0.29, TILE)
        e.box(e.length / 2, 1.54, h - 0.17, e.length + 0.42, 0.074, 0.075, "afbab6")
        for j in range(3):
            mid = (j + 0.5) * w
            e.box(mid, 0.69, h + 1.57, 0.34, 1.47, 3.14, RED)
            for side in (-1, 1):
                u = mid + side * w * 0.25
                e.face(u, 0.055, h + 0.23, 3.21, 2.61, "887571")
                e.face(
                    u,
                    0.074,
                    h + 0.31,
                    3.04,
                    2.38,
                    ("56616a", "474c50", "576268")[(level + j + side) % 3],
                )
                for t in (-1, 0, 1):
                    e.box(u + t * 0.91, 0.103, h + 1.53, 0.046, 0.06, 2.45, TILE)
                e.box(u, 0.114, h + 2.16, 3.05, 0.05, 0.051, TILE)
                # Muted laundry and hanging rails sit inside the recess.
                e.box(u, 0.87, h + 2.69, 3.04, 0.036, 0.04, IRON)
                for k in range(5):
                    code = (level * 17 + j * 29 + k * 7 + side * 3) % 11
                    if code == 0:
                        continue
                    length = 0.47 + 0.056 * code
                    e.box(
                        u + (k - 2) * 0.53,
                        0.86,
                        h + 2.68 - length / 2,
                        0.25 + 0.018 * code,
                        0.045,
                        length,
                        (
                            "918787",
                            "cac9bf",
                            "414448",
                            "e2ddd1",
                            "707476",
                            "485666",
                            "b8b4ab",
                            "78605b",
                        )[code % 8],
                    )
            if not level:
                e.box(mid, 1.28, h + 0.51, w - 0.62, 0.11, 0.89, "cea746")
            else:
                for k in range(4):
                    e.box(
                        mid,
                        1.29,
                        h + 0.21 + k * 0.232,
                        w - 0.53,
                        0.058,
                        0.036,
                        "919899",
                    )
                for k in range(13):
                    e.box(
                        mid + (k - 6) * 0.545,
                        1.3,
                        h + 0.55,
                        0.028,
                        0.041,
                        0.99,
                        "aeb3b2",
                    )
            e.box(mid, 1.3, h + 1.07, w - 0.52, 0.072, 0.064, "b3b8b7")
            for k in range(1 if not level and not j else 2):
                z = h + 0.28 + k * 0.775
                e.box(mid, 1.48, z, 0.946, 0.43, 0.664, "e3e0d7")
                disk(mid - 0.081, 1.707, z, 0.277, "626869")
                disk(mid - 0.081, 1.709, z, 0.197, "7f8280")
                disk(mid - 0.081, 1.711, z, 0.076, "414747")
                for l in range(-2, 3):
                    e.box(
                        mid - 0.081,
                        1.723,
                        z + l * 0.091,
                        0.52 - 0.058 * abs(l),
                        0.017,
                        0.015,
                        "b0b1ad",
                    )
                e.box(mid + 0.41, 1.71, z + 0.14, 0.103, 0.025, 0.113, "a04340")
    e.box(e.length / 2, 0.6, deck - 0.18, e.length + 0.64, 1.96, 0.94, TILE)
    e.box(e.length / 2, 1.595, deck + 0.02, e.length + 0.62, 0.083, 0.56, GREEN)
    e.box(e.length / 2, 1.56, deck + 0.38, e.length + 0.68, 0.25, 0.108, TILE)
    z = base + 4.55
    disk(w, 1.551, z, 0.445, "f8f7ec")
    disk(w, 1.565, z, 0.39, "26487b")
    for du, dh, width, height in [
        (-0.17, 0, 0.071, 0.46),
        (-0.208, 0.17, 0.131, 0.061),
        (0.12, 0.213, 0.206, 0.059),
        (0.04, 0.112, 0.057, 0.212),
        (0.12, 0, 0.214, 0.059),
        (0.2, -0.11, 0.057, 0.207),
        (0.12, -0.212, 0.215, 0.059),
    ]:
        e.box(w + du, 1.597, z + dh, width, 0.025, height, "f7f8f6")


def build_shell(site, ground):
    m = Scene(site, ground)
    ring = [
        tuple(p)
        for p in next(r for r in footprints()["buildings"] if r["id"] == PLOT)["xy"][
            :-1
        ]
    ]
    edges = [dorm.Edge(m, a, b) for a, b in pairwise(ring + [ring[0]])]
    base = REAR
    entries = dorm._gate_meshes(m.arch)[PLOT]
    del entries["architecture-entry-3-317145478"]
    dorm._north_dorm(m, 14, ring, edges, base, 6, entries, front=facade)
    # The uphill entrances retain their six original landings. At the
    # downhill end, measure from the lower lobby instead. The same eave
    # continues over the staggered bars, with no extra storey on the hill.
    pos = memoryview(m.positions).cast("f")
    for i in range(0, len(pos), 3):
        x, h, z = pos[i : i + 3]
        pos[i + 1] = elevation(h, *uv(x, -z))
    return m


def elevation(h, u, v, sill=THRESHOLD):
    # Keep upper-side doors and their threshold plates aligned. Above the
    # first gallery, the roof and balconies use one shared vertical module.
    if h > REAR + 6 * dorm.FLOOR:
        return UPPER + 6 * PITCH + h - (REAR + 6 * dorm.FLOOR)
    if h <= sill:
        low = THRESHOLD + (h - sill)
    elif h < REAR:
        low = THRESHOLD + (h - sill) * (UPPER - THRESHOLD) / (REAR - sill)
    else:
        low = UPPER + (h - REAR) * PITCH / dorm.FLOOR
    rear = max(
        min(1, max(0, (v - 2) / 4)),
        min(1, max(0, (u - 27) / 2)) * min(1, max(0, (v + 23) / 4)),
    )
    if h <= REAR:
        high = h
    else:
        high = REAR + (h - REAR) * ((UPPER + 6 * PITCH - REAR) / (6 * dorm.FLOOR))
    return low + (high - low) * rear


def pack_shell(doc, chunks, m):
    # Two original primitives keep their node IDs, materials and provenance.
    # Split on triangle boundaries. Shared vertices on a seam are duplicated.
    points = memoryview(m.positions)
    normals = memoryview(m.normals)
    delta = 0
    for slot in (1, 2):
        parts = [bytearray() for _ in range(4)]
        ids = {}
        cut = 3 * (len(m.indices) // 6)
        for index in m.indices[:cut] if slot == 1 else m.indices[cut:]:
            if index not in ids:
                ids[index] = len(ids)
                parts[0].extend(points[index * 12 : index * 12 + 12])
                v = struct.unpack_from("<3f", normals, index * 12)
                parts[1].extend(struct.pack("<3bx", *(round(127 * a) for a in v)))
                parts[2].extend(m.colors[index * 4 : index * 4 + 4])
            parts[3].extend(struct.pack("<H", ids[index]))
        j = 4 * slot
        delta += (len(parts[3]) - len(chunks[j + 3])) // 6
        for k, chunk in enumerate(parts):
            chunks[j + k] = chunk
            attr = doc["accessors"][j + k]
            attr["count"] = len(ids) if k < 3 else len(chunk) // 2
        coords = memoryview(parts[0]).cast("f")
        doc["accessors"][j].update(
            min=[min(coords[i::3]) for i in range(3)],
            max=[max(coords[i::3]) for i in range(3)],
        )
        doc["nodes"][slot]["extras"]["sourceSpans"][0][1] = len(parts[3]) // 6
    return delta


def square(scenes, meshes, planter, bicycle):
    m = scenes["hsnorth"]
    surface = meshes["hsnorth"]

    def height(u, v):
        return m.ground(*xyz(u, v)[:2])

    def placed(u, v, z, w, d, h, color, solid=False):
        p = xyz(u, v, z)
        m.box(p, (w, d, h), color, ANGLE)
        if solid:
            m.barriers.append((p, (w, d, h), ANGLE))

    def box(u, v, z, w, d, h, color, solid=False):
        bottom = elevation(z - h / 2, u, v, PORTAL_SILL)
        top = elevation(z + h / 2, u, v, PORTAL_SILL)
        placed(u, v, (bottom + top) / 2, w, d, top - bottom, color, solid)

    def post(u, v, width, top=8.23):
        floor = height(u, v)
        top = elevation(top, u, v, PORTAL_SILL)
        placed(
            u, v, (top + floor - 0.34) / 2, width, width, top - floor + 0.34, TILE, True
        )
        placed(u, v, floor + 0.51, width + 0.035, width + 0.035, 1.35, "969492")
        placed(u, v, floor + 1.2, width + 0.048, width + 0.048, 0.064, "c7c8bf")

    def patch(points, colour, lift=0.094):
        k = len(surface.points)
        for u, v in points:
            x, y, z = xyz(u, v, height(u, v) + lift)
            surface.points.append((x, z, -y))
            surface.colors.extend(tint(colour))
        surface.indices.extend((k, k + 1, k + 2, k, k + 2, k + 3))

    def paving(a, b, low, high, colors, scale=0.46):
        n = math.ceil((b - a) / scale)
        for i in range(n):
            u = a + (b - a) * i / n
            t = a + (b - a) * (i + 1) / n
            start, end = low(u), low(t)
            da, db = high(u) - start, high(t) - end
            count = math.ceil(max(da, db) / scale)
            for j in range(count):
                patch(
                    [
                        (u, start + da * j / count),
                        (t, end + db * j / count),
                        (t, end + db * (j + 1) / count),
                        (u, start + da * (j + 1) / count),
                    ],
                    colors[(i * 7 + j * 5 + (i * j) % 5) % len(colors)],
                )

    def stripe(a, b, width, col, lift=0.111):
        u, v = a
        du, dv = b[0] - u, b[1] - v
        length = math.hypot(du, dv)
        x, y = -dv / length * width / 2, du / length * width / 2
        count = math.ceil(length / 0.45)
        for j in range(count):
            s, t = j / count, (j + 1) / count
            patch(
                [
                    (u + du * s - x, v + dv * s - y),
                    (u + du * t - x, v + dv * t - y),
                    (u + du * t + x, v + dv * t + y),
                    (u + du * s + x, v + dv * s + y),
                ],
                col,
                lift,
            )

    def start(u):
        return edge(u, 2.95)

    # Left side is grey concrete. The warm checker paving returns to the
    # covered entry and leaves a tree bed around the neighbouring gable.
    cement = ("b7b3a9", "bbb7af", "bbb6ac", "bdb9b3")
    pavers = ("c9aa9b", "c6a798", "cdb0a2", "c7a99b", "d1b0a1", "cbaea0")
    for a, b in [(-4.42, 4.52), (4.52, 8.12)]:
        paving(a, b, start, lambda u: 0.3, cement)
    paving(8.12, 13.9, start, lambda u: -1.6, pavers)
    paving(13.9, 18.3, lambda u: -16.4 + 1.03 * (u - 13.9), lambda u: -1.6, pavers)
    paving(18.3, 26.82, lambda u: -11.868, lambda u: -1.6, pavers)
    paving(8.12, 24.33, lambda u: -1.6, lambda u: 4.52, ("958e85", "918c84"))
    paving(21, 27.8, start, lambda u: -16.36, cement)
    paving(18.34, 21, start, lambda u: -16.36, cement)
    paving(18.3, 26.82, lambda u: -16.36, lambda u: -11.868, cement)
    paving(24.33, 27.05, lambda u: -1.6, lambda u: 4.37, cement)
    # Close the narrow rebate between the native sidewalk and the ramp.
    paving(-4.42, 13.9, lambda u: edge(u, 2.38), start, cement)
    paving(13.9, 18.34, lambda u: edge(u, 2.54), start, cement)
    # Tessellated borders and the circular medallion in front of the signs.
    stripe((8.14, start(8.14)), (8.14, -1.7), 0.24, "c38d73")
    stripe((8.34, start(8.34)), (8.34, -1.7), 0.075, "dfc49d")
    stripe((13.87, start(13.87)), (13.87, -16.4), 0.13, "a86753")
    stripe((13.87, -16.4), (18.3, -11.92), 0.13, "a86753")
    for i in range(56):

        def arc(j, r):
            t = 2 * math.pi * j / 56
            return 11.48 + r * math.cos(t), -12.43 + r * math.sin(t)

        for j in range(7):
            a = j * 0.422
            b = a + 0.422
            patch(
                [arc(i, a), arc(i, b), arc(i + 1, b), arc(i + 1, a)],
                ("dbc0ac", "d9bca9")[(i // 7 + j // 2) % 2] if j < 6 else "bd9078",
                0.116,
            )
    for i in range(4):
        for a, b in [(1.3, 7.95), (8.34, 13.75)]:
            u = a + i * 1.77
            if u > b:
                continue
            stripe((u, start(u)), (u, -2), 0.021, "99887a")
    # Register the level finished surface at the door. The rising approach
    # remains in the half-metre terrain field used for the walking solver.
    m.step(
        *(
            xyz(u, v, THRESHOLD)
            for u, v in [(20, -10.9), (26.3, -10.9), (26.3, -5.45), (20, -5.45)]
        )
    )
    # The filmed forecourt uses small tiles. Keep
    # joints on the same bilinear grade as the apron and below the inlay.
    joints = meshes["hslane"]

    def joint(a, b):
        if math.dist(a, b) < 0.15:
            return

        def xz(p):
            x, y, _ = xyz(*p)
            return x, -y

        joints.band(xz(a), xz(b), -0.005, 0.005, tint("a58d80"), step=0.47, lift=0.102)

    for i in range(1, 51):
        u = 8.12 + 0.297 * i
        v = start(u) if u < 13.9 else min(-11.87, -16.4 + 1.03 * (u - 13.9))
        joint((u, v), (u, -1.6))
    for i in range(1, 79):
        v = -1.6 - i * 0.288
        if v < -11.87:
            end = 13.9 + max(0, v + 16.4) / 1.03
        else:
            end = 23.34
        begin = max(8.12, 5.29 + (2.95 - 0.851 * (v + 23.29)) / 0.525)
        if begin < end:
            joint((begin, v), (end, v))
    # Concrete soffit, recessed shutters and the shaded parking bays.
    box(12.12, 1.43, 7.91, 24.78, 5.8, 0.64, "c2c3be")
    box(12.12, -1.46, 7.99, 24.78, 0.16, 0.47, TILE)
    box(12.12, -1.49, 7.73, 24.78, 0.19, 0.12, GREEN)
    box(12.12, 4.35, 5.23, 24.72, 0.26, 5.4, "57514f", True)
    box(24.16, 1.48, 5.23, 0.22, 5.85, 5.52, "6e6961", True)
    box(0.11, 1.82, 5.18, 0.22, 6.4, 5.68, "ada69c", True)
    box(8.04, 1.8, 5.29, 0.25, 6, 5.2, "90897f", True)
    for x in (10.4, 13.8, 17.25, 20.6):
        box(x, 4.12, 5.91, 2.97, 0.24, 2.56, "454545")
        box(x, 3.99, 6.9, 2.98, 0.075, 0.06, "a39e95")
        for du in (-1.46, 0, 1.46):
            box(x + du, 4.01, 5.93, 0.07, 0.08, 2.65, "75716a")
    box(4.03, -0.58, 5.3, 8.23, 0.26, 5.4, "807e74", True)
    for j, col in enumerate(("a5afa0", "78a1a2")):
        mid = 2.02 + 4.04 * j
        foot = height(mid, -0.87)
        box(mid, -0.83, 5.23, 3.82, 0.17, 4.74, col)
        for k in range(20):
            box(
                mid,
                -0.93,
                7.46 - 0.219 * k,
                3.81,
                0.027,
                0.025,
                "818f87" if not j else "638587",
            )
        box(mid, -0.98, 7.53, 3.96, 0.29, 0.23, "d3d2ca")
        if j:
            box(mid, -0.979, (7.46 + foot) / 2, 0.047, 0.06, 7.46 - foot, "486762")
    for u in (0.12, 4.03, 8.1, 16.2, 24.12):
        post(u, -0.94, 0.57 if u != 4.03 else 0.19)
    for u in (12.16, 20.2):
        box(u, 1.4, 7.54, 7.47, 0.24, 0.14, "a8a9a7")
        box(u, 1.42, 7.458, 1.72, 0.18, 0.034, "efe8d5")
    # Open under the end of the adjoining wing. The supports sit on the
    # sloping ground. The retaining face is behind the parking aisle.
    box(24.49, -22.46, 7.97, 7.85, 12.74, 0.68, "bdbfbd")
    box(24.54, -16.66, 5.5, 7.56, 0.29, 5.52, "827c76", True)
    box(27.66, -22.45, 5.38, 0.3, 12.5, 5.72, "837a70", True)
    box(47.06, -28.64, 5.61, 39.14, 0.28, 5.48, "aa9285")
    # Close the sloping end of the retaining wall, behind the open parking.
    for i in range(30):
        u = 27.55 + i * 0.45
        v = -29.95
        h = min(7.3, height(u, v) - 1.27)
        box(u, v, (8.34 + h) / 2, 0.456, 0.2, 8.34 - h, "af9388")
        box(u, v, 8.09, 0.46, 0.28, 0.38, TILE)
    box(27.68, -29.29, 5.45, 0.33, 1.41, 5.65, "af9388")
    box(22.49, -14.09, 5.61, 1.75, 4.95, 4.42, "ad8275", True)
    box(22.24, -2.22, 5.6, 2.81, 1.88, 4.54, "aba194", True)
    box(21.595, -14.08, 5.66, 0.2, 4.95, 4.5, "d0c5ba")
    box(22.1, -11.539, 5.6, 0.94, 0.09, 4.4, "baa399")
    box(21.93, -4.32, 5.81, 2.98, 0.23, 2.98, "afada2")
    box(20.54, -3.15, 5.89, 0.23, 2.41, 3.22, "a5a099")
    box(21.36, -4.465, 5.69, 1.28, 0.061, 2.4, "7c9393")
    box(21.36, -4.508, 5.49, 1.35, 0.053, 0.065, TILE)
    box(21.36, -4.508, 5.34, 0.068, 0.064, 2.07, TILE)
    box(25.25, -16.05, 5.86, 3.2, 1.25, 4.62, "c6b5a2", True)
    for v in (-28.28, -22.44, -16.78):
        post(21.2, v, 0.64)
        post(27.39, v, 0.58)
    for u in (21.26, 27.39):
        box(u, -22.46, 7.76, 0.72, 12.78, 0.53, TILE)
    box(25.48, -8.26, 7.92, 4.65, 16.3, 0.83, TILE)
    box(25.07, -3.55, 5.72, 3.24, 6.94, 5.12, "c3c0b7")
    box(25.21, -12.96, 5.72, 3.32, 7.12, 5.12, "b8b5a9")
    # Recessed glazed entry beneath the semi-circular gallery.
    box(26.28, -8.25, 5.57, 0.23, 16.2, 5.18, "6b7271", True)
    for s in (-1, 1):
        v = -8.2 + s * 2.7
        box(24.83, v, 5.69, 3.01, 0.27, 4.81, "c2c1b9", True)
        box(23.54, v, 5.87, 0.27, 3.23, 3.39, "799192", True)
        for i in range(-2, 3):
            box(23.36, v + i * 0.765, 5.81, 0.089, 0.062, 3.38, TILE)
        for z in (4.47, 5.52, 7.22):
            box(23.358, v, z, 0.093, 3.28, 0.065, TILE)
        box(23.33, -8.2 + s * 1.05, 5.69, 0.27, 0.195, 3.28, TILE, True)
        post(24.02, -8.2 + s * 5.53, 0.44)
    box(23.48, -8.2, 7.16, 0.54, 8.42, 0.69, "cecdc3")
    box(23.18, -8.2, 7.13, 0.096, 1.46, 0.26, "284d68")
    box(24.75, -8.2, 7.43, 0.22, 1.3, 0.065, "fff8e7")
    for sign in (1, -1):
        box(24.05, -8.2 + sign * 0.99, 5.55, 1.39, 0.067, 2.48, "849596")
        for z in (4.39, 5.38, 6.73):
            box(24.05, -8.2 + sign * 0.98, z, 1.4, 0.073, 0.065, TILE)
        box(24.64, -8.2 + sign * 0.918, 5.38, 0.074, 0.058, 0.41, "9b795c")
    patch(
        [(22.35, -9.13), (23.63, -9.13), (23.63, -7.27), (22.35, -7.27)],
        "9c3935",
        0.129,
    )
    # Flush paver return and brick border around the triangular planting bed.
    paving(13.9, 18.34, start, lambda u: edge(u, 3.61), cement)
    for a, b in [
        ((13.9, start(13.9) + 0.74), (13.9, -16.4)),
        ((13.9, -16.4), (18.31, -11.88)),
        ((18.31, -11.88), (18.31, start(18.31) + 0.74)),
        ((13.9, start(13.9) + 0.74), (18.31, start(18.31) + 0.74)),
    ]:
        n = math.ceil(math.dist(a, b) / 0.53)

        def curbstone(j, a=a, b=b, n=n):
            x, y = (p + (q - p) * j / n for p, q in zip(a, b))
            return xyz(x, y, height(x, y) + 0.122)

        for j in range(n):
            m.beam(curbstone(j), curbstone(j + 1), 0.22, 0.18, "b27662")

    box(26.1, -8.2, 5.57, 0.11, 2.05, 2.4, "a9aea7")
    box(26.02, -8.22, 5.99, 0.09, 1.46, 0.94, "6a8181")
    box(25.91, -8.2, 5.17, 0.17, 1.62, 0.084, "445d58")
    # The turf sheets terminate short of the original podium. Rebuild
    # the planting bed against the brick band, including the vertical reveal.
    surface = meshes["hslane"]
    for i in range(14):
        a = 13.9 + i * 0.315
        b = a + 0.315

        def bed_edge(u):
            return -16.4 + (u - 13.9) * 1.025

        for j in range(32):

            def bed(u, k, j=j):
                lo = start(u) + 0.74
                return (u, lo + (bed_edge(u) - lo) * (j + k) / 32)

            patch(
                [bed(a, 0), bed(b, 0), bed(b, 1), bed(a, 1)],
                ("6d8344", "697f42", "6d8243")[(j + i * i) % 3],
                0.09,
            )
    # Retain the bank against the side of the neighbouring wing. The outer
    # face is set just beyond the old turf edge at v=-30.24.
    side = scenes["hslane"]
    for i in range(27):
        a = 27.52 + i * 0.36
        b = a + 0.36
        v = -30.46
        foot = min(height(a, v), height(b, v)) - 0.39
        top = UPPER - 0.11
        if top > foot:
            side.box(
                xyz((a + b) * 0.5, v, (foot + top) * 0.5),
                (0.363, 0.18, top - foot),
                "af9689",
                ANGLE,
            )
            side.box(xyz((a + b) * 0.5, v, top), (0.364, 0.23, 0.16), TILE, ANGLE)
    # Replace the short bank under the original grass mesh. Its adjacent
    # triangles do not share vertices at the corner of the old plinth.
    # Run all strips to the same row of samples to avoid open edges.
    surface = meshes["hsyard"]
    for i in range(49):
        a = 27.72 + i * 0.45
        b = a + 0.45

        def boundary(u, j):
            low = edge(u, 3.3)
            return (u, low + (-28.42 - low) * j / 32)

        for j in range(32):
            patch(
                [
                    boundary(a, j),
                    boundary(b, j),
                    boundary(b, j + 1),
                    boundary(a, j + 1),
                ],
                ("5a753f", "58733e", "5d7542", "58723a", "59703b")[
                    (i * 17 + j * 7 + (i // 2) * j) % 5
                ],
                0.048,
            )
    for i in range(22):
        a = 27.62 + i * 0.425
        b = a + 0.425

        def foot_edge(u):
            return xyz(u, -30.64, height(u, -30.64) + 0.06)

        side.beam(foot_edge(a), foot_edge(b), 0.25, 0.168, "958577")
    surface = meshes["hslane"]
    foot = height(27.53, -30.11) - 0.23
    top = UPPER - 0.035
    side.box(
        xyz(27.53, -30.11, (foot + top) / 2),
        (0.21, 0.92, top - foot),
        "af9689",
        ANGLE,
    )
    # The bays recede into shadow behind two staggered rows of cycles.
    for u in (11.88, 12.93, 14.01, 15.25, 16.67, 17.73, 18.81, 19.93, 21.02, 22.16):
        x, y, _ = xyz(u, 3.14)
        bicycle(
            side,
            x,
            y,
            height(u, 3.14) + 0.093,
            ("37404a", "463f3c", "3d4f51")[int(u) % 3],
            ANGLE + 1.67,
        )
    side.barriers.append(
        (xyz(17.11, 3.12, height(17.11, 3.12) + 0.55), (11.18, 1.84, 1.01), ANGLE)
    )
    # Powder coated bins, freestanding board, planter rims. Keep the direct
    # line from the zebra crossing and the central parking aisle unobstructed.
    for u, v in [(14.9, -4.15), (18.98, -11.38)]:
        h = height(u, v)
        placed(u, v, h + 0.70, 0.76, 0.19, 1.21, "315461", True)
        placed(u, v - 0.107, h + 0.76, 0.681, 0.035, 0.93, "6bb3b9")
        for j in range(4):
            placed(u, v - 0.132, h + 1.02 - 0.112 * j, 0.465, 0.027, 0.046, "eeeae2")
    surface = meshes["hsnorth"]
    # The crossing on the Xiyuan leg ends at the break in the planters.
    for i in range(11):
        a = 2.08 - i * 0.74

        def road(t, a=a):
            return (5.29 - 0.596 * t + 0.803 * a, -23.29 + 0.803 * t + 0.596 * a)

        stripe(road(5.1), road(8.16), 0.381, "e2dfd6", 0.132)
    for u in (2.24, 7.79, 11.08, 14.0, 16.92):
        v = edge(u, 3.32)
        x, y, _ = xyz(u, v)
        planter(
            m, x, y, height(u, v) + 0.087, ANGLE + (0.93 * -1 if u < 5.29 else -0.554)
        )
    for u in (12.28, 13.21, 14.12, 15.1, 17.34, 18.29, 19.23, 20.25, 21.21, 22.11):
        x, y, _ = xyz(u, 1.08)
        bicycle(
            m,
            x,
            y,
            height(u, 1.08) + 0.095,
            ("334349", "433b38", "354f55", "82433b")[int(u) % 4],
            ANGLE + 1.39,
        )
    for u, width in [(13.68, 3.6), (19.76, 5.83)]:
        m.barriers.append(
            (xyz(u, 1.08, height(u, 1.08) + 0.56), (width, 1.83, 1.06), ANGLE)
        )
    for v in (-25.5, -24.5, -23.5, -21.3, -20.24, -19.14):
        x, y, _ = xyz(25, v)
        bicycle(scenes["hslane"], x, y, height(25, v) + 0.09, "353e46", ANGLE + 0.18)
    m.barriers.append(
        (xyz(25, -22.47, height(25, -22.47) + 0.65), (1.88, 7.62, 1.31), ANGLE)
    )


def address(world):
    key = "campus.hs.d15.court"
    x, y, h = xyz(19.7, -8.2, THRESHOLD + 0.043)
    tx, ty, _ = xyz(25, -8.2)
    data = {
        "id": key,
        "name": "华山 15 栋架空层",
        "p": [x, h, -y],
        "tags": ["campus", "entry", "district.huashan"],
        "anchor": {"target": [tx, THRESHOLD + 1.46, -ty], "travel": True},
    }
    world["index"][key] = {
        "pack": "campus.hsroads",
        "file": "tools/gamekit/huashan_court.py",
        "pointer": f"/entities/{len(world['entities'])}",
    }
    world["entities"].append(data)
    plot = next(e for e in world["entities"] if e["id"] == HOST)
    plot["plot"]["base"] = round(THRESHOLD, 3)
    plot["p"][1] = round(THRESHOLD, 3)
