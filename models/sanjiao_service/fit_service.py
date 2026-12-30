# SPDX-License-Identifier: GPL-3.0-only
"""Mount the Sanjiao kiosk on an already open R74.4 copy. No host mesh is edited."""

import argparse
import json
import sys
from math import ceil, radians
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
SITE = json.loads((HERE / "assembly.json").read_text(encoding="utf8"))
MAIN = "01  便民服务站  |  主体"
ROOT = "三角市 · 便民服务站 · 地形试装"
REF = SITE["reference"]
FRAME = Matrix.Translation(REF["origin"]) @ Matrix.Rotation(radians(REF["yawDeg"]), 4, "Z")
# Retain the storefront orientation but leave space between the eave and the southern tree.
DX, DY = -0.76, 0.0
# The lowest visible sill starts 136 mm above the candidate datum.
EMBED = 0.104


def samples(a, b, spacing=0.12):
    n = max(1, ceil((b - a) / spacing))
    return [a + (b - a) * i / n for i in range(n + 1)]


def heights(host):
    """Cast in the original mesh, respecting any nonidentity terrain transform."""
    local = host.matrix_world.inverted() @ FRAME
    direction = local.to_3x3() @ Vector((0, 0, -1))
    inverse = local.inverted()

    def read(x, y):
        hit, p, _, _ = host.ray_cast(local @ Vector((x, y, 10)), direction, distance=50)
        if not hit:
            raise ValueError(f"R74.4 surface missing at ({x},{y})")
        return (inverse @ p).z

    return read


def dimension(grid, x0, x1, y0, y1):
    values = [grid(x, y) for x in samples(x0, x1) for y in samples(y0, y1)]
    return min(values), max(values), len(values)


def foundation(col, frame, h, mortar, stone):
    """Build solid tapered footings. Only the actual walk surfaces carry finish tags."""
    granite = stone.copy()
    granite.name = "三角市 · 便民站 · 防滑踏面"
    granite["wushanFinish"] = "floor.granite"
    plaza = stone.copy()
    plaza.name = "三角市 · 便民站 · 门前小方砖"
    plaza["wushanFinish"] = "floor.plaza"
    slabs = []

    def slab(name, x0, x1, y0, y1, z, mat, tiles=False):
        # Side faces follow the sampled slope. Adjacent sides use the same station spacing.
        xs = samples(x0, x1, 0.224 if tiles else 0.24)
        ys = samples(y0, y1, 0.224 if tiles else 0.24)
        boundary = (
            [(x, y0) for x in xs[:-1]]
            + [(x1, y) for y in ys[:-1]]
            + [(x, y1) for x in xs[:0:-1]]
            + [(x0, y) for y in ys[:0:-1]]
        )
        n = len(boundary)
        low, high, count = dimension(h, x0, x1, y0, y1)
        if mat and z - high < 0.005:
            raise ValueError((name, z, high))
        # The small foundation overlap under grade closes triangle-edge interpolation gaps.
        vs = [(x, y, z) for x, y in boundary] + [
            (x, y, min(h(x, y) - 0.028, z - 0.022)) for x, y in boundary
        ]
        vs.append(((x0 + x1) * 0.5, (y0 + y1) * 0.5, low - 0.05))
        faces = []
        for i in range(n):
            j = (i + 1) % n
            faces.extend([(i, n + i, n + j, j), (2 * n, n + j, n + i)])
        faces.append(tuple(range(n)))
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vs, [], faces)
        mesh.materials.append(mortar)
        if mat:
            mesh.materials.append(mat)
            mesh.polygons[-1].material_index = 1
        mesh.update()
        assert not mesh.validate(), name
        ob = bpy.data.objects.new(name, mesh)
        col.objects.link(ob)
        ob.matrix_world = frame
        ob["profile"] = [x0, x1, y0, y1, z]
        slabs.append(dict(name=name, samples=count, top_m=z, minimum_clearance_m=round(z - high, 5)))

    # Support the 136 mm existing plinth up to its underside, with a small bedding key.
    slab("便民站 · 顺坡条基", -4.934, 4.934, -0.14, 3.085, 0.004, None)
    slab("便民站 · 门前作业坪", -5, 5, -2.3, -0.14, 0, plaza, True)
    # West-facing stair. Vary the number of treads along the slope, keeping the tree bay open.
    for i, (left, z) in enumerate([(-5, -0.112), (-5, -0.224), (1.36, -0.344), (3.49, -0.468)]):
        y = -2.30 - i * 0.33
        slab(f"便民站 · 踏面 {i + 1}", left, 5, y - 0.33, y, z, granite)
    return slabs


