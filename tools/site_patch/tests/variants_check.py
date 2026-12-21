# SPDX-License-Identifier: GPL-3.0-only
"""Reopen a pair in an empty scratch project and exercise both material paths."""
from pathlib import Path
import json
import math
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from extract import fresh
from record import mesh_signature, require, sha, write
from variants import finish


def verify_pair(library, out):
    path = library/"variants.blend"
    record = json.loads((library/"variants.json").read_text(encoding="utf8"))
    require(sha(path) == record["sha256"], "请检查试装库指纹")
    variants = record["variants"]
    require(len(variants) == 2, "此检查只对照两种外观")
    groups = [v["label"] for v in variants]
    counts = [min(200, max(1, v["occurrences"])) for v in variants]
    out.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load(str(path), link=False) as (_, items):
        items.collections = groups[:]
    scene = bpy.context.scene
    width = math.ceil(math.sqrt(sum(counts)))
    i = 0
    for collection, n in zip(items.collections, counts):
        for _ in range(n):
            obj = bpy.data.objects.new("试装", None)
            obj.instance_type = "COLLECTION"
            obj.instance_collection = collection
            obj.location.x = (i % width)*(record["sizeM"][0] + .5)
            obj.location.y = (i // width)*(record["sizeM"][1] + .5)
            scene.collection.objects.link(obj)
            i += 1
    stage = out/"test.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(stage), compress=True)
    fresh(stage)
    parts = [bpy.data.collections[name].objects[0] for name in groups]
    a, b = parts
    require(a.data == b.data and len(bpy.data.meshes) == 1 and not bpy.data.libraries, "几何失去共享")
    require(mesh_signature(a.data) == record["geometry"], "重载改变了几何")
    require(len(bpy.context.scene.objects) == sum(counts), "实例回读数量有误")
    for obj, row in zip(parts, variants):
        require([finish(s.material) for s in obj.material_slots] == row["appearance"], "重载改变了外观")
    different = sorted(set(range(len(a.material_slots))) - set(record["sharedSlots"]))
    require(different and record["sharedSlots"], "样品应同时包含共享与独立材质")
    for index in different:
        left, right = (obj.material_slots[index].material for obj in parts)
        before, other = finish(left), finish(right)
        left.diffuse_color = (1, .083, .106, 1) if left.diffuse_color[1] > .25 else (.18, .76, .11, 1)
        require(finish(left) != before and finish(right) == other, "更改一件影响了另一件的外观")
    for index in record["sharedSlots"]:
        require(a.material_slots[index].material == b.material_slots[index].material, "共用材质重复生成")
    for im in bpy.data.images:
        if im.source == "FILE":
            require(im.packed_file and im.size[0] > 0 and im.size[1] > 0, "贴图没有随库载入")
    require(sha(path) == record["sha256"], "试装覆盖了原库")
    report = dict(objects=len(bpy.context.scene.objects), counts=counts, meshes=len(bpy.data.meshes),
                  materials=len(bpy.data.materials), packed=sum(bool(i.packed_file) for i in bpy.data.images),
                  independentSlots=different, sharedSlots=record["sharedSlots"], isolatedTint=True,
                  reopened=True, sha256=record["sha256"])
    write(out/"test.json", report)
    print("试装验证", report)


if __name__ == "__main__":
    root, target = sys.argv[sys.argv.index("--")+1:]
    verify_pair(Path(root).resolve(), Path(target).resolve())
