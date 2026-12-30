# SPDX-License-Identifier: MIT
"""Rebuild the exposed banks of Qilin and the Poyang Road tributary.
The visible WSP sheet and the dry bank have independent tessellations.
Use their actual ordered boundary edges; never infer the bank from a grid.
"""
import argparse
import collections
import json
import math
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
TARGET = ROOT / "src/view/grounds/channel.json"
TRI = np.dtype([("face", "<u4"), ("ink", "u1", (4,)), ("p", "<f4", (3, 3))])
SOIL = {(153, 183, 97, 4), (137, 147, 111, 9)}
ROAD = {(121, 123, 119, 5), (181, 173, 153, 0)}


def load(source, rect=(850, -720, 1247, -204), materials=SOIL | ROAD):
    def read(key):
        return json.loads((source / (key + ".json")).read_text())

    meta = read("capture")
    if not meta.get("authoringWorld") or tuple(meta["rect"]) != rect:
        raise ValueError("expected an assembled channel survey")
    blocks = read("visible")
    frames = read("fragment-frames")["frames"]
    rows = np.fromfile(source / "visible.bin", TRI)
    if len(blocks) != len(frames) or sum(b[5] for b in blocks) != len(rows):
        raise ValueError("truncated survey")
    land, wet = {}, {}
    offset = 0
    for (page, chunk, level, base, count, size), (_, x, y, z, q) in zip(blocks, frames):
        group = rows[offset:offset + size]
        offset += size
        if level > 1:
            continue
        # A second run may include our children, identified by the original
        # water parent. Only the immutable sheet supplies a perimeter.
        sheets = set(group["face"][group["ink"][:, 3] == 3])
        for face, ink, p in group:
            colour = tuple(map(int, ink))
            water = colour[3] == 3
            if not water and (face in sheets or colour not in materials):
                continue
            origin = np.array([x, y, z])
            xyz = origin + np.rint((p - origin) / q) * q
            a, b, c = xyz
            if abs(np.cross(b - a, c - a)[1]) < .001:
                continue
            vertices = tuple(tuple(map(float, v)) for v in xyz.round(4))
            for i, u in enumerate(vertices):
                v = vertices[(i + 1) % 3]
                key = tuple(sorted((u[::2], v[::2])))
                dest = wet if water else land
                dest.setdefault(key, []).append((u, v, (page, chunk, base, count, x, y, z, q),
                                                  int(face), i, colour))
    return meta, wet, land


def boundary(edges):
    return [v[0] for v in edges.values() if len(v) == 1]


def join(blocks, parent, other):
    """A shared XZ edge with different heights, recorded in the parent's frame."""
    a, b, (page, chunk, base, count, _, _, _, q), face, side, colour = parent
    d, c = other[:2]
    if a[::2] != c[::2] or b[::2] != d[::2]:
        raise ValueError("not an opposite edge")
    offsets = [(c[1] - a[1]) / q, (d[1] - b[1]) / q]
    if (offsets[0] * offsets[1] < 0 or max(map(abs, offsets)) < 1.5 or
            any(abs(k - round(k)) > 1e-5 for k in offsets)):
        raise ValueError("unrepresentable return")
    part = blocks[page][str(chunk)]
    if part["frame"] != [base, count, q]:
        raise ValueError("stale return frame")
    part.setdefault("joins", []).append([face * 3 + side, colour[3], *map(round, offsets)])


def trace(a, b, dry):
    """Require a complete one-way chain of dry segments between both wet
    endpoints. The decimetre source grid may round its interior splits. The largest measured
    departure is 159.48 mm on 08e1ef218b18cc3d, fragments 18 and 19."""
    dx, dz = b[0] - a[0], b[2] - a[2]
    length = math.hypot(dx, dz)

    def station(p):
        return ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / length**2

    def distance(p):
        return abs((p[0] - a[0]) * dz - (p[2] - a[2]) * dx) / length

    next_edges = collections.defaultdict(list)
    for l, r, ref, face, side, colour in dry:
        u, v = station(l), station(r)
        if u > v:
            u, v, l, r = v, u, r, l
        if u < -1e-6 or v > 1.000001 or u == v or max(distance(l), distance(r)) > .160:
            continue
        next_edges[l[::2]].append((l, r, u, v, ref, face, side, colour))
    here = a[::2]
    while here != b[::2]:
        if len(next_edges[here]) != 1:
            raise ValueError(("ambiguous or incomplete dry boundary", here, a, b))
        row = next_edges[here][0]
        here = row[1][::2]
        yield row


