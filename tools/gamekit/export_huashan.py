# SPDX-License-Identifier: MIT
"""Extract just the approved assets. Run in Blender with the source scene open.

blender --background --disable-autoexec file.blend --python export_huashan.py -- OUT
Outputs ENU metres, unmodified scene datum and linear RGB per triangle.
"""

import gzip
import struct
import sys
from pathlib import Path

import bpy

HALL = {
    "AC1 新学活": "rotunda",
    "ACX 新学活": "skylight",
    "新学活 · 107": "careers",
    "新学活 · 广场": "square",
    "新学活 · 折形": "wing",
}
STAND = {
    "西看台南侧": "south",
    "西看台中段": "middle",
    "西看台北侧": "north",
    "西看台 ·": "stands",
}


def assets():
    for group in bpy.data.collections:
        objects = sorted(
            (o for o in group.objects if o.type == "MESH"), key=lambda o: o.name
        )
        if group.name.startswith("星湖｜单孔石拱桥"):
            assert [o.name[:2] for o in objects] == [f"{i:02d}" for i in range(1, 9)]
            yield "bridge", objects
        if group.name.startswith("田径场西侧 · 实拍三栋配楼"):
            for name, key in STAND.items():
                (obj,) = [o for o in objects if o.name.startswith(name)]
                yield key, [obj]
        for name, key in HALL.items():
            if group.name.startswith(name):
                yield key, objects


def faces(obj):
    mesh = obj.data
    if obj.name.startswith("07  双道垂链"):
        # Each original 12 x 6 loop becomes a 6 x 3 loop. Retain the alternating
        # orientations and sag of every link, without baking the full chain geometry.
        assert len(mesh.vertices) and len(mesh.vertices) % 72 == 0
        for i in range(0, len(mesh.vertices), 72):
            for k in range(0, 12, 2):
                a, b = i + k * 6, i + (k + 2) % 12 * 6
                for j in (0, 2, 4):
                    t = (j + 2) % 6
                    yield (a + j, b + j, b + t), 0
                    yield (a + j, b + t, a + t), 0
        return
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        yield tri.vertices, tri.material_index


def export(objects):
    points, polygons = bytearray(), bytearray()
    for obj in objects:
        mesh = obj.data
        colours = [
            bytes(round(v * 255) for v in m.diffuse_color[:3]) for m in mesh.materials
        ]
        ids = {}
        for indices, material in faces(obj):
            for i in indices:
                if i not in ids:
                    ids[i] = len(points) // 12
                    points.extend(
                        struct.pack("<3f", *(obj.matrix_world @ mesh.vertices[i].co))
                    )
            polygons.extend(struct.pack("<B3I", 3, *(ids[i] for i in indices)))
            polygons.extend(colours[material])
    assert points and polygons
    header = (
        "ply\nformat binary_little_endian 1.0\ncomment ENU meters, linear colors\n"
        f"element vertex {len(points) // 12}\nproperty float x\nproperty float y\nproperty float z\n"
        f"element face {len(polygons) // 16}\nproperty list uchar uint vertex_indices\n"
        "property uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n"
    )
    return gzip.compress(header.encode() + points + polygons, compresslevel=6, mtime=0)


out = Path(sys.argv[sys.argv.index("--") + 1])
out.mkdir(exist_ok=True, parents=True)
parts = dict(assets())
assert set(parts) in ({"bridge"}, set(HALL.values()) | set(STAND.values()))
for key, objs in parts.items():
    data = export(objs)
    with (out / (key + ".ply.gz")).open("xb") as target:
        target.write(data)
    print(key, len(data))
