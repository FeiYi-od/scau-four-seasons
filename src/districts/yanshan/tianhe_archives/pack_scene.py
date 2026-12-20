# SPDX-License-Identifier: GPL-3.0-only
"""Portable repeating PBR colour maps and independent exhibition groups for glTF 2."""

import json
import struct
import zlib
from pathlib import Path

import numpy as np


def encode_png(tex):
    h, w, c = tex.shape

    def chunk(k, v):
        return struct.pack(">I", len(v)) + k + v + struct.pack(">I", zlib.crc32(k + v))

    raw = b"".join(b"\0" + row.tobytes() for row in tex)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 6))
        + chunk(b"IEND", b"")
    )


def tiles(name):
    rng = np.random.default_rng(1924)
    if name == "brick":
        y, x = np.mgrid[:416, :1536]
        row = y // 52
        u = x + 96 * (row % 2)
        color = rng.uniform(0.87, 1, (8, 8))[row, (u // 192) % 8]
        mortar = ((u % 192) < 5) | ((y % 52) < 5)
        color = np.where(mortar, 0.58, color) + rng.normal(0, 0.021, x.shape)
        color[(y % 52) == 5] *= 1.07
    else:
        color = np.full((512, 512), 0.857)
        for step, amount in [(1, 0.065), (4, 0.04), (16, 0.05), (64, 0.07)]:
            a = rng.normal(0, amount, (512 // step, 512 // step))
            a = a.repeat(step, 0).repeat(step, 1)
            for j in range(int(np.log2(step))):
                for axis in [0, 1]:
                    a = (a + np.roll(a, 2**j, axis)) / 2
            color += a
    return encode_png((np.clip(color * 255, 0, 255).astype("uint8"))[:, :, None].repeat(3, 2))


def pack(file):
    data = file.read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    meta = json.loads(data[20 : 20 + size])
    roots = meta["scenes"][0]["nodes"]
    for key in ("EX26", "EXF"):
        if any(n.get("name") == key for n in meta["nodes"]):
            continue
        ids = [i for i, n in enumerate(meta["nodes"]) if n.get("name", "").startswith(key + "_")]
        assert len(ids) >= 2
        for i in ids:
            roots.remove(i)
        roots.append(len(meta["nodes"]))
        meta["nodes"].append({"name": key, "scale": [0, 0, 0], "children": ids})
    if meta.get("images"):
        return
    buf = bytearray(data[28 + size :])

    def add(blob):
        i = len(meta["bufferViews"])
        meta["bufferViews"].append({"buffer": 0, "byteLength": len(blob), "byteOffset": len(buf)})
        buf.extend(blob)
        buf.extend(b"\0" * (-len(buf) % 4))
        return i

    meta["images"] = [
        {"bufferView": add(tiles(k)), "mimeType": "image/png", "name": k} for k in ("brick", "grain")
    ]
    meta["textures"] = [{"source": 0}, {"source": 1}]
    props = {}
    for i, mat in enumerate(meta["materials"]):
        k = mat["name"].split(" · ")[-1].split(".")[0]
        if k not in ("陶红", "绛", "石", "路缘", "芝", "沥青", "阶", "砖"):
            continue
        tex = 0 if k in ("陶红", "绛") else 1
        mat["pbrMetallicRoughness"]["baseColorTexture"] = {"index": tex}
        props[i] = tex
    for m in meta["meshes"]:
        for p in m["primitives"]:
            if p.get("material") not in props:
                continue
            a = meta["accessors"][p["attributes"]["POSITION"]]
            v = meta["bufferViews"][a["bufferView"]]
            xyz = np.ndarray(
                (a["count"], 3),
                dtype="<f4",
                buffer=buf,
                offset=v.get("byteOffset", 0) + a.get("byteOffset", 0),
                strides=(v.get("byteStride", 12), 4),
            ).copy()
            if props[p["material"]] == 0:
                uv = np.stack(((xyz[:, 0] - xyz[:, 2]) / 1.92, -xyz[:, 1] / 0.52), axis=-1)
            else:
                uv = np.stack(
                    ((xyz[:, 0] + 0.42 * xyz[:, 1]) / 3.7, (xyz[:, 2] + 0.69 * xyz[:, 1]) / 3.7), axis=-1
                )
            i = add(uv.astype("<f4").tobytes())
            meta["bufferViews"][i]["target"] = 34962
            p["attributes"]["TEXCOORD_0"] = len(meta["accessors"])
            meta["accessors"].append(
                {"bufferView": i, "componentType": 5126, "count": a["count"], "type": "VEC2"}
            )
    meta["buffers"][0]["byteLength"] = len(buf)
    chunk = json.dumps(meta, ensure_ascii=False, separators=(",", ":")).encode()
    chunk += b" " * (-len(chunk) % 4)
    file.write_bytes(
        data[:8]
        + struct.pack("<II", 28 + len(chunk) + len(buf), len(chunk))
        + b"JSON"
        + chunk
        + struct.pack("<I", len(buf))
        + b"BIN\0"
        + buf
    )


if __name__ == "__main__":
    pack(Path(__file__).with_name("Tianhe.glb"))
