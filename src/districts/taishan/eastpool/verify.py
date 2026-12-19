# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-009/TS-010（东区游泳场与游泳池更衣室看台）几何质量、退让、通行净空与接地核验脚本。"""
from __future__ import annotations
import json
import math
import sys
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import config as C

ROOT_COL_NAME = "TS09_10 · 东区游泳场与更衣室看台"


def _world_verts(ob: bpy.types.Object) -> list[Vector]:
    mw = ob.matrix_world
    return [mw @ v.co for v in ob.data.vertices]


def run_checks(root: bpy.types.Collection | None = None, check_terrain: bool = True, *, ground_bvh=None) -> dict:
    if root is None:
        root = bpy.data.collections.get(ROOT_COL_NAME)
    assert root is not None, f"未找到集合 '{ROOT_COL_NAME}'"

    mesh_objs = [o for o in root.all_objects if o.type == "MESH"]
    assert len(mesh_objs) >= 30, f"网格对象数异常过少: {len(mesh_objs)}"

    total_verts = 0
    total_tris = 0
    zero_area_faces = 0
    w_min = [1e9, 1e9, 1e9]
    w_max = [-1e9, -1e9, -1e9]
    names = {o.name for o in mesh_objs}

    lamp_min_dist = 1e9
    car_min_dist = 1e9

    for ob in mesh_objs:
        me = ob.data
        assert len(me.vertices) > 0 and len(me.polygons) > 0, f"空网格: {ob.name}"
        total_verts += len(me.vertices)
        for p in me.polygons:
            total_tris += max(0, len(p.vertices) - 2)
            if p.area < 1e-8:
                zero_area_faces += 1
        pts = _world_verts(ob)
        for v in pts:
            for k in range(3):
                if v[k] < w_min[k]:
                    w_min[k] = v[k]
                if v[k] > w_max[k]:
                    w_max[k] = v[k]
            if v.z > 2.4:
                for lx, ly in C.STREET_LAMPS_WORLD:
                    d = math.hypot(v.x - lx, v.y - ly)
                    if d < lamp_min_dist:
                        lamp_min_dist = d
                for cx, cy in C.R57_PARKED_CARS_WORLD:
                    d = math.hypot(v.x - cx, v.y - cy)
                    if d < car_min_dist:
                        car_min_dist = d

    assert zero_area_faces == 0, f"存在 {zero_area_faces} 个零面积退化面"
    assert lamp_min_dist >= 0.85, f"新构件距既有路灯杆过近: {lamp_min_dist:.3f} m"
    assert car_min_dist >= 1.50, f"新构件距既有 R57 停放车过近: {car_min_dist:.3f} m"

    # 1. 必选实拍构件齐全度检查
    required_objs = [
        "TS10 · 中央更衣室入池门框",
        "TS10 · 门厅青蓝瓷砖内壁",
        "TS10 · 下段风化混凝土坐阶",
        "TS10 · 上段风化混凝土坐阶",
        "TS10 · 白色内凹通道箱",
        "TS10 · 通道箱斜向白翼墙",
        "TS10 · 南悬挑阳台",
        "TS10 · 北悬挑阳台",
        "TS10 · 西南入口室外宽阶",
        "TS09 · 池岸大格防滑铺装",
        "TS09 · 50m主池水底马赛克",
        "TS09 · 50m主池水体",
        "TS09 · 25m浅水池水底马赛克",
        "TS09 · 25m浅水池水体",
        "TS09 · 50m池泳道浮标线",
        "TS09 · 南端出发台座体",
        "TS09 · 南端出发台道号",
        "TS09 · 北端出发台座体",
        "TS09 · 主池东岸高杆灯",
        "TS09 · 浅池东北高杆灯",
        "TS09 · 北侧毛石挡土墙",
        "TS09 · 南侧紫荆路毛石挡墙",
        "TS09 · 临紫荆路深绿防窥网",
    ]
    missing = [n for n in required_objs if n not in names]
    assert not missing, f"缺少关键实拍构件: {missing}"

    # 2. 中央更衣室入池大门净空检查（u ∈ [14.5, 18.0], v ∈ [PORTAL_VC ± 1.45], z ∈ [0.12, 2.32] 必须无遮挡）
    inv_wm = mesh_objs[0].matrix_world.inverted()
    blocked_portal = []
    for ob in mesh_objs:
        if any(k in ob.name for k in ("地面", "铺装", "底座", "洗脚槽")):
            continue
        me = ob.data
        mw = ob.matrix_world
        for p in me.polygons:
            lpts = [inv_wm @ (mw @ me.vertices[vi].co) for vi in p.vertices]
            us = [q.x for q in lpts]
            vs = [q.y for q in lpts]
            zs = [q.z for q in lpts]
            if max(us) < 14.5 or min(us) > 18.0:
                continue
            if max(zs) < 0.12 or min(zs) > 2.32:
                continue
            if min(vs) < C.PORTAL_VC + 1.45 and max(vs) > C.PORTAL_VC - 1.45:
                blocked_portal.append(ob.name)
                break
    assert not blocked_portal, f"中央更衣室入口 2.9m×2.2m 步行净空被遮挡: {blocked_portal}"

    # 3. 确认池底高于 R74.4 场坪地表且全周裙座埋入地表以下，且零侵占四侧校园车行道
    basin_clearance_m = round((C.Z_BASE + C.POOL50_FLOOR_Z) - C.TERRAIN_BASIN_Z, 4)
    assert basin_clearance_m > 0.04, f"50m 池底低于或贴近 R74.4 地表: {basin_clearance_m}"

    road_overlaps = 0
    footing_min_z = min(v.z for ob in mesh_objs for v in _world_verts(ob))
    assert footing_min_z < C.TERRAIN_BASIN_Z - 0.20, f"基础裙座埋深不足: {footing_min_z:.3f}"

    terrain_checked = False
    if check_terrain:
        terr_ob = next((o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("入校 · 五山地貌")), None)
        road_ob = next((o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("校园车行道")), None)
        if ground_bvh is not None or (terr_ob and terr_ob.data):
            terrain_checked = True
            bvh_t = ground_bvh
            if bvh_t is None:
                bm_t = bmesh.new()
                bm_t.from_mesh(terr_ob.data)
                bm_t.transform(terr_ob.matrix_world)
                bvh_t = BVHTree.FromBMesh(bm_t)
                bm_t.free()
            # 抽检 50m 与 25m 池底四角与中心地形，确认全部低于池底
            pool_samples = [
                (706.5, -464.0), (730.5, -464.0), (706.5, -415.5), (730.5, -415.5), (718.5, -440.0),
                (706.5, -407.0), (729.5, -407.0), (706.5, -396.5), (729.5, -396.5), (718.0, -402.0),
            ]
            max_terr = -1e9
            for px, py in pool_samples:
                hit = bvh_t.ray_cast(Vector((px, py, 40.0)), Vector((0, 0, -1)), 80.0)
                if hit[0] is None:
                    raise RuntimeError(f"缺少地面交点 {(px, py)}")
                if hit[0]:
                    max_terr = max(max_terr, hit[0].z)
            basin_clearance_m = round((C.Z_BASE + C.POOL50_FLOOR_Z) - max_terr, 4)
            assert basin_clearance_m > 0.03, f"池底穿模 R74.4 地表: clearance={basin_clearance_m:.4f}"

        if road_ob and road_ob.data:
            bm_r = bmesh.new()
            bm_r.from_mesh(road_ob.data)
            bm_r.transform(road_ob.matrix_world)
            bvh_r = BVHTree.FromBMesh(bm_r)
            bm_r.free()
            for ob in mesh_objs:
                for v in _world_verts(ob):
                    # 只检查外圈靠近道路的点
                    if v.x < 683.6 or v.x > 734.8 or v.y < -471.0 or v.y > -387.5:
                        hit = bvh_r.ray_cast(Vector((v.x, v.y, 40.0)), Vector((0, 0, -1)), 80.0)
                        if hit[0]:
                            road_overlaps += 1
                            break
            assert road_overlaps == 0, f"新构件侵占校园车行道平面 ({road_overlaps} 个对象)"

    return {
        "objects": len(mesh_objs),
        "vertices": total_verts,
        "triangles": total_tris,
        "zeroAreaFaces": zero_area_faces,
        "worldBounds": [round(x, 3) for x in w_min + w_max],
        "footingMinZ": round(footing_min_z, 3),
        "basinAboveTerrainMinM": basin_clearance_m,
        "streetLampClearanceM": round(lamp_min_dist, 3),
        "r57CarsClearanceM": round(car_min_dist, 3),
        "portalClearWidthM": 2.9,
        "roadOverlaps": road_overlaps,
        "terrainChecked": terrain_checked,
    }


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    has_terr = any(o.type == "MESH" and o.name.startswith("入校 · 五山地貌") for o in bpy.data.objects)
    report = run_checks(check_terrain=has_terr)
    print(json.dumps(report, ensure_ascii=False, indent=2), flush=True)
    if argv:
        out = Path(argv[0]).resolve()
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
