# SPDX-License-Identifier: MIT
"""Current campus survey in world metres (east, up, south).

Install engine dependencies with npm ci.  The read-only reader uses the native
layer resolver and returns only live, source-addressable faces. WSP labels
retain their page digest at every LOD. RGB is the original unconverted tint
(first vertex of a GLB face, white on UV-only WSP faces). Shader displacement,
new client-side subdivisions and optional scenery are outside this survey.
"""
import gzip
import hashlib
import json
import os
from functools import lru_cache
from pathlib import Path
import struct
import subprocess

import numpy as np

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[2]
BOX = (-1125., -430., -968., -307.)
WSP = np.dtype([("face", "<u4"), ("ink", "u1", 4), ("p", "<f4", (3, 3))])


def read(path):
    return json.loads(path.read_bytes())


def digest(data):
    return hashlib.sha256(data).hexdigest()


def window(p, box):
    x, z, X, Z = box
    return ((p[:, :, 0].max(1) >= x) & (p[:, :, 0].min(1) <= X)
            & (p[:, :, 2].max(1) >= z) & (p[:, :, 2].min(1) <= Z))


@lru_cache(maxsize=2)
def _native(box, engine):
    env = {**os.environ, "TSX_DISABLE_CACHE": "1", "NODE_DISABLE_COMPILE_CACHE": "1"}
    packet = subprocess.check_output(
        ["node", "--import", "tsx", str(HERE / "blocks.mjs"), *map(str, box)],
        cwd=engine, env=env)
    render, contacts = [], []
    offset = 0
    while offset < len(packet):
        a, b = struct.unpack_from("<II", packet, offset)
        offset += 8
        header = json.loads(packet[offset:offset + a])
        offset += a
        if header.get("done"):
            if offset != len(packet):
                raise ValueError("Unexpected trailing survey bytes")
            return render, contacts, np.asarray(header["points"], dtype=float), header["trees"]
        key = header["key"]
        if key.startswith("wsp:"):
            rows = np.frombuffer(packet, WSP, b // WSP.itemsize, offset)
            render.append((rows["p"], rows["ink"][:, :3], key, rows["face"], header))
        else:
            p = np.frombuffer(packet, "<f4", b // 4, offset).reshape(-1, 3, 3)
            ids = np.flatnonzero(window(p, box))
            if ids.size:
                contacts.append((p[ids], key, ids, dict(header, active=len(p))))
        offset += b
    raise ValueError("Missing final survey record")


def attribute(doc, buf, index):
    a = doc["accessors"][index]
    view = doc["bufferViews"][a["bufferView"]]
    dtype = np.dtype({5126: "<f4", 5125: "<u4", 5123: "<u2", 5122: "<i2",
                      5121: "u1", 5120: "i1"}[a["componentType"]])
    fields = {"VEC3": 3, "VEC4": 4, "VEC2": 2, "SCALAR": 1}[a["type"]]
    return np.ndarray((a["count"], fields), dtype=dtype, buffer=buf,
                      offset=view.get("byteOffset", 0) + a.get("byteOffset", 0),
                      strides=(view.get("byteStride", dtype.itemsize * fields), dtype.itemsize))


def glb_blocks(box=BOX, engine=ENGINE):
    """Huashan world-space GLBs. The separately instanced hs17 wings are protected."""
    x, z, X, Z = box
    book = read(engine / "content/authoring/huashan/index.json")
    for site in book["sites"]:
        asset = site["asset"]
        lo, hi = site["bounds"]
        if lo[0] > X or hi[0] < x or lo[2] > Z or hi[2] < z:
            continue
        blob = (engine / "public/models" / (asset + ".glb.gz")).read_bytes()
        if digest(blob) != site["glbSHA256"]:
            raise ValueError("Stale Huashan model " + asset)
        raw = gzip.decompress(blob)
        n = struct.unpack_from("<I", raw, 12)[0]
        doc = json.loads(raw[20:20 + n])
        buf = memoryview(raw)[28 + n:]
        for node in doc["nodes"]:
            if any(f in node for f in ("matrix", "translation", "rotation", "scale", "extensions")):
                raise ValueError("Unexpected transformed draw " + node["name"])
            (primitive,) = doc["meshes"][node["mesh"]]["primitives"]
            fields = primitive["attributes"]
            faces = attribute(doc, buf, primitive["indices"]).reshape(-1, 3)
            p = attribute(doc, buf, fields["POSITION"])[faces]
            ids = np.flatnonzero(window(p, box))
            if not ids.size:
                continue
            rgb = attribute(doc, buf, fields["COLOR_0"])[faces[ids, 0], :3]
            key = "glb:" + asset + ":" + node["name"]
            yield p[ids], rgb, key, ids, dict(asset=asset, size=len(faces), node=node["name"])


def grid_rows(box=BOX, engine=ENGINE):
    return _native(tuple(box), Path(engine))[2]


def tree_rows(box=BOX, engine=ENGINE):
    """Local mounted tree roots [x, y, z, index, current ground]."""
    return _native(tuple(box), Path(engine))[3]


def grid_points(box=BOX, engine=ENGINE):
    """Live grid vertices [x, y, z] after placement, roadbed and sitefit."""
    return grid_rows(box, engine)[:, :3].copy()


def render_rows(box=BOX, engine=ENGINE):
    yield from _native(tuple(box), Path(engine))[0]
    yield from glb_blocks(box, Path(engine))


def contact_rows(box=BOX, engine=ENGINE):
    yield from _native(tuple(box), Path(engine))[1]


def render_blocks(box=BOX, engine=ENGINE):
    """Yield (xyz[n,3,3], rgb[n,3], key) for live WSP and Huashan site draws."""
    for p, rgb, key, _, _ in render_rows(box, engine):
        yield p, rgb, key


def contact_blocks(box=BOX, engine=ENGINE):
    """Yield (xyz[n,3,3], key) from the signed, mounted contacts."""
    for p, key, _, _ in contact_rows(box, engine):
        yield p, key


if __name__ == "__main__":
    from collections import Counter
    totals = Counter()
    for p, rgb, key in render_blocks():
        totals[":".join(key.split(":")[:2])] += len(p)
    print("Live mesh triangles", dict(totals))
    print("Live contact triangles", sum(len(p) for p, _ in contact_blocks()))
