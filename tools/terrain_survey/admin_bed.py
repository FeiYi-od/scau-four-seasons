# SPDX-License-Identifier: GPL-3.0-only
"""Give the administration drives and central stone their authored thickness.

The plan and physical thicknesses come from the four boxes in
src/seasons/places.py#landmarks. The whole forecourt is not a target:
only surfaces under an original wearing course or granite slab are.
"""

from collections import defaultdict

import numpy as np
import shapely as sh
from admin_approaches import KERB, ROAD, plan, swept_faces
from admin_drive import collect
from admin_joints import match_cuts
from garden_walk import X, Z, up
from inlay import recess
from survey import ROOT, read

# The two original drives, joining street and the last eleven arc sections
# sit on these exact pages. Retain the stairs and all road and wall vertices.
PAGES = {
    "c10edcb156120466": [9, 11, 20],
    "fb7d6d8e144dfdd6": [5, 16, 22, 23],
    "bb47686de87be47c": [10, 14, 21, 25, 36, 38],
    "2f0117155162c7ae": [9, 13, 25, 29, 40, 43, 54, 56],
    "b812104ac1b0d16b": [5, 9, 15, 19],
}
PAVING = {0xAEAA9900, 0xAEAA9964, 0xAEAA9965, 0xAEAA9966, 0xAEAA9967, 0xB5AD9900, 0x797B7705}


def footprints():
    # One bed under the union. Do not excavate twice where the ramp,
    # the cross street and a longitudinal slab meet. Leave 8–10 mm of
    # overlap to cover the end of each cut on the 2 mm lattice.
    street = [sh.box(X - 69.492, Z + 28.508, X + 69.492, Z + 35.292)]
    for sign in (-1, 1):
        street.append(sh.box(X + 63 * sign - 2.992, Z - 32.492, X + 63 * sign + 2.992, Z + 32.492))
        ring = [plan(sign, j, -2.99) for j in range(21, 33)] + [
            plan(sign, j, 2.99) for j in range(32, 20, -1)
        ]
        street.append(sh.Polygon(ring))
    # 70 mm is the thinner of the original two road sections. At the
    # central crossing only asphalt is under the 97 mm granite slab.
    return [
        (sh.union_all(street), PAVING, 0.070),
        (sh.box(X - 11.34, Z + 28.40, X + 11.54, Z + 35.41), {0x72757505}, 0.097),
    ]


def carve(site):
    output = defaultdict(list)
    pads = footprints()
    corners = np.memmap(site.capture / "corners.bin", dtype="u1", mode="r", shape=(len(site.faces), 12))
    for page, keys in PAGES.items():
        for chunk in sorted(keys):
            i = site.index[page, chunk]
            span = site.rows(i)
            a = site.faces[span]
            face = a["p"].astype(float)
            swatch = a["ink"].copy().view(">u4").ravel()
            norm = up(face)
            _, x, _, z, q, _, tinted = site.frames[i]
            if tinted or q > 0.002:
                continue
            minp = face.min(1)
            maxp = face.max(1)
            for shape, pool, depth in pads:
                x0, z0, x1, z1 = shape.bounds
                profile = sh.transform(shape, lambda xy, x=x, z=z, q=q: np.rint((xy - [x, z]) / q))
                local = (
                    (minp[:, 0] < x1)
                    & (minp[:, 2] < z1)
                    & (maxp[:, 0] > x0)
                    & (maxp[:, 2] > z0)
                    & (maxp[:, 1] < -0.85)
                    & (minp[:, 1] > -3.35)
                    & (abs(norm) > 0.00001)
                    & np.isin(swatch, list(pool))
                )
                for f in np.flatnonzero(local):
                    k = span.start + f
                    old, ink = site.sample(i, k)
                    source = np.array(old).reshape(3, 3)
                    fitted = recess(source, profile, round(depth / q))
                    if fitted is None:
                        continue
                    paint = corners[k].tolist()
                    if paint[:4] != ink or not all(
                        paint[r : r + 3] == ink[:3]
                        and (
                            paint[r + 3] == ink[3]
                            or (
                                ink[:3] == [174, 170, 153]
                                and 100 <= ink[3] <= 103
                                and 100 <= paint[r + 3] <= 103
                            )
                        )
                        for r in (4, 8)
                    ):
                        raise ValueError("mixed apron pixels")
                    output[i].append((int(site.ids[k]), paint, old, fitted.ravel().tolist()))
    match_cuts(site, output)
    return output


def panel(rows):
    """Group equal paint including all three blending weights. Retain the
    exact old and replacement vertices in one check per WSP fragment."""
    colours = defaultdict(list)
    value = 2166136261
    for index, paint, old, new in sorted(rows):
        colour = int.from_bytes(bytes(paint[:4] + paint[7::4]), "big")
        colours[colour].append(index)
        for n in [index, *paint, *old, len(new), *new]:
            value = ((value ^ n) * 16777619) & 0xFFFFFFFF
    return [value, [[v, ids] for v, ids in colours.items()]]


