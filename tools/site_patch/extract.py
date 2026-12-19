# SPDX-License-Identifier: GPL-3.0-only
"""Take an independent edit scene while retaining the survey frame and dependencies."""
from pathlib import Path
import tempfile

import bpy
import numpy as np
from mathutils import Vector

from record import (DRAWABLE, EDITABLE, ID, ROLE, SEAL, Witness, assets, box, digest, identity, matrix,
                    memberships, positions, require, sha, union, units, world_points, write)


def fresh(path, *, load_ui=False):
    status = bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=load_ui, use_scripts=False)
    require("FINISHED" in status, f"打不开底本 {path.name}")
    bpy.context.view_layer.update()


def save(path):
    require(not path.exists(), f"拒绝覆盖 {path}")
    result = bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True, relative_remap=True)
    require("FINISHED" in result, f"无法保存 {path.name}")


def source(path):
    return {"file": path.name, "sha256": sha(path), "bytes": path.stat().st_size}


def catalog(base, out):
    fresh(base)
    groups = memberships()
    data = {"schema": 1, "source": source(base),
            "scenes": [{"name": s.name_full, "units": units(s), "objects": len(s.objects)}
                       for s in bpy.data.scenes],
            "collections": [{"name": c.name_full, "objects": len(c.all_objects)}
                            for c in bpy.data.collections],
            "objects": [{"name": o.name_full, "id": identity(o), "type": o.type,
                         "collections": groups.get(o, []), "linked": bool(o.library)}
                        for o in bpy.data.objects]}
    write(out / "catalog.json", data)
    print(f"目录包含 {len(data['collections'])} 个集合和 {len(data['objects'])} 个对象")


def named(items, name):
    rows = [item for item in items if item.name_full == name]
    require(len(rows) == 1, f"名称未找到或不唯一 {name!r}")
    return rows[0]


def selection(options):
    target = set()
    for name in options.collection:
        target.update(o for o in named(bpy.data.collections, name).all_objects if o.type in EDITABLE)
    for name in options.object:
        target.add(named(bpy.data.objects, name))
    for key in options.id:
        rows = [o for o in bpy.data.objects if identity(o) == key]
        require(len(rows) == 1, f"稳定 ID 未找到或不唯一 {key!r}")
        target.add(rows[0])
    require(target and any(o.type in DRAWABLE for o in target), "必须指定至少一个有几何的建筑对象")
    for obj in target:
        require(obj.type in EDITABLE and not obj.library, f"只能编辑本地静态建筑对象 {obj.name_full}")
        require(ID not in obj and ROLE not in obj, "不得把提取包再次当成底本")
    scenes = [s for s in bpy.data.scenes if not options.scene or s.name_full == options.scene]
    scenes = [s for s in scenes if target.issubset(set(s.objects))]
    require(scenes, "没有同时包含所选对象的场景，检查 --scene 或分开提取")
    scene = bpy.context.scene if bpy.context.scene in scenes else scenes[0]
    bpy.context.window.scene = scene
    bpy.context.view_layer.update()
    forced = set()
    for name in options.reference:
        if name.startswith("collection:"):
            forced.update(named(bpy.data.collections, name[11:]).all_objects)
        else:
            forced.add(named(bpy.data.objects, name.removeprefix("object:")))
    require(all(o.type in EDITABLE and not o.library for o in forced), "指定参照必须是本地建筑对象")
    require(not forced.intersection(target), "编辑对象和参照不可重复")
    require(forced.issubset(set(scene.objects)), "指定的参照必须与建筑在同一场景")
    omit = set()
    for name in options.exclude_reference:
        omit.update(named(bpy.data.collections, name).all_objects)
    require(not forced.intersection(omit), "不能同时指定和排除同一参照")
    return scene, target, forced, omit


def lock(obj):
    obj.hide_select = True
    obj.lock_location = obj.lock_rotation = obj.lock_scale = (True, True, True)


