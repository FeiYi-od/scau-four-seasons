# SPDX-License-Identifier: MIT
"""Reproduce the apron and verge joints of Taishan residence 5.

From engine/ run sitefit/capture.ts DIR 880 594 964 651 .25 --source-road.
The owner is upstream of the signed terrain: compare the result against both
the unmounted and installed captures. Do not relax the gate reservation.
"""

import argparse
import itertools
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from fixed import read, require
from parcel_grades import digest, encode
from section import Section

OUTPUT = Path("src/view/grounds/huijingJoints.json")
# WSP fragment anchors. World integers below are half-millimetres so that
# both the 2 mm grass bed and 0.5 mm stone course can be compared exactly.
BED, STONE = "e512b5dab0f3f215", "27fe6202f080cf85"
SOUTH = (BED, 14, 0, 18423)
CORNER = (BED, 18, 0, 20756)
WALK = (STONE, 25, 1, 2083)
ROAD = ("ebaa24b3cd0f89a1", 4, 0, 393)
EDGE = ("4994b49318e1c0f6", 5, 1, 43)
RETURNS = [
    WALK,
    (STONE, 39, 1, 3322),
    (STONE, 59, 1, 5129),
    ROAD,
    (EDGE[0], 2, 1, 16),
    (EDGE[0], 4, 1, 35),
    EDGE,
]
EAST = [(BED, 12, 0, 15832), (STONE, 49, 1, 4408), (STONE, 54, 1, 4485)]
STAMP = "4ae409511a712bae2aafea538d4495602d93af56e0ea0ad966638496d672d78d"


def area(tri):
    a, b, c = tri
    return (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])


def splice(tri, knots):
    """Fan an edge through the actual opposite vertices, never an extrapolation."""
    result = [tri]
    for axis, level, controls in knots:
        for at, v in sorted(controls.items()):
            for i, face in enumerate(result):
                for j in range(3):
                    a, b, c = face[j:] + face[:j]
                    if a[axis] != level or b[axis] != level:
                        continue
                    low, high = a[2 - axis], b[2 - axis]
                    if not min(low, high) < at < max(low, high):
                        continue
                    expected = a[1] + (b[1] - a[1]) * (at - low) / (high - low)
                    require(abs(expected - v[1]) <= 32, "Unreviewed verge step")
                    result[i : i + 1] = [[a, v, c], [v, b, c]]
                    break
                else:
                    continue
                break
    require(
        all(area(t) > 0 for t in result) and sum(map(area, result)) == area(tri), "Flipped or lost surface"
    )
    return result


def southern(rows):
    # Two sides of each boundary have different samples of the same slope.
    # Endpoints stay in place. The union of sample positions belongs to both.
    lines = [(0, 915, 628.5, 633), (0, 921, 628.5, 633), (2, 633, 915, 921)]
    pieces, knots = {}, []
    for axis, level, lo, hi in lines:
        fixed, low, high = (round(v * 2000) for v in (level, lo, hi))
        points = {}
        for (_, paint), tri in rows.items():
            if paint != "99b76104" or area(tri) <= 0:
                continue
            for v in tri:
                idx = v[2 - axis]
                if v[axis] == fixed and low <= idx <= high:
                    require(points.setdefault(idx, v) == v, "Distinct levels at a grass seam")
        knots.append((axis, fixed, points))
    borders = Counter()
    for (face, paint), tri in rows.items():
        if paint != "99b76104" or area(tri) <= 0:
            continue
        parts = splice(tri, knots)
        if len(parts) > 1:
            pieces[face] = parts
        for t in parts:
            for a, b in zip(t, t[1:] + t[:1], strict=True):
                for axis, fixed, points in knots:
                    k = 2 - axis
                    if a[axis] == b[axis] == fixed and a[k] in points and b[k] in points:
                        borders[a, b] += 1
    for axis, fixed, points in knots:
        order = [points[k] for k in sorted(points)]
        # The two outer corners at the north end land on masonry. Only the
        # remaining intervals have lawn on both sides of the boundary.
        for j, (a, b) in enumerate(itertools.pairwise(order)):
            if axis == 0 and j == 0:
                continue
            require(borders[a, b] == borders[b, a] == 1, "Unpaired grass segment")
    require(len(pieces) == 27 and sum(len(p) - 1 for p in pieces.values()) == 31, "Changed lawn boundary")
    return pieces


