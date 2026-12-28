# SPDX-License-Identifier: MIT
"""Compute the neutral-pose bounding box from the existing Yukikaze GLB."""

import json

import numpy as np


def bounds(data):
    if data[:4] != b"glTF":
        raise ValueError("Expected a glTF binary")
    end = 20 + int.from_bytes(data[12:16], "little")
    gltf = json.loads(data[20:end])
    ensigns = [n for n in gltf["nodes"] if n.get("name") == "Ensign"]
    if len(ensigns) != 1 or ensigns[0].get("extras", {}).get("edition") != "mosaic":
        raise ValueError("Hongze Lake uses the mosaic-flag Yukikaze GLB")
    buf = memoryview(data)[end + 8 :]
    low = np.full(3, np.inf)
    high = -low

    def visit(index, parent):
        n = gltf["nodes"][index]
        if "matrix" in n:
            local = np.array(n["matrix"]).reshape(4, 4).T
        else:
            x, y, z, w = n.get("rotation", [0, 0, 0, 1])
            cross = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
            local = np.eye(4)
            local[:3, :3] = (np.eye(3) + 2 * (w * cross + cross @ cross)) * n.get(
                "scale", 1
            )
            local[:3, 3] = n.get("translation", 0)
        world = parent @ local
        for child in n.get("children", ()):
            visit(child, world)
        if "mesh" not in n:
            return
        for p in gltf["meshes"][n["mesh"]]["primitives"]:
            a = gltf["accessors"][p["attributes"]["POSITION"]]
            if (
                a["componentType"] != 5126
                or "sparse" in a
                or "skin" in n
                or "targets" in p
            ):
                raise ValueError(
                    "Expected static uncompressed positions from the Yukikaze exporter"
                )
            v = gltf["bufferViews"][a["bufferView"]]
            offset = v.get("byteOffset", 0) + a.get("byteOffset", 0)
            points = np.ndarray(
                (a["count"], 3), "<f4", buf, offset, (v.get("byteStride", 12), 4)
            )
            coords = points @ world[:3, :3].T + world[:3, 3]
            np.minimum(low, coords.min(axis=0), out=low)
            np.maximum(high, coords.max(axis=0), out=high)

    for node in gltf["scenes"][gltf.get("scene", 0)]["nodes"]:
        visit(node, np.eye(4))
    if not np.isfinite(high).all():
        raise ValueError("Empty model")
    # Keep the actual root and waterline, including asymmetric overhangs.
    return (2 * np.maximum(abs(low), abs(high))[[0, 2]] + 0.01).tolist()
