# SPDX-License-Identifier: GPL-3.0-only
"""Assemble explicitly chosen static meshes from reuse.json into a new asset library.

Run with factory startup, auto-execution disabled and offline mode. Keep the
original meshes untouched and the dissimilar materials on the object slots.
"""
import argparse
import json
import re
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract import fresh, source
from record import (ID, Witness, digest, identity, matrix, mesh_signature, node_witness,
                    positions, require, settings, sha, units, write)
from reuse import images

CAT = "df60e968-9f6c-5dfa-bc80-80aea7408b2f"


def finish(mat):
    require(mat and not mat.library and not mat.animation_data, "需要本地静态材质")
    tree = mat.node_tree
    if tree:
        require(not tree.animation_data, "烘焙材质动画后再取件")
        for n in tree.nodes:
            require(n.type not in {"GROUP", "SCRIPT"} and not getattr(n, "object", None),
                    "先处理外部材质节点和对象依赖")
            im = getattr(n, "image", None)
            if im:
                require(not im.library and im.source == "FILE" and im.packed_file,
                        "只接收内嵌静态图像")
    state = settings(mat)
    # Appending a similarly named material may add a numeric suffix.
    state.pop("name", None)
    return digest([state, node_witness(tree, set()), list(images(tree, set(), {}))])


def inspect(path, label, part, geometry):
    fresh(path)
    require(units(bpy.context.scene)["metersPerUnit"] == 1, "请先转换成米制底本")
    obj = bpy.data.objects[part["object"]]
    require((obj.get(ID) or identity(obj)) == part["example"] and obj.type == "MESH", "原物件变化")
    mesh = obj.data
    require(not (obj.library or obj.parent or obj.animation_data or obj.modifiers or obj.constraints
                 or obj.vertex_groups or obj.instance_type != "NONE" or mesh.shape_keys or mesh.library
                 or mesh.has_custom_normals or mesh.animation_data or mesh.keys()), "仅接收无依赖静态网格")
    require(not part["review"] and mesh_signature(mesh) == geometry, "重新核对原网格或依赖")
    require(len(mesh.vertices) and len(mesh.polygons) and len(obj.material_slots), "网格或材质为空")
    require(not any(a.name.startswith(".") and not a.name.startswith(".select")
                    and a.name not in {".corner_vert", ".corner_edge", ".edge_verts"}
                    for a in mesh.attributes), "请核实未被扫描的特殊属性")
    require(not obj.hide_render and tuple(obj.color) == (1, 1, 1, 1), "检查对象颜色和可见性")
    require(np.allclose(tuple(obj.scale), (1, 1, 1), rtol=0, atol=1e-6) and
            np.allclose(tuple(obj.delta_scale), (1, 1, 1), rtol=0, atol=1e-6), "先核对实际尺寸并应用缩放")
    witness = Witness()
    slots = []
    names = []
    for s in obj.material_slots:
        m = s.material
        require(m, "有空材质槽")
        slots.append([s.link, digest([witness.material(m), list(images(m.node_tree, set(), {}))])])
        names.append(m.name)
    require(digest(slots) == part["finish"], "材质指纹已变化，请先重新扫描")
    return dict(label=label, name=obj.name, source=source(path), stableId=part["example"],
                occurrences=part["count"], matrix=matrix(obj.matrix_world), slots=names,
                appearance=[finish(s.material) for s in obj.material_slots], finish=part["finish"],
                blender=list(bpy.data.version), uv=mesh.uv_layers.active_index,
                renderUV=[uv.name for uv in mesh.uv_layers if uv.active_render],
                color=mesh.color_attributes.active_color_name)


def resolve(book, group, members):
    require(len(members) >= 2 and group["unit"] == 1 and group["multipleSources"], "要选择至少两份米制底本")
    seen, labels, result = set(), set(), []
    for label, filename in members:
        path = Path(filename).expanduser().resolve(strict=True)
        require(path.is_file() and path.suffix.lower() == ".blend", "需要 .blend 底本")
        require(label.strip() == label and 0 < len(label.encode()) <= 52 and label not in labels,
                "使用不同的简短集合名")
        info = source(path)
        require(info["sha256"] not in seen, "不得重复使用一个底本")
        refs = [v for v in group["variants"] if all(
            book["sources"][v["source"]][k] == val for k, val in info.items())]
        require(len(refs) == 1, "底本不符，或这个形状在同一文件内有多种外观，需要先独立确认")
        a = inspect(path, label, refs[0], group["geometry"])
        require(a["source"] == info, "读取期间原件发生变化")
        result.append((path, a))
        labels.add(label)
        seen.add(info["sha256"])
    return result


