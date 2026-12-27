# SPDX-License-Identifier: GPL-3.0-only
"""Reconcile exported post bases and non-walkable contact boxes by source.

No campus-wide nearest-object snapping. Restrict pairing to the same signed
package and kind, check cardinality and one-to-one isolation, and record the
exact 12-face address of each displaced post for the optional installation.
"""

import gzip
import json
import sys

import numpy as np
from survey import read, sha


def depot_lamp(course, grade):
    # The depot's first bend had a lamp in the middle of the footway.
    # Move it onto the grass outside the 1.88 m pavement and apron,
    # preserving the surveyed 15 cm socket below the finished surface.
    edit = course.recipe["depotLamp"]
    _, x, y, z, dx, dy, dz = edit["lamp"]
    target = np.array([[x + dx, y + dy, z + dz]]) * 0.01
    depth = grade(target)[0] - target[0, 1]
    if not 0.14 <= depth <= 0.16:
        raise ValueError("changed depot lamp footing")
    return edit


def poles(engine, atlas, graded=()):
    source = next(r for r in atlas["layers"] if r["path"] == "campus/hsreal.bin.gz")
    raw = engine / "public" / source["path"]
    if sha(raw) != source["sha256"]:
        raise ValueError("unknown street package")
    packet = gzip.decompress(raw.read_bytes())
    host = json.loads(packet[4 : 4 + int.from_bytes(packet[:4], "little")])
    index = read(engine / "content/packs/campus.hsroads.json")["models"]
    authors = {
        s["asset"]: s["glbSHA256"]
        for s in read(engine / "content/authoring/huashan/index.json")["sites"]
    }
    path = str(engine / "scripts/inspection/sitefit")
    if path not in sys.path:
        sys.path.append(path)
    from fixed import Model
    from grade_models import apply_grade

    found = []
    parts = {}
    edits = {p["asset"]: p for p in graded if "lamp" in p}
    for key, digest in host["models"].items():
        name = index[key]
        raw = engine / "public" / name
        if key not in host["regions"] or authors[key] != digest or sha(raw) != digest:
            raise ValueError("street models and placement package disagree")
        blob = raw.read_bytes()
        record = {
            "asset": key,
            "path": name,
            "sha256": digest,
            "bytes": len(blob),
            "rawBytes": len(gzip.decompress(blob)),
            "origins": [[0, 0, 0]],
        }
        for p in Model(record, engine).parts():
            node = p.node.get("name", "")
            if "-lamp-" not in node:
                continue
            if (
                p.repeated
                or key in parts
                or node != key + "-lamp-0"
                or set(p.node) - {"name", "mesh", "extras"}
            ):
                raise ValueError("street lights require fresh placement references")
            if key in edits:
                apply_grade(p, edits.pop(key), digest)
            parts[key] = p.positions()
    if edits:
        raise ValueError("missing signed street lamp")
    # One post crosses two scene exports. They share a circular foot and
    # must not acquire two physical bodies when both parcels are active.
    animal = parts["hsanimal"]
    if len(animal) != 1108 or len(parts["hsbend"]) != 340:
        raise ValueError("changed lamp at the parcel boundary")
    parts["hsanimal"] = animal[:1080]
    parts["hsbend"] = np.concatenate((animal[1080:], parts["hsbend"]))
    for key, xyz in parts.items():
        bodies = [xyz] if key == "hsbend" else xyz.reshape(-1, 360, 3)
        for i, p in enumerate(bodies):
            low, high = p[:, 1].min(), p[:, 1].max()
            base = p[p[:, 1] < low + 0.001]
            pos = base.mean(axis=0)
            if key == "hsbend":
                # Shared vertices on the cut are duplicated; take the
                # original outer perimeter, not a mean of the split mesh.
                pos = (base.min(0) + base.max(0)) * 0.5
            if len(base) < 10 or abs(high - low - 6.155) > 0.005:
                raise ValueError("different post profile " + key)
            found.append((key, i, pos, host["models"][key]))
    return found


