# SPDX-License-Identifier: GPL-3.0-only
"""Verify a standalone Heyuan preview with Python and NumPy, without Blender.

python check_glb.py output/heyuan.glb [--source output/heyuan.blend]
"""

import argparse
import json
import struct
from hashlib import sha256
from pathlib import Path

import numpy as np


def require(ok, message):
    if not ok:
        raise ValueError(message)


def unpack(raw):
    magic, version, length, header, kind = struct.unpack_from("<4sIII4s", raw)
    require(
        (magic, version, length, kind) == (b"glTF", 2, len(raw), b"JSON"),
        "Invalid GLB header",
    )
    doc = json.loads(raw[20 : 20 + header])
    size, kind = struct.unpack_from("<I4s", raw, 20 + header)
    binary = memoryview(raw)[28 + header :]
    require(
        kind == b"BIN\0" and size == len(binary) and not size % 4,
        "Invalid binary chunk",
    )
    require(
        doc["buffers"] == [{"byteLength": size}] and not doc.get("images"),
        "External asset",
    )
    require(
        doc["asset"]["version"] == "2.0" and doc["asset"]["extras"]["site"] == "QN-006",
        "Wrong site",
    )
    for view in doc["bufferViews"]:
        start, length = view["byteOffset"], view["byteLength"]
        require(
            view["buffer"] == 0
            and start >= 0
            and start % 4 == 0
            and length > 0
            and start + length <= size,
            "Invalid bufferView",
        )
    return doc, binary


def read(doc, binary, index, kind):
    require(0 <= index < len(doc["accessors"]), "Bad accessor reference")
    acc = doc["accessors"][index]
    require(0 <= acc["bufferView"] < len(doc["bufferViews"]), "Bad view reference")
    view = doc["bufferViews"][acc["bufferView"]]
    width = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[kind]
    dtype = np.dtype({5123: "<u2", 5125: "<u4", 5126: "<f4"}[acc["componentType"]])
    require(
        acc["type"] == kind and dtype.kind == ("u" if width == 1 else "f"),
        "Invalid format",
    )
    require(view["target"] == (34963 if width == 1 else 34962), "Invalid data binding")
    n = width * acc["count"]
    require(
        n > 0 and n * dtype.itemsize == view["byteLength"], "Invalid attribute size"
    )
    result = np.frombuffer(binary, dtype, n, view["byteOffset"]).reshape(-1, width)
    require(np.isfinite(result).all(), "Nonfinite attribute")
    return result