def eastern(groups):
    # Fine stones meet a tree-root fan and asphalt. Keep the actual grass
    # vertices, then prefer the low-detail stone where there is no grass.
    levels = defaultdict(list)
    records = []
    for key, rows in groups.items():
        for (face, paint), tri in rows.items():
            if area(tri) <= 0 or paint not in ("99b76104", "b5ad9900", "797b7705", "aa947a00"):
                continue
            records.append(tri)
            for x, y, z in tri:
                levels[x, z].append((key[2], paint != "99b76104", paint != "b5ad9900", y))

    # Start on the east approach. A corner of the return path can belong to
    # multiple affected triangles. Follow only those shared seams, refusing
    # new levels, different slopes or changes beyond the surveyed turn.
    pending = {
        (x, z)
        for (x, z), corners in levels.items()
        if 1907400 <= x <= 1912800 and 1210000 <= z <= 1237800 and len({v[3] for v in corners}) > 1
    }
    common = {}
    while pending:
        for x, z in pending:
            require(1907400 <= x <= 1917200 and 1210000 <= z <= 1239000, "Unsurveyed return path")
            corners = levels[x, z]
            heights = {row[3] for row in corners}
            require(max(heights) - min(heights) <= 12 and min(corners)[0] == 0, "Unreviewed east grade")
            common[x, z] = min(corners)[3]
        touched = defaultdict(set)
        for tri in records:
            if any(common.get((x, z), y) != y for x, y, z in tri):
                for x, y, z in tri:
                    if (x, z) not in common:
                        touched[x, z].add(y)
        pending = {k for k, ys in touched.items() if len(ys) > 1}
    require(len(common) == 17, "Changed east approach")
    updates = {}
    for key, rows in groups.items():
        faces = {}
        for (i, paint), tri in rows.items():
            merged = [(x, common.get((x, z), y), z) for x, y, z in tri]
            if tri != merged:
                require(
                    paint != "99b76104"
                    and area(tri) > 0
                    and max(abs(a[1] - b[1]) for a, b in zip(tri, merged, strict=True)) <= 12,
                    "Do not move trees, walls or unseen crossings",
                )
                faces[i] = [merged]
        updates[key] = faces
    return updates


def returns(inputs, edits):
    """Close the same joints outside the original 16:10 viewport.

    Use the road and paving knots on the source lattice. Never round a
    lawn, stair or upright onto a nearby road just because their XZ agrees.
    """
    paving, asphalt = "b5ad9900", "797b7705"

    def control_height(key, colour, x, z):
        levels = {
            h
            for (_, ink), tri in inputs[key].items()
            if ink == colour and area(tri) > 0
            for u, h, v in tri
            if x == u and z == v
        }
        require(len(levels) == 1, "Ambiguous approach junction")
        return levels.pop()

    # Full-width returns in the two signed fragments. Compare both ends
    # of each incident paving triangle, including those on the next page.
    # Work on integer source samples: L0, asphalt, then coarsest lattice.
    def band(x, z):
        if 1919400 <= x <= 1920400 and 1198200 <= z <= 1219000:
            return "east"
        if 1839000 <= x <= 1908000 and 1270400 <= z <= 1272400:
            return "walk"
        if 1850600 <= x <= 1908000 and 1282200 <= z <= 1283200:
            return "road"

    samples = defaultdict(set)
    for key, rows in inputs.items():
        for (_, ink), tri in rows.items():
            if ink not in (paving, asphalt) or area(tri) <= 0:
                continue
            for x, y, z in tri:
                if band(x, z):
                    samples[x, z].add((key[2], ink != asphalt, key not in (SOUTH, EAST[0]), y))

    levels = {}
    for (x, z), choices in samples.items():
        if len({k[3] for k in choices}) < 2:
            continue
        control = min(choices)
        require(control[0] == 0, "Missing primary road or paving control")
        levels[x, z] = control[3]
    # End of the approach where the primary brick meets another L0
    # fragment. The shared corner is already used by an adjacent tree bed.
    levels[1919600, 1229400] = control_height(CORNER, paving, 1919600, 1229400)
    # This sample exists only on the asphalt side of the T junction.
    levels[1890800, 1282200] = control_height(ROAD, asphalt, 1890800, 1282200)
    levels[1895600, 1283600] = control_height(ROAD, paving, 1895600, 1283600)
    signed = digest(encode(sorted((x, z, y) for (x, z), y in levels.items())))
    require(
        signed == "8eccb2ab31cced5aa60a5ed7331682aaa9f199ed99a3336ed749b73167b6874d",
        "Changed kerb or road datum " + signed,
    )

    for key in [*EAST, CORNER, SOUTH, *RETURNS]:
        pieces = edits.setdefault(key, {})
        for (face, ink), tri in inputs[key].items():
            if ink not in (paving, asphalt) or area(tri) <= 0:
                continue
            changed = [(x, levels.get((x, z), y), z) for x, y, z in tri]
            if changed == tri:
                continue
            require(
                face not in pieces and max(abs(a[1] - b[1]) for a, b in zip(tri, changed, strict=True)) <= 14,
                "Different road repair or unreviewed height",
            )
            pieces[face] = [changed]
    # The asphalt has two edges over the same span as a single long paving
    # edge. Split the latter at the original road sample; no overlapping cap.
    x, z = 1890800, 1282200
    parts = splice(edits[ROAD][160][0], [(2, z, {x: (x, levels[x, z], z)})])
    require(len(parts) == 2, "Expected a transverse seam")
    edits[ROAD][160] = parts