def boxes(folder):
    q = np.memmap(folder / "active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    pos = 0
    result = []
    for page, count, name, support in read(folder / "active.json"):
        if name == "hsreal-lamp":
            if support or count % 12 or not page.startswith("surface.hsreal-lamp."):
                raise ValueError("non-isolated post collider")
            for j in range(0, count, 12):
                pts = q[pos + j : pos + j + 12].reshape(-1, 3).astype(float)
                mm = np.rint(pts * 100).astype(int)
                low, high = mm.min(0), mm.max(0)
                if (
                    np.max(abs(pts - mm * 0.01)) > 0.0001
                    or np.any((mm != low) & (mm != high))
                    or len(np.unique(mm, axis=0)) != 8
                    or np.any(abs(high - low - [25, 570, 25]) > 1)
                ):
                    raise ValueError("different street collider family")
                result.append((page, j, np.r_[low, high].tolist()))
        pos += count
    if pos != len(q):
        raise ValueError("incomplete active contact capture")
    return result


def bind(items, volumes):
    if len(items) != len(volumes) or len(items) < 2 or len(items) > 1024:
        raise ValueError("changed street lighting inventory")
    solids = np.asarray([v[2] for v in volumes])
    centres = (solids[:, [0, 2]] + solids[:, [3, 5]]) * 0.005
    bases = np.array([v[2] for v in items])
    dist = np.linalg.norm(centres[:, None] - bases[None, :, [0, 2]], axis=2)
    if not np.isfinite(dist).all() or not np.isfinite(bases).all():
        raise ValueError("invalid street lighting position")
    selected = dist.argmin(axis=1)
    first, second = np.sort(dist, axis=1)[:, :2].T
    if (
        len(set(selected)) != len(items)
        or first.max() > 9
        or np.any(second - first < 2)
        or np.max(abs(bases[selected, 1] - solids[:, 1] * 0.01)) > 0.45
    ):
        raise ValueError("ambiguous pole/box assignment")
    alterations = []
    for i, (page, offset, bounds) in enumerate(volumes):
        if first[i] <= 0.015:
            continue
        asset, index, _, signature = items[selected[i]]
        target = np.rint(bases[selected[i]] * 100).astype(int)
        # Keep a small below-grade overlap at the stem under the footing.
        target[1] += 8
        alterations.append(
            {
                "asset": asset,
                "sha256": signature,
                "post": index,
                "page": page,
                "face": offset,
                "box": bounds,
                "base": target.tolist(),
            }
        )
    return alterations, {
        "posts": len(items),
        "moved": len(alterations),
        "maxGapM": round(float(first.max()), 4),
        "separationM": round(float((second - first).min()), 4),
    }


def replant(engine, course, forest):
    """Take explicit authored coordinates only. The Blender helper has
    dependencies, so inspect the two literal override entries as data."""
    import ast

    body = ast.parse(
        (engine.parent / course.entrance["source"]).read_text(encoding="utf-8")
    )
    (values,) = [
        n.value
        for n in body.body
        if isinstance(n, ast.Assign)
        and any(isinstance(v, ast.Name) and v.id == "TREES" for v in n.targets)
    ]
    actual = {}
    for key, point in zip(values.keys, values.values):
        if key and isinstance(point, ast.Tuple):
            x, north = ast.literal_eval(point)
            actual[ast.literal_eval(key)] = np.array([x, -north])
    sources = {p["asset"]: p["sha256"] for p in (course.source, course.recipe["bank"])}
    moves = []
    for item in course.recipe["plantings"]:
        row = item["row"]
        x, _y, z = forest[row, :3].astype(float)
        target = actual[row]
        site = item["site"]
        old = course.address(x, z)[1]
        side = course.address(*target)[1]
        if (
            np.max(abs(forest[row, :3].astype(float) * 100 - item["was"])) > 0.01
            or np.linalg.norm(target - [x, z]) > 2.5
            or not 0 < old < 3.7
            or side < 4.25
            or side > 6.5
        ):
            raise ValueError("changed planting near the west road")
        moves.append(
            {
                "tree": row,
                "asset": site,
                "sha256": sources[site],
                "before": item["was"],
                "target": np.rint(target * 100).astype(int).tolist(),
            }
        )
    return moves


def verify_trees(before, after, trees, stems, frame, grid, bed, *, west=None):
    """Check old row, all species/scale fields, layer permission and final Y."""
    from game_relief import ENGINE
    from grade_surface import Grade
    from street_grade import substrate, west_frame
    from west_course import Course

    source, replay = west or west_frame(before, after)
    if source:
        bed = substrate(bed, replay, "grid")
        stems = substrate(stems, replay, "trees")
    if not np.array_equal(trees[:, 3:], stems[:, 3:]):
        raise ValueError("changed a tree profile")
    origin = trees.copy()
    candidate = Grade(after, frame, bed, replay["survey"]["patches"] if replay else None)
    baseline = Grade(before, frame, grid)
    moved = (trees[:, [0, 2]] != stems[:, [0, 2]]).any(1)
    if source:
        for r in source["transplants"]:
            i = r["tree"]
            if (r["sha256"] != source["models"][r["asset"]]
                    or np.max(abs(origin[i, :3].astype(float) * 100 - r["before"])) > 0.011):
                raise ValueError("changed west planting source")
            origin[i, [0, 2]] = np.asarray(r["target"]) * 0.01
    elif moved.any():
        course = Course(ENGINE, read(ENGINE / "content/campus/atlas.json"))
        for r in replant(ENGINE, course, trees):
            i = r["tree"]
            origin[i, [0, 2]] = np.asarray(r["target"]) * 0.01
    # A contact page is the independent witness, not the proposed tree
    # manifest. Do not accept a different destination just because a
    # packet declared it. Each source is tied to its own entrance.
    active = after / "active.json"
    kinds = {kind for _, _, kind, support in read(active) if support} if active.is_file() else set()
    planters = {}
    for host, i, prior, end, soil in (
        (614119155, 662, [-92670, 228, 700], [-93010, 725], None),
        (614119155, 15988, [-92600, 238, 3900], [-92836, 3917], None),
        (614119155, 15989, [-92800, 239, 300], [-93097, 322], None),
        (614119172, 16060, [-46720, -142, 21040], [-46720, 20910], None),
        (205495147, 10675, [74590, -250, 44050], [74647, 44015], -1.766),
    ):
        if f"relief-steps-{host}" not in kinds:
            continue
        if np.max(abs(origin[i, :3].astype(float) * 100 - prior)) > 0.011:
            raise ValueError(f"changed planting at entrance {host}")
        origin[i, [0, 2]] = np.asarray(end) * 0.01
        if soil is not None:
            planters[i] = soil
    if not np.array_equal(origin[:, [0, 2]], stems[:, [0, 2]]):
        raise ValueError("unauthorised planting destination")
    diff = candidate(stems) - baseline(trees)
    expect = trees[:, 1] + diff
    expect[moved] = candidate(stems[moved])
    for i, height in planters.items():
        expect[i] = height
    if np.max(abs(stems[:, 1] - expect), initial=0) > 0.0001:
        raise ValueError("root and ground changed by different amounts")
