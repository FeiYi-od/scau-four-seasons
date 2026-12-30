# SPDX-License-Identifier: GPL-3.0-only
"""Fit LS-013 to a disposable R74.4 scene. Importing this module does not touch the scene."""

import argparse
import json
import math
import sys
from itertools import pairwise
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
SITE = json.loads((HERE / "assembly.json").read_text(encoding="utf8"))
POSE = Matrix(SITE["candidate"]["world"])
INV = POSE.inverted()
GROUP = SITE["candidate"]["collection"]
DSM = "五山地貌 · DSM 滤波与场坪修正"
VERGE = "路缘石及慢行带"
ROAD = "校园车行道"
APRON = "R74 · 建筑外墙 · 水平散水"
RIM = "R74 · 地形收口 · 转折石压顶"
# Old isolated solids in the building frame, never arbitrary faces by material or proximity.
# Last field is the count of triangles, also valid for the triangulated site_patch crop.
BASE = ((-19.01, -7.54, -3.86), (19.01, 7.54, -0.57))
STAIR = ((-1.64, -10.18, -1.83), (1.64, 9.25, -0.35))
BARRIER = ((-19.13, -1.12, -2.43), (-18.67, 1.12, -1.47))
CUTS = {
    APRON: (*BASE, 8),
    "R74 · 坡地台基 · 立面至地基": (*BASE, 1308),
    "R74 · 坡地台基 · 压顶与勒脚": (*BASE, 1836),
    "R74 · 门廊 · 承托与接地踏步": (*STAIR, 156),
    "R74 · 门廊 · 防滑刻边": (*STAIR, 60),
    "R74.2 · 坡地楼梯 · 圆管扶手与踏步底座": ((-1.16, -10.07, -1.25), (1.16, -8.99, 0.26), 880),
    "R74 · 地形收口 · 山坡墙脚与临水驳岸": (*BARRIER, 12),
    RIM: (*BARRIER, 12),
}


def lookup(scene, name):
    obj = scene.objects.get(name) or scene.objects.get("参照 " + name)
    if obj is None or obj.type != "MESH":
        raise ValueError("Missing R74.4 geometry: " + name)
    return obj


def positions(obj):
    m = np.asarray(INV @ obj.matrix_world, dtype=np.float64)
    vs = np.empty((len(obj.data.vertices), 3), np.float32)
    obj.data.vertices.foreach_get("co", vs.ravel())
    return vs @ m[:3, :3].T + m[:3, 3]


def select_solid(obj, name):
    lo, hi, expected = CUTS[name]
    coords = positions(obj)
    inside = ((coords >= lo) & (coords <= hi)).all(axis=1)
    mesh = obj.data
    loops = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", loops)
    starts = np.empty(len(mesh.polygons), np.int32)
    mesh.polygons.foreach_get("loop_start", starts)
    # A touching wall block can have end vertices inside the bounds. Its
    # opposite end is outside, so retain that entire component.
    if name.startswith("R74 · 地形收口"):
        edges = np.empty((len(mesh.edges), 2), np.int32)
        mesh.edges.foreach_get("vertices", edges.ravel())
        crossing = edges[inside[edges].sum(axis=1) == 1]
        inside[crossing] = False
    selection = inside[loops]
    faces = np.logical_and.reduceat(selection, starts)
    if not np.array_equal(faces, np.logical_or.reduceat(selection, starts)):
        raise ValueError(f"Cut would split connected geometry in {name}")
    count = int(selection.sum() - 2 * faces.sum())
    if count != expected or obj.modifiers or obj.data.shape_keys:
        raise ValueError(f"Unexpected source {name}: {count} triangles, wanted {expected}")
    return np.flatnonzero(inside), int(faces.sum())


def remainder(obj, verts, nfaces):
    if len(verts) == len(obj.data.vertices):
        return None
    # Keep the old data-block untouched for other scenes. BMesh keeps UVs and material slots.
    dup = obj.copy()
    dup.data = obj.data.copy()
    dup.name = "LS-013 | " + obj.name.removeprefix("参照 ")
    if "wushan_patch_id" in dup:
        del dup["wushan_patch_id"]
    bm = bmesh.new(use_operators=False)
    try:
        bm.from_mesh(dup.data)
        bm.verts.ensure_lookup_table()
        for v in [bm.verts[int(i)] for i in verts]:
            bm.verts.remove(v)
        if len(bm.faces) != len(obj.data.polygons) - nfaces:
            raise ValueError("Unexpected face loss")
        bm.to_mesh(dup.data)
    finally:
        bm.free()
    dup.data.update()
    if len(obj.data.uv_layers) != len(dup.data.uv_layers):
        raise ValueError("UV layer lost")
    return dup


