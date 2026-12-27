# SPDX-License-Identifier: GPL-3.0-only
"""Close Huashan 5 walk ends against their original stone apron or WSP riser.

Only the first apron row (d05.1–2) or last walk row (d05.3–5) is mobile.
Keep the GLB indices, material splits and stair contacts. XYZ targets are
micrometres like the existing bank welds, not resampled survey points.
"""

from pathlib import Path

import numpy as np
from claims import reservations
from entrance_bake import Passage
from game_relief import ENGINE
from shore_road import road_primitive
from survey import ROOT, read

# The apron generator splits three colour bands, the through walk five.
# Both copies of every finish boundary have to follow the same knot.
APRONS = {
    "hsporch-road_mesh-0": (
        [16478, 16479, 16486, 16487, 16488, 16489, 16502, 16503],
        [16274, 16275, 16275, 16345, 16386, 16387, 16387, 16415],
        16317,
    ),
    "hslake-road_mesh-0": (
        [19009, 19010, 19017, 19018, 19019, 19020, 19033, 19034],
        [18868, 18869, 18869, 18914, 18940, 18941, 18941, 18959],
        18896,
    ),
}

# The first stair face is the source of both the plane and usable extent.
# The signed corners are in world millimetres, in WSP source order.
STAIRS = {
    "d05.3": (
        ("77693629f25a82ee", 45, 1923, 101),
        [[-1229668, 1902, -268938], [-1227424, 1902, -269845], [-1229747, 1902, -269241]],
        [740, 741, 755, 782, 783, 836, 837, 838, 839, 866, 867, 894, 895, 909],
    ),
    "d05.4": (
        ("77693629f25a82ee", 17, 548, 39),
        [[-1249261, 1730, -261200], [-1247268, 1730, -262573], [-1249404, 1730, -261479]],
        [972, 973, 985, 1008, 1009, 1054, 1055, 1056, 1057, 1080, 1081, 1104, 1105, 1117],
    ),
    "d05.5": (
        ("9d423765a82afe1c", 0, 0, 115),
        [[-1270505, 1707, -248678], [-1268665, 1707, -250251], [-1270676, 1707, -248940]],
        [1174, 1175, 1188, 1213, 1214, 1263, 1264, 1265, 1266, 1291, 1292, 1317, 1318, 1331],
    ),
}
WALK = "hsporch-entries-mesh"
LAKE = "hslake-road_mesh-0"


def apron(xyz, name):
    first, last, knot = APRONS[name]
    # The additional colour split along the left band must not be a kink.
    a, b = xyz[last[1]], xyz[last[3]]
    middle = a + (b - a) * (240 / 380)
    if np.linalg.norm(middle - xyz[knot]) > 0.0001 or not np.array_equal(
        xyz[[first[1], first[5]]], xyz[[first[2], first[6]]]
    ):
        raise ValueError("changed d05 apron bands")
    return np.array(first), xyz[last]


def end_row(site, xyz, walks, key):
    address, expected, row = STAIRS[key]
    i, at = site.face(address)
    local, ink = site.sample(i, at)
    frame = site.frames[i]
    tri = np.reshape(local, (3, 3)) * frame[4] + frame[1:4]
    if (
        ink != [161, 159, 151, 40]
        or site.blocks[i][2] != 1
        or frame[4] != 0.0005
        or np.max(abs(tri * 1000 - expected)) > 0.1
    ):
        raise ValueError("changed first tread " + key)
    # Reproduce huashan_entries.walk_meshes' authored end cross-section.
    a, b = np.asarray(walks[key]) * [1, -1]
    axis = (b - a) / np.linalg.norm(b - a)
    delta = xyz[:, ::2] - (b + 0.17 * axis)
    ids = np.flatnonzero(
        (np.linalg.norm(delta, axis=1) < 1.15)
        & (abs(delta @ axis) < 0.0004)
        & (abs(xyz[:, 1] - tri[0, 1]) < 1)
    )
    if ids.tolist() != row:
        raise ValueError("changed walk end " + key)
    point = tri[1, ::2]
    span = tri[2, ::2] - point
    normal = np.array([-span[1], span[0]])
    dst = xyz[ids].copy()
    travel = (point - dst[:, ::2]) @ normal / (axis @ normal)
    # Finish inside the vertical stone riser by one WSP quantum. This is
    # below the tread, including the return at either end of the strip.
    dst[:, ::2] += np.outer(travel + frame[4], axis)
    along = (dst[:, ::2] - point) @ span / (span @ span)
    step = tri[0, 1] - dst[:, 1]
    if (
        not np.all((along > 0) & (along < 1))
        or not np.all(step > 0.002)
        or np.count_nonzero(step < 0.1) != 12
        or max(abs(travel)) > 0.28
    ):
        raise ValueError("walk outside first riser " + key)
    return ids, dst


