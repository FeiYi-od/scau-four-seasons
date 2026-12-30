# SPDX-License-Identifier: MIT
"""游历五山 · Check a self-contained Qilin South inspection GLB from export_glb.py.

From engine/ with Python and NumPy:

    python -B scripts/inspection/qilinstand/stadium/check_glb.py local/stadium.glb
    python -B scripts/inspection/qilinstand/stadium/check_glb.py local/stadium.glb --source local/stadium.blend

This checks the independent preview geometry, not navigation or gameplay.
"""

import argparse
import json
import struct
from collections import defaultdict
from hashlib import sha256
from pathlib import Path

import numpy as np


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def unpack(raw):
    magic, version, total, head, tag = struct.unpack_from("<4sIII4s", raw)
    require((magic, version, total, tag) == (b"glTF", 2, len(raw), b"JSON"), "Invalid GLB header")
    doc = json.loads(raw[20 : 20 + head])
    size, tag = struct.unpack_from("<I4s", raw, 20 + head)
    require(tag == b"BIN\0" and size == len(raw) - 28 - head, "Incomplete BIN chunk")
    require(doc["buffers"] == [{"byteLength": size}], "Expected one embedded buffer")
    binary = memoryview(raw)[28 + head :]
    for view in doc["bufferViews"]:
        start, length = view["byteOffset"], view["byteLength"]
        require(
            view["buffer"] == 0 and start % 4 == 0 and start >= 0 and length > 0 and start + length <= size,
            "Invalid bufferView",
        )
    for image in doc["images"]:
        view = doc["bufferViews"][image["bufferView"]]
        offset = view["byteOffset"]
        require(
            "uri" not in image
            and image["mimeType"] == "image/png"
            and binary[offset : offset + 8] == b"\x89PNG\r\n\x1a\n",
            "Missing embedded PNG",
        )
    return doc, binary


def read(doc, binary, index, kind):
    acc = doc["accessors"][index]
    view = doc["bufferViews"][acc["bufferView"]]
    width = {"SCALAR": 1, "VEC3": 3, "VEC2": 2}[kind]
    dtype = np.dtype({5123: "<u2", 5125: "<u4", 5126: "<f4"}[acc["componentType"]])
    require(
        acc["type"] == kind and dtype.kind == ("u" if width == 1 else "f"), "Unexpected attribute format"
    )
    size = width * acc["count"]
    require(size > 0 and size * dtype.itemsize == view["byteLength"], "Invalid accessor size")
    data = np.frombuffer(binary, dtype, size, view["byteOffset"]).reshape(-1, width)
    require(np.isfinite(data).all(), "Nonfinite vertex attribute")
    return data


def check_ramp(ramp):
    """The west street drops towards the gate, between two raised edge strips."""
    require(len(ramp) == 2, "Expected separate road and curb at the north-west gate")
    road, curb = sorted(ramp, key=lambda mesh: mesh[:, 1].max())
    for xyz, top in ((road, 1.112), (curb, 1.214)):
        require(
            np.allclose(xyz.min(axis=0), [-8.208, -0.055, -59.43], atol=0.002)
            and np.allclose(xyz.max(axis=0), [-2.60, top, -47.16], atol=0.002),
            "North-west ramp extent mismatch",
        )
    for x, height in ((-8.208, 1.112), (-7.91, 1.111), (-2.77, 0.0), (-2.60, 0.0)):
        strip = road[np.isclose(road[:, 0], x, atol=0.002) & np.isclose(road[:, 1], height, atol=0.002)]
        require(len(strip) >= 2 and np.ptp(strip[:, 2]) > 12.25, "North-west slope or landing missing")


def check_avenue(trees):
    """Allow the tree pairs in build.py but no outlying campus vegetation."""
    expected = {
        -28.84 if y == -29 else -21.62 if y == -24 else y
        for y in range(-59, 81, 5)
        if y not in (11, 16, 41)
    }
    require(set(trees) == expected, "Unexpected east-side tree positions")
    for pair in trees.values():
        require(set(pair) == {"trunk", "leaves"}, "Missing tree trunk or crown")
        require(np.allclose(pair["trunk"], pair["leaves"]), "Tree crown detached from trunk")


