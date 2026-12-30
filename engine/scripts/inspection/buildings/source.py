# SPDX-License-Identifier: MIT
"""Read a signed building without importing an author script or a campus scene."""
import json
import lzma
import re
import struct
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def require(test, message):
    if not test:
        raise ValueError(message)


def read(path):
    return json.loads(Path(path).read_bytes())


def digest(b):
    return sha256(b).hexdigest()


def body(path, ref):
    raw = path.read_bytes()
    if path.suffix == ".xz":
        size = ref["bytes"]
        require(0 < size < 64*1024**2, "Not a single, independently editable building")
        stream = lzma.LZMADecompressor(format=lzma.FORMAT_XZ, memlimit=80*1024**2)
        raw = stream.decompress(raw, max_length=size+1)
        require(stream.eof and not stream.unused_data, "Truncated or concatenated source")
    require(len(raw) == ref["bytes"] and digest(raw) == ref["sha256"], f"Source changed: {path.name}")
    return raw


def pose(spec):
    x, y, z, yaw = spec["pose"]
    require(np.isfinite([x, y, z, yaw]).all() and -180 <= yaw <= 180, "Bad registration")
    return np.array([x, y, z], float), Rotation.from_euler("y", yaw, degrees=True).as_matrix()


@dataclass
class Part:
    node: int | str
    primitive: int | str
    name: str
    material: int
    position: np.ndarray
    normal: np.ndarray
    uv: np.ndarray | None
    faces: np.ndarray
    colors: np.ndarray | None = None
    finish: str | None = None

    @property
    def key(self):
        return f"{self.node}.{self.primitive}"

    @property
    def triangles(self):
        return self.position[self.faces]