def weld(part, ids, targets, grade, claims):
    xyz = part.positions()
    selected = part.index[np.isin(part.index, ids).any(1)]
    after = xyz.copy()
    microns = np.rint(targets * 1e6).astype(np.int64)
    after[ids] = (microns * 1e-6).astype(np.float32)
    patch = np.vstack((xyz[selected], after[selected])).reshape(-1, 3)
    for claim in claims:
        x, z, u, w = claim["bounds"]
        if (
            patch[:, 0].min() <= u + 2
            and patch[:, 0].max() >= x - 2
            and patch[:, 2].min() <= w + 2
            and patch[:, 2].max() >= z - 2
        ):
            raise ValueError("reserved Huashan boundary")

    def normals(v):
        t = v[selected]
        return np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])

    old, new = normals(xyz), normals(after)
    top = abs(old[:, 1]) > 0.00001
    if not np.all((old * new).sum(1) > 0) or not np.all(new[top, 1] / old[top, 1] > 0.4):
        raise ValueError("folded d05 face")
    # The paved finish on these paths sits 66–78 mm above the survey.
    # Recheck the changed top triangles, excluding their vertical skirts.
    t = after[selected[top]]
    samples = np.concatenate((t.reshape(-1, 3), t.mean(1)))
    lift = samples[:, 1] - grade(samples)
    if not np.all((lift > 0.045) & (lift < 0.100)):
        raise ValueError("unsupported d05 paving")
    rows = np.column_stack((ids, np.rint(xyz[ids] * 1000).astype(np.int64), microns))
    return rows.tolist(), {
        "knots": len(ids),
        "faces": len(selected),
        "reachMM": round(float(np.linalg.norm(xyz[ids] - after[ids], axis=1).max()) * 1000, 2),
        "finishMM": [round(float(h) * 1000, 2) for h in (lift.min(), lift.max())],
    }


def fit_sills(capture, atlas, parts, grade):
    sources = read(Path(__file__).with_name("paved_walks.json"))["sources"]
    site, claims = Passage(capture), reservations()
    walks = read(ROOT / "game/roads/huashan-entries.json")["walksEN"]
    if any(a[0] in c["pages"] for a, _, _ in STAIRS.values() for c in claims):
        raise ValueError("reserved Huashan stair")
    edits = [p for p in parts if p["part"] in APRONS or p["asset"] == "hsporch"]
    if len(edits) != 1 or edits[0]["part"] != LAKE or "weld" in edits[0]:
        raise ValueError("conflicting Huashan paving")
    lake = edits[0]
    if (
        len(lake["rows"]) != 127
        or lake["rows"][-1][0] != 818
        or lake["sha256"] != sources["hslake"]["sha256"]
    ):
        raise ValueError("changed lake court grade")
    stats = {}
    for name in (*APRONS, WALK):
        source = {**sources[name.split("-")[0]], "part": name}
        part = road_primitive(ENGINE, atlas, source)
        xyz = part.positions()
        if name == WALK:
            ends = [end_row(site, xyz, walks, key) for key in STAIRS]
            ids, targets = [np.concatenate(group) for group in zip(*ends)]
        else:
            ids, targets = apron(xyz, name)
        changes, stats[name] = weld(part, ids, targets, grade, claims)
        if name == LAKE:
            lake["weld"] = changes
        else:
            parts.append({**source, "vertices": len(xyz), "rows": [], "weld": changes})
    return stats