def context_mesh(obj, graph, bounds, scale):
    """Take only real triangles intersecting the horizontal margin, never close open boundaries."""
    evaluated = obj.evaluated_get(graph)
    mesh = evaluated.to_mesh()
    if not mesh:
        return
    try:
        if not mesh.polygons:
            return
        points = positions(mesh)
        triangles = np.empty(3*len(mesh.loop_triangles), "i4")
        mesh.loop_triangles.foreach_get("vertices", triangles)
        faces = triangles.reshape(-1, 3)
        xy = world_points(evaluated, points, scale)[:, :2]
        # A retained triangle may extend beyond the window. Its original
        # corners and plane are preferable to inventing a clipped edge.
        outside = np.column_stack([xy < bounds[0], xy > bounds[1]])
        faces = faces[~np.any(outside[faces].all(1), axis=1)]
        if not len(faces):
            return
        chosen, remap = np.unique(faces, return_inverse=True)
        proxy = bpy.data.meshes.new("参照 " + obj.name_full)
        proxy.from_pydata(points[chosen].tolist(), [], remap.reshape(-1, 3).tolist())
        proxy.update()
        item = bpy.data.objects.new("参照 " + obj.name_full, proxy)
        item.matrix_world = evaluated.matrix_world
        item.hide_render = True
        item.color = (.31, .44, .49, 1)
        item[ID] = identity(obj)
        item[ROLE] = "reference"
        lock(item)
        return item
    finally:
        evaluated.to_mesh_clear()


def frame(bounds, scale):
    center = Vector(np.mean(bounds, axis=0).tolist()) / scale
    distance = max(2/scale, float(np.linalg.norm(np.subtract(*bounds)))/scale)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.region_3d.view_location = center
                space.region_3d.view_distance = distance
                space.clip_end = max(space.clip_end, 4*distance)


