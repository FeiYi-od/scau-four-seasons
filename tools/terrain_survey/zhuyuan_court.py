# SPDX-License-Identifier: GPL-3.0-only
"""Recover the bare courtyard left when R80 turned Zhuyuan to the south.

The old stairs, apron and galleries were retired as render and wall spans.
Their 2 m samples survived in surface.bin. Only a column under the removed
top with an independent, still-present bed may be replaced. Project both
in the original WSP, before drape, or the old entrance grades itself.
"""

from hashlib import sha256

import apron_grade
import numpy as np
import shapely as sh
from claims import reservations
from entrance_bake import Passage
from game_relief import ENGINE, packed
from grade_surface import Grade
from ground import header
from lawn_faces import SCALE, Lawn, measure
from survey import read

INDEX = ENGINE / "src/content/zhuyuanCourt.json"
SOURCE = "tools/terrain_survey/zhuyuan_court.py#fit"
PAGE = "cbf5a1c7cd3205a9"
# Complete original turf spans over the incident grid triangles.
SOURCES = {
    ("86a67714ebd0017a", 14): (
        3134,
        [59, 60, 62, 96, 97, 106, 107, 108, 109, 110],
        [],
        "87dac34eb68e26c9914f9ababef889d1328a3b4b78b6e7ebc826acc41dc6a0e0",
    ),
    (PAGE, 1): (
        91,
        [5, 8, 11, 17, 18],
        [],
        "e9e7b850411dd140f62a8eaaf886745bb2e51c8d7be1b6d4dc024c720c9777d6",
    ),
    (PAGE, 8): (
        4179,
        [0, 1, 2, 19, 21, *range(27, 41), *range(42, 47), 48, 51, 52, *range(54, 62)],
        [],
        "a3d6221f247b2d967b143f6cf7cd95b4ca71b1bec61b2584e7857507dcd92cce",
    ),
    (PAGE, 9): (
        4356,
        [30, 32, 33, 34, 35, 36, *range(38, 54), 55, 56, 57, 58, *range(63, 71)],
        [],
        "47837f4ef84afcb1f7ff39fd4fa2f8be7a4df800958b031b27bd0f9e8c0070ed",
    ),
    (PAGE, 16): (
        11493,
        [33, 34, 35, 36, 37, 38, 40, 45, 46, 47, 48, 49, 50, 51],
        [],
        "a2abeaa08b3461b196f093589ddac816a55345d9cefe08548a6451b5a689d491",
    ),
    (PAGE, 17): (
        11673,
        [108],
        [],
        "ed21e775ceea4b6c77d2e3396046e4e719ad82aff5ab9be9b05a32130ff61e91",
    ),
}


def basin(table):
    # The eight low nodes survive in surface.bin under the old planted
    # slope. They are not treads. The reference is the remaining WSP
    # turf, not the top of the removed planting. No >80 cm exception.
    for _, _, old, value, _, _, slot, _ in table["basin"]:
        if not 26 <= value - old <= 70 or table["blocks"][slot] != [PAGE, 8, 4179]:
            raise ValueError("changed Zhuyuan basin")
    return table["basin"]


def retired(model, table):
    if (
        model["site"] != "center-zhuyuan"
        or model["asset"] != "zhuyuan"
        or model["sha256"] != table["asset"]
    ):
        raise ValueError("missing R80 south entrance")
    spans = {(r["page"], r["chunk"], r["fragment"]): r for r in model["render"]}

    def hidden(i, face):
        row = spans.get(tuple(table["blocks"][i]))
        if row is None or not 0 <= face < row["faces"]:
            raise ValueError("changed courtyard source")
        return any(a <= face < a + n for a, n in row["drop"])

    for *_, first, top, last, bed in table["nodes"] + basin(table):
        if not hidden(first, top) or hidden(last, bed):
            raise ValueError("unverified apron replacement")


def controls(site, spec):
    # [x,z,before_cm,after_cm,retired_block,retired_face,bed_block,bed_face].
    # ground-zhuyuan-court.test.ts independently projects every pair from
    # the original signed render pages, including the cut-away upper spans.
    table = read(INDEX)
    if (
        sha256(packed(table)).hexdigest()
        != "fb854a4ab6532a5a113a9cce584b9df3f0b1fbd7c0643441481bd64b48b66cfa"
    ):
        raise ValueError("changed Zhuyuan projections")
    central = header("central")
    [model] = [r for r in central["placements"] if r["site"] == "center-zhuyuan"]
    retired(model, table)
    f = site.meta["frame"]
    if f["cell"] != 2 or f["cols"] != 1601 or f["x"] != -1600 or f["z"] != -1152:
        raise ValueError("changed courtyard grid")
    cols = f["cols"]
    nodes = table["nodes"] + basin(table)
    xy = np.array([r[:2] for r in nodes])
    # Each node belongs to six triangles, including both corners of the
    # fixed NE/SW diagonal. The precise union also defines the review area.
    offsets = np.array([[-2, 0], [-2, 2], [0, 2], [2, 0], [2, -2], [0, -2]])
    footprint = sh.union_all(sh.polygons(xy[:, None] + offsets))
    if not np.isclose(footprint.area, 490):
        raise ValueError("changed courtyard footprint")
    occupied = {row[0] for row in spec["entries"]["coarse"]}
    water = (site.capture / "water.u8").read_bytes()
    cuts = (site.capture / "gaps.u8").read_bytes()
    rows = []
    for x, z, old, value, _, _, slot, face in nodes:
        k = (z - f["z"]) // 2 * cols + (x - f["x"]) // 2
        cell = k - k // cols
        if (
            k in occupied
            or site.grid[k] != old
            or any(
                water[n >> 3] & (1 << (n & 7))
                for n in [
                    k,
                    k - 1,
                    k + 1,
                    k - cols,
                    k + cols,
                    k + cols - 1,
                    k - cols + 1,
                ]
            )
            or any(
                cuts[n >> 3] & (1 << (n & 7))
                for n in [cell, cell - 1, cell - cols, cell - cols + 1]
            )
        ):
            raise ValueError(f"occupied, wet or open court node {k}")
        _, i = site.face((*table["blocks"][slot], face))
        bed = site.faces[i]
        if bed["ink"].tolist() not in (
            [153, 183, 97, 4],
            [174, 170, 153, 0],
        ) or not sh.Polygon(bed["p"][:, ::2]).buffer(0.001).covers(sh.Point(x, z)):
            raise ValueError("lost courtyard bed")
        rows.append([k, old, value])
    return rows, footprint