def install(site, fans):
    return append_panels(site, fans, carve(site))


def append_panels(site, fans, panels):
    """Preserve paired child ordinals under each original pavement face."""
    table = {(row[0], row[1]): row for row in fans}
    marks = []
    for i, rows in panels.items():
        key, part, tier, fragment, size, _ = site.blocks[i]
        item = table.get((key, part))
        if item is None:
            item = [key, part, fragment, size, site.frames[i][5], 0, [], []]
            fans.append(item)
        used = {t // 8 for t in item[6]} | {t[0] for t in item[7]}
        if item[2:5] != [fragment, size, site.frames[i][5]] or tier > 1:
            raise ValueError(f"unexpected apron slot {key}/{part}")
        for index, _, old, patch in sorted(rows):
            if index in used or index >= size:
                raise ValueError(f"duplicate apron source {key}/{part}/{index}")
            item[7].append([index, old, patch])
            item[5] += len(patch) // 9 - 1
            used.add(index)
        item[7].sort()
        marks.append([key, part, fragment, size, *panel(rows)])
    return marks


def coverage(site):
    """Collect the complete upper courses, including unchanged ramp toes.
    Coarse pages already stream as terrain. No extra slab or mesh is built.
    """
    keep = set()
    for colour in (ROAD, KERB):
        blocks, _, faces = swept_faces(site, colour)
        # Keep the outer stone return in L1. L2 contains both thin kerb
        # returns and genuine triangles of asphalt; only the latter close holes.
        keep.update(blocks[abs(up(faces)) > 1e-5] if colour == ROAD else blocks)
    _, (indices, deck), _ = collect(site)
    keep.update(np.searchsorted(site.start, indices[up(deck) > 1e-5], side="right") - 1)
    # Authored 139 x 6.8 m transverse box, split dyadically, with the
    # 22.9 m centre already covered by a different 97 mm stone box.
    area = 0
    for i, (page, _, _, _, _, _) in enumerate(site.blocks):
        if page not in PAGES:
            continue
        rows = site.faces[site.rows(i)]
        match = rows[np.all(rows["ink"] == ROAD, axis=1)]
        if not len(match):
            continue
        p = match["p"].astype(float)
        u = p[:, :, 0] - X
        v = p[:, :, 2] - (Z + 31.9)
        station = v * (256 / 6.8)
        active = (
            (abs(u) < 69.503).all(1)
            & (abs(v) < 3.403).all(1)
            & (abs(station - np.rint(station)).max(1) < 0.062)
            & (up(p) > 1e-5)
        )
        if active.any():
            area += float(up(p[active]).sum() / 2)
            keep.add(i)
    if abs(area - 139 * 6.8) > 0.15:
        raise ValueError(f"changed cross street coverage {area}")
    groups = defaultdict(list)
    for i in sorted(keep):
        page, chunk, level, fragment, n, _ = site.blocks[i]
        if level:
            groups[page].append([chunk, level, fragment, n])
    return {page: sorted(entries) for page, entries in sorted(groups.items())}


def passage(site, fans):
    from admin_stone import fit

    # Verify the unmodified drive inset before joining its one shared
    # passage corner. The supplemental index stores only the new parents
    # and one combined stamp per block, never a second set of coordinates.
    beds = carve(site)
    prior = [[*site.blocks[i][:2], *site.blocks[i][3:5], *panel(rows)] for i, rows in beds.items()]
    if prior != read(ROOT / "engine/src/content/adminBed.json"):
        raise ValueError("stale administration paving or changed substrate")
    extra = fit(site, beds)
    result = [[*site.blocks[i][:2], *site.blocks[i][3:5], panel(beds[i])[0], panel(rows)[1]]
              for i, rows in extra.items()]
    append_panels(site, fans, beds)
    return result


def verify(site, fans):
    if passage(site, fans) != read(ROOT / "engine/src/content/adminStone.json"):
        raise ValueError("stale administration east flagstones")
    if coverage(site) != read(ROOT / "engine/src/content/adminCourses.json"):
        raise ValueError("different administration LOD or wearing course")


if __name__ == "__main__":
    import argparse
    import json
    from pathlib import Path

    from entrance_bake import Passage

    parser = argparse.ArgumentParser(
        description="Print the reviewed paint/vertex index from a pre-fan capture."
    )
    parser.add_argument("mesh", type=Path)
    parser.add_argument("--courses", action="store_true", help="print the source LOD cohort instead")
    parser.add_argument("--east", action="store_true", help="print the signed east passage supplement")
    args = parser.parse_args()
    sample = Passage(args.mesh)
    index = coverage(sample) if args.courses else passage(sample, []) if args.east else install(sample, [])
    print(json.dumps(index, separators=(",", ":")))