def replace_in_scene(scene, replacements):
    # The full file shares collections with earlier reviews. Clone only affected branches.
    branches = {}

    def collect(group):
        if group in branches:
            return branches[group]
        affected = [child for child in group.children if collect(child)]
        branches[group] = bool(affected or any(o in replacements for o in group.objects))
        return branches[group]

    collect(scene.collection)
    clones = {}

    def visit(group, root=False):
        if group in clones:
            return clones[group]
        target = group if root else group.copy()
        clones[group] = target
        for child in list(target.children):
            if branches[child]:
                target.children.unlink(child)
                target.children.link(visit(child))
        for old in list(target.objects):
            if old in replacements:
                target.objects.unlink(old)
                if replacements[old] is not None:
                    target.objects.link(replacements[old])
        return target

    visit(scene.collection, True)
    bpy.context.view_layer.update()
    if any(scene.objects.get(o.name) for o in replacements):
        raise ValueError("Stale host object still linked")


def region(obj, half_x=23, half_y=13):
    # Evaluate just the host triangles intersecting the plot. Bound memory on the campus DSM.
    mesh = obj.data
    xyz = positions(obj)
    tri = np.empty((len(mesh.loop_triangles), 3), np.int32)
    mesh.loop_triangles.foreach_get("vertices", tri.ravel())
    outside = np.column_stack(
        [xyz[:, 0] < -half_x, xyz[:, 0] > half_x, xyz[:, 1] < -half_y, xyz[:, 1] > half_y]
    )
    tri = tri[~outside[tri].all(axis=1).any(axis=1)]
    if not len(tri):
        return None
    ids, remap = np.unique(tri, return_inverse=True)
    return BVHTree.FromPolygons(xyz[ids].tolist(), remap.reshape(-1, 3).tolist(), all_triangles=True)


def z_at(tree, x, y, required=True, ceiling=2):
    p = tree.ray_cast((x, y, ceiling), (0, 0, -1), 10)[0] if tree else None
    if p is None and required:
        raise ValueError(f"No floor at {x}, {y}")
    return None if p is None else p.z


SECTION = 14  # seven surveyed pairs across a 492-mm apron