def new_asset(name, mesh, offset, mats, shared):
    group = bpy.data.collections.new(name)
    obj = bpy.data.objects.new(name, mesh)
    group.objects.link(obj)
    obj.location = offset
    for i, mat in enumerate(mats):
        if i not in shared:
            obj.material_slots[i].link = "OBJECT"
            obj.material_slots[i].material = mat
    group.asset_mark()
    group.use_fake_user = True
    data = group.asset_data
    data.catalog_id = CAT
    data.use_preferred_import_method = True
    data.preferred_import_method = "APPEND"
    data.description = name + " · 共享形状，差异材质保留在对象上。以底面中心为原点。"
    data.tags.new("五山")
    data.tags.new("同形构件")
    return group


def verify(path, receipt):
    fresh(path)
    groups = [bpy.data.collections[r["label"]] for r in receipt["variants"]]
    require(all(g.asset_data and g.asset_data.catalog_id == CAT and len(g.objects) == 1 for g in groups),
            "集合回读失败")
    parts = [g.objects[0] for g in groups]
    mesh = parts[0].data
    require(all(p.data == mesh for p in parts) and mesh_signature(mesh) == receipt["geometry"],
            "共享网格回读失败")
    require(len(bpy.data.meshes) == 1 and not bpy.data.libraries and not bpy.data.texts, "多余网格、链接或脚本")
    require(all(im.packed_file and im.filepath_raw.startswith("//textures/")
                for im in bpy.data.images if im.source == "FILE"), "丢失内嵌贴图")
    for obj, record in zip(parts, receipt["variants"]):
        require([finish(s.material) for s in obj.material_slots] == record["appearance"], "材质回读不符")
        require(np.allclose(obj.location, receipt["originOffset"], rtol=0, atol=1e-6), "基点回读不符")
        if record.get("previewSHA256"):
            require(bpy.data.collections[record["label"]].preview_ensure().image_size[0] > 0, "预览回读失败")
    for i in range(len(parts[0].material_slots)):
        entries = [p.material_slots[i] for p in parts]
        mats = {s.material for s in entries}
        if i in receipt["sharedSlots"]:
            require(len(mats) == 1 and all(e.link == "DATA" for e in entries), "共享槽回读不符")
        else:
            require(len(mats) == len(parts) and all(e.link == "OBJECT" for e in entries),
                    "差异材质没有按对象分开")
    return dict(meshes=len(bpy.data.meshes), materials=len(bpy.data.materials), collections=len(parts),
                packed=sum(bool(im.packed_file) for im in bpy.data.images), verified=True)


def prepare_review(scene, size, count):
    scene.render.filepath = "//render/"
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == "FILE_BROWSER" and space.params:
                    space.params.directory = b" " * len(space.params.directory)
                    space.params.directory = b"//"
            if area.type != "VIEW_3D":
                continue
            space = area.spaces.active
            space.overlay.show_extras = False
            space.shading.color_type = "MATERIAL"
            space.shading.show_cavity = True
            view = space.region_3d
            view.view_location = (0, 0, float(size[2]) / 2)
            view.view_distance = max(float(np.linalg.norm(size)), (float(size[0]) + .30) * count)
            view.view_rotation = Vector((.33, -1., -.4)).to_track_quat("-Z", "Y")
            view.view_perspective = "ORTHO"