def check_route(root, frame, h):
    """Test the real mesh walking surfaces both ways; stop short of the closed door."""
    bpy.context.view_layer.update()
    inverse = frame.inverted()
    items = []
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for o in root.all_objects:
        if o.type not in {"MESH", "CURVE"}:
            continue
        local = inverse @ o.matrix_world
        pts = [local @ Vector(v) for v in o.bound_box]
        lo, hi = [list(map(op, zip(*pts))) for op in (min, max)]
        if hi[1] < -4.2 or lo[1] > 0 or hi[2] < -0.8:
            continue
        if lo[0] > 3.4 or hi[0] < -1.17:
            continue
        curve = None
        if o.type == "CURVE":
            ev = o.evaluated_get(depsgraph)
            mesh = ev.to_mesh()
            try:
                curve = BVHTree.FromPolygons(
                    [v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons]
                )
            finally:
                ev.to_mesh_clear()
        items.append((o, local, local.inverted(), lo, hi, curve))
    profiles = {}
    for label, cx, width, y1 in (("door", -0.677, 0.87, -0.185), ("repair", 2.955, 0.81, -0.235)):
        worst = 0
        clearance = 10
        columns = 0
        for x in samples(cx - width / 2, cx + width / 2, 0.042):
            levels = []
            for y in samples(-4.15, y1, 0.025):
                floor = h(x, y)
                ceiling = 10
                for ob, local, inv, lo, hi, curve in items:
                    if not (lo[0] <= x <= hi[0] and lo[1] <= y <= hi[1]):
                        continue
                    for direction in (-1, 1):
                        ray = inv.to_3x3() @ Vector((0, 0, direction))
                        start = inv @ Vector((x, y, 0.92))
                        if curve is not None:
                            p = curve.ray_cast(start, ray, 4)[0]
                            if p is None:
                                continue
                        else:
                            ok, p, _, _ = ob.ray_cast(start, ray, distance=4)
                            if not ok:
                                continue
                        z = (local @ p).z
                        if direction == -1:
                            floor = max(floor, z)
                        else:
                            ceiling = min(ceiling, z)
                levels.append(floor)
                clearance = min(clearance, ceiling - floor)
                columns += 1
            worst = max(worst, max(abs(z - q) for z, q in zip(levels, levels[1:])))
        profiles[label] = dict(
            width_m=width,
            columns=columns,
            max_step_m=round(worst, 5),
            headroom_m=round(clearance, 5) if clearance < 9 else None,
        )
        assert worst < 0.17 and clearance > 1.80, profiles[label]
    return profiles