def restore(areas, grade, footprint):
    # Inherit the existing 1 mm weld on the western approach. The other
    # endpoint touches two paving courses on 1 mm and 2 mm lattices. Keep
    # their different original heights at the very end of the cut.
    left = areas[PAGE, 1]
    left.panels[5][0, 2, 1] -= 2
    deck = {
        (key, n): p[0] / SCALE
        for key, item in areas.items()
        for n, p in item.panels.items()
    }
    west = [-242.0, 268.1]
    for tri in deck.values():
        tri[np.all(tri[:, ::2] == west, axis=1), 1] = 0.268
    # Include the first 8 cm of the mesh seam. Taper over one original
    # cell within these same signed parents. All perimeter edges stay put.
    core = footprint.buffer(0.08)

    def weight(p):
        return np.clip(1 - sh.distance(sh.points(p[:, ::2]), core) / 2.0, 0, 1)

    patches = apron_grade.fit(deck, grade, (), weight, core)
    for key, group in patches.items():
        tri = deck[key]
        xyz = group.reshape(-1, 3)
        original = np.any(np.all(xyz[:, None, :] == tri[None, :, :], axis=2), axis=1)
        xyz[~original] = np.rint(xyz[~original] * 500) / 500
    apron_grade.check(deck, patches)
    for (key, n), q in patches.items():
        if key == left.key:
            xyz = q.reshape(-1, 3)
            xyz[np.all(xyz[:, ::2] == west, axis=1), 1] = 0.269
        areas[key].panels[n] = np.rint(q * SCALE).astype(int)
    pts, dy, _ = measure(
        {(k, i): p for k, a in areas.items() for i, p in a.panels.items()}, grade
    )
    peak = float(np.max(abs(dy[sh.intersects_xy(footprint, *pts.T)])))
    if peak > 0.023:
        raise ValueError("Zhuyuan grass diverges from support")
    return peak


def returns(site, areas):
    # Complete the missing triangular end of the existing 19 mm fascia on
    # 207. Neither the stone nor the lawn can be moved to close this gap.
    slot, i = site.face((PAGE, 17, 11673, 208))
    raw, ink = site.sample(slot, i)
    below = np.array([[-182400, 14, 268300], [-179000, -35, 268300]]) * 2
    panels = areas[PAGE, 16].panels[40]
    edges = np.stack([panels, np.roll(panels, -1, axis=1)], axis=2)
    if (
        raw != [-4000, -6016, -3700, -7400, -5986, -3700, -4000, -5923, -3200]
        or ink != [174, 170, 153, 102]
        or np.count_nonzero(np.all(edges == below, axis=(2, 3))) != 1
    ):
        raise ValueError("lost Zhuyuan fascia")
    return {
        (PAGE, 1): {6: {17: ((-1,), None)}},
        (PAGE, 17): {7: {624: (None, (-19, 0))}},
    }


def fit(mesh, spec):
    site = Passage(mesh)
    rows, footprint = controls(site, spec)
    areas = {key: Lawn(site, spec, key, source) for key, source in SOURCES.items()}
    extent = sh.union_all(
        sh.polygons(
            np.vstack([p for a in areas.values() for p in a.old.values()])[:, :, ::2]
            / SCALE
        )
    )
    for claim in reservations():
        if any(k[0] in claim["pages"] for k in areas) or sh.box(
            *claim["bounds"]
        ).intersects(footprint.union(extent)):
            raise ValueError("reserved courtyard")
    if np.any(sh.intersects_xy(footprint.buffer(0.5), *site.forest[:, ::2][:, :2].T)):
        raise ValueError("planted court")
    grid = site.grid.copy()
    for k, _, value in rows:
        grid[k] = value
    f = site.meta["frame"]
    grade = Grade(mesh, f, grid.reshape(f["rows"], f["cols"]))
    peak = restore(areas, grade, footprint)
    changes = returns(site, areas)
    added = 0
    for key, item in areas.items():
        added += item.finish(changes.get(key, {}))
    for item in areas.values():
        item.commit(spec)
    entries = spec["entries"]
    entries["coarse"] = sorted(entries["coarse"] + rows)
    entries["recipes"].extend([SOURCE, "tools/terrain_survey/zhuyuan_court.py#basin"])
    return {
        "nodes": len(rows),
        "parents": sum(len(a.panels) for a in areas.values()),
        "extra": added,
        "fasciaFaces": 2,
        "area": footprint.area,
        "peakMM": round(1000 * peak, 3),
    }
