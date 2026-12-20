# SPDX-License-Identifier: MIT
"""Check the R79 packets, with optional rigid-alignment checks against the three centre generators."""
from collections import Counter
import argparse
import json
from pathlib import Path
import re
import runpy

import numpy as np

from r79_blender import DATUM, FRAME, OFFSET, ROTATION, digest, extents, key, save


SCENE_SCRIPT = "62e77989161f3ed2d0bd9675da5fd9950e8af59608e261a6f664c5ee6a7a5a85"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def source_module(path, expected):
    require(digest(path) == expected, f"Source differs from reviewed R79 version: {path}")
    return runpy.run_path(str(path))


def check_part(part, origin, pad, model):
    """Reproduce Blender's float32 mesh-local storage and a single translated parent."""
    source = np.array(part["verts"])
    anchor = np.array([*origin, 0.])
    pivot = np.array([*origin, pad])
    local = (source - anchor).astype("f").astype(float)
    restored = local + pivot.astype("f")
    expected = (restored @ ROTATION.T + OFFSET).astype("f")
    # Triangulation can reorder the loops. Compare all distinct referenced
    # world vertices, rather than relying on triangle winding or ordering.
    edges = [(a, b) for face in part["faces"] for a, b in zip(face, face[1:] + face[:1])]
    uv = np.asarray(edges, dtype=np.int32)
    used = np.unique(uv)
    if not np.array_equal(np.unique(expected[used], axis=0), np.unique(model.reshape(-1, 3), axis=0)):
        raise ValueError(f"Vertex mismatch after rigid placement: {part['name']}")
    target = (source + np.array([0., 0., pad])) @ ROTATION.T + OFFSET
    delta = np.linalg.norm(target[used] - expected[used], axis=1)
    # Count actual authored edges, not diagonals made by triangulation.
    i, j = np.unique(np.sort(uv, axis=1), axis=0).T
    before = target[j] - target[i]
    after = expected[j] - expected[i]
    horizontal = (abs(before[:, 1]) < 1e-8) & (np.linalg.norm(before, axis=1) >= .15)
    vertical = (np.linalg.norm(before[:, [0, 2]], axis=1) < 1e-8) & (abs(before[:, 1]) >= .15)
    return dict(vertices=len(used), maxError=float(delta.max()),
                horizontal=int(horizontal.sum()), vertical=int(vertical.sum()),
                maxRise=float(abs(after[horizontal, 1]).max(initial=0)),
                maxDrift=float(np.linalg.norm(after[vertical][:, [0, 2]], axis=1).max(initial=0)))


def check_center(upstream, manifest, source, item, points):
    loader = source_module(upstream / "src/districts/scene.py", SCENE_SCRIPT)
    module = source_module(upstream / source["source"], manifest["files"][source["source"]])
    collector = loader["MeshCollector"]()
    collector.district = "center"
    module["build"](collector)
    authored = collector.sites[item["id"]]
    meshes = [o for o in item["objects"] if o["type"] == "MESH"]
    require(len(authored["parts"]) == len(meshes), "Part count changed")
    # The centre assemblers use a three-digit part index in the object name.
    stats = []
    for index, (part, row) in enumerate(zip(authored["parts"], meshes)):
        require(row["name"].startswith(f"{item['id']} {index:03d} / "), row["name"])
        start = row["start"]
        measured = check_part(part, authored["xy"], module["PAD_Z"],
                              points[start:start + row["triangles"]])
        stats.append(dict(**measured, name=row["name"], id=row["id"]))

    def summarize(rows):
        values = {k: sum(s[k] for s in rows) for k in ("vertices", "horizontal", "vertical")}
        for k in ("maxError", "maxRise", "maxDrift"):
            values[k] = max((s[k] for s in rows), default=0)
        return dict(parts=len(rows), **values)

    windows = [row for row in stats if re.search("窗|玻璃|幕墙|窗梃", row["name"])]
    return dict(all=summarize(stats), windows=summarize(windows), objects=stats)