def extract(base, out, options):
    fresh(base)
    scene, target, forced, omit = selection(options)
    require(np.isfinite(options.margin) and options.margin >= 0, "参照范围应为非负米数")
    original = source(base)
    setting = units(scene)
    scale = setting["metersPerUnit"]
    groups = memberships()
    ordered = sorted(target, key=lambda o: o.name_full)
    bounds = union(box(o, scale) for o in ordered if o.type in DRAWABLE)
    window = np.asarray(bounds)[:, :2] + np.asarray([[-1.], [1.]]) * options.margin
    manifest = {"schema": 1, "site": options.site, "source": original,
                "sourceScene": scene.name_full, "units": setting,
                "blender": list(bpy.app.version), "marginM": options.margin,
                "boundsM": bounds, "windowXYM": window.tolist(),
                "selection": {"collections": options.collection, "objects": options.object,
                              "ids": options.id, "references": options.reference,
                              "excludeReferences": options.exclude_reference}}
    local = bpy.data.scenes.new("五山 · " + options.site)
    for attr in ("system", "scale_length", "length_unit"):
        setattr(local.unit_settings, attr, getattr(scene.unit_settings, attr))
    local.frame_current = scene.frame_current
    editable = bpy.data.collections.new("01 · 编辑")
    fixed = bpy.data.collections.new("02 · 参照（锁定）")
    local.collection.children.link(editable)
    local.collection.children.link(fixed)
    fixed.hide_select = True
    fixed.hide_render = True
    source_names = {}
    source_witness = Witness()
    expected = {identity(o): source_witness.describe(o, scale) for o in ordered}
    for obj in ordered:
        key = identity(obj)
        require(key not in source_names, f"编辑 ID 重复 {key}")
        source_names[key] = {"sourceName": obj.name_full, "sourceCollections": groups.get(obj, [])}
        obj[ID], obj[ROLE] = key, "edit"
        editable.objects.link(obj)
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in list(scene.objects):
        if obj in target or obj in omit:
            continue
        if obj in forced:
            # Named context is the actual object, retaining modifiers and
            # materials. Preserve it as read-only even if it is far away.
            item = obj
            item[ID], item[ROLE] = identity(obj), "reference"
            lock(item)
        else:
            if obj.type not in DRAWABLE:
                continue
            extent = np.asarray(box(obj, scale))[:, :2]
            if np.any(extent[1] < window[0]) or np.any(extent[0] > window[1]):
                continue
            item = context_mesh(obj, graph, window, scale)
            if item is None:
                continue
        key = item[ID]
        require(key not in source_names, f"参照 ID 重复 {key}")
        source_names[key] = {"sourceName": obj.name_full, "sourceCollections": groups.get(obj, []),
                             "sample": "whole" if obj in forced else "intersecting"}
        fixed.objects.link(item)
    # Blender's ID writer follows parents, modifier targets, materials, fonts,
    # texture nodes and packed data. It does not copy the unrelated scenes.
    with tempfile.TemporaryDirectory(dir=out) as temp:
        path = Path(temp) / "selection.blend"
        bpy.data.libraries.write(str(path), {local}, path_remap="RELATIVE_ALL", compress=True)
        fresh(path)
        scene = bpy.context.scene
        require(units(scene) == setting, "场景单位提取后不一致")
        snapshots = {"edit": [], "reference": [], "dependency": []}
        # Parents and modifier operands can have zero Blender users after
        # libraries.write. Link them explicitly or a second save drops them.
        proxies = {o[ID]: o for o in bpy.data.objects if o.get(ROLE) == "reference"}
        deps = [o for o in bpy.data.objects if ROLE not in o]
        if deps:
            group = bpy.data.collections.new("03 · 依赖（锁定）")
            group.hide_select = True
            scene.collection.children.link(group)
            for obj in deps:
                require(not obj.library, f"需先在底本中本地化链接对象 {obj.name_full}")
                key = identity(obj)
                if key in proxies:
                    bpy.data.objects.remove(proxies[key], do_unlink=True)
                obj[ID], obj[ROLE] = key, "dependency"
                lock(obj)
                group.objects.link(obj)
            bpy.context.view_layer.update()
        keys = set()
        audit = Witness()
        for obj in bpy.data.objects:
            d = audit.describe(obj, scale)
            require(d["id"] not in keys, f"依赖与参照 ID 冲突 {d['id']}")
            keys.add(d["id"])
            d.update(source_names.get(d["id"], {}))
            snapshots[obj[ROLE]].append(d)
            if obj[ROLE] == "edit":
                original_row = expected[d["id"]]
                for field in ("world", "geometry", "parent", "dependencies", "materials"):
                    require(d[field] == original_row[field], f"提取时对象变化 {obj.name_full} {field}")
        require(len(snapshots["edit"]) == len(target), "底本到编辑包有对象丢失")
        manifest.update(editable=snapshots["edit"], references=snapshots["reference"],
                        dependencies=snapshots["dependency"], assets=assets())
        scene[SEAL] = digest(manifest)
        frame(bounds, scale)
        provisional = out / ".extracting.blend"
        save(provisional)
        fresh(provisional)
        require(bpy.context.scene.get(SEAL) == digest(manifest), "复开提取场景时清单丢失")
        require(len(bpy.data.objects) == len(keys) and {o.get(ID) for o in bpy.data.objects} == keys,
                "复开提取场景时依赖丢失")
        for o in bpy.data.objects:
            if o.get(ROLE) == "edit":
                require(matrix(o.matrix_world) == expected[o[ID]]["world"], f"复开后坐标不一致 {o.name}")
        provisional.rename(out / "site.blend")
    write(out / "manifest.json", manifest)
    print(f"已提取 {len(manifest['editable'])} 个编辑对象，"
          f"{len(manifest['references'])} 个参照和 {len(manifest['dependencies'])} 个对象依赖")
