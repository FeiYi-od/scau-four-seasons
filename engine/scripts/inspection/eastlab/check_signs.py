# SPDX-License-Identifier: MIT
"""Check exported front caps against the matching static East Lab geometry."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

from model import material, raw
from signs import TAG, key
from r79_blender import DATUM, FRAME, save
from r79_parts import page, pack, rounded


def quantize(pos, scale):
    # Match local glTF quantization in model.py.
    anchor = pos.reshape(-1, 3).mean(0, dtype="d")
    # The exporter first tests degeneracy with integer cross products.
    local = np.rint((pos - anchor) * scale).astype("i8")
    area = np.cross(local[:, 1] - local[:, 0], local[:, 2] - local[:, 0])
    return local / scale + anchor, area


def hosts(folder, sha):
    for tag in ["taishan-eastlab", "taishan-eastlab-lift"]:
        path = folder / tag
        if json.loads(path.with_suffix(".json").read_bytes())["sha256"] != sha:
            raise ValueError("Do not mix different campus models")
        for obj, pos, *_ in raw(path):
            col = obj.get("collection", "")
            if tag.endswith("lift") and not any(k in col for k in ["层门", "候梯厅", "厅口导向"]):
                continue
            if "屏幕 A" in col or ("书包和随行杯" in col and obj["triangles"] > 40000):
                continue
            yield obj["bounds"], pos, pos.min(1), pos.max(1)


def gaps(sources, xyz, normal):
    """Signed distance (mm) to the frontmost host within 50 mm at each triangle centroid."""
    right = np.cross([0, 1, 0], normal)
    right /= np.linalg.norm(right)
    basis = np.column_stack([right, np.cross(normal, right), normal])
    low, high = xyz.min((0, 1)) - .05, xyz.max((0, 1)) + .05
    origin = xyz.reshape(-1, 3).mean(0)
    probes = (xyz.mean(1) - origin) @ basis
    best = np.full(len(probes), -np.inf)
    xy = probes[:, :2]
    for (lo, hi), pos, aa, bb in sources:
        if np.any(lo > high) or np.any(hi < low):
            continue
        mask = ((aa < high) & (bb > low)).all(1)
        if not mask.any():
            continue
        faces = (pos[mask] - origin) @ basis
        uv = faces[:, :, :2]
        for tri in faces[((uv.min(1) <= xy.max(0)) & (uv.max(1) >= xy.min(0))).all(1)]:
            e, f = tri[1] - tri[0], tri[2] - tri[0]
            det = e[0] * f[1] - e[1] * f[0]
            if abs(det) < 1e-12:
                continue
            x, y = xy[:, 0] - tri[0, 0], xy[:, 1] - tri[0, 1]
            u = (x * f[1] - y * f[0]) / det
            v = (y * e[0] - x * e[1]) / det
            z = tri[0, 2] + u * e[2] + v * f[2] - probes[:, 2]
            inside = (u >= -1e-7) & (v >= -1e-7) & (u + v <= 1 + 1e-7) & (abs(z) < .05)
            best[inside] = np.maximum(z[inside], best[inside])
    return -best * 1000


def check(folder, scale):
    doc = json.loads((folder / (TAG + ".json")).read_bytes())
    sources = list(hosts(folder, doc["sha256"]))
    names, distances, batches, fitted = {}, [], 0, 0
    count = collapsed = reversed_faces = 0
    for obj, pos, normals, mats, table in raw(folder / TAG):
        q, face = quantize(pos, scale)
        collapsed += int(np.count_nonzero(~np.any(face, axis=1)))
        reversed_faces += int(np.count_nonzero((face * normals[:, 0]).sum(axis=1) < 0))
        batches += len({material(table[i]) for i in obj["materials"]})
        if obj["start"] != count or not np.isfinite(pos).all() or not np.isfinite(normals).all():
            raise ValueError(obj["id"])
        for label in obj["labels"]:
            name = label["name"]
            if name in names or label["id"] != key(label["source"], name) or label["start"] != count:
                raise ValueError(("Bad source ID or range", name))
            names[name] = "".join(label["text"].split())
            glyphs = doc["fonts"][label["font"]]["glyphs"]
            if any(not glyphs.get(ch) for ch in names[name]):
                raise ValueError(("Unknown glyph", name))
            first = count - obj["start"]
            count += label["triangles"]
            end = count - obj["start"]
            xyz = pos[first:end]
            normal = normals[first, 0].astype("d")
            area = np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0]) @ normal
            if len(xyz) != label["triangles"] or not np.all(area > 0) or not np.all(
                    mats[first:end] == label["material"]):
                raise ValueError(("Bad sign geometry", name))
            if "layout" in label:
                fitted += 1
                if not name.startswith("东实 · 转角层牌") or abs(np.ptp(xyz[:, :, 0]) - .64) > .001:
                    raise ValueError(("Bad stair plate layout", name))
            result = gaps(sources, q[first:end], normal)
            if not np.isfinite(result).all() or result.min() < .5:
                raise ValueError(("Unsupported, obstructed or coplanar lettering", name, result.min(), result.max()))
            distances.extend(result)
    expected = {"东实 · 入口题名": "东区实验楼", "423 · 廊侧门牌": "423", "423 · 房名": "计算机室",
                "实梯景 · 走向机房": "423", "实梯景 · 出梯层号": "4F", "423 · 编号铭牌": "21"}
    expected.update({f"实梯景 · {i}F 楼层": str(i) for i in range(1, 7)})
    if any(names.get(k) != text for k, text in expected.items()):
        raise ValueError("Missing principal signs")
    if (fitted, len(names), count) != (5, 79, doc["counts"]["triangles"]) or count > 19000 or batches > 13:
        raise ValueError(("Verify sign coverage and batch budget", fitted, len(names), count, batches))
    if collapsed or reversed_faces > (1 if scale == 100000 else 0):
        raise ValueError(("Check glTF quantization", collapsed, reversed_faces))
    return dict(scale=scale, reversedFaces=reversed_faces, collapsed=collapsed, labels=len(names), triangles=count, batches=batches, fitted=fitted,
                closestMM=round(float(min(distances)), 3), furthestMM=round(float(max(distances)), 3),
                sha256=doc["binarySha256"])


def sign_page(folder, target, verify):
    data = json.loads((folder / (TAG + ".json")).read_bytes())
    catalog = json.loads(Path("content/authoring/r79.json").read_bytes())
    if (data["id"], data["sha256"], data["datum"], data["coordinateFrame"]) != (
            TAG, catalog["blend"], DATUM, FRAME):
        raise ValueError("Stale R79 sign page")
    header, body = page(data)
    header.update(sources=list(data["sourceCounts"]), binarySha256=data["binarySha256"])
    body["fonts"] = {name: font["sha256"] for name, font in data["fonts"].items()}
    ids = {o["id"] for o in body["objects"]}
    for obj in body["objects"]:
        for label in obj["labels"]:
            # Keep the original Blender identity too. The query address belongs
            # to the sign packet so a lookup need not decompress the whole lab.
            label.update(sourceId=label["id"], id=key(TAG, label["name"]), role="sign",
                         bounds=rounded(label["bounds"]), materials=[label["material"]])
            if label["id"] in ids:
                raise ValueError(("Duplicate address", label["id"]))
            ids.add(label["id"])
    buf = pack(body)
    header.update(bytes=len(buf), digest=hashlib.sha256(buf).hexdigest())
    index = dict(schema=1, datum=DATUM, coordinateFrame=FRAME, sites=[header])
    path, meta = target / (TAG + ".json.gz"), target / "index.json"
    if verify:
        if buf != path.read_bytes() or json.loads(meta.read_bytes()) != index:
            raise ValueError("Stale sign register")
    else:
        target.mkdir(parents=True, exist_ok=True)
        stage = path.with_suffix(".gz.tmp")
        stage.write_bytes(buf)
        stage.replace(path)
        save(meta, index)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--sign-scale", type=int, default=1000000, choices=[100000, 1000000])
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--page", type=Path, help="Write a standalone label register")
    options.add_argument("--check-page", type=Path, help="Check the existing label register")
    args = parser.parse_args()
    result = check(args.folder, args.sign_scale)
    if args.page or args.check_page:
        sign_page(args.folder, args.page or args.check_page, bool(args.check_page))
    print(json.dumps(result))