def cuts(bridges):
    # Ordered at the actual approach in road coordinates. End pavers
    # continue under the steel parapets, beyond the road's wearing course.
    def chain(page, chunk, ids):
        result = []
        for num in ids:
            [(a, b, ink)] = [(a, b, coat[3]) for a, b, ref, f, _, coat in bridges
                             if ref[0] == page and ref[1] == chunk and f == abs(num)]
            if num < 0:
                a, b = b, a
            if result and (result[-1][::2] != a[::2] or abs(result[-1][1] - a[1]) > .012):
                raise ValueError("disconnected approach")
            if not result:
                result.append(a)
            elif ink == 5:
                # The paver stands 3–7 mm above the adjacent asphalt.
                # Match the road cut at the joint, or the gap tapers
                # across the entire lane and reveals the water underneath.
                result[-1] = a
            result.append(b)
        return [list(p) for p in result]

    west = chain("99b0259b1297729e", 1, [47, 80, 79])
    east = chain("99b0259b1297729e", 1, [-58, -77, -55])
    south = chain("ee361a7a7d8d44b5", 16, [44, 135, 134, 140, 56])
    north = chain("f2ae2015d07781e6", 1, [-94, -165, -166])
    north.append(chain("f2ae2015d07781e6", 3, [-41])[1])
    return {"694564812": [west, east], "896046315": [south, north]}


def waterline(meta, wet, body_id):
    """Return the nearest representable point inside the live water column.
    The body stores tenths of a millimetre, while the WSP frame stores one
    or two mm. Independent rounding can leave a ray through the joint.
    """
    basins = json.loads((ROOT / "content/campus/hydrology.json").read_text())
    [body] = [b for b in basins if b["id"] == body_id]
    if body["source"]["rev"] != meta["source"] or body.get("yaw"):
        raise ValueError("stale channel " + body_id)
    world = np.array(body["water"]["faces"]) + body["p"]
    # Match both the physical query and the float32 sheet in the renderer.
    a, b, c = np.stack((world, world.astype("f4"))).transpose(2, 0, 1, 3)
    e, f = b - a, c - a
    det = e[:, :, 0] * f[:, :, 2] - e[:, :, 2] * f[:, :, 0]
    if np.any(np.abs(det) < 1e-9):
        raise ValueError("degenerate water face")

    def levels(x, z):
        u, v = x - a[:, :, 0], z - a[:, :, 2]
        s = (u * f[:, :, 2] - v * f[:, :, 0]) / det
        t = (v * e[:, :, 0] - u * e[:, :, 2]) / det
        inside = (s >= -1e-10) & (t >= -1e-10) & (s + t <= 1 + 1e-10)
        if inside.any(axis=1).all():
            ys = a[:, :, 1] + s * e[:, :, 1] + t * f[:, :, 1]
            return np.where(inside, ys, -np.inf).max(axis=1)

    # A corner shared by two WSP frames must belong to both lattices.
    scales = collections.defaultdict(float)
    for l, r, ref, *_ in wet:
        for p in (l, r):
            scales[p[::2]] = max(scales[p[::2]], ref[-1])

    def contact(p, dry, step):
        q = scales.get(tuple(p[::2]), step)
        i, j = round(p[0] / q), round(p[2] / q)
        nearby = [((i + u) * q, (j + v) * q) for u in (-1, 0, 1) for v in (-1, 0, 1)]
        for x, z in sorted(nearby, key=lambda v: math.dist(v, p[::2])):
            h = levels(x, z)
            if h is not None and max(abs(h - p[1])) < .002:
                # Quantise toward the meeting of the two surfaces. The
                # final edge must touch the water from above or below.
                y = math.ceil(max(h) / q) if p[1] > dry[1] else math.floor(min(h) / q)
                if max(abs(h - y * q)) < .002 - 1e-8:
                    return [x, y * q, z]
        raise ValueError(("no water contact on this lattice", p))
    return contact


def banks(meta, wet, dry, body):
    contact = waterline(meta, wet, body)
    blocks, bridges = {}, []
    perimeter = collections.Counter()
    for a, b, ref, face, corner, _ in wet:
        page, chunk, base, count, x, y, z, q = ref
        perimeter[a[::2]] += 1
        perimeter[b[::2]] += 1
        if q not in (.001, .002):
            raise ValueError("unexpected water lattice")
        part = blocks.setdefault(page, {}).setdefault(str(chunk), {"frame": [base, count, q], "edges": []})

        def local(p):
            coords = [round((v - o) / q) for v, o in zip(p, (x, y, z))]
            if max(map(abs, coords)) > 32767:
                raise ValueError("bank outside fragment")
            return coords

        def section(pt, t):
            level = a[1] + t * (b[1] - a[1])
            if abs(level - pt[1]) > 3.9:
                raise ValueError("unverified bank height")
            return [(1 - t) * l + t * r for l, r in zip(a, b)]

        for l, r, u, v, dry_ref, f, j, coat in trace(a, b, dry):
            c, d = section(l, u), section(r, v)
            # Split at a change of sign. A quad spanning both heights would
            # be a bow tie when the surveyed ground crosses the water.
            dl, dr = l[1] - c[1], r[1] - d[1]
            c, d = contact(c, l, q), contact(d, r, q)
            if abs(dl) < 1e-9 or abs(dr) < 1e-9:
                # At the quay the water and land share a single quantised
                # point. Divide only the non-zero end of this taper.
                if abs(dl) < 1e-9:
                    tip, high, low = l, r, d
                    dl = dr
                else:
                    tip, high, low = r, l, c
                    dr = dl
                m = tuple((a + b) / 2 for a, b in zip(high, low))
                points = [tip, high, m, tip, m, low]
            elif dl * dr < 0:
                t = dl / (dl - dr)
                m = tuple(x + (y - x) * t for x, y in zip(l, r))
                w = section(m, u + t * (v - u))
                if local(m) == local(w):
                    points = [l, m, c, m, r, d]
                else:
                    points = [l, m, c, m, w, c, m, r, w, r, d, w]
            else:
                points = [l, r, c, r, d, c]
            triangles = np.array([local(p) for p in points]).reshape(-1, 3, 3)
            for ta, tb, tc in triangles:
                if not np.any(np.cross(tb - ta, tc - ta)):
                    raise ValueError("collapsed bank face")
            patch = triangles.ravel().tolist()
            # Record the surveyed gradient on both ends. An edge crossing
            # the waterline can have a different finish on either half.
            flags = int(coat in ROAD) | (2 if dl < 0 else 0) | (4 if dr < 0 else 0)
            part["edges"].append([3 * face + corner, flags, *patch])
            if coat in ROAD:
                bridges.append((l, r, dry_ref, f, j, coat))
    ends = sorted(p for p, count in perimeter.items() if count != 2)
    return blocks, bridges, ends


