# SPDX-License-Identifier: MIT
"""Recover the static R79 East Lab wayfinding glyphs from packed Blender fonts.

In a clean, non-executing background Blender session after '--':
    campus.blend --out path/to/lab
The result is a visual layer. Never include lettering in colliders.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import struct
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from r79_blender import (DATUM, FRAME, ROTATION, SCENE, digest, extents, key, local_triangles,
                         material_info, save, world_triangles)


TAG = "taishan-eastlab-signs"
SOURCES = {"R60 · 东区实验楼": "taishan-eastlab", "R60 · 东实主梯": "taishan-eastlab-lift"}
STATIC = {
    "423 · 墙体、门窗及天花": "423 · 门牌",
    "423 · 讲台与白板": "423 · 讲台",
    "坡道 · 从三阶望过去": "东实 · 入口",
    "实梯景 · 四层厅口导向": "东实 · 4F 导向",
}


def batch(collection, name):
    if collection == "东实 · 主梯与门厅":
        if name.startswith(("东实 · 转角层牌", "东实 · 层号")):
            return "东实 · 楼梯"
        return "东实 · 入口"
    if collection == "实梯景 · 六层候梯厅":
        floor = name.split(" · ")[1].split()[0]
        if floor not in {f"{k}F" for k in range(1, 7)}:
            raise ValueError(name)
        return "东实 · 候梯 " + floor
    if collection == "423 · 第 21 号机练习" and name == "423 · 编号铭牌":
        return "423 · 21 号机"
    return STATIC.get(collection)


def glyph_index(data, scalar):
    # Only single-face OpenType fonts are packed here. A rendered .notdef box
    # also has faces, so test Unicode cmap coverage before meshing the text.
    count = struct.unpack_from(">H", data, 4)[0]
    for i in range(count):
        tag, _, table, _ = struct.unpack_from(">4sIII", data, 12 + i * 16)
        if tag == b"cmap":
            break
    else:
        raise ValueError("Missing cmap")
    for i in range(struct.unpack_from(">H", data, table + 2)[0]):
        platform, code, ofs = struct.unpack_from(">HHI", data, table + 4 + i * 8)
        if platform != 0 and (platform, code) not in {(3, 1), (3, 10)}:
            continue
        start = table + ofs
        fmt = struct.unpack_from(">H", data, start)[0]
        if fmt == 12:
            for j in range(struct.unpack_from(">I", data, start + 12)[0]):
                low, high, first = struct.unpack_from(">III", data, start + 16 + j * 12)
                if low <= scalar <= high:
                    return first + scalar - low
        if fmt == 4:
            n = struct.unpack_from(">H", data, start + 6)[0] // 2
            for j in range(n):
                base = start + 14 + 2 * j
                high = struct.unpack_from(">H", data, base)[0]
                if scalar > high:
                    continue
                low = struct.unpack_from(">H", data, base + 2 * n + 2)[0]
                if scalar < low:
                    break
                delta = struct.unpack_from(">h", data, base + 4 * n + 2)[0]
                pointer = base + 6 * n + 2
                step = struct.unpack_from(">H", data, pointer)[0]
                if not step:
                    return (scalar + delta) % 65536
                index = struct.unpack_from(">H", data, pointer + step + 2 * (scalar - low))[0]
                return (index + delta) % 65536 if index else 0
    return 0


def inspect_fonts(fonts):
    result = {}
    for font, chars in fonts.items():
        if not font.packed_file:
            raise ValueError(("Missing packed font", font.name))
        data = font.packed_file.data
        glyphs = {c: glyph_index(data, ord(c)) for c in sorted(chars) if not c.isspace()}
        if not all(glyphs.values()) or "\ufffd" in glyphs:
            raise ValueError(("Missing Unicode mapping", font.name, glyphs))
        result[font.name] = dict(sha256=hashlib.sha256(data).hexdigest(), glyphs=glyphs)
    return result


def front(ev):
    mesh = ev.to_mesh()
    try:
        points, vertices, normals, loops, slots = local_triangles(mesh)
    finally:
        ev.to_mesh_clear()
    # Keep the actual front cap, not a newly typeset billboard or offset quad.
    fit = {}
    if ev.name.startswith("东实 · 转角层牌"):
        # Five stair landings use a 795 mm face. The fixed-width source
        # inserts three blanks on both sides of '/', putting both numbers
        # outside the board. Slide the two intact digits towards the centre.
        x = points[:, 0]
        side = np.where(x < -.2, -1, np.where(x > .2, 1, 0))
        if (np.ptp(side[vertices], axis=1) != 0).any() or not 1.13 < np.ptp(x) < 1.17:
            raise ValueError(("Unexpected stair lettering", ev.name))
        inset = (float(np.ptp(x)) - .64) / 2
        fit = dict(layout=dict(sourceWidth=float(np.ptp(x)), digitInset=inset, targetWidth=.64))
        x -= inset * side
    mask = (points[vertices, 2] == points[:, 2].max()).all(axis=1)
    xyz, _, slots = world_triangles(
        (points, vertices[mask], normals, loops[mask], slots[mask]), np.asarray(ev.matrix_world))
    normal = ROTATION @ np.asarray(ev.matrix_world)[:3, 2]
    normal /= np.linalg.norm(normal)
    area = np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0]) @ normal
    good = np.abs(area) > 1e-10
    if not good.any() or slots.any() or not np.isfinite(xyz).all():
        raise ValueError(("Invalid glyph geometry", ev.name))
    xyz[area < 0] = xyz[area < 0][:, [0, 2, 1]]
    xyz = xyz[good]
    return xyz, np.broadcast_to(normal.astype("<f4"), xyz.shape), len(vertices), fit


def extract(path, out, sha):
    import bpy
    with bpy.data.libraries.load(str(path), link=True) as (src, linked):
        if SCENE not in src.scenes or not set(SOURCES).issubset(src.collections):
            raise ValueError("Missing R79 East Lab")
        linked.collections = list(SOURCES)
    for col in linked.collections:
        bpy.context.scene.collection.children.link(col)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    fonts, groups, excluded, found = defaultdict(set), defaultdict(list), Counter(), Counter()
    for col in linked.collections:
        for obj in sorted(col.all_objects, key=lambda o: o.name):
            if obj.type != "FONT":
                continue
            found[col.name] += 1
            collection, = obj.users_collection
            name = batch(collection.name, obj.name)
            if not name or obj.hide_render:
                excluded[collection.name] += 1
                continue
            groups[name].append((obj, collection.name, SOURCES[col.name]))
            fonts[obj.data.font].update(obj.data.body)
    verified = inspect_fonts(fonts)
    if list(found.values()) != [224, 69] or sum(map(len, groups.values())) != 79:
        raise ValueError(("Review the static text selection", found, excluded))
    table, materials, rows, chunks = {}, [], [], []
    start = total = 0
    for group, elements in sorted(groups.items()):
        labels, used, raw = [], set(), 0
        first = start
        for obj, collection, origin in elements:
            ev = obj.evaluated_get(graph)
            xyz, normal, count, fit = front(ev)
            slot, = ev.material_slots
            mat = slot.material
            if mat.name not in table:
                table[mat.name] = len(materials)
                materials.append(material_info(mat))
            index = table[mat.name]
            used.add(index)
            labels.append(dict(id=key(origin, obj.name), name=obj.name, source=origin, collection=collection,
                               text=obj.data.body, font=obj.data.font.name, type="FONT", start=start,
                               triangles=len(xyz), rawTriangles=count, material=index, bounds=extents(xyz), **fit))
            chunks.append((xyz, normal, np.full(len(xyz), len(rows), dtype="<u4"),
                           np.full(len(xyz), index, dtype="<u4")))
            start += len(xyz)
            raw += count
        total += raw
        rows.append(dict(id=key(TAG, group), name=group, collection=group, type="MESH",
                         mesh=group, start=first, triangles=start - first, rawTriangles=raw, role="sign",
                         bounds=extents(np.array([o["bounds"] for o in labels])),
                         labels=labels, materials=sorted(used)))
    if start > 19000 or len(rows) > 12:
        raise ValueError(("Check sign mesh budget", start, len(rows)))
    out.mkdir(parents=True, exist_ok=True)
    dest = out / (TAG + ".bin")
    temp = dest.with_suffix(".bin.tmp")
    with temp.open("wb") as stream:
        for layer in zip(*chunks):
            for item in layer:
                stream.write(item.tobytes())
    if temp.stat().st_size != 80 * start:
        raise ValueError("Bad sign payload")
    temp.replace(dest)
    bounds = extents(np.array([row["bounds"] for row in rows]))
    pivot = np.mean(bounds, axis=0).tolist()
    pivot[1] = bounds[0][1]
    counts = dict(objects=len(rows), meshes=len(rows), materials=len(materials), uniqueMeshes=len(rows),
                  instances=0, triangles=start, expandedTriangles=start, rawTriangles=total,
                  labels=sum(len(o["labels"]) for o in rows))
    save(dest.with_suffix(".json"), dict(schema=1, sha256=sha, geometry="font-front", scene=SCENE,
         coordinateFrame=FRAME, datum=DATUM, keys=["205381523"], id=TAG, zone="taishan", codes=["TS-006"],
         name="东区实验楼 · 静态标识", collection=list(SOURCES)[0], parcel="205381523",
         bounds=bounds, pivot=pivot, pivotSource="bounds-base", retired=[], counts=counts, materials=materials,
         objects=rows, fonts=verified, sourceCounts=found, excluded=excluded, binarySha256=digest(dest)))
    print(TAG, counts, flush=True)


if __name__ == "__main__":
    import bpy
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("--out", type=Path, required=True)
    cli.add_argument("--catalog", type=Path, default=Path("content/authoring/r79.json"))
    args = cli.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if bpy.data.filepath or not bpy.app.background or bpy.context.preferences.filepaths.use_scripts_auto_execute:
        raise ValueError("Use a clean background session with auto-execution disabled")
    sha = digest(args.source)
    if sha != json.loads(args.catalog.read_bytes())["blend"]:
        raise ValueError("R79 digest mismatch")
    extract(args.source.resolve(), args.out.resolve(), sha)