def check_props(root, frame, h):
    inv = frame.inverted()
    # Bottom contact of freestanding props with their actual supporting floor.
    contacts = []
    allowed = {
        "角钢货架侧板": 0.193,
        "双层工具柜": 0.193,
        "气筒底座": 0.193,
        "方钢桌腿": 0.193,
        "电扇脚座": 0.193,
        "摞放旧纸箱": 0.193,
        "圆凳盘座": 0,
        "垫盆碎砖": 0,
        "椅脚滚轮": 0,
        "旧纸板下的收纳箱": 0,
        "路锥方脚": 0,
        "压脚砖": 0,
        "修理立板": 0,
        "收费小板": 0,
        "小板压脚": 0,
        "凳脚": 0,
    }
    inspected = {}
    floors = [o for o in root.all_objects if o.name.startswith(("旧木地板", "便民站 · 门前作业坪"))]
    assert len(floors) == 2
    for ob in root.all_objects:
        key = ob.name.split(".")[0]
        if allowed.get(key) is None:
            continue
        m = inv @ ob.matrix_world
        points = [m @ v.co for v in ob.data.vertices]
        base = min(points, key=lambda p: p.z)
        support = 0.193 if key == "凳脚" and base.y > 0 else allowed[key]
        if key in ("双层工具柜", "摞放旧纸箱") and base.z > 0.25:
            continue
        target = next(
            o for o in floors if o.name.startswith("旧木地板" if support else "便民站 · 门前作业坪")
        )
        transform = inv @ target.matrix_world
        ray = transform.inverted()
        hit, point, _, _ = target.ray_cast(
            ray @ Vector((base.x, base.y, 0.75)), ray.to_3x3() @ Vector((0, 0, -1))
        )
        assert hit, ob.name
        support = (transform @ point).z
        assert h(base.x, base.y) < base.z and -0.0015 < base.z - support < 0.0015, (ob.name, base, support)
        contacts.append(abs(base.z - support))
        inspected[key] = inspected.get(key, 0) + 1
    assert len(contacts) == 36 and set(allowed) == set(inspected), inspected
    return {"supports": inspected, "points": len(contacts), "max_gap_m": round(max(contacts), 6)}


def install(candidate):
    """Append only the kiosk, fit to the active scene and return a JSON-safe verification report."""
    if not bpy.app.background or ROOT in bpy.data.collections:
        raise RuntimeError("Use an unmodified copy in background mode.")
    scene = bpy.context.scene
    if scene.unit_settings.system != "METRIC" or abs(scene.unit_settings.scale_length - 1) > 1e-6:
        raise ValueError("Use a metre-scale R74.4 scene")
    host = next(o for o in scene.objects if "五山地貌 · DSM 滤波与场坪修正" in o.name)
    read = heights(host)
    original = dimension(read, -4.94, 4.94, -0.14, 3.09)
    low, high, count = dimension(lambda x, y: read(x + DX, y + DY), -4.95, 4.95, -0.14, 3.135)
    dz = high - EMBED
    if not 0.05 < dz < 0.35:
        raise ValueError("Unexpected R74.4 elevation or units")

    def ground(x, y):
        return read(x + DX, y + DY) - dz

    frame = FRAME @ Matrix.Translation((DX, DY, dz))
    with bpy.data.libraries.load(str(candidate), link=False) as (src, dst):
        if MAIN not in src.collections:
            raise ValueError("Missing kiosk main collection")
        dst.collections = [MAIN]
    main = dst.collections[0]
    root = bpy.data.collections.new(ROOT)
    scene.collection.children.link(root)
    root.children.link(main)
    bpy.context.view_layer.update()
    old = FRAME.inverted()
    anchor = next(o for o in main.all_objects if o.name.startswith("水泥基座"))
    if not any(o.name.startswith("木门踏步") for o in main.all_objects):
        raise ValueError("Rebuild the kiosk from the current build.py")
    if (old @ anchor.matrix_world.translation - Vector((0, 1.475, 0.068))).length > 0.001:
        raise ValueError("Build candidate with --campus-frame.")
    for ob in main.all_objects:
        ob.matrix_world = frame @ old @ ob.matrix_world
    stone = next(o for o in main.all_objects if o.name.startswith("墙脚踏线"))
    slabs = foundation(root, frame, ground, anchor.data.materials[0], stone.data.materials[0])
    bpy.context.view_layer.update()
    result = dict(
        scene=scene.name,
        source_mesh=host.name,
        objects=len(main.all_objects),
        original=dict(low_m=round(original[0], 5), high_m=round(original[1], 5)),
        origin=[round(z, 5) for z in frame.translation],
        local_offset_m=[DX, DY, round(dz, 5)],
        footprint_samples=count,
        terrain_range_m=[round(z + REF["origin"][2], 5) for z in (low, high)],
        floor_clearance_m=round(0.193 + dz - high, 5),
        slabs=slabs,
    )
    result["props"] = check_props(root, frame, ground)
    result["approaches"] = check_route(root, frame, ground)
    return result


