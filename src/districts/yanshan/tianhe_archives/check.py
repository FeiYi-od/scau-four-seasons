# SPDX-License-Identifier: GPL-3.0-only
"""Read-only, standard library checks of digitized ground surfaces and the packed GLB."""

import ast
import collections
import json
import math
import struct
from pathlib import Path

root = Path(__file__).parent
for f in root.glob("*.py"):
    ast.parse(f.read_text("utf-8-sig"))
data = json.loads((root / "site.json").read_text("utf-8-sig"))
net = collections.defaultdict(list)
tri = data[0][3]


def cross(a, b, p):
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])


edge = {}
for i, t in enumerate(tri):
    assert abs(cross(*t)) > 1e-7
    for a, b in zip(t, t[1:] + t[:1]):
        k = tuple(sorted((tuple(a), tuple(b))))
        if k in edge:
            j = edge[k]
            net[j].append(i)
            net[i].append(j)
        edge[k] = i


def locate(u, v):
    a = math.atan2(18, 399)
    x = (u - 790) / 9.74
    y = (465 - v) / 9.74
    p = (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a))
    for i, t in enumerate(tri):
        c = [cross(a, b, p) for a, b in zip(t, t[1:] + t[:1])]
        if min(c) >= 0 or max(c) <= 0:
            return i
    raise AssertionError((u, v))


def reaches(i):
    q = [i]
    seen = {i}
    while q:
        for j in net[q.pop()]:
            if j not in seen:
                seen.add(j)
                q.append(j)
    return seen


routes = [
    (1230, 1082),
    (270, 1082),
    (130, 747),
    (715, 1320),
    (773, 897),
    (430, 552),
    (733, 222),
    (1203, 386),
    (1101, 614),
    (964, 820),
]
for site in routes:
    assert len(reaches(locate(*site))) == len(tri)
print("Road surface connected in both directions:", len(routes), "checkpoints,", len(tri), "triangles")
# One hole (the building island) in a triangulated polygon means Euler characteristic zero.
vertices = set(v for e in edge for v in e)
assert len(vertices) - len(edge) + len(tri) == 0, "unexpected internal traffic island"
try:
    locate(1157, 487)
except AssertionError:
    pass
else:
    raise AssertionError("northeast end wall is still paved over")
ramps = next(fs for name, _, _, fs, _, _ in data if name.startswith("02b"))
levels = [p[2] for t in ramps for p in t]
assert min(levels) < 0.027 and max(levels) > 0.12
print("NE spur separated. Crossing heights", min(levels), max(levels))
file = root / "Tianhe.glb"
if file.is_file():
    content = file.read_bytes()
    magic, ver, size, n, typ = struct.unpack_from("<4sIII4s", content)
    assert magic == b"glTF" and ver == 2 and size == len(content) and typ == b"JSON"
    doc = json.loads(content[20 : 20 + n])
    assert len(doc["images"]) == 2
    assert all("uri" not in b for b in doc["images"] + doc["buffers"])
    assert doc["buffers"][0]["byteLength"] == size - n - 28
    for v in doc["bufferViews"]:
        assert v.get("byteOffset", 0) + v["byteLength"] <= size - n - 28
    for key in ["EXF", "EX26"]:
        node = next(a for a in doc["nodes"] if a["name"] == key)
        assert len(node["children"]) > 1 and node["scale"] == [0] * 3
    print(
        "GLB:",
        len(doc["nodes"]),
        "nodes,",
        len(doc["materials"]),
        "materials,",
        sum(doc["accessors"][p["indices"]]["count"] // 3 for m in doc["meshes"] for p in m["primitives"]),
        "unique triangles",
    )