def porch_lip(rows):
    """Bring the masonry edge through the two real grass corners at X=921.

    The old long edge crossed the lawn west of the joint but missed it
    to the east. Keep the last exact 2 mm station west of the crossing.
    Return the new boundary to the grass where the two levels diverge.
    """
    native = [[i, ink, p] for (i, ink), p in sorted(rows.items()) if i in (47, 313, 315, 1156)]
    require(digest(encode(native)) == "93e39e85e649be3554ba048495a47745e4da0de74a2c4b2dd56c92debf5a5f7d",
            "Changed warm stone or adjacent turf at the southern door")
    a, b, c = slab = rows[47, "aeaa9900"]
    p = rows[315, "99b76104"][0]
    lower, knot, _ = rows[1156, "99b76104"]
    n = int(np.gcd((b[0] - a[0]) // 4, (a[2] - b[2]) // 4))
    at = (p[0] - a[0]) * n // (b[0] - a[0])
    west = tuple(4 * round((u * (n - at) + v * at) / (4 * n)) for u, v in zip(a, b, strict=True))
    require(west[0] < p[0] == knot[0] and area([a, west, b]) == 0
            and all(area([u, v, west]) >= 0 for u, v in itertools.pairwise(
                [*rows[313, "99b76104"], rows[313, "99b76104"][0]])), "Uncovered west lip")
    parts = [[a, west, c], [west, p, c], [p, b, c], [p, knot, b], [b, lower, knot]]
    # Lose 0.001077551 m² over the existing lawn, gain 0.002677551 m²
    # in the aperture. The fifth triangle closes only the 36 mm step.
    require(all(area(t) > 0 for t in parts[:4]) and area(parts[4]) == 0
            and b[1] - lower[1] == 72 and sum(map(area, parts)) == area(slab) + 12800,
            "Changed southern door footprint")
    # Follow the continuous 36–56 mm lip to its last exact reversed pair.
    pair = [[i, ink, q] for (i, ink), q in sorted(rows.items()) if i in (8, 9, 11, 48, 53, 54)]
    require(digest(encode(pair)) == "748d0e7e523b8bad5e1a5d14a57367ba9f681eef6d6c1b68aa63410c5b3fe0a7",
            "Changed stair return at the east corner")
    result = {47: parts}
    for paving, grass, drop in ((48, 11, 112), (53, 9, 104), (54, 8, 92)):
        stone = rows[paving, "aeaa9900"]
        far, start, _ = rows[grass, "99b76104"]
        corner = stone[1]
        require(stone[0] == b and start == lower and far[::2] == corner[::2]
                and corner[1] - far[1] == drop, "Detached stair return")
        result[paving] = [stone, [b, far, lower], [corner, far, b]]
        b, lower = corner, far
    # The last two paving courses have graded corner ink. Their original
    # triangles must stay in place. Bind the returns to the grass instead.
    end = [[i, ink, q] for (i, ink), q in sorted(rows.items()) if i in (6, 7, 55, 56)]
    require(digest(encode(end)) == "20fb864957f0ac97f4b9e258edb02b614eb8bd6d8b861f27c1693b83e067b878",
            "Changed end of the southern course")
    for paving, ink, grass, drop in ((55, "aeaa9964", 7, 80), (56, "aeaa9966", 6, 64)):
        start, corner, _ = rows[paving, ink]
        lawn = rows[grass, "99b76104"]
        far = lawn[0]
        require(start == b and lawn[1] == lower and far[::2] == corner[::2]
                and corner[1] - far[1] == drop, "Detached grass return")
        result[grass] = [lawn, [b, far, lower], [corner, far, b]]
        b, lower = corner, far
    return result


def bake(folder):
    s = Section(folder)
    meta = read(folder / "fragment-frames.json")
    atlas = read("content/campus/atlas.json")
    geometry = atlas["geometry"]["sha256"]
    require(
        meta["native"]
        and geometry == meta["geometry"] == s.meta["geometry"]
        and atlas["layers"] == s.meta["layers"],
        "Need an installed --source-road capture",
    )
    hashes = {r["path"]: r["sha256"] for r in atlas["layers"]}
    layers = {
        p: hashes[p] for p in ("campus/roadbed.bin.gz", "campus/sitefit.bin.gz", "campus/taishan.bin.gz")
    }
    owners = read("scripts/inspection/library/terrain-owners.json")
    require(
        any(
            r["owner"] == "huijinggate" and BED in r["pages"] and r["bounds"] == [902, 617, 1024, 739]
            for r in owners
        ),
        "Changed gate ownership",
    )
    frames, inputs = {}, {}
    for key in (SOUTH, *EAST, CORNER, *RETURNS):
        (i,) = [i for i, r in enumerate(s.scene) if tuple(r[:4]) == key]
        frames[key] = meta["frames"][i]
        rows = s.tris[s.si == i]
        freq = Counter(rows["face"].tolist())
        mesh = np.rint(rows["p"].astype(float) * 2000).astype(int)
        inputs[key] = {
            (int(row["face"]), bytes(row["ink"]).hex()): list(map(tuple, tri.tolist()))
            for row, tri in zip(rows, mesh, strict=True)
            if freq[int(row["face"])] == 1
        }
        # Tree fans with several children are controls, never new panel owners.
        for j, (row, tri) in enumerate(zip(rows, mesh, strict=True)):
            if freq[int(row["face"])] > 1:
                inputs[key][-j - 1, bytes(row["ink"]).hex()] = list(map(tuple, tri.tolist()))
    edits = {SOUTH: southern(inputs[SOUTH]), **eastern({key: inputs[key] for key in EAST})}

    returns(inputs, edits)

    def chunk(key, panels_by_face=None):
        if panels_by_face is None:
            panels_by_face = edits[key]
        page, index, *_ = key
        frame = frames[key]
        _, x, y, z, q = frame

        def coordinates(t):
            delta = np.array(t) - np.array([x, y, z]) * 2000
            a = np.rint(delta / (q * 2000)).astype(int)
            require(np.array_equal(a * (q * 2000), delta) and abs(a).max() <= 32767, "Off lattice")
            return a.ravel().tolist()

        panels = []
        for (face, paint), tri in sorted(inputs[key].items()):
            if face not in panels_by_face:
                continue
            require(0 <= face < frame[0], "Never split a planted fan")
            parts = panels_by_face[face]
            # Render storage allocates two children per parent. An odd tail
            # is a zero-area slot at its own vertex, never a skirt or a pick.
            if len(parts) % 2 == 0:
                parts = parts + [[tri[0]] * 3]
            panels.append(
                [face, *coordinates(tri), *bytes.fromhex(paint), *(n for t in parts for n in coordinates(t))]
            )
        require(len(panels) == len(panels_by_face) > 0, "Lost source face")
        return {"page": page, "chunk": index, "frame": frame, "covers": [], "marks": [], "panels": panels}

    rows = []
    for name, way, keys in (
        ("ts5-porch", "853584755.0", [SOUTH, *RETURNS]),
        ("ts5-east", "205493514.0", [*EAST, CORNER]),
    ):
        rows.append(
            {
                "id": name,
                "way": way,
                "geometry": geometry,
                "layers": layers,
                "chunks": [chunk(k) for k in keys],
            }
        )
    before = digest(
        encode(
            [
                [c["page"], c["chunk"], c["frame"], [r[:14] for r in c["panels"]]]
                for item in rows
                for c in item["chunks"]
            ]
        )
    )
    require(before == STAMP, "Recheck original boundary " + before)
    # Preserve the legacy stamp and every existing child ordinal.
    lip = porch_lip(inputs[SOUTH])
    require(not lip.keys() & edits[SOUTH].keys(), "Masonry already assigned")
    for faces in ({47, 48, 53, 54}, {6, 7}):
        batch = chunk(SOUTH, {face: lip[face] for face in faces})
        rows[0]["chunks"][0]["panels"].extend(batch["panels"])
    return encode(rows) + b"\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("capture", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    payload = bake(args.capture)
    if args.out:
        with args.out.open("xb") as f:
            f.write(payload)
    else:
        require(payload == OUTPUT.read_bytes(), "Regenerate gate joints from source")
    print(len(payload), digest(payload))