def check_neighbors(frame, objects):
    """Check only the SS-087 extraction window and its five realized trees, without editing any host."""
    # Conservative local envelopes contain siding, eaves, tarp, props and the apron.
    bounds = {
        "kiosk": ((-5, -0.14, -0.7), (5, 3.14, 2.61)),
        "roof": ((-5.19, -0.37, 2.56), (5.19, 3.33, 3.31)),
        "awning": ((-1.26, -2.23, 0), (5.02, -0.04, 2.27)),
        "apron": ((-5, -2.96, -0.7), (5, -0.14, 0)),
        "lower_step": ((1.36, -3.29, -0.7), (5, -2.96, -0.34)),
        "last_step": ((3.49, -3.62, -0.8), (5, -3.29, -0.46)),
    }
    nearest = {k: float("inf") for k in bounds}
    trees = []
    scanned = 0
    for ob in objects:
        if ob.type != "MESH" or "五山地貌" in ob.name or "天河 · 空气" in ob.name:
            continue
        relative = frame.inverted() @ ob.matrix_world
        corners = [relative @ Vector(pt) for pt in ob.bound_box]
        lo = np.min(corners, axis=0)
        hi = np.max(corners, axis=0)
        if "sourceIndex" in ob:
            trees.append(ob.name)
        if any(hi < [-7, -6, -3]) or any(lo > [7, 6, 6]):
            continue
        mesh = ob.data
        points = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", points)
        mat = np.array(relative, dtype=np.float32)
        local = points.reshape(-1, 3) @ mat[:3, :3].T + mat[:3, 3]
        indices = np.empty(len(mesh.loop_triangles) * 3, np.int32)
        mesh.loop_triangles.foreach_get("vertices", indices)
        for chunk in np.array_split(indices.reshape(-1, 3), max(1, ceil(len(indices) / 300000))):
            if not len(chunk):
                continue
            xyz = local[chunk]
            mn = xyz.min(axis=1)
            mx = xyz.max(axis=1)
            scanned += len(chunk)
            mask = ((mx >= [-7, -6, -3]) & (mn <= [7, 6, 6])).all(axis=1)
            mn = mn[mask]
            mx = mx[mask]
            if not len(mn):
                continue
            for name, (a, b) in bounds.items():
                gap = np.maximum(np.maximum(a - mx, mn - b), 0)
                dist = float(np.sqrt(np.sum(gap**2, axis=1).min()))
                if dist < 0.001:
                    raise ValueError(f"Inspect {ob.name} near {name}")
                nearest[name] = min(nearest[name], dist)
    assert len(trees) == 5 and scanned > 0
    return dict(
        trees=sorted(trees), triangles=scanned, lower_bound_m={k: round(v, 5) for k, v in nearest.items()}
    )


def check_window(result, path):
    """Load geometry only for the optional site-window test after the installation check."""
    scene = bpy.context.scene
    root = bpy.data.collections[ROOT]
    added = set(root.all_objects)
    with bpy.data.libraries.load(str(path), link=False) as (src, dst):
        dst.collections = src.collections
    scene.collection.children.link(dst.collections[0])
    bpy.context.view_layer.update()
    frame = Matrix.Translation(result["origin"]) @ Matrix.Rotation(radians(REF["yawDeg"]), 4, "Z")
    result["neighbors"] = check_neighbors(frame, [o for o in scene.objects if o not in added])


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("candidate", type=Path)
    cli.add_argument("out", type=Path)
    cli.add_argument("--save-copy", action="store_true")
    cli.add_argument(
        "--window-trees",
        type=Path,
        help="Optional realized five-tree library for the cropped SS-087 window only",
    )
    opts = cli.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    opts.out.mkdir(parents=True, exist_ok=False)
    result = install(opts.candidate.resolve())
    if opts.save_copy:
        bpy.ops.wm.save_as_mainfile(filepath=str(opts.out.resolve() / "fitted.blend"), copy=True)
    if opts.window_trees:
        check_window(result, opts.window_trees)
    (opts.out / "site-check.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )


if __name__ == "__main__":
    main()