def survey(source):
    meta, water, land = load(source)
    # Both banks from the WSP seam before the north-west bend to the
    # last section before the 7 m rise east of the two bridges.
    wet = [s for s in boundary(water)
           if all(862 <= p[0] <= 1230 and -700 <= p[2] <= -229 for p in s[:2])]
    blocks, bridges, ends = banks(meta, wet, boundary(land), "campus.water.p960.m577")
    if ends != [(862, -699.5), (862, -684.6), (1230, -248.3), (1230, -229)]:
        raise ValueError("disconnected bank")
    if sum(len(b["edges"]) for page in blocks.values() for b in page.values()) != 325:
        raise ValueError("incomplete bank survey")
    # This tapered abutment is below the bridge support at the wet end.
    # It belongs to the bank, not to the walkable surface 2.653 m above.
    edge = land[((1041, -382.5), (1046, -384.8))]
    [grass] = [r for r in edge if r[2][:2] == ("f2ae2015d07781e6", 4) and r[3] == 3]
    [stone] = [r for r in edge if r[2][:2] == ("99b0259b1297729e", 1) and r[3] == 57]
    if len(edge) != 2 or grass[5] not in SOIL or stone[5] not in ROAD:
        raise ValueError("changed abutment")
    join(blocks, grass, stone)
    return {"geometry": meta["geometry"], "navigation": meta["navigation"],
            "blocks": blocks, "cuts": cuts(bridges)}


def poyang(source):
    # A narrow footpath crosses the stream in the south. Never substitute
    # the road deck or its piers for either of the original dry banks.
    path = (170, 148, 122, 0)
    stream, lake = (81, 127, 119, 3), (70, 127, 126, 3)
    meta, water, land = load(source, (-380, 278, -320, 362), SOIL | {path})
    wet = [row for row in boundary(water) if row[5] == stream and
           all(295.5 <= p[2] <= 354.5 for p in row[:2])]
    blocks, _, ends = banks(meta, wet, boundary(land), "campus.water.m304.p276")
    if ends != [(-358.6, 354.5), (-356.3, 354.5), (-346.4, 295.5), (-344.1, 295.6)]:
        raise ValueError("disconnected tributary")
    # At each end of the channel the overlapping XZ boundaries belong
    # to different levels on one water body. Keep the original lake walls
    # untouched and close the 490 mm drops at the actual water edges.
    count = 0
    for pair in water.values():
        if len(pair) != 2 or {r[5] for r in pair} != {stream, lake}:
            continue
        high, low = sorted(pair, key=lambda r: -r[0][1])
        if high[5] != stream or any(abs(a[1] - b[1] - .49) > 1e-6
                                    for a, b in zip(high[:2], reversed(low[:2]))):
            raise ValueError("changed outlet height")
        join(blocks, high, low)
        count += 1
    if count != 5 or sum(len(b["edges"]) for p in blocks.values() for b in p.values()) != 30:
        raise ValueError("incomplete tributary")
    return {"geometry": meta["geometry"], "navigation": meta["navigation"], "blocks": blocks}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--poyang", action="store_true")
    args = parser.parse_args()
    plan = poyang(args.source) if args.poyang else survey(args.source)
    target = TARGET.with_name("tributary.json") if args.poyang else TARGET
    rows = [row for page in plan["blocks"].values() for b in page.values() for row in b["edges"]]
    joins = sum(len(b.get("joins", [])) for p in plan["blocks"].values() for b in p.values())
    print(len(rows), "connected banks,", joins, "returns,",
          sum((len(a) - 2) // 9 for a in rows) + 2 * joins, "triangles")
    if args.out:
        with args.out.open("x") as f:
            f.write(json.dumps(plan, separators=(",", ":")) + "\n")
    elif plan != json.loads(target.read_text()):
        raise ValueError("stale bank geometry")


if __name__ == "__main__":
    main()