def assemble(folder, group, members, previews=()):
    geometry = group["geometry"]
    variants = [a for _, a in members]
    require(len({(len(a["slots"]), a["uv"], tuple(a["renderUV"]), a["color"]) for a in variants}) == 1,
            "先核对材质槽、UV 和活动颜色")
    require(not previews or len(previews) == len(variants), "每一款外观配一张预览")
    shared = [i for i in range(len(variants[0]["slots"]))
              if len({(a["slots"][i], a["appearance"][i]) for a in variants}) == 1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1
    common = None
    for j, (path, record) in enumerate(members):
        require(source(path) == record["source"], "装配前源文件发生变化")
        with bpy.data.libraries.load(str(path), link=False) as (_, dest):
            dest.objects = [record["name"]]
        original = dest.objects[0]
        require(original and mesh_signature(original.data) == geometry, "追加后网格不符")
        mats = [s.material for s in original.material_slots]
        require([finish(m) for m in mats] == record["appearance"], "追加后材质不符，检查重名贴图")
        # Private ID copies discard weak references to the author's workstation.
        copies = {m: m.copy() for m in dict.fromkeys(mats)}
        mats = [copies[m] for m in mats]
        if common is None:
            common = original.data.copy()
            points = positions(common)
            lo, hi = points.min(0), points.max(0)
            offset = (-(lo + hi) / 2).tolist()
            offset[2] = float(-lo[2])
            common.name = "五山 · " + geometry[:16]
            for i, mat in enumerate(mats):
                common.materials[i] = mat if i in shared else None
        variant = new_asset(record["label"], common, offset, mats, shared)
        if previews:
            preview = previews[j].expanduser().resolve(strict=True)
            require(preview.suffix.lower() == ".png", "请使用 PNG 预览图")
            with bpy.context.temp_override(id=variant):
                result = bpy.ops.ed.lib_id_load_custom_preview(filepath=str(preview))
            require("FINISHED" in result and variant.preview_ensure().image_size[0] > 0, "预览加载失败")
            record["previewSHA256"] = sha(preview)
        variant["geometry"] = geometry
        variant["origin"] = record["source"]["sha256"]
        instance = bpy.data.objects.new(record["label"] + " · 样品", None)
        instance.instance_type = "COLLECTION"
        instance.instance_collection = variant
        instance.empty_display_size = .08
        instance.location.x = (j-(len(members)-1)/2)*(float(hi[0]-lo[0])+.30)
        scene.collection.objects.link(instance)
        bpy.data.objects.remove(original, do_unlink=True)
    # Appended materials can have fake users in the source. Remove unused
    # data only in this freshly created file, never in an author's scene.
    for im in list(bpy.data.images):
        if im.packed_file:
            name = im.name
            copy = im.copy()
            im.user_remap(copy)
            bpy.data.images.remove(im)
            copy.name = name
    for table in (bpy.data.images, bpy.data.meshes, bpy.data.materials):
        for entry in table:
            entry.use_fake_user = False
    bpy.data.orphans_purge(do_recursive=True)
    for j, item in enumerate(variants):
        part = bpy.data.collections[item["label"]].objects[0]
        for i, slot in enumerate(part.material_slots):
            if i in shared:
                if j == 0:
                    slot.material.name = item["slots"][i]
            else:
                slot.material.name = item["label"] + " · " + item["slots"][i]
    for im in bpy.data.images:
        if im.packed_file:
            local = "//textures/" + re.sub(r"[^.\w-]", "_", Path(im.filepath_raw.replace("\\", "/")).name)
            im.filepath_raw = " " * len(im.filepath_raw)
            im.filepath_raw = local
            for packed in im.packed_files:
                packed.filepath = " " * len(packed.filepath)
                packed.filepath = local
    prepare_review(scene, hi-lo, len(variants))
    scene.name = "五山 · 并排试装"
    receipt = dict(schema=1, geometry=geometry, variants=variants, sharedSlots=shared,
                   originOffset=offset, sizeM=(hi-lo).tolist(), vertices=len(common.vertices),
                   triangles=sum(len(p.vertices)-2 for p in common.polygons), tool=list(bpy.app.version))
    folder.mkdir(parents=True, exist_ok=False)
    path = folder/"variants.blend"
    require("FINISHED" in bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=False, relative_remap=False, copy=True),
            "写入预览库失败")
    raw = path.read_bytes()
    for prefix in (b"/Users/", b"/private/", b"/tmp/", b"/home/", b"/Volumes/", b"C:\\Users\\",
                   *(str(p).encode() for p, _ in members)):
        require(prefix not in raw, "请清理工作站路径后再导出")
    receipt["check"] = verify(path, receipt)
    receipt["sha256"] = sha(path)
    require(all(source(p) == a["source"] for p, a in members), "源文件发生变化")
    (folder/"blender_assets.cats.txt").write_text("VERSION 1\n\n"+CAT+":五山/同形构件:同形构件\n", encoding="utf8")
    write(folder/"variants.json", receipt)
    print("回读完成", receipt["check"], "共用材质槽", shared)


def main(raw):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--survey", type=Path, required=True)
    parser.add_argument("--geometry", required=True)
    parser.add_argument("--member", nargs=2, action="append", required=True, metavar=("LABEL", "BLEND"))
    parser.add_argument("--preview", type=Path, action="append", default=[])
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(raw)
    out = args.out.expanduser().resolve()
    require(not out.exists(), "请提供新的输出目录")
    book = json.loads(args.survey.read_text(encoding="utf8"))
    require(re.fullmatch("[a-f0-9]{64}", args.geometry), "请使用完整的几何指纹")
    matches = [row for row in book["candidates"] if row["geometry"] == args.geometry and row["unit"] == 1]
    require(len(matches) == 1, "没有找到唯一匹配的米制构件，请先重新扫描")
    group = matches[0]
    assemble(out, group, resolve(book, group, args.member), args.preview)


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--")+1:])
