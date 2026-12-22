# SPDX-License-Identifier: GPL-3.0-only
"""Compare independently supplied static meshes. No append, export or remap."""
from collections import defaultdict
import hashlib
from pathlib import Path

import bpy

from extract import fresh, source
from record import ID, Witness, box, digest, identity, matrix, memberships, require, units, write


def images(tree, visited, cache):
    if not tree or tree in visited:
        return
    visited.add(tree)
    for node in tree.nodes:
        image = getattr(node, "image", None)
        if image:
            # Do not read arbitrary external files mentioned in an input.
            if image not in cache:
                cache[image] = [hashlib.sha256(f.packed_file.data).hexdigest() for f in image.packed_files]
            yield [image.name_full, image.colorspace_settings.name, cache[image]]
        yield from images(getattr(node, "node_tree", None), visited, cache)


def inspect(path):
    revision = source(path)
    fresh(path)
    scale = units(bpy.context.scene)["metersPerUnit"]
    witness, members = Witness(), memberships()
    finishes, pixels = {}, {}
    items = {}
    for obj in bpy.data.objects:
        if obj.type != "MESH":
            continue
        key = obj.get(ID) or identity(obj)
        require(key not in items, "重复对象标识 " + key)
        review = []
        if obj.library or obj.data.library or obj.parent or obj.constraints or obj.modifiers:
            review.append("dependencies")
        if obj.animation_data or obj.data.animation_data or obj.data.shape_keys:
            review.append("animation")
        if obj.data.has_custom_normals:
            review.append("customNormals")
        slots = []
        for slot in obj.material_slots:
            mat = slot.material
            if mat not in finishes:
                used = list(images(mat.node_tree, set(), pixels)) if mat else []
                finishes[mat] = (digest([witness.material(mat), used]), any(not x[2] for x in used))
            stamp, missing = finishes[mat]
            if missing:
                review.append("unpackedImage")
            if mat and (mat.library or mat.animation_data or mat.node_tree and mat.node_tree.animation_data):
                review.append("linkedMaterial")
            slots.append([slot.link, stamp])
        items[key] = dict(name=obj.name_full, mesh=obj.data.name_full, collections=members.get(obj, []),
                          geometry=witness.data(obj), finish=digest(slots), world=matrix(obj.matrix_world),
                          boundsM=box(obj, scale), review=sorted(set(review)))
    require(source(path) == revision, "扫描中源文件发生变化")
    return dict(source=revision, unit=scale, meshes=len(witness.geometry), items=items)


def changes(before, after):
    rows = []
    for key in sorted(before.keys() | after.keys()):
        a, b = before.get(key), after.get(key)
        fields = [k for k in a if a[k] != b[k]] if a and b else ["added" if b else "removed"]
        if fields:
            rows.append(dict(id=key, name=(b or a)["name"], fields=fields,
                             oldBoundsM=a and a["boundsM"], newBoundsM=b and b["boundsM"]))
    return rows


def scan(options):
    paths = [options.base, *options.peer]
    if options.updated:
        paths.append(options.updated)
    paths = [Path(p).expanduser().resolve(strict=True) for p in paths]
    require(all(p.is_file() and p.suffix.lower() == ".blend" for p in paths), "仅接收 .blend 底本")
    require(len(paths) == len(set(paths)), "重复的底本")
    books = [inspect(path) for path in paths]
    groups = defaultdict(list)
    for idx, book in enumerate(books):
        # A revision of the same original is not independent evidence of reuse.
        if options.updated and idx == len(books)-1:
            continue
        for key, row in book["items"].items():
            groups[book["unit"], row["geometry"]].append((idx, key, row))
    candidates = []
    for (unit, geometry), rows in groups.items():
        if len(rows) < 2:
            continue
        matches = defaultdict(list)
        for i, key, r in rows:
            matches[i, r["finish"], tuple(r["review"])].append((key, r))
        first = []
        for (i, finish, review), values in sorted(matches.items()):
            key, row = values[0]
            first.append(dict(source=i, example=key, object=row["name"], mesh=row["mesh"],
                              count=len(values), finish=finish, review=review))
        different = len({books[i]["source"]["sha256"] for i, _, _ in rows}) > 1
        same = defaultdict(set)
        for row in first:
            if not row["review"]:
                same[row["finish"]].add(books[row["source"]]["source"]["sha256"])
        candidates.append(dict(geometry=geometry, unit=unit, uses=len(rows), multipleSources=different,
                               comparableFinish=any(len(v)>1 for v in same.values()), variants=first))
    candidates.sort(key=lambda v: (not v["multipleSources"], -v["uses"], v["geometry"]))
    # Store references, not copies of vertices, photos or absolute paths.
    sources = []
    for i, book in enumerate(books):
        cursor = f"source-{i}.json"
        write(options.out/cursor, book)
        sources.append(dict(**book["source"], index=cursor, objects=len(book["items"]), meshes=book["meshes"]))
    result = dict(schema=1, sources=sources, candidates=candidates, axes="source XYZ, bounds in metres, Z up")
    if options.updated:
        result["revision"] = dict(index=len(books)-1, unitChanged=books[0]["unit"] != books[-1]["unit"],
                                  changes=changes(books[0]["items"], books[-1]["items"]))
    write(options.out/"reuse.json", result)
    print("已比对网格", len(books), "份底本，重复几何", len(candidates),
          "组，跨底本", sum(r["multipleSources"] for r in candidates), "组。候选需要人工核对后再组装。")