def check(path, source):
    raw = path.read_bytes()
    doc, binary = unpack(raw)
    if source is not None:
        digest = sha256(source.read_bytes()).hexdigest()
        require(digest == doc["asset"]["extras"]["sourceSha256"], "GLB was built from another scene")
    nodes = doc["scenes"][doc["scene"]]["nodes"]
    draws = len(nodes)
    refs = defaultdict(list)
    trees = defaultdict(dict)
    for index in nodes:
        node = doc["nodes"][index]
        require(
            not {"translation", "rotation", "scale", "children"}.intersection(node),
            "Unexpected node hierarchy or TRS",
        )
        refs[node["mesh"]].append(node)
    require(sorted(refs) == list(range(len(doc["meshes"]))), "Missing or invalid mesh reference")
    bounds, ramp = {}, []
    sand_beds = 0
    count = 0
    for mesh_index, obj in enumerate(doc["meshes"]):
        name = obj["name"]
        (primitive,) = obj["primitives"]
        attrs = primitive["attributes"]
        xyz = read(doc, binary, attrs["POSITION"], "VEC3")
        normal = read(doc, binary, attrs["NORMAL"], "VEC3")
        ids = read(doc, binary, primitive["indices"], "SCALAR")
        require(
            normal.shape == xyz.shape and np.max(np.abs(np.linalg.norm(normal, axis=1) - 1)) < 0.00003,
            "Invalid normals in " + name,
        )
        require(len(ids) % 3 == 0 and ids.max() < len(xyz), "Invalid triangles in " + name)
        instances = refs[mesh_index]
        count += len(instances) * (len(ids) // 3)
        entry = doc["materials"][primitive["material"]]
        mat = entry["pbrMetallicRoughness"]
        if entry["name"].startswith("跳远 · 黄砂"):
            sand_beds += 1
            require(mat["roughnessFactor"] == 1 and mat["metallicFactor"] == 0, "Reflective sand")
            base = doc["textures"][mat["baseColorTexture"]["index"]]["source"]
            bump = doc["textures"][entry["normalTexture"]["index"]]["source"]
            require(0 <= bump < len(doc["images"]) and bump != base, "Missing sand normal map")
        if "baseColorTexture" in mat:
            tex = doc["textures"][mat["baseColorTexture"]["index"]]
            require(0 <= tex["source"] < len(doc["images"]), "Missing texture for " + name)
            require(
                len(xyz) == len(read(doc, binary, attrs["TEXCOORD_0"], "VEC2")),
                "Missing UV coordinates in " + name,
            )
        prefix = name.partition(" / ")[0]
        if prefix == "球场行道树":
            part = "leaves" if "COLOR_0" in attrs else "trunk"
            if part == "leaves":
                rgb = read(doc, binary, attrs["COLOR_0"], "VEC3")
                require(
                    rgb.shape == xyz.shape and np.all((rgb >= 0) & (rgb <= 1)) and np.ptp(rgb[:, 1]) > 0.08,
                    "Missing leaf pigmentation",
                )
                require(mat["baseColorFactor"] == [1.0] * 4, "Crown tinted twice")
            world = []
            for inst in instances:
                matrix = np.array(inst["matrix"]).reshape(4, 4).T
                x, h, z = matrix[:3, 3]
                require(
                    np.allclose([x, h], [104.72, -0.053], atol=0.002) and np.linalg.det(matrix[:3, :3]) > 0,
                    "Tree placement or orientation error",
                )
                pair = trees[round(-z, 2)]
                require(part not in pair, "Repeated tree part")
                pair[part] = matrix
                world.append(xyz @ matrix[:3, :3].T + matrix[:3, 3])
            xyz = np.concatenate(world)
        else:
            require(
                len(instances) == 1 and "matrix" not in instances[0],
                "Unbaked or duplicate geometry " + name,
            )
        if prefix == "西北门坡道":
            ramp.append(xyz[ids.ravel()])
        a, b = bounds.get(prefix, (np.full(3, np.inf), np.full(3, -np.inf)))
        bounds[prefix] = np.minimum(xyz.min(axis=0), a), np.maximum(xyz.max(axis=0), b)
    check_ramp(ramp)
    check_avenue(trees)
    require(sand_beds == 1, "Expected a single sand bed in the preview")
    for group, (lo, hi) in bounds.items():
        require(
            (lo >= [-16, -2, -98]).all() and (hi <= [147, 25, 98]).all(),
            "Outside stadium bounds in " + group,
        )
    for label in ("校训", "护栏", "环道", "篮球", "足球", "场务", "西北场门", "沙坑", "裁切基台"):
        require(any(label in k for k in bounds), "Missing group " + label)
    require(
        150000 <= count < 1200000 and draws < 1000 and len(raw) < 45000000,
        "Unexpected preview geometry or file size",
    )
    print(
        "PASS",
        draws,
        "draws",
        count,
        "triangles",
        len(raw),
        "bytes,",
        len(trees),
        "trees, north-west ramp present",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Check the local Qilin South stadium preview")
    parser.add_argument("glb", type=Path)
    parser.add_argument("--source", type=Path, help="optional .blend to match against the source digest")
    args = parser.parse_args()
    check(args.glb, args.source)