class Source:
    def __init__(self, src):
        signature, version, length, size, tag = struct.unpack_from("<4sIII4s", src)
        require(signature == b"glTF" and version == 2 and length == len(src)
                and tag == b"JSON" and size % 4 == 0, "Expected a complete GLB2")
        gl = self.gl = json.loads(src[20:20+size])
        n, tag = struct.unpack_from("<I4s", src, 20+size)
        self.bin = memoryview(src)[28+size:]
        require(tag == b"BIN\0" and n == len(self.bin) and n % 4 == 0
                and len(gl["buffers"]) == 1 and 0 <= n-gl["buffers"][0]["byteLength"] <= 3
                and not any("uri" in row for k in ("buffers", "images") for row in gl.get(k, [])),
                "Expected embedded geometry and paint")
        require(not any(gl.get(k) for k in ("skins", "animations")) and len(gl["scenes"]) == 1
                and set(gl.get("extensionsRequired", [])) <= {"KHR_mesh_quantization", "KHR_texture_transform"},
                "Only a static self-contained building is supported")
        for view in gl["bufferViews"]:
            start = view.get("byteOffset", 0)
            require(view["buffer"] == 0 and 0 <= start < start+view["byteLength"] <= gl["buffers"][0]["byteLength"],
                    "Invalid GLB buffer range")

    def image(self, i):
        row = self.gl["images"][i]
        v = self.gl["bufferViews"][row["bufferView"]]
        offset = v.get("byteOffset", 0)
        require(row["mimeType"] in ("image/png", "image/jpeg", "image/webp"), "Unsupported image")
        return self.bin[offset:offset+v["byteLength"]].tobytes()

    def array(self, key):
        a = self.gl["accessors"][key]
        require("sparse" not in a, "Sparse accessor")
        v = self.gl["bufferViews"][a["bufferView"]]
        dtype = np.dtype({5126: "<f4", 5125: "<u4", 5123: "<u2", 5122: "<i2",
                          5121: "u1", 5120: "i1"}[a["componentType"]])
        width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        size = width*dtype.itemsize
        stride = v.get("byteStride", size)
        offset = a.get("byteOffset", 0)
        count = a["count"]
        require(count > 0 and offset >= 0 and stride >= size and
                (count-1)*stride+size+offset <= v["byteLength"], "Truncated GLB accessor")
        arr = np.ndarray((count, width), dtype, buffer=self.bin, offset=v.get("byteOffset", 0)+offset,
                         strides=(stride, dtype.itemsize))
        if a.get("normalized"):
            require(dtype.kind in "ui", "Normalized float")
            return np.maximum(-1., arr.astype(float)/np.iinfo(dtype).max)
        return arr

    def parts(self):
        g = self.gl
        seen = set()

        def visit(i, parent):
            require(i not in seen, "Duplicate scene node")
            seen.add(i)
            n = g["nodes"][i]
            if "matrix" in n:
                local = np.array(n["matrix"], dtype=float).reshape(4, 4).T
            else:
                local = np.eye(4)
                rot = Rotation.from_quat(n.get("rotation", [0, 0, 0, 1])).as_matrix()
                local[:3, :3] = rot*np.array(n.get("scale", [1., 1., 1.]))
                local[:3, 3] = n.get("translation", [0., 0., 0.])
            tr = parent@local
            if "mesh" in n:
                require(not n.get("extensions"), "Unexpanded building instance")
                mesh = g["meshes"][n["mesh"]]
                for j, row in enumerate(mesh["primitives"]):
                    attrs = row["attributes"]
                    require(row.get("mode", 4) == 4 and not row.get("targets")
                            and not set(attrs)-{"POSITION", "NORMAL", "TEXCOORD_0", "COLOR_0", "TANGENT"},
                            "Unhandled primitive or UV channel")
                    points = self.array(attrs["POSITION"])@tr[:3, :3].T+tr[:3, 3]
                    faces = (self.array(row["indices"]) if "indices" in row else np.arange(len(points))).reshape(-1, 3)
                    if np.linalg.det(tr[:3, :3]) < 0:
                        faces = faces[:, ::-1]
                    require(faces.dtype.kind in "iu" and len(faces) and faces.max() < len(points)
                            and faces.min() >= 0 and np.isfinite(points).all(), "Invalid triangle")
                    normals = self.array(attrs["NORMAL"])@np.linalg.inv(tr[:3, :3])
                    lengths = np.linalg.norm(normals, axis=1)
                    require(len(points) == len(normals) and lengths.min() > 1e-7 and
                            np.isfinite(lengths).all(), "Invalid normals")
                    uv = self.array(attrs["TEXCOORD_0"]) if "TEXCOORD_0" in attrs else None
                    col = self.array(attrs["COLOR_0"]) if "COLOR_0" in attrs else None
                    for extra in (uv, col):
                        require(extra is None or len(extra) == len(points) and np.isfinite(extra).all(),
                                "Invalid vertex attributes")
                    yield Part(i, j, n.get("name") or mesh.get("name") or f"node-{i}",
                               row["material"], points, normals/lengths[:, None], uv, faces.astype(np.int32), col)
            for child in n.get("children", []):
                yield from visit(child, tr)

        for root in g["scenes"][0]["nodes"]:
            yield from visit(root, np.eye(4))


def source_path(folder, spec):
    name = spec["id"]
    require(re.fullmatch("[A-Z]{2}-[0-9]{3}", name), "Bad district code")
    flat = folder / (name+".glb")
    if flat.is_file():
        return flat
    path = (folder/spec["glb"]["path"]).resolve(strict=True)
    require(path.is_relative_to(folder.resolve()) and (path.suffix == ".glb" or path.name == name+".glb.xz"), "Unbound source")
    return path


def load(folder, spec):
    raw = body(source_path(folder, spec), spec["glb"])
    g = Source(raw)
    parts = list(g.parts())
    require(sum(len(p.faces) for p in parts) == spec["triangles"], "Unexpected source geometry")
    require(len(g.gl.get("images", [])) == spec["images"], "Unexpected texture table")
    return g, parts