def make_apron(group, ground):
    # Wall returns have different setbacks. Leave both platforms, steps and ramp-side caps free.
    vertices, faces, top = [], [], []

    def run(start, end):
        x, y = start
        dx, dy = end[0] - x, end[1] - y
        length = math.hypot(dx, dy)
        nx, ny = dy / length, -dx / length
        n = math.ceil(length / 0.12)
        for i in range(n + 1):
            a, b = x + dx * i / n, y + dy * i / n
            # Sample *across* the strip as well. A flat chord cuts into the
            # original triangulated grade around the west stair corner.
            section = []
            for j in range(SECTION // 2):
                u = j / (SECTION // 2 - 1)
                w = -0.012 + 0.492 * u
                xx, yy = a + nx * w, b + ny * w
                section.append((xx, yy, z_at(ground, xx, yy), u))
            k = len(vertices)
            vertices.extend((xx, yy, h + 0.045 - 0.018 * u) for xx, yy, h, u in section)
            vertices.extend((xx, yy, h - 0.14) for xx, yy, h, u in reversed(section))
            if i == 0 or i == n:
                for j in range(SECTION // 2 - 1):
                    cap = (k + j, k + j + 1, k + SECTION - j - 2, k + SECTION - j - 1)
                    faces.append(cap if i else cap[::-1])
            if i == 0:
                continue
            for j in range(SECTION):
                a1, a2 = k - SECTION + j, k - SECTION + (j + 1) % SECTION
                if j < SECTION // 2 - 1:
                    top.extend((len(faces), len(faces) + 1))
                faces.extend([(a1, a2, a2 + SECTION), (a1, a2 + SECTION, a1 + SECTION)])

    for x1, x2, y in [
        (-14.81, 14.26, -6.6125),
        (14.26, -14.81, 6.6125),
        (-18.08, -14.81, -5.96),
        (-14.81, -18.08, 5.96),
        (14.26, 18.08, -4.73),
        (18.08, 14.26, 4.98),
    ]:
        run((x1, y), (x2, y))
    for x, y1, y2 in [
        (-18.08, 5.96, 1.05),
        (-18.08, -3.03, -5.96),
        (18.08, -4.73, -3.96),
        (18.08, 1.62, 4.98),
    ]:
        run((x, y1), (x, y2))
    mesh = bpy.data.meshes.new("LS-013 · 分坡散水")
    mesh.from_pydata(vertices, [], faces)
    if mesh.validate():
        raise ValueError("Apron topology")
    mesh.update()
    obj = bpy.data.objects.new(mesh.name, mesh)
    group.objects.link(obj)
    obj.matrix_world = POSE
    for i, color in enumerate(((0.22, 0.21, 0.18, 1), (0.35, 0.34, 0.31, 1))):
        m = bpy.data.materials.new(["LS-013 · 散水立边", "LS-013 · 室外石面"][i])
        m.diffuse_color = color
        if not m.node_tree:
            m.use_nodes = True
        shader = m.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = color
        shader.inputs["Roughness"].default_value = 0.84
        if i:
            m["wushanFinish"] = "path.stone"
        mesh.materials.append(m)
    for i in top:
        mesh.polygons[i].material_index = 1
    return obj


def install(scene, candidate_path):
    """Install into the active working scene, leaving file I/O to the caller."""
    if scene != bpy.context.scene or not bpy.app.background or "--disable-autoexec" not in sys.argv:
        raise RuntimeError("Use the active scene in Blender background mode with autoexec disabled")
    if scene.unit_settings.system != "METRIC" or abs(scene.unit_settings.scale_length - 1) > 0.0001:
        raise ValueError("Metre scene required")
    if bpy.data.collections.get(GROUP):
        raise ValueError("Candidate already loaded")
    original = [lookup(scene, s["name"]) for s in SITE["original"]]
    for obj, rec in zip(original, SITE["original"]):
        if not np.allclose(np.asarray(obj.matrix_world), rec["world"], rtol=0, atol=0.0002):
            raise ValueError("Host transform differs from R74.4: " + obj.name)
    replacements = {obj: None for obj in original}
    changes = {}
    for name, (low, high, triangles) in CUTS.items():
        obj = lookup(scene, name)
        verts, nfaces = select_solid(obj, name)
        changes[name] = dict(vertices=len(verts), triangles=triangles)
        replacements[obj] = remainder(obj, verts, nfaces)
    before = z_at(region(lookup(scene, APRON)), -18.50, -0.96) + 1.74
    ground = region(lookup(scene, DSM))
    if abs(before - 1.147) > 0.001:
        raise ValueError("Unexpected host apron")
    with bpy.data.libraries.load(str(Path(candidate_path).resolve()), link=False) as (src, dst):
        if GROUP not in src.collections:
            raise ValueError("Build the LS-013 candidate first")
        dst.collections = [GROUP]
    group = dst.collections[0]
    if len(group.objects) != 200:
        raise ValueError("Incomplete candidate")
    replace_in_scene(scene, replacements)
    scene.collection.children.link(group)
    apron = make_apron(group, ground)
    bpy.context.view_layer.update()
    report = dict(
        removed=[o.name for o in original],
        retiredOnlyWithinPlot=changes,
        oldConflictM=round(before, 5),
        newApron=apron.name,
    )
    group["fitReport"] = json.dumps(report, ensure_ascii=False)
    return report


def verify(scene):
    group = bpy.data.collections[GROUP]
    fit = json.loads(group["fitReport"])
    root = group.objects[SITE["candidate"]["root"]]
    if not np.allclose(np.asarray(root.matrix_world), np.asarray(POSE), atol=0.0002, rtol=0):
        raise ValueError("LS-013 pose changed")
    for o in fit["removed"]:
        assert scene.objects.get(o) is None, o
    # The measured access path uses the candidate, real road, curb, verge and DSM.
    # No SITE / CAM geometry or placeholder flat floor is used.
    deps = bpy.context.evaluated_depsgraph_get()
    vertices, faces = [], []
    for obj in group.objects:
        if obj.type != "MESH":
            continue
        ev = obj.evaluated_get(deps)
        mesh = ev.data
        offset = len(vertices)
        mat = INV @ ev.matrix_world
        vertices.extend(mat @ v.co for v in mesh.vertices)
        faces.extend([offset + i for i in p.vertices] for p in mesh.polygons)
    tree = BVHTree.FromPolygons(vertices, faces)
    ground = region(lookup(scene, DSM))
    verge = region(lookup(scene, VERGE))
    road = region(lookup(scene, ROAD))
    surfaces = [tree, ground, verge, road]
    for name in [
        *CUTS,
        "R74 · 路缘构造 · 路牙、边沟与排水箅",
        "车道缘面",
        "路侧立缘",
        "铺装收口",
        "行道路灯",
        "人行道与连通路径",
    ]:
        obj = scene.objects.get("LS-013 | " + name) if name in CUTS else lookup(scene, name)
        if obj:
            nearby = region(obj)
            if nearby:
                surfaces.append(nearby)

    def check(name, a, b, y, z):
        count = math.ceil(abs(b - a) / 0.02)
        max_step = 0
        for j in range(27):
            yc = y - 0.52 + j * 0.04
            line = []
            for i in range(count + 1):
                x = a + (b - a) * i / count
                heights = [z_at(surface, x, yc, False, z + 0.45) for surface in surfaces]
                h = max(v for v in heights if v is not None)
                if abs(z - h) > 0.45 or h > z + 0.012:
                    raise ValueError((name, x, yc, h, heights))
                if i == 0:
                    assert heights[2] is not None or heights[3] is not None
                line.append(h)
                for surface in surfaces:
                    hit = surface.ray_cast((x, yc, h + 0.035), (0, 0, 1), 1.965)[0]
                    if hit:
                        raise ValueError((name, x, yc, h, hit))
            assert abs(line[-1] - z) < 0.012
            max_step = max(max_step, max(abs(k - l) for k, l in pairwise(line)))
        assert max_step < 0.185, (name, max_step)
        return dict(samples=27 * (count + 1), maxStepM=round(max_step, 5), widthM=1.04, clearHeightM=2.0)

    west = check("west", -20.55, -18.137, -0.96, -1.74)
    east = check("east", 20.75, 18.16, -1.27, 0)
    # Cast below the canopy but above the *old* horizontal slab to catch any remnant.
    spot = [z_at(s, -18.5, -0.96, False, 0.3) for s in surfaces]
    delta = max(z for z in spot if z is not None) + 1.74
    assert abs(delta) < 0.001, delta
    # Confirm the outside edge of every front riser is supported across its full width.
    edge = {}
    for name, x, y, width, h in [
        ("west", -19.701, -0.96, 3.77, -1.9),
        ("east", 20.0405, -1.17, 5.52, -0.28),
    ]:
        heights = [h - z_at(verge, x, y + width * (i / 100 - 0.5)) for i in range(101)]
        assert 0 < min(heights) <= max(heights) < 0.185
        edge[name] = [round(min(heights), 5), round(max(heights), 5)]
    # Vegetation is separate. Check the new skirt against the original triangular DSM.
    apron = group.objects[fit["newApron"]]
    levels = []
    for i, v in enumerate(positions(apron)):
        dz = v[2] - z_at(ground, *v[:2])
        assert (0.025 < dz < 0.047) if i % SECTION < SECTION // 2 else (-0.145 < dz < -0.135), dz
        levels.append(dz)
    upper_offsets = []
    for f in apron.data.polygons:
        if f.material_index != 1:
            continue
        p = f.center
        upper_offsets.append(p.z - z_at(ground, p.x, p.y))
    assert min(upper_offsets) > 0, min(upper_offsets)
    # Rebuilt north basement sills are intentionally above grade even at the uphill corners.
    clearances = []
    for obj in group.objects:
        if ".Sill.sill14" not in obj.name:
            continue
        for x, y, z in positions(obj):
            if y > 5.5 and z < 0:
                clearances.append(float(z - z_at(ground, x, y)))
    assert len(clearances) == 48 and min(clearances) > 0.045, clearances
    return dict(
        west=west,
        east=east,
        newConflictM=round(delta, 5),
        riserRangesM=edge,
        minNorthSillAboveDsmM=round(min(clearances), 5),
        apronTopFaceCenters=len(upper_offsets),
        minApronFaceCenterAboveDsmM=round(min(upper_offsets), 5),
        apronTestPoints=len(levels),
        apronTopBottomRangeM=[round(float(min(levels)), 5), round(float(max(levels)), 5)],
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("host", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    if bpy.data.filepath or not bpy.app.background or "--disable-autoexec" not in sys.argv:
        raise RuntimeError("Run in a fresh background session with autoexec disabled")
    args.out.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.open_mainfile(filepath=str(args.host.resolve()), load_ui=False, use_scripts=False)
    fitted = install(bpy.context.scene, args.candidate)
    dest = str((args.out / "fitted.blend").resolve())
    bpy.ops.wm.save_as_mainfile(filepath=dest, compress=True)
    bpy.ops.wm.open_mainfile(filepath=dest, load_ui=False, use_scripts=False)
    report = dict(assembly=fitted, verification=verify(bpy.context.scene))
    print(report, flush=True)
    (args.out / "result.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf8"
    )


if __name__ == "__main__":
    main()
