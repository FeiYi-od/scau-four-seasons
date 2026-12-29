# SPDX-License-Identifier: GPL-3.0-only
"""泰山 · 北大门管控口几何、接地、净空与上下文适配自动化校验脚本。

支持独立空场景模式与上下文模式（`--context`），可作为模块调用 `run_checks()`
或通过 Blender CLI 复开 `.blend` 执行。

CLI:
  blender --factory-startup --disable-autoexec -b <scene.blend> --python-exit-code 1 -P verify.py -- \\
    [--context] [--expect-placeholders-hidden] [--expect-lamps-masked] [--out <report.json>]
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import math
import os
from pathlib import Path
import sys
from typing import Any, Dict, List, Optional, Sequence, Tuple

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

_HERE = Path(__file__).resolve().parent


def _load_sibling(name: str):
    if __package__:
        return __import__(f"{__package__}.{name}", fromlist=[name])
    if str(_HERE) not in sys.path:
        sys.path.insert(0, str(_HERE))
    try:
        return __import__(name)
    except ImportError:
        mod_path = _HERE / f"{name}.py"
        spec = importlib.util.spec_from_file_location(f"_png_local_{name}", mod_path)
        if spec is None or spec.loader is None:
            raise ImportError(f"无法加载同目录模块: {mod_path}")
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod


C = _load_sibling("config")

__all__ = ["run_checks", "main"]

TERRAIN_OBJ_NAME = "五山地貌 · DSM 滤波与场坪修正"
ROAD_OBJ_NAME = "校园车行道"
CURB_OBJ_NAME = "路缘石及慢行带"

NON_GROUND_BASE_NAMES = {
    "天河 · 空气",
    "住宅 ｜ 205502453",
    "屋面25 ｜ 住宅 ｜ 205502453",
    "检修层 ｜ 205502453",
    "行道路灯",
    "R74 · 从五山山脚到天河远山",
    "广州 · 外围地貌与山脊 / GLO-30",
}

CROSS_MODULE_BVH_PAIRS: Tuple[Tuple[str, str, str], ...] = (
    ("D07_vs_C07", "NG_D07", "NG_C07"),
    ("C08_vs_C07", "NG_C08", "NG_C07"),
    ("C08_vs_C09", "NG_C08", "NG_C09"),
    ("E04_vs_E03", "NG_E04", "NG_E03"),
    ("D03_vs_D04", "NG_D03", "NG_D04"),
    ("C03_vs_C02", "NG_C03", "NG_C02"),
    ("C03_vs_C04", "NG_C03", "NG_C04"),
    ("C06_vs_C05", "NG_C06", "NG_C05"),
    ("E02_vs_B06", "NG_E02", "NG_B06"),
    ("D04_vs_D01", "NG_D04", "NG_D01"),
    ("D07_vs_D05", "NG_D07", "NG_D05"),
    ("C08_vs_C01", "NG_C08", "NG_C01"),
    ("A02_W_vs_D02_A", "NG_A02_W", "NG_D02_A"),
)

TREE_TARGET_GROUPS: Tuple[str, ...] = (
    "NG_E06",
    "NG_E08",
    "NG_B05",
    "NG_A01",
    "NG_D04",
    "NG_D05",
    "NG_C02",
    "NG_D01",
    "NG_E07",
)

TREE_TRUNK_SLOTS_BY_MESH: Dict[str, List[int]] = {
    "PH_jacaranda_tree_LOD1": [0],
    "PH_island_tree_01_LOD1": [0],
    "PH_island_tree_02_LOD1": [0],
    "PH_tree_small_02_LOD1": [2],
    "NG_FB_jacaranda": [0],
    "NG_FB_island_01": [0],
    "NG_FB_island_02": [0],
    "NG_FB_tree_small_02": [2],
}

TREE_TRUNK_SLOTS_BY_KEY: Dict[str, List[int]] = {
    "jacaranda": [0],
    "island_01": [0],
    "island_02": [0],
    "tree_small_02": [2],
}

R74_S_RANGE = (-18, 72)
R74_N_RANGE = (-16.0, 25.0)
LAMP_EXPECTED_OUTSIDE_VERTS = 6216
LAMP_SOURCE_VERTS_REF = 6288


def _match_asset_prefix(obj: bpy.types.Object, prefix: str) -> bool:
    aid = str(obj.get("asset_id", ""))
    return obj.name.startswith(prefix) or aid.startswith(prefix)


def _project_xy_to_sn(x: float, y: float) -> Tuple[float, float]:
    x0, y0, tx0, ty0, nx0, ny0, _ = C.road_frame(4.0)
    s = 4.0 + (x - x0) * tx0 + (y - y0) * ty0
    n = (x - x0) * nx0 + (y - y0) * ny0
    for _ in range(4):
        s_clamped = max(-20.0, min(110.0, s))
        xs, ys, tx, ty, nx, ny, _ = C.road_frame(s_clamped)
        ds = (x - xs) * tx + (y - ys) * ty
        n = (x - xs) * nx + (y - ys) * ny
        s = s_clamped + ds
        if abs(ds) < 1e-4:
            break
    return float(s), float(n)


def _build_world_bvh(obj: bpy.types.Object, face_filter=None) -> Optional[BVHTree]:
    me = obj.data
    mw = obj.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    if face_filter is None:
        polys = [tuple(p.vertices) for p in me.polygons]
    else:
        polys = [tuple(p.vertices) for p in me.polygons if face_filter(p)]
    if not polys:
        return None
    return BVHTree.FromPolygons(verts, polys, all_triangles=False)


def _world_bbox(obj: bpy.types.Object) -> Tuple[Vector, Vector]:
    pts = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    return (
        Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
        Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))),
    )


def _bbox_overlap(a: Tuple[Vector, Vector], b: Tuple[Vector, Vector]) -> bool:
    return (
        a[0].x <= b[1].x and a[1].x >= b[0].x
        and a[0].y <= b[1].y and a[1].y >= b[0].y
        and a[0].z <= b[1].z and a[1].z >= b[0].z
    )


def _check_geometry_health(root: bpy.types.Collection) -> Dict[str, Any]:
    checked_meshes: set[str] = set()
    degen_faces = 0
    nan_verts = 0
    degen_samples: List[str] = []
    mesh_objs = [o for o in root.all_objects if o.type == "MESH"]
    total_verts = 0
    total_polys = 0
    unique_verts = 0
    unique_polys = 0

    for obj in mesh_objs:
        me = obj.data
        total_verts += len(me.vertices)
        total_polys += len(me.polygons)
        if me.name in checked_meshes:
            continue
        checked_meshes.add(me.name)
        unique_verts += len(me.vertices)
        unique_polys += len(me.polygons)
        for v in me.vertices:
            if not (math.isfinite(v.co.x) and math.isfinite(v.co.y) and math.isfinite(v.co.z)):
                nan_verts += 1
        for p in me.polygons:
            if p.area < 1e-8:
                degen_faces += 1
                if len(degen_samples) < 10:
                    degen_samples.append(f"{obj.name}:poly#{p.index}={p.area:.2e}")

    return {
        "mesh_objects": len(mesh_objs),
        "unique_meshes": len(checked_meshes),
        "total_vertices": total_verts,
        "total_polygons": total_polys,
        "unique_vertices": unique_verts,
        "unique_polygons": unique_polys,
        "nan_vertices": nan_verts,
        "degenerate_faces": degen_faces,
        "degenerate_samples": degen_samples,
        "pass": (len(mesh_objs) > 0 and nan_verts == 0 and degen_faces == 0),
    }


def _check_images() -> Dict[str, Any]:
    total = 0
    packed = 0
    disk_ok = 0
    missing: List[Dict[str, str]] = []
    zero_size: List[str] = []

    for img in bpy.data.images:
        if img.source in ("VIEWER", "GENERATED") or img.name in ("Render Result", "Viewer Node"):
            continue
        total += 1
        if img.packed_file is not None:
            packed += 1
            if img.size[0] == 0 or img.size[1] == 0:
                if len(img.packed_file.data) == 0:
                    zero_size.append(img.name)
        else:
            abs_p = bpy.path.abspath(img.filepath)
            if abs_p and os.path.isfile(abs_p):
                disk_ok += 1
                if img.size[0] == 0 or img.size[1] == 0:
                    try:
                        img.reload()
                    except Exception:
                        pass
                    if img.size[0] == 0 or img.size[1] == 0:
                        zero_size.append(img.name)
            else:
                missing.append({"name": img.name, "filepath": img.filepath})

    return {
        "total_images": total,
        "packed_images": packed,
        "disk_images": disk_ok,
        "missing_count": len(missing),
        "missing_images": missing[:15],
        "zero_size_images": zero_size[:15],
        "pass": (len(missing) == 0 and len(zero_size) == 0),
    }


def _check_ng_e08_boundary(root: bpy.types.Collection) -> Dict[str, Any]:
    x53, y53, tx53, ty53, _, _, _ = C.road_frame(C.BLUE_WALL_MIN_S)
    e08_objs = [
        o for o in root.all_objects
        if o.type == "MESH" and _match_asset_prefix(o, "NG_E08")
    ]
    min_s = float("inf")
    max_s = float("-inf")
    min_obj: Optional[str] = None
    below_min = 0

    for obj in e08_objs:
        mw = obj.matrix_world
        for v in obj.data.vertices:
            w = mw @ v.co
            st = C.BLUE_WALL_MIN_S + (w.x - x53) * tx53 + (w.y - y53) * ty53
            if st < min_s:
                min_s = st
                min_obj = obj.name
            if st > max_s:
                max_s = st
            if st < C.BLUE_WALL_MIN_S:
                below_min += 1

    return {
        "e08_object_count": len(e08_objs),
        "required_min_s": C.BLUE_WALL_MIN_S,
        "min_world_s": round(min_s, 6) if math.isfinite(min_s) else None,
        "max_world_s": round(max_s, 6) if math.isfinite(max_s) else None,
        "min_world_s_object": min_obj,
        "vertices_below_min_s": below_min,
        "pass": (len(e08_objs) > 0 and min_s >= C.BLUE_WALL_MIN_S),
    }


def _check_ng_c07_colinearity(root: bpy.types.Collection) -> Dict[str, Any]:
    """检查 NG_C07 全部竖直立柱中心点相对最佳拟合直线的最大横向偏差（<= 0.005 m）。"""
    objs = [
        o for o in root.all_objects
        if o.type == "MESH" and _match_asset_prefix(o, "NG_C07")
    ]
    if not objs:
        return {"pass": False, "error": "missing NG_C07"}

    pts_xy: List[Tuple[float, float]] = []
    post_count = 0
    for obj in objs:
        me = obj.data
        mw = obj.matrix_world
        # 连通分量分离每根立柱/横管/法兰，取竖直细杆（dz > 0.45 m，水平跨度 < 0.25 m）。
        n_v = len(me.vertices)
        parent = list(range(n_v))

        def find(i: int) -> int:
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        for e in me.edges:
            ra, rb = find(e.vertices[0]), find(e.vertices[1])
            if ra != rb:
                parent[ra] = rb

        comps: Dict[int, List[int]] = {}
        for idx in range(n_v):
            comps.setdefault(find(idx), []).append(idx)

        for v_ids in comps.values():
            wpts = [mw @ me.vertices[i].co for i in v_ids]
            xs = [p.x for p in wpts]
            ys = [p.y for p in wpts]
            zs = [p.z for p in wpts]
            dx = max(xs) - min(xs)
            dy = max(ys) - min(ys)
            dz = max(zs) - min(zs)
            if dz > 0.45 and max(dx, dy) < 0.25:
                pts_xy.append((sum(xs) / len(xs), sum(ys) / len(ys)))
                post_count += 1

    if len(pts_xy) < 3:
        return {"pass": False, "post_count": post_count, "error": "insufficient vertical posts found"}

    mx = sum(p[0] for p in pts_xy) / len(pts_xy)
    my = sum(p[1] for p in pts_xy) / len(pts_xy)
    sxx = sum((p[0] - mx) ** 2 for p in pts_xy)
    syy = sum((p[1] - my) ** 2 for p in pts_xy)
    sxy = sum((p[0] - mx) * (p[1] - my) for p in pts_xy)
    ang = 0.5 * math.atan2(2.0 * sxy, sxx - syy)
    nx, ny = -math.sin(ang), math.cos(ang)
    devs = [abs((p[0] - mx) * nx + (p[1] - my) * ny) for p in pts_xy]
    max_dev = max(devs)
    tol = 0.005

    return {
        "objects": [o.name for o in objs],
        "vertical_post_count": post_count,
        "max_deviation_m": round(max_dev, 6),
        "max_deviation_mm": round(max_dev * 1000.0, 4),
        "tolerance_m": tol,
        "pass": (max_dev <= tol),
    }


def _check_d04_white_lean_board() -> Dict[str, Any]:
    wb_obj = bpy.data.objects.get("NG_D04_WhiteLeanBoard")
    if wb_obj is None or wb_obj.type != "MESH":
        return {"pass": False, "error": "missing NG_D04_WhiteLeanBoard"}

    wb_me = wb_obj.data
    lean_inv = Matrix.Rotation(math.radians(10.0), 4, "Y")
    wb_ctr_ref = Vector((0.02, 0.0, 1.54 * 0.5 * math.cos(math.radians(10.0))))
    front_pts: List[Vector] = []
    back_pts: List[Vector] = []
    for poly in wb_me.polygons:
        if poly.material_index == 0:
            for vi in poly.vertices:
                front_pts.append(lean_inv @ (wb_me.vertices[vi].co - wb_ctr_ref))
        elif poly.material_index == 1:
            for vi in poly.vertices:
                back_pts.append(lean_inv @ (wb_me.vertices[vi].co - wb_ctr_ref))

    if not front_pts or not back_pts:
        return {"pass": False, "error": "missing cloth or frame faces on NG_D04_WhiteLeanBoard"}

    back_max_x = max(p.x for p in back_pts)
    front_min_x = min(p.x for p in front_pts)
    gap_x = front_min_x - back_max_x
    tol = 0.020
    return {
        "back_wood_max_x_m": round(back_max_x, 5),
        "front_cloth_min_x_m": round(front_min_x, 5),
        "clearance_m": round(gap_x, 5),
        "min_required_m": tol,
        "pass": (gap_x >= tol),
    }


def _check_b05_rubber_pads(root: bpy.types.Collection) -> Dict[str, Any]:
    ramp_objs = [
        o for o in root.all_objects
        if o.type == "MESH" and "混凝土过街坡口" in o.name
    ]
    if not ramp_objs:
        return {"pass": False, "error": "missing 混凝土过街坡口"}
    ramp_bvh = _build_world_bvh(ramp_objs[0])
    if ramp_bvh is None:
        return {"pass": False, "error": "empty 混凝土过街坡口 BVH"}

    pad_objs = sorted(
        [
            o for o in root.all_objects
            if o.type == "MESH" and "橡胶坡垫" in o.name and _match_asset_prefix(o, "NG_B05_SOUTH")
        ],
        key=lambda o: o.name,
    )
    if not pad_objs:
        return {"pass": False, "error": "missing NG_B05_SOUTH 橡胶坡垫"}

    min_req = 0.035
    dir_down = Vector((0.0, 0.0, -1.0))
    pad_reports: List[Dict[str, Any]] = []
    all_ok = len(pad_objs) >= 2
    for pad in pad_objs:
        mw = pad.matrix_world
        dzs: List[float] = []
        no_hit = 0
        for v in pad.data.vertices:
            w = mw @ v.co
            loc, _n, _i, _d = ramp_bvh.ray_cast(Vector((w.x, w.y, w.z + 1.0)), dir_down, 4.0)
            if loc is None:
                no_hit += 1
            else:
                dzs.append(float(w.z - loc.z))
        max_dz = max(dzs) if dzs else None
        ok = bool(dzs and no_hit == 0 and max_dz is not None and max_dz >= min_req)
        pad_reports.append({
            "name": pad.name,
            "no_hit_count": no_hit,
            "max_exposed_m": round(max_dz, 5) if max_dz is not None else None,
            "pass": ok,
        })
        if not ok:
            all_ok = False

    return {
        "pad_count": len(pad_objs),
        "min_required_m": min_req,
        "min_exposed_m": min((p["max_exposed_m"] for p in pad_reports if p["max_exposed_m"] is not None), default=None),
        "max_exposed_m": max((p["max_exposed_m"] for p in pad_reports if p["max_exposed_m"] is not None), default=None),
        "pads": pad_reports,
        "pass": all_ok,
    }


def _check_cross_module_bvh(root: bpy.types.Collection) -> Dict[str, Any]:
    all_meshes = [o for o in root.all_objects if o.type == "MESH"]
    cache: Dict[str, Tuple[Optional[BVHTree], Tuple[Vector, Vector]]] = {}

    def _get(obj: bpy.types.Object):
        if obj.name not in cache:
            cache[obj.name] = (_build_world_bvh(obj), _world_bbox(obj))
        return cache[obj.name]

    details: List[Dict[str, Any]] = []
    failed: List[str] = []
    total_overlaps = 0
    for label, pfx_a, pfx_b in CROSS_MODULE_BVH_PAIRS:
        objs_a = [o for o in all_meshes if _match_asset_prefix(o, pfx_a)]
        objs_b = [o for o in all_meshes if _match_asset_prefix(o, pfx_b)]
        hits_total = 0
        hit_items: List[Dict[str, Any]] = []
        for oa in objs_a:
            ba, bba = _get(oa)
            if ba is None:
                continue
            for ob in objs_b:
                if oa == ob:
                    continue
                bb, bbb = _get(ob)
                if bb is None or not _bbox_overlap(bba, bbb):
                    continue
                ov = ba.overlap(bb)
                if ov:
                    hits_total += len(ov)
                    hit_items.append({"a": oa.name, "b": ob.name, "pairs": len(ov)})
        ok = (len(objs_a) > 0 and len(objs_b) > 0 and hits_total == 0)
        if not ok:
            failed.append(label)
        total_overlaps += hits_total
        details.append({
            "pair": label,
            "count_a": len(objs_a),
            "count_b": len(objs_b),
            "overlap_face_pairs": hits_total,
            "hits": hit_items[:5],
            "pass": ok,
        })

    return {
        "pairs_checked": len(CROSS_MODULE_BVH_PAIRS),
        "total_overlap_face_pairs": total_overlaps,
        "failed_pairs": failed,
        "details": details,
        "pass": (len(failed) == 0 and total_overlaps == 0),
    }


def _check_must_keep() -> Dict[str, Any]:
    missing_or_hidden: List[Dict[str, Any]] = []
    visible = 0
    for name in C.PROTECTED_OBJS:
        obj = bpy.data.objects.get(name)
        exists = obj is not None
        vis = bool(exists and (not obj.hide_viewport) and (not obj.hide_render))
        if vis:
            visible += 1
        else:
            missing_or_hidden.append({"name": name, "exists": exists, "visible": vis})
    return {
        "expected": len(C.PROTECTED_OBJS),
        "visible_count": visible,
        "issues": missing_or_hidden,
        "pass": (visible == len(C.PROTECTED_OBJS)),
    }


def _check_placeholders(expect_hidden: bool) -> Dict[str, Any]:
    hidden = 0
    missing: List[str] = []
    mismatched: List[str] = []
    for name in C.CANDIDATE_PLACEHOLDER_OBJS:
        obj = bpy.data.objects.get(name)
        if obj is None:
            missing.append(name)
            continue
        is_hidden = bool(obj.hide_viewport and obj.hide_render)
        if is_hidden:
            hidden += 1
        if expect_hidden and not is_hidden:
            mismatched.append(name)
        if (not expect_hidden) and is_hidden:
            mismatched.append(name)
    return {
        "expected_hidden": expect_hidden,
        "total_candidates": len(C.CANDIDATE_PLACEHOLDER_OBJS),
        "hidden_count": hidden,
        "missing": missing,
        "mismatched": mismatched,
        "pass": (len(missing) == 0 and len(mismatched) == 0),
    }


def _check_lamp_mask(expect_masked: bool) -> Dict[str, Any]:
    obj = bpy.data.objects.get(C.LAMP_OBJ_NAME)
    if obj is None or obj.type != "MESH":
        return {"pass": False, "error": f"missing {C.LAMP_OBJ_NAME}"}

    s_min, s_max = C.LAMP_MASK_S_RANGE
    n_min, n_max = C.LAMP_MASK_N_RANGE

    depsgraph = bpy.context.evaluated_depsgraph_get()
    obj_eval = obj.evaluated_get(depsgraph)
    me_eval = obj_eval.to_mesh()
    mw = obj_eval.matrix_world

    in_corridor = 0
    outside = 0
    try:
        for v in me_eval.vertices:
            w = mw @ v.co
            sv, nv = _project_xy_to_sn(w.x, w.y)
            if s_min <= sv <= s_max and n_min <= nv <= n_max:
                in_corridor += 1
            else:
                outside += 1
    finally:
        obj_eval.to_mesh_clear()

    obj_visible = bool((not obj.hide_viewport) and (not obj.hide_render))
    src_verts = len(obj.data.vertices)
    if expect_masked:
        outside_ok = (outside == LAMP_EXPECTED_OUTSIDE_VERTS) if src_verts == LAMP_SOURCE_VERTS_REF else (outside > 0)
        ok = bool(obj_visible and in_corridor == 0 and outside_ok)
    else:
        ok = obj_visible

    return {
        "object_name": C.LAMP_OBJ_NAME,
        "object_visible": obj_visible,
        "expect_masked": expect_masked,
        "source_vertices": src_verts,
        "remaining_in_corridor_verts": in_corridor,
        "remaining_outside_corridor_verts": outside,
        "expected_outside_ref": LAMP_EXPECTED_OUTSIDE_VERTS,
        "pass": ok,
    }


def _check_r74_protrusion_and_nw_step(root: bpy.types.Collection) -> Dict[str, Any]:
    target_groups: Dict[str, List[bpy.types.Object]] = {"NG_B01": [], "NG_B05": [], "NG_B06": []}
    for obj in root.all_objects:
        if obj.type != "MESH":
            continue
        for prefix in ("NG_B01", "NG_B05", "NG_B06"):
            if _match_asset_prefix(obj, prefix):
                target_groups[prefix].append(obj)
                break

    new_bvhs: List[Tuple[str, str, BVHTree, Tuple[float, float, float, float]]] = []
    for grp, objs in target_groups.items():
        for obj in objs:
            bvh = _build_world_bvh(obj)
            if bvh is not None:
                bb0, bb1 = _world_bbox(obj)
                new_bvhs.append((grp, obj.name, bvh, (bb0.x, bb1.x, bb0.y, bb1.y)))

    owned_names = {o.name for o in root.all_objects}
    s_lo, s_hi = R74_S_RANGE
    n_lo, n_hi = R74_N_RANGE
    s_values = [float(s) for s in range(s_lo, s_hi + 1, 1)]
    n_steps = int(round((n_hi - n_lo) / 0.5)) + 1
    n_values = [round(n_lo + 0.5 * i, 2) for i in range(n_steps)]

    grid_xy: List[Tuple[float, float, float, float]] = []
    gx_min, gx_max = float("inf"), float("-inf")
    gy_min, gy_max = float("inf"), float("-inf")
    for s in s_values:
        for n in n_values:
            x, y = C.sn_to_xy(s, n)
            grid_xy.append((s, n, x, y))
            gx_min = min(gx_min, x)
            gx_max = max(gx_max, x)
            gy_min = min(gy_min, y)
            gy_max = max(gy_max, y)

    base_ray_items: List[Tuple[str, bpy.types.Object, Matrix, Matrix, Tuple[float, float, float, float]]] = []
    for obj in bpy.data.objects:
        if obj.name in owned_names or obj.name in NON_GROUND_BASE_NAMES:
            continue
        if obj.type != "MESH" or obj.hide_render or obj.hide_viewport or len(obj.data.polygons) == 0:
            continue
        bb0, bb1 = _world_bbox(obj)
        if bb1.x < gx_min - 5.0 or bb0.x > gx_max + 5.0 or bb1.y < gy_min - 5.0 or bb0.y > gy_max + 5.0:
            continue
        mw = obj.matrix_world
        base_ray_items.append((obj.name, obj, mw, mw.inverted(), (bb0.x, bb1.x, bb0.y, bb1.y)))

    dir_down = Vector((0.0, 0.0, -1.0))
    on_paving = 0
    protruded = 0
    max_protrusion = 0.0
    worst: List[Dict[str, Any]] = []

    for s, n, x, y in grid_xy:
        ray_top = Vector((x, y, 50.0))
        best_new_z = -1e9
        found_new = False
        for _grp, _oname, bvh, (nx0, nx1, ny0, ny1) in new_bvhs:
            if x < nx0 or x > nx1 or y < ny0 or y > ny1:
                continue
            loc, norm, _idx, _dist = bvh.ray_cast(ray_top, dir_down, 120.0)
            if loc is not None and norm is not None and norm.z > 0.5 and loc.z > best_new_z:
                best_new_z = float(loc.z)
                found_new = True
        if not found_new:
            continue
        on_paving += 1

        max_base_z = best_new_z
        hit_name: Optional[str] = None
        p_hi = Vector((x, y, best_new_z + 0.60))
        p_lo = Vector((x, y, best_new_z - 0.05))
        p_mid = Vector((x, y, best_new_z + 0.001))

        for bname, bobj, mw, inv, (x0, x1, y0, y1) in base_ray_items:
            if x < x0 or x > x1 or y < y0 or y > y1:
                continue
            for p_start, p_end in ((p_hi, p_lo), (p_mid, p_hi)):
                o_l = inv @ p_start
                e_l = inv @ p_end
                dv = e_l - o_l
                dlen = dv.length
                if dlen <= 1e-6:
                    continue
                hit, hloc, _hn, _hi = bobj.ray_cast(o_l, dv / dlen, distance=dlen)
                if hit:
                    wz = float((mw @ hloc).z)
                    if best_new_z + 0.001 < wz <= best_new_z + 0.60 and wz > max_base_z:
                        max_base_z = wz
                        hit_name = bname

        if hit_name is not None:
            dz = max_base_z - best_new_z
            protruded += 1
            if dz > max_protrusion:
                max_protrusion = dz
            if len(worst) < 10:
                worst.append({"s": s, "n": n, "base_obj": hit_name, "dz_m": round(dz, 5)})

    # 北西角外缘相对旧路（校园车行道 / 路缘石及慢行带）高差检查（<= 0.08 m）。
    b01_obj = bpy.data.objects.get("NG_B01_Concrete_Plaza")
    old_road_objs = [
        ob for ob in (bpy.data.objects.get(ROAD_OBJ_NAME), bpy.data.objects.get(CURB_OBJ_NAME))
        if ob is not None and ob.type == "MESH" and not ob.hide_viewport and not ob.hide_render
    ]
    nw_max_step = 0.0
    nw_samples = 0
    nw_worst: Optional[Dict[str, Any]] = None
    nw_tol = 0.08
    if b01_obj is not None and old_road_objs:
        mw_b = b01_obj.matrix_world
        old_rc = [(ob, ob.matrix_world, ob.matrix_world.inverted()) for ob in old_road_objs]
        for v in b01_obj.data.vertices:
            w = mw_b @ v.co
            sv, nv = _project_xy_to_sn(w.x, w.y)
            # 仅查西北过渡外缘顶面点（排除 -1.8 m 挡土裙边底缘）。
            if not (-18.6 <= sv <= -12.0 and -22.5 <= nv <= -4.0):
                continue
            if sv > -18.2 and nv > -19.2:
                continue
            plaza_ref = C.road_z(sv)
            if w.z < plaza_ref - 0.35:
                continue
            z_old: Optional[float] = None
            src_name = ""
            p0 = Vector((w.x, w.y, 40.0))
            p1 = Vector((w.x, w.y, -40.0))
            for ob, mw_o, inv_o in old_rc:
                ol = inv_o @ p0
                el = inv_o @ p1
                dv = el - ol
                dlen = dv.length
                if dlen <= 1e-6:
                    continue
                hit, loc, _hn, _hi = ob.ray_cast(ol, dv / dlen, distance=dlen)
                if hit:
                    wz = float((mw_o @ loc).z)
                    if z_old is None or wz > z_old:
                        z_old = wz
                        src_name = ob.name
            if z_old is None:
                continue
            nw_samples += 1
            step = w.z - z_old
            if abs(step) > abs(nw_max_step):
                nw_max_step = step
                nw_worst = {
                    "s": round(sv, 3),
                    "n": round(nv, 3),
                    "z_b01": round(w.z, 4),
                    "z_old": round(z_old, 4),
                    "step_m": round(step, 5),
                    "old_obj": src_name,
                }

    nw_pass = (nw_samples > 0 and abs(nw_max_step) <= nw_tol)
    return {
        "s_range": list(R74_S_RANGE),
        "n_range": list(R74_N_RANGE),
        "total_grid_points": len(grid_xy),
        "points_on_new_paving": on_paving,
        "protruded_points": protruded,
        "max_protrusion_m": round(max_protrusion, 5),
        "worst_samples": worst,
        "nw_corner_outer_samples": nw_samples,
        "nw_corner_max_abs_step_m": round(abs(nw_max_step), 5),
        "nw_corner_tolerance_m": nw_tol,
        "nw_corner_worst": nw_worst,
        "nw_corner_pass": nw_pass,
        "pass": (on_paving > 0 and protruded == 0 and nw_pass),
    }


def _check_a01_wing_grounding(root: bpy.types.Collection, prefix: str) -> Dict[str, Any]:
    terrain_obj = bpy.data.objects.get(TERRAIN_OBJ_NAME)
    if terrain_obj is None:
        return {"prefix": prefix, "pass": False, "error": f"missing {TERRAIN_OBJ_NAME}"}
    t_mw = terrain_obj.matrix_world
    t_inv = t_mw.inverted()

    wing_objs = [
        o for o in root.all_objects
        if o.type == "MESH" and _match_asset_prefix(o, prefix) and "SGN" not in o.name.upper()
    ]
    if not wing_objs:
        return {"prefix": prefix, "pass": False, "error": f"no {prefix} objects"}

    struct_edges: List[Tuple[Tuple[float, float, float, float, float], Tuple[float, float, float, float, float]]] = []
    s_all: List[float] = []
    n_all: List[float] = []
    for obj in wing_objs:
        mw = obj.matrix_world
        me = obj.data
        pts = []
        for v in me.vertices:
            w = mw @ v.co
            sv, nv = _project_xy_to_sn(w.x, w.y)
            pts.append((sv, nv, w.x, w.y, w.z))
            s_all.append(sv)
            n_all.append(nv)
        for e in me.edges:
            struct_edges.append((pts[e.vertices[0]], pts[e.vertices[1]]))

    axis_idx = 1 if (max(n_all) - min(n_all)) >= (max(s_all) - min(s_all)) else 0
    vals = n_all if axis_idx == 1 else s_all
    c_lo = math.floor(min(vals) * 2.0) / 2.0 + 0.25
    c_hi = math.ceil(max(vals) * 2.0) / 2.0 - 0.25
    sample_cs = [round(0.5 * (min(vals) + max(vals)), 3)] if c_hi < c_lo else []
    if not sample_cs:
        cc = c_lo
        while cc <= c_hi + 1e-6:
            sample_cs.append(round(cc, 3))
            cc += 0.5

    tol = 0.02
    checked = 0
    no_hit = 0
    floating = 0
    max_gap = -999.0
    for cs in sample_cs:
        best_pt = None
        for p0, p1 in struct_edges:
            a0, a1 = p0[axis_idx], p1[axis_idx]
            if not ((a0 <= cs <= a1) or (a1 <= cs <= a0)):
                continue
            da = a1 - a0
            if abs(da) < 1e-6:
                cand = p0 if p0[4] <= p1[4] else p1
            else:
                t = (cs - a0) / da
                cand = tuple(p0[k] + t * (p1[k] - p0[k]) for k in range(5))
            if best_pt is None or cand[4] < best_pt[4]:
                best_pt = cand
        if best_pt is None:
            continue
        _, _, wx, wy, wz = best_pt
        p_top = t_inv @ Vector((wx, wy, wz + 5.0))
        p_bot = t_inv @ Vector((wx, wy, wz - 8.0))
        dv = p_bot - p_top
        hit, loc, _hn, _hi = terrain_obj.ray_cast(p_top, dv / dv.length, distance=dv.length)
        if not hit:
            no_hit += 1
            continue
        checked += 1
        gap = wz - float((t_mw @ loc).z)
        max_gap = max(max_gap, gap)
        if gap > tol:
            floating += 1

    return {
        "prefix": prefix,
        "bins_checked": checked,
        "no_hit_count": no_hit,
        "floating_count": floating,
        "max_gap_m": round(max_gap, 4) if max_gap > -900.0 else None,
        "tolerance_m": tol,
        "pass": (checked > 0 and no_hit == 0 and floating == 0),
    }


def _check_d01_south_tail(root: bpy.types.Collection) -> Dict[str, Any]:
    mesh_obj = bpy.data.objects.get("NG_D01_ChainlinkMesh")
    terrain_obj = bpy.data.objects.get(TERRAIN_OBJ_NAME)
    if mesh_obj is None or terrain_obj is None:
        return {"pass": False, "error": "missing NG_D01_ChainlinkMesh or terrain"}

    t_mw = terrain_obj.matrix_world
    t_inv = t_mw.inverted()
    support_bvhs: List[Tuple[BVHTree, Tuple[float, float, float, float]]] = []
    for obj in root.all_objects:
        if obj.type == "MESH" and (_match_asset_prefix(obj, "NG_B05_SOUTH") or _match_asset_prefix(obj, "NG_B01")):
            bvh = _build_world_bvh(obj)
            if bvh is not None:
                bb0, bb1 = _world_bbox(obj)
                support_bvhs.append((bvh, (bb0.x, bb1.x, bb0.y, bb1.y)))

    mw = mesh_obj.matrix_world
    me = mesh_obj.data
    wpts = []
    for v in me.vertices:
        w = mw @ v.co
        sv, nv = _project_xy_to_sn(w.x, w.y)
        wpts.append((sv, nv, w.x, w.y, w.z))

    tail_edges = [
        (wpts[e.vertices[0]], wpts[e.vertices[1]])
        for e in me.edges
        if max(wpts[e.vertices[0]][0], wpts[e.vertices[1]][0]) >= 46.0
        and min(wpts[e.vertices[0]][0], wpts[e.vertices[1]][0]) <= 59.0
    ]
    if not tail_edges:
        return {"pass": False, "error": "no tail edges in s=[46,59]"}

    dir_down = Vector((0.0, 0.0, -1.0))
    tol = 0.05
    checked = 0
    no_hit = 0
    max_gap = -999.0
    for i in range(27):
        ss = round(46.0 + 0.5 * i, 2)
        best_pt = None
        for p0, p1 in tail_edges:
            s0, s1 = p0[0], p1[0]
            if not ((s0 <= ss <= s1) or (s1 <= ss <= s0)):
                continue
            ds = s1 - s0
            if abs(ds) < 1e-6:
                cand = p0 if p0[4] <= p1[4] else p1
            else:
                t = (ss - s0) / ds
                cand = tuple(p0[k] + t * (p1[k] - p0[k]) for k in range(5))
            if best_pt is None or cand[4] < best_pt[4]:
                best_pt = cand
        if best_pt is None:
            continue
        _, _, wx, wy, wz = best_pt
        z_sup: Optional[float] = None
        p_top = t_inv @ Vector((wx, wy, wz + 2.0))
        p_bot = t_inv @ Vector((wx, wy, wz - 6.0))
        dv = p_bot - p_top
        hit, loc, _hn, _hi = terrain_obj.ray_cast(p_top, dv / dv.length, distance=dv.length)
        if hit:
            z_sup = float((t_mw @ loc).z)
        ray_hi = Vector((wx, wy, wz + 0.50))
        for sbvh, (bx0, bx1, by0, by1) in support_bvhs:
            if bx0 <= wx <= bx1 and by0 <= wy <= by1:
                sloc, snorm, _si, _sd = sbvh.ray_cast(ray_hi, dir_down, 6.5)
                if sloc is not None and snorm is not None and snorm.z > 0.35:
                    if z_sup is None or float(sloc.z) > z_sup:
                        z_sup = float(sloc.z)
        if z_sup is None:
            no_hit += 1
            continue
        checked += 1
        max_gap = max(max_gap, wz - z_sup)

    return {
        "bins_checked": checked,
        "no_hit_count": no_hit,
        "max_gap_support_m": round(max_gap, 4) if max_gap > -900.0 else None,
        "tolerance_m": tol,
        "pass": (checked > 0 and no_hit == 0 and max_gap <= tol),
    }


def _check_a02_gate_clearance(root: bpy.types.Collection) -> Dict[str, Any]:
    b01_obj = bpy.data.objects.get("NG_B01_Concrete_Plaza")
    if b01_obj is None:
        return {"pass": False, "error": "missing NG_B01_Concrete_Plaza"}
    b01_bvh = _build_world_bvh(b01_obj)
    if b01_bvh is None:
        return {"pass": False, "error": "empty NG_B01_Concrete_Plaza BVH"}

    lo_tol, hi_tol = 0.01, 0.08
    dir_down = Vector((0.0, 0.0, -1.0))
    leaves: Dict[str, Any] = {}
    all_ok = True

    for prefix in ("NG_A02_E", "NG_A02_W"):
        objs = [o for o in root.all_objects if o.type == "MESH" and _match_asset_prefix(o, prefix)]
        if not objs:
            leaves[prefix] = {"pass": False, "error": "missing"}
            all_ok = False
            continue
        pts_w: List[Vector] = []
        edges_w: List[Tuple[Vector, Vector]] = []
        for obj in objs:
            mw = obj.matrix_world
            ov = [mw @ v.co for v in obj.data.vertices]
            pts_w.extend(ov)
            for e in obj.data.edges:
                edges_w.append((ov[e.vertices[0]], ov[e.vertices[1]]))

        cx = sum(p.x for p in pts_w) / len(pts_w)
        cy = sum(p.y for p in pts_w) / len(pts_w)
        sxx = sum((p.x - cx) ** 2 for p in pts_w)
        syy = sum((p.y - cy) ** 2 for p in pts_w)
        sxy = sum((p.x - cx) * (p.y - cy) for p in pts_w)
        ang = 0.5 * math.atan2(2.0 * sxy, sxx - syy)
        ax_x, ax_y = math.cos(ang), math.sin(ang)

        ts = [(p.x - cx) * ax_x + (p.y - cy) * ax_y for p in pts_w]
        tc = min(ts) + 0.05
        t_hi = max(ts) - 0.05
        e_ts = [
            ((p0.x - cx) * ax_x + (p0.y - cy) * ax_y, (p1.x - cx) * ax_x + (p1.y - cy) * ax_y, p0, p1)
            for p0, p1 in edges_w
        ]
        checked = 0
        no_hit = 0
        out_of_range = 0
        min_gap = 999.0
        max_gap = -999.0
        while tc <= t_hi + 1e-6:
            best_p = None
            for t0, t1, p0, p1 in e_ts:
                if (t0 <= tc <= t1) or (t1 <= tc <= t0):
                    dt = t1 - t0
                    cand = (p0 if p0.z <= p1.z else p1) if abs(dt) < 1e-6 else p0.lerp(p1, (tc - t0) / dt)
                    if best_p is None or cand.z < best_p.z:
                        best_p = cand
            tc += 0.25
            if best_p is None:
                continue
            loc, _n, _i, _d = b01_bvh.ray_cast(Vector((best_p.x, best_p.y, best_p.z + 1.5)), dir_down, 5.0)
            if loc is None:
                no_hit += 1
                continue
            checked += 1
            gap = float(best_p.z - loc.z)
            min_gap = min(min_gap, gap)
            max_gap = max(max_gap, gap)
            if gap < lo_tol or gap > hi_tol:
                out_of_range += 1

        leaf_ok = (checked > 0 and no_hit == 0 and out_of_range == 0)
        if not leaf_ok:
            all_ok = False
        leaves[prefix] = {
            "bins_checked": checked,
            "no_hit_count": no_hit,
            "min_gap_m": round(min_gap, 4) if min_gap < 900.0 else None,
            "max_gap_m": round(max_gap, 4) if max_gap > -900.0 else None,
            "out_of_range_count": out_of_range,
            "pass": leaf_ok,
        }

    return {"clearance_range_m": [lo_tol, hi_tol], "leaves": leaves, "pass": all_ok}


def _check_foliage_presence(root: bpy.types.Collection) -> Dict[str, Any]:
    trees = sorted([o for o in root.all_objects if o.type == "MESH" and o.name.startswith("NG_Tree_")], key=lambda o: o.name)
    is_procedural = any(o.data and o.data.name.startswith("NG_FB_") for o in trees)
    return {
        "trees_count": len(trees),
        "mode": "procedural_fallback" if is_procedural else "r74_linked",
        "pass": (len(trees) == 118),
    }


def _check_tree_full_clearance(root: bpy.types.Collection) -> Dict[str, Any]:
    import numpy as np

    def _is_soil(mat) -> bool:
        if mat is None:
            return False
        nm = mat.name.lower()
        return ("soil" in nm) or ("土" in mat.name) or ("mulch" in nm) or ("mud" in nm)

    targets: List[Dict[str, Any]] = []
    paving_bvhs: List[Tuple[BVHTree, Tuple[float, float, float, float]]] = []
    for obj in root.all_objects:
        if obj.type != "MESH":
            continue
        bb = _world_bbox(obj)
        if _match_asset_prefix(obj, "NG_B01") or _match_asset_prefix(obj, "NG_B05") or _match_asset_prefix(obj, "NG_B06"):
            pbvh = _build_world_bvh(obj)
            if pbvh is not None:
                paving_bvhs.append((pbvh, (bb[0].x, bb[1].x, bb[0].y, bb[1].y)))
        grp = next((p for p in TREE_TARGET_GROUPS if _match_asset_prefix(obj, p)), None)
        if grp is None:
            continue
        soil_idx = {i for i, m in enumerate(obj.data.materials) if _is_soil(m)}
        hard_bvh = _build_world_bvh(obj, face_filter=lambda p, si=soil_idx: p.material_index not in si)
        targets.append({"group": grp, "name": obj.name, "bbox": bb, "hard_bvh": hard_bvh})

    trees = sorted([o for o in root.all_objects if o.type == "MESH" and o.name.startswith("NG_Tree_")], key=lambda o: o.name)
    geom_cache: Dict[str, Tuple[Any, Any, Any]] = {}

    def _local_geom(mesh):
        if mesh.name not in geom_cache:
            mesh.calc_loop_triangles()
            xyz = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
            mesh.vertices.foreach_get("co", xyz)
            xyz = xyz.reshape((-1, 3))
            tri = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int32)
            mesh.loop_triangles.foreach_get("vertices", tri)
            tri = tri.reshape((-1, 3))
            slots = np.empty(len(mesh.loop_triangles), dtype=np.int32)
            mesh.loop_triangles.foreach_get("material_index", slots)
            geom_cache[mesh.name] = (xyz, tri, slots)
        return geom_cache[mesh.name]

    def _subset_bvh(xyz, mw_np, tri_sub):
        if len(tri_sub) == 0:
            return None
        ids, inv_idx = np.unique(tri_sub.ravel(), return_inverse=True)
        world_v = xyz[ids] @ mw_np[:3, :3].T + mw_np[:3, 3]
        return BVHTree.FromPolygons(world_v.tolist(), inv_idx.reshape((-1, 3)).tolist(), all_triangles=True)

    def _trunk_slots(obj) -> List[int]:
        if obj.data and obj.data.name in TREE_TRUNK_SLOTS_BY_MESH:
            return TREE_TRUNK_SLOTS_BY_MESH[obj.data.name]
        for key, slots in TREE_TRUNK_SLOTS_BY_KEY.items():
            if obj.name.endswith("_" + key) or f"_{key}" in obj.name:
                return slots
        return [0]

    terrain_obj = bpy.data.objects.get(TERRAIN_OBJ_NAME)
    t_mw = terrain_obj.matrix_world if terrain_obj else None
    t_inv = t_mw.inverted() if t_mw else None
    dir_down = Vector((0.0, 0.0, -1.0))

    floating_trees: List[Dict[str, Any]] = []
    no_ground_hit = 0
    hard_hits: List[Dict[str, Any]] = []
    low_hits: List[Dict[str, Any]] = []
    w18_pairs = 0
    e24_pairs = 0
    w18_found = False
    e24_found = False

    for tree in trees:
        t_bb = _world_bbox(tree)
        xyz, tri, slots = _local_geom(tree.data)
        mw_np = np.asarray(tree.matrix_world, dtype=np.float64)
        world_z = xyz @ mw_np[2, :3] + mw_np[2, 3]
        z_min_w = float(world_z.min())

        tslots = _trunk_slots(tree)
        trunk_mask = np.isin(slots, tslots)
        if trunk_mask.any():
            tv_ids = np.unique(tri[trunk_mask].ravel())
            tv_z = world_z[tv_ids]
            base_z = float(tv_z.min())
            low_ids = tv_ids[tv_z <= base_z + 0.15]
        else:
            base_z = z_min_w
            low_ids = np.where(world_z <= base_z + 0.15)[0]
        base_pts = xyz[low_ids] @ mw_np[:3, :3].T + mw_np[:3, 3]
        cx, cy = float(base_pts[:, 0].mean()), float(base_pts[:, 1].mean())

        z_sup: Optional[float] = None
        if terrain_obj is not None and t_inv is not None and t_mw is not None:
            p0 = t_inv @ Vector((cx, cy, base_z + 3.0))
            p1 = t_inv @ Vector((cx, cy, base_z - 6.0))
            dv = p1 - p0
            hit, hloc, _hn, _hi = terrain_obj.ray_cast(p0, dv / dv.length, distance=dv.length)
            if hit:
                z_sup = float((t_mw @ hloc).z)
        ray_hi = Vector((cx, cy, base_z + 0.50))
        for sbvh, (bx0, bx1, by0, by1) in paving_bvhs:
            if bx0 <= cx <= bx1 and by0 <= cy <= by1:
                sloc, snorm, _si, _sd = sbvh.ray_cast(ray_hi, dir_down, 6.5)
                if sloc is not None and snorm is not None and snorm.z > 0.35:
                    if z_sup is None or float(sloc.z) > z_sup:
                        z_sup = float(sloc.z)
        if z_sup is None:
            no_ground_hit += 1
        elif base_z - z_sup > 0.05:
            floating_trees.append({"tree": tree.name, "gap_m": round(base_z - z_sup, 4)})

        if tree.name.startswith("NG_Tree_W18_"):
            w18_found = True
        if tree.name.startswith("NG_Tree_E24_"):
            e24_found = True

        cands = [t for t in targets if t["hard_bvh"] is not None and _bbox_overlap(t_bb, t["bbox"])]
        if not cands:
            continue
        trunk_bvh = None
        low_bvh = None
        for tgt in cands:
            if trunk_bvh is None:
                trunk_bvh = _subset_bvh(xyz, mw_np, tri[trunk_mask])
            if trunk_bvh is not None:
                pairs = trunk_bvh.overlap(tgt["hard_bvh"])
                if pairs:
                    hard_hits.append({"tree": tree.name, "group": tgt["group"], "pairs": len(pairs)})
            if tgt["group"] in ("NG_D01", "NG_E07"):
                if low_bvh is None:
                    tri_z_min = world_z[tri].min(axis=1)
                    low_bvh = _subset_bvh(xyz, mw_np, tri[tri_z_min <= z_min_w + 4.50])
                if low_bvh is not None:
                    lpairs = low_bvh.overlap(tgt["hard_bvh"])
                    if lpairs:
                        if tree.name.startswith("NG_Tree_W18_") and tgt["group"] == "NG_D01":
                            w18_pairs += len(lpairs)
                        if tree.name.startswith("NG_Tree_E24_") and tgt["group"] == "NG_E07":
                            e24_pairs += len(lpairs)
                        low_hits.append({"tree": tree.name, "group": tgt["group"], "pairs": len(lpairs)})

    ok = (
        len(trees) == 118
        and no_ground_hit == 0
        and len(floating_trees) == 0
        and len(hard_hits) == 0
        and len(low_hits) == 0
        and w18_pairs == 0
        and e24_pairs == 0
    )
    return {
        "trees_checked": len(trees),
        "no_ground_hit_count": no_ground_hit,
        "floating_count": len(floating_trees),
        "floating_samples": floating_trees[:10],
        "hard_surface_hit_count": len(hard_hits),
        "hard_surface_hits": hard_hits[:10],
        "low_branch_hit_count": len(low_hits),
        "w18_found": w18_found,
        "e24_found": e24_found,
        "w18_vs_d01_overlap_pairs": w18_pairs,
        "e24_vs_e07_overlap_pairs": e24_pairs,
        "pass": ok,
    }


def _check_daylight_02_framing(root: bpy.types.Collection) -> Dict[str, Any]:
    from bpy_extras.object_utils import world_to_camera_view

    cam = bpy.data.objects.get("NG_Cam_daylight_02_checkpoint_closeup")
    if cam is None or cam.type != "CAMERA":
        return {"skipped": True, "pass": True}

    scene = bpy.context.scene
    old_cam = scene.camera
    old_rx, old_ry = scene.render.resolution_x, scene.render.resolution_y
    scene.camera = cam
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    res: Dict[str, bool] = {}
    try:
        for pfx in ("NG_C06_L", "NG_C06_R"):
            objs = [o for o in root.all_objects if o.type == "MESH" and _match_asset_prefix(o, pfx)]
            if not objs:
                res[pfx] = False
                continue
            ndcs = [world_to_camera_view(scene, cam, o.matrix_world @ Vector(c)) for o in objs for c in o.bound_box]
            res[pfx] = all(p.z > 0.0 and 0.0 <= p.x <= 1.0 and 0.0 <= p.y <= 1.0 for p in ndcs)
    finally:
        scene.camera = old_cam
        scene.render.resolution_x, scene.render.resolution_y = old_rx, old_ry

    return {"signs_fully_in_frame": res, "pass": all(res.values())}


def run_checks(
    root: Optional[bpy.types.Collection] = None,
    *,
    context_mode: bool = False,
    expect_placeholders_hidden: bool = False,
    expect_lamps_masked: bool = False,
) -> Dict[str, Any]:
    """执行泰山北大门完整校验并返回结构化结果字典。"""
    if root is None:
        root = next((col for col in bpy.data.collections if C.is_gate_root(col)), None)
    if root is None:
        return {"ok": False, "mode": "context" if context_mode else "standalone", "failures": ["missing_root_collection"], "checks": {}}

    bpy.context.view_layer.update()
    checks: Dict[str, Dict[str, Any]] = {
        "geometry_health": _check_geometry_health(root),
        "images": _check_images(),
        "ng_e08_boundary": _check_ng_e08_boundary(root),
        "ng_c07_colinearity": _check_ng_c07_colinearity(root),
        "d04_white_lean_board": _check_d04_white_lean_board(),
        "b05_rubber_pads": _check_b05_rubber_pads(root),
        "cross_module_bvh": _check_cross_module_bvh(root),
        "foliage_presence": _check_foliage_presence(root),
        "daylight_02_framing": _check_daylight_02_framing(root),
    }

    if context_mode:
        checks["must_keep_objects"] = _check_must_keep()
        checks["context_placeholders"] = _check_placeholders(expect_hidden=expect_placeholders_hidden)
        checks["conflict_lamp_mask"] = _check_lamp_mask(expect_masked=expect_lamps_masked)
        checks["r74_ground_protrusion"] = _check_r74_protrusion_and_nw_step(root)
        checks["a01_e_grounding"] = _check_a01_wing_grounding(root, "NG_A01_E")
        checks["a01_w_grounding"] = _check_a01_wing_grounding(root, "NG_A01_W")
        checks["d01_south_tail_grounding"] = _check_d01_south_tail(root)
        checks["a02_gate_clearance"] = _check_a02_gate_clearance(root)
        checks["tree_full_clearance"] = _check_tree_full_clearance(root)

    failures = [name for name, res in checks.items() if not res.get("pass", False)]
    return {
        "ok": (len(failures) == 0),
        "mode": "context" if context_mode else "standalone",
        "collection": root.name,
        "blender_version": bpy.app.version_string,
        "failures": failures,
        "checks": checks,
    }


def _parse_args(argv: Sequence[str]) -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="泰山北大门管控口自动化校验")
    ap.add_argument("--context", action="store_true", help="启用底本上下文全量检查")
    ap.add_argument("--expect-placeholders-hidden", action="store_true", help="断言 14 栋候选灰楼已隐藏")
    ap.add_argument("--expect-lamps-masked", action="store_true", help="断言冲突旧路灯已掩蔽")
    ap.add_argument("--out", default=None, help="可选：输出 JSON 报告路径")
    return ap.parse_args(list(argv))


def main(argv: Optional[Sequence[str]] = None) -> int:
    if argv is None:
        raw = sys.argv
        argv = raw[raw.index("--") + 1 :] if "--" in raw else []
    args = _parse_args(argv)
    report = run_checks(
        context_mode=bool(args.context),
        expect_placeholders_hidden=bool(args.expect_placeholders_hidden),
        expect_lamps_masked=bool(args.expect_lamps_masked),
    )
    if args.out:
        out_p = Path(args.out).expanduser().resolve()
        pkg = _HERE.resolve()
        if out_p == pkg or pkg in out_p.parents:
            raise ValueError(f"拒绝将校验报告写入源码目录: {out_p}")
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    summary = {
        "ok": report["ok"],
        "mode": report["mode"],
        "failures": report["failures"],
        "check_count": len(report.get("checks", {})),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