def validate(path, site):
    name = site["id"]
    require(site["coordinateFrame"] == FRAME and site["datum"] == DATUM, name)
    count = site["counts"]["triangles"]
    require(path.stat().st_size == 80 * count and digest(path) == site["binarySha256"], name)
    geo = np.memmap(path, "<f4", "r", shape=(2, count, 3, 3))
    ids = np.memmap(path, "<u4", "r", offset=72 * count, shape=(2, count))
    require(np.isfinite(geo).all(), name)
    require(ids[1].max() < len(site["materials"]), name)
    start = 0
    repeated = 0
    basis_bounds = {}
    instance_error = 0.
    for i, row in enumerate(site["objects"]):
        label = row["name"]
        require(row["id"] == key(name, label), label)
        if row["type"] != "MESH":
            require(row["triangles"] == 0, label)
            continue
        n = row["triangles"]
        if "instanceOf" in row:
            master = row["instanceOf"]
            require(0 <= master < i, label)
            obj = site["objects"][master]
            require("instanceOf" not in obj and all(row[k] == obj[k] for k in
                    ("mesh", "materials", "triangles", "start")), label)
            xform = np.array(row["relative"])
            require(xform.shape == (3, 4) and np.isfinite(xform).all(), label)
            require(abs(np.linalg.det(xform[:, :3])) > 1e-12, label)
            # Furniture often repeats under a translation. Cache the oriented
            # bounds once per actual linear transform, preserving rotation.
            token = (master, xform[:, :3].tobytes())
            if token not in basis_bounds:
                first = obj["start"]
                xyz = geo[0, first:first + n].reshape(-1, 3) @ xform[:, :3].T
                basis_bounds[token] = np.array(extents(xyz))
            predicted = basis_bounds[token] + xform[:, 3]
            error = float(np.max(np.abs(predicted - row["bounds"])))
            require(error < .0005, f"Instance misses source bounds by {error} m: {label}")
            instance_error = max(instance_error, error)
            repeated += n
            continue
        require(row["start"] == start and n > 0, label)
        stop = start + n
        require(np.all(ids[0, start:stop] == i), label)
        require(np.isin(ids[1, start:stop], row["materials"]).all(), label)
        require(row["bounds"] == extents(geo[0, start:stop]), label)
        start = stop
    require(start == count and start + repeated == site["counts"]["expandedTriangles"], name)
    # Report zero-area source faces without silently changing triangle indices.
    zero = invalid = 0
    for i in range(0, count, 65536):
        p, n = geo[:, i:i + 65536]
        cross = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        degenerate = (cross == 0).all(axis=1)
        zero += int(degenerate.sum())
        invalid += int(((abs(np.linalg.norm(n, axis=2) - 1) > .0001).any(axis=1) & ~degenerate).sum())
    return geo[0], dict(zeroArea=zero, badNormalsOnNonzeroFaces=invalid, instanceError=instance_error)


def flat_surfaces(points, rows):
    """Authored horizontal upward surfaces by rounded mm. Not a walkability claim."""
    evidence = {}
    for obj in rows:
        if not re.search("楼板与走廊梁柱|屋面维护|活动地板|门厅与三阶|门扇|第 21 席", obj["name"]):
            continue
        first = obj["start"]
        p = points[first:first + obj["triangles"]].astype(float)
        cross = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        horizontal = (cross[:, 1] > 0) & (np.ptp(p[:, :, 1], axis=1) < .00001)
        heights, groups = np.unique(np.round(p[horizontal, 0, 1], 3), return_inverse=True)
        area = np.bincount(groups, weights=cross[horizontal, 1] / 2)
        levels = [dict(y=float(heights[i]), area=round(float(area[i]), 4))
                  for i in np.argsort(-area)[:8]]
        evidence[obj["name"]] = dict(id=obj["id"], bounds=obj["bounds"], levels=levels)
    return evidence


def audit(folder, manifest, plots, upstream=None):
    index = read(folder / "index.json")
    refs = {s["id"]: s for s in manifest["sites"]}
    require(index["sha256"] == manifest["blend"], "Unexpected source hash")
    lab = index.get("keys") == ["205381523"]
    counts = Counter()
    checks = {}
    roles = Counter()
    ids, meshes, materials = set(), set(), set()
    for item in index["sites"]:
        name = item["id"]
        require(name not in checks, name)
        require(item == read(folder / (name + ".json")), name)
        points, quality = validate(folder / (name + ".bin"), item)
        check = dict(quality=quality, counts=item["counts"])
        counts.update(item["counts"])
        materials.update(mat["name"] for mat in item["materials"] if mat["name"])
        for row in item["objects"]:
            require(row["id"] not in ids, row["id"])
            ids.add(row["id"])
            if row["mesh"]:
                meshes.add(row["mesh"])
                roles[row["role"]] += 1
        if lab:
            check["levels"] = flat_surfaces(points, item["objects"])
        if index.get("geometry") == "raw" and upstream and item["zone"] == "center":
            check["rigid"] = check_center(upstream, manifest, refs[name], item, points)
        if item["parcel"] in plots:
            check["pivotMinusPlot"] = item["pivot"][1] - plots[item["parcel"]]
        checks[name] = check
    expected = {"taishan-eastlab", "taishan-eastlab-lift"} if lab else set(refs)
    require(set(checks) == expected, "Site coverage")
    return dict(schema=1, sha256=index["sha256"], geometry=index["geometry"], counts=counts,
                distinctMeshes=len(meshes), distinctMaterials=len(materials), roles=roles, sites=checks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--upstream", type=Path, help="Reviewed 5aaecd1 checkout for the centre generators")
    parser.add_argument("--catalog", type=Path, default=Path("content/authoring/r79.json"))
    parser.add_argument("--plots", type=Path, default=Path("content/campus/plots.json"))
    args = parser.parse_args()
    plots = {item["key"]: item["base"] for item in read(args.plots)}
    report = audit(args.folder, read(args.catalog), plots, args.upstream)
    save(args.folder / "audit.json", report)
    print(report["geometry"], report["counts"])


if __name__ == "__main__":
    main()