def check(path, source=None):
    raw = path.read_bytes()
    doc, binary = unpack(raw)
    if source:
        require(
            doc["asset"]["extras"]["sourceSha256"]
            == sha256(source.read_bytes()).hexdigest(),
            "Preview and Blender source do not match",
        )
    nodes = doc["nodes"]
    active = doc["scenes"][doc["scene"]]["nodes"]
    require(sorted(active) == list(range(len(nodes))), "Incomplete active scene")
    require(
        sorted(n["mesh"] for n in nodes) == list(range(len(doc["meshes"]))),
        "Missing mesh",
    )
    draws, groups, names = len(nodes), set(), set()
    total = 0
    for node in nodes:
        require(set(node) == {"name", "mesh"}, "Unexpected transformation or hierarchy")
        group = node["name"][:2]
        require(group != "90", "Background scenery in the interior preview")
        groups.add(group)
        obj = doc["meshes"][node["mesh"]]
        require(node["name"] == obj["name"], "Object name mismatch")
        (prim,) = obj["primitives"]
        attrs = prim["attributes"]
        xyz = read(doc, binary, attrs["POSITION"], "VEC3")
        normal = read(doc, binary, attrs["NORMAL"], "VEC3")
        ids = read(doc, binary, prim["indices"], "SCALAR")
        label = obj["name"]
        require(
            len(ids) % 3 == 0 and ids.max() < len(xyz), "Invalid triangles " + label
        )
        require(
            normal.shape == xyz.shape
            and np.allclose(np.linalg.norm(normal, axis=1), 1, atol=2e-5),
            "Invalid split normals " + label,
        )
        bounds = doc["accessors"][attrs["POSITION"]]
        lo, hi = xyz.min(axis=0), xyz.max(axis=0)
        require(
            np.allclose(bounds["min"], lo) and np.allclose(bounds["max"], hi),
            "Invalid object bounds " + label,
        )
        total += len(ids) // 3
        require(0 <= prim["material"] < len(doc["materials"]), "Invalid material")
        m = doc["materials"][prim["material"]]
        name = m["name"]
        names.add(name)
        pbr = m["pbrMetallicRoughness"]
        tint = pbr["baseColorFactor"]
        require(label.endswith(" / " + name), "Material mismatch " + label)
        require(
            len(tint) == 4
            and all(
                0 <= x <= 1
                for x in (
                    *tint,
                    pbr["roughnessFactor"],
                    pbr["metallicFactor"],
                    *m.get("emissiveFactor", []),
                )
            ),
            "Invalid PBR values " + label,
        )
        if name == "透明软胶":
            rgba = read(doc, binary, attrs["COLOR_0"], "VEC4")
            require(
                m.get("alphaMode") == "BLEND"
                and len(rgba) == len(xyz)
                and np.all((rgba >= 0) & (rgba <= 1))
                and rgba[xyz[:, 1] < 0.14, 3].mean()
                > rgba[xyz[:, 1] > 1, 3].mean() + 0.24,
                "Missing translucent vinyl hem",
            )
            require(
                len(ids) == 14 * 16 * 10 * 6
                and lo[0] < -3
                and hi[0] > 3
                and hi[1] > 2.3,
                "Expected all fourteen curtain strips",
            )
        if name in {"蓝灰幕墙", "钢化夹胶玻璃", "门厅档口玻璃", "室内玻璃门"}:
            require(
                m.get("alphaMode") == "BLEND" and 0 < tint[3] < 1,
                "Opaque glazing " + name,
            )
        if name == "荷园 · 镜金":
            require(
                tint[0] > tint[1] > tint[2]
                and tint[0] > 0.8
                and pbr["metallicFactor"] > 0.3,
                "Incorrect gold pigment",
            )
            for sign in (-1, 1):
                part = xyz[xyz[:, 0] * sign > 0]
                require(
                    len(part) > 300
                    and np.ptp(part[:, 1]) > 0.93
                    and np.ptp(part[:, 2]) > 0.10
                    and part[:, 1].min() > 5.6,
                    "Missing raised entrance letter",
                )
        if name == "标牌 · 荷红":
            require(
                tint[0] > 5 * tint[1] and lo[0] < -0.7 and hi[0] > 0.7 and lo[1] > 2.4,
                "Missing two red printed characters",
            )
        if name == "楼梯 · 灯笼白光":
            require(
                max(m.get("emissiveFactor", [0])) > 0.5 and lo[0] < -6 and hi[0] > 6,
                "Missing illuminated stair pendants",
            )

    require(
        {"01", "02", "03", "04", "05", "06", "11", "12", "13", "14"} <= groups,
        "Missing entrance, courtyard, hall, services or stairs",
    )
    wanted = {
        "荷园 · 镜金",
        "标牌 · 荷红",
        "餐厅标识墨色",
        "楼梯 · 灯笼白光",
        "蓝灰幕墙",
        "钢化夹胶玻璃",
        "透明软胶",
        "室内玻璃门",
        "门厅档口玻璃",
    }
    require(not wanted - names, "Missing materials: " + str(sorted(wanted - names)))
    require(
        any(k.startswith("门前丛叶") for k in names)
        and any(k.startswith("花柜叶") for k in names),
        "Missing local planting",
    )
    print(
        "PASS",
        draws,
        "draws",
        total,
        "triangles",
        len(raw),
        "bytes, lettering, glass, lights and foliage",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Check the independent Heyuan GLB")
    parser.add_argument("glb", type=Path)
    parser.add_argument("--source", type=Path)
    args = parser.parse_args()
    check(args.glb, args.source)
