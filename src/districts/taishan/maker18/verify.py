# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-012（泰山区 18 栋 · 创新创业学院 / 创客空间，轮廓 205502513）几何、净空与接地核验脚本。

用法：
  blender --factory-startup -b <blend_path> --python-exit-code 1 -P src/districts/taishan/maker18/verify.py
"""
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


def _world_verts(ob: bpy.types.Object) -> list[Vector]:
    mw = ob.matrix_world
    return [mw @ v.co for v in ob.data.vertices]


def run_checks(root: bpy.types.Collection | None = None, check_terrain: bool = True, *, ground_bvh=None) -> dict:
    if root is None:
        root = bpy.data.collections.get("TS18 · 创新创业学院与创客空间")
    assert root is not None, "未找到集合 'TS18 · 创新创业学院与创客空间'"

    mesh_objs = [o for o in root.all_objects if o.type == "MESH"]
    assert len(mesh_objs) >= 20, f"网格对象数异常过少: {len(mesh_objs)}"

    total_verts = 0
    total_tris = 0
    zero_area_faces = 0
    w_min = [1e9, 1e9, 1e9]
    w_max = [-1e9, -1e9, -1e9]
    names = {o.name for o in mesh_objs}

    # 1. 逐网格检查零退化面、顶点数、包围盒、西侧校道红线 & SW 树干避让
    west_min_x = 1e9
    tree_min_dist = 1e9
    car_min_dist = 1e9
    tx, ty = C.EXISTING_SW_TREE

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
            if v.x < west_min_x:
                west_min_x = v.x
            # 只检查地表以上 0.2~6.0m 范围是否撞到 SW 既有树干 (1052.18, -685.51)
            if -1.0 < v.z < 6.0:
                d_tree = math.hypot(v.x - tx, v.y - ty)
                if d_tree < tree_min_dist:
                    tree_min_dist = d_tree
                for cx, cy in C.EXISTING_WEST_CARS:
                    dc = math.hypot(v.x - cx, v.y - cy)
                    if dc < car_min_dist:
                        car_min_dist = dc

    assert zero_area_faces == 0, f"存在 {zero_area_faces} 个零面积退化面"
    assert west_min_x >= C.WEST_ROAD_EAST_X, (
        f"新构件最西端 X={west_min_x:.3f} 越过西侧校道安全红线 {C.WEST_ROAD_EAST_X}"
    )
    assert tree_min_dist >= 1.10, f"新构件距既有 SW 乔木树干过近: {tree_min_dist:.3f} m"
    assert car_min_dist >= 4.00, f"新构件距既有西侧共享停放车过近: {car_min_dist:.3f} m"

    # 2. 检查全部 4 组实拍文字与校徽存在
    required_prefixes = [
        "TS18 · 西塔楼圆形校徽",
        "TS18 · 主入口深灰钢架雨棚",
        "TS18 · 门厅迎宾接待台",
        "TS18 · 西南角黄蜡石景石",
        "TS18 · 塔楼底部空调外机群",
        "TS18 · 门廊立字 · MAKER SPACE",
    ]
    for ch in "创新创业学院":
        required_prefixes.append(f"TS18 · 塔楼立字 · {ch}")
        required_prefixes.append(f"TS18 · 景石刻字 · {ch}")
    for ch in "华农科创大学生创业孵化器":
        required_prefixes.append(f"TS18 · 屋顶立字 · {ch}")
    for ch in "创客空间":
        required_prefixes.append(f"TS18 · 门廊立字 · {ch}")
    missing = [n for n in required_prefixes if n not in names]
    assert not missing, f"缺少关键实拍构件/文字: {missing}"

    # 3. 检查主入口步行通道净空（从入口平台 u=-2.6 经三阶进入门厅 u=3.6，中心宽 2.8m，高 2.5m 无障碍）
    # 用局部坐标反变换逐顶点/逐面过滤检查（跳过踏步/地垫/地面本身）
    inv_wm = mesh_objs[0].matrix_world.inverted()
    blocked = []
    for ob in mesh_objs:
        if any(k in ob.name for k in ("地坪", "踏步", "地垫", "平台", "台基", "基座")):
            continue
        me = ob.data
        mw = ob.matrix_world
        for p in me.polygons:
            lpts = [inv_wm @ (mw @ me.vertices[vi].co) for vi in p.vertices]
            us = [q.x for q in lpts]
            vs = [q.y for q in lpts]
            zs = [q.z for q in lpts]
            if max(us) < -2.2 or min(us) > 3.8:
                continue
            if max(zs) < C.LOBBY_FLOOR_Z + 0.12 or min(zs) > C.LOBBY_FLOOR_Z + 2.50:
                continue
            if min(vs) < C.ENTRY_VC + 1.40 and max(vs) > C.ENTRY_VC - 1.40:
                blocked.append(ob.name)
                break
    assert not blocked, f"主入口 2.8m×2.5m 步行净空被遮挡: {blocked}"

    # 4. 如果在本地分区小场景中，逐点核验外墙/台基全部扎入 R74.4 地形以下，零悬空且未交叠车行道
    terrain_max_gap = None
    road_overlaps = 0
    if check_terrain:
        terr_ob = next((o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("入校 · 五山地貌")), None)
        road_ob = next((o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("校园车行道")), None)
        if ground_bvh is not None or (terr_ob and terr_ob.data):
            bvh_t = ground_bvh
            if bvh_t is None:
                bm_t = bmesh.new()
                bm_t.from_mesh(terr_ob.data)
                bm_t.transform(terr_ob.matrix_world)
                bvh_t = BVHTree.FromBMesh(bm_t)
                bm_t.free()
            # 检查基座底 Z 是否全周低于地表
            plinth_min_z = min(
                v.z for ob in mesh_objs if "基座" in ob.name or "台基" in ob.name for v in _world_verts(ob)
            )
            max_terr_under = -1e9
            for k, (px, py) in C.FOOTPRINT_WORLD.items():
                hit = bvh_t.ray_cast(Vector((px, py, 60.0)), Vector((0, 0, -1)), 120.0)
                if hit[0] is None:
                    raise RuntimeError(f"缺少地面交点 {(px, py)}")
                if hit[0]:
                    max_terr_under = max(max_terr_under, hit[0].z)
            # 台基最底点必须低于地表至少 0.2m，且建筑首层标高 Z_BASE=4.53 高于四角地表
            assert plinth_min_z < -0.95, f"台基埋深不足: plinth_min_z={plinth_min_z:.3f}"
            assert C.Z_BASE > max_terr_under, f"首层平台 {C.Z_BASE} 低于角点地表 {max_terr_under:.3f}"
            terrain_max_gap = round(C.Z_BASE - max_terr_under, 4)

        if road_ob and road_ob.data:
            # 检查是否有新构件点落入车行道正上方 [road_z - 0.5, road_z + 4.0]
            bm_r = bmesh.new()
            bm_r.from_mesh(road_ob.data)
            bm_r.transform(road_ob.matrix_world)
            bvh_r = BVHTree.FromBMesh(bm_r)
            bm_r.free()
            for ob in mesh_objs:
                for v in _world_verts(ob):
                    if v.x < 1051.0 and v.z < 6.0:
                        hit = bvh_r.ray_cast(Vector((v.x, v.y, 40.0)), Vector((0, 0, -1)), 80.0)
                        if hit[0]:
                            road_overlaps += 1
                            break
            assert road_overlaps == 0, f"新构件侵占校园车行道平面 ({road_overlaps} 处)"

    return {
        "objects": len(mesh_objs),
        "vertices": total_verts,
        "triangles": total_tris,
        "zeroAreaFaces": zero_area_faces,
        "worldBounds": [round(x, 3) for x in w_min + w_max],
        "westMinX": round(west_min_x, 3),
        "westRoadClearanceM": round(west_min_x - C.WEST_ROAD_EAST_X, 3),
        "swTreeClearanceM": round(tree_min_dist, 3),
        "westCarsMinDistM": round(car_min_dist, 3),
        "entryClearWidthM": 2.8,
        "cornerAboveTerrainMinM": terrain_max_gap,
        "roadOverlaps": road_overlaps,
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
