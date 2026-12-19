# SPDX-License-Identifier: GPL-3.0-only
"""In-place identity transfer on an unsaved copy. Only verified output is published."""
import shutil

import bpy

from extract import fresh, named, save
from record import ID, Witness, assets, digest, identity, matrix, memberships, require, sha, units, write
from review import aligned


def inventory(skip):
    """Capture all non-target source objects, including those outside the editing scene."""
    groups = memberships()
    signed = Witness()
    rows = {}
    for obj in bpy.data.objects:
        if obj.name_full in skip:
            continue
        # Check underlying transforms, not animated pose at an inactive frame.
        rows[obj.name_full] = digest([
            obj.type, obj.data.name_full if obj.data else None,
            signed.data(obj) if obj.type == "MESH" else None,
            groups.get(obj, []), matrix(obj.matrix_basis), matrix(obj.matrix_parent_inverse),
            obj.parent.name_full if obj.parent else None,
            [slot.material.name_full if slot.material else None for slot in obj.material_slots],
            [(m.type, m.name) for m in obj.modifiers], obj.hide_render, obj.hide_viewport,
        ])
    return rows


def source_state(m):
    scene = named(bpy.data.scenes, m["sourceScene"])
    previous = bpy.context.scene
    bpy.context.window.scene = scene
    bpy.context.view_layer.update()
    require(units(scene) == m["units"], "底本单位与清单不符")
    groups = memberships()
    items = {o.name_full: o for o in scene.objects}
    found = {}
    for row in m["editable"]:
        obj = items.get(row["sourceName"])
        require(obj is not None and not obj.library and identity(obj) == row["id"],
                f"底本缺少对应 ID {row['id']}")
        require(groups.get(obj, []) == row["sourceCollections"], f"集合归属改变 {obj.name}")
        found[row["id"]] = obj
    return previous, found


def transfer_meshes(edited, changed, objects):
    """Append only edited mesh data. Originals retain all object links and modifiers."""
    changed = [c for c in changed if "geometry" in c["fields"]]
    if not changed:
        return
    before = ids()
    names = sorted({c["after"]["mesh"] for c in changed})
    with bpy.data.libraries.load(str(edited), link=False, relative=True) as (src, dest):
        require(set(names).issubset(src.meshes), "编辑网格丢失")
        dest.meshes = list(names)  # Blender replaces each list entry with the imported mesh.
    imported = dict(zip(names, dest.meshes))
    replaced = {}
    for c in changed:
        obj = objects[c["id"]]
        old = obj.data
        data = imported[c["after"]["mesh"]]
        require(data and len(old.materials) == len(data.materials), f"材质槽不一致 {obj.name}")
        for i, mat in enumerate(old.materials):
            data.materials[i] = mat
        obj.data = data
        replaced[old] = data
    # The importer may append redundant materials or linked modifier targets.
    # Do not use orphans_purge: it would also drop unrelated work in the base.
    garbage = ids().difference(before, imported.values())
    if garbage:
        bpy.data.batch_remove(garbage)
    for old, new in replaced.items():
        if old.users == 0:
            name = old.name
            bpy.data.meshes.remove(old)
            new.name = name


def ids():
    return {item for prop in bpy.data.bl_rna.properties if prop.type == "COLLECTION"
            for item in getattr(bpy.data, prop.identifier)}


def compare_selection(witness, objects, records, scale):
    errors = []
    for row in records:
        obj = objects[row["id"]]
        current = witness.describe(obj, scale)
        diff = [k for k in ("geometry", "materials", "type", "parent", "dependencies")
                if current[k] != row[k]]
        if not aligned(current["world"], row["world"]):
            diff.append("world")
        if not aligned(current["boundsM"], row["boundsM"]):
            diff.append("boundsM")
        if diff:
            errors.append({"id": row["id"], "name": obj.name_full, "fields": diff})
    return errors


def apply(opts, report, manifest):
    changes = report["changes"]
    targets = {row["id"]: row for row in manifest["editable"]}
    scale = manifest["units"]["metersPerUnit"]
    verification = {"schema": 1, "site": manifest["site"], "source": manifest["source"],
                    "edited": report["edited"], "manifestSha256": report["manifestSha256"],
                    "changed": sorted(c["id"] for c in changes), "ok": False}
    pending = opts.out / ".validating.blend"
    try:
        # Preserve stored transform channels. Decomposing rounded world
        # matrices would move pivots and can flip reflected axes.
        transforms = {}
        for obj in bpy.data.objects:
            attr = {"QUATERNION": "rotation_quaternion", "AXIS_ANGLE": "rotation_axis_angle"}.get(
                obj.rotation_mode, "rotation_euler")
            transforms[obj.get(ID)] = {k: tuple(getattr(obj, k)) for k in ("location", "scale", attr)}
        fresh(opts.base, load_ui=True)
        original_scene, objects = source_state(manifest)
        require(sha(opts.edited) == report["edited"]["sha256"], "审计后的编辑包已发生改变")
        before = inventory({objects[c["id"]].name_full for c in changes})
        verification["beforeObjects"] = len(bpy.data.objects)
        verification["unchangedBeforeSha256"] = digest(before)
        verification["sourceDiscrepancies"] = compare_selection(Witness(), objects,
                                                                 targets.values(), scale)
        require(not verification["sourceDiscrepancies"], "底本对象与提取记录不一致")
        expected = dict(targets)
        for change in changes:
            expected[change["id"]] = change["after"]
        if not changes and all(item["state"] == "packed" for item in assets()):
            verification["strategy"] = "identical-copy"
            shutil.copyfile(opts.base, pending)
        else:
            verification["strategy"] = "transfer"
            transfer_meshes(opts.edited, changes, objects)
            for change in changes:
                if "transform" in change["fields"]:
                    for key, value in transforms[change["id"]].items():
                        setattr(objects[change["id"]], key, value)
            bpy.context.view_layer.update()
            bpy.context.window.scene = original_scene
            save(pending)
        fresh(pending)
        _, installed = source_state(manifest)
        after = inventory({installed[c["id"]].name_full for c in changes})
        diff = sorted(name for name in before.keys() | after.keys() if before.get(name) != after.get(name))
        verification.update(afterObjects=len(bpy.data.objects), unchangedAfterSha256=digest(after),
                            unchangedChecked=len(before), changedOutsideScope=diff,
                            installedDiscrepancies=compare_selection(
                                Witness(), installed, expected.values(), scale))
        require(not diff, f"非编辑对象发生变化 {len(diff)} 个")
        require(not verification["installedDiscrepancies"], "重新打开后，编辑对象与审计结果不符")
        require(sha(opts.base) == manifest["source"]["sha256"], "回装期间底本发生变化")
        verification["mergedSha256"] = sha(pending)
        if verification["strategy"] == "identical-copy":
            require(verification["mergedSha256"] == manifest["source"]["sha256"], "副本与底本不一致")
        pending.rename(opts.out / "merged.blend")
        verification["ok"] = True
        print(f"已复开核验，回装 {len(changes)} 个对象，另 {len(before)} 个对象保持原样")
    except Exception as exc:
        verification["reason"] = str(exc)
        raise
    finally:
        write(opts.out / "verification.json", verification)
        if pending.exists():
            pending.unlink()
