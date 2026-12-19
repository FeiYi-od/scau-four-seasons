# SPDX-License-Identifier: GPL-3.0-only
"""泰山 TS-008（东区运动场西看台 / 主席台）几何质量、实拍构件齐全度、通行净空、跑道/道路退让与接地核验脚本。"""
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

ROOT_COL_NAME = "TS08 · 东区运动场西看台"


def _world_verts(ob: bpy.types.Object) -> list[Vector]:
    mw = ob.matrix_world
    return [mw @ v.co for v in ob.data.vertices]


def run_checks(root: bpy.types.Collection | None = None, check_terrain: bool = True) -> dict:
    if root is None:
        root = bpy.data.collections.get(ROOT_COL_NAME)
    assert root is not None, f"未找到集合 '{ROOT_COL_NAME}'"

    mesh_objs = [o for o in root.all_objects if o.type == "MESH"]
    assert len(mesh_objs) >= 25, f"网格对象数异常过少: {len(mesh_objs)}"

    total_verts = 0
    total_tris = 0
    zero_area_faces = 0
    w_min = [1e9, 1e9, 1e9]
    w_max = [-1e9, -1e9, -1e9]
    names = {o.name for o in mesh_objs}

    mast_min_dist_xy = 1e9
    nw_tree_min_dist = 1e9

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
            # 高杆灯位于地面至 Z=24.15，检查全高程水平净距（确保主拱与拱座均不擦碰既有灯杆）
            for mx, my in C.EXISTING_MASTS_WORLD:
                d = math.hypot(v.x - mx, v.y - my)
                if d < mast_min_dist_xy:
                    mast_min_dist_xy = d
            dt = math.hypot(v.x - C.NW_TREE_WORLD[0], v.y - C.NW_TREE_WORLD[1])
            if dt < nw_tree_min_dist:
                nw_tree_min_dist = dt

    assert zero_area_faces == 0, f"存在 {zero_area_faces} 个零面积退化面"
    assert mast_min_dist_xy >= 1.40, f"新看台构件距既有运动场高杆灯过近: {mast_min_dist_xy:.3f} m"
    assert nw_tree_min_dist >= 5.00, f"新看台构件距西北既有乔木过近: {nw_tree_min_dist:.3f} m"

    south_bball_clearance = round(w_min[1] - C.SOUTH_BASKETBALL_MAX_Y, 3)
    assert south_bball_clearance >= 2.50, f"南端拱座距南侧篮球场过近: {south_bball_clearance:.3f} m"

    # 1. 必选实拍构件齐全度检查
    required_objs = [
        "TS08 · 埋地基础台基",
        "TS08 · 一层架空白色方柱",
        "TS08 · 临跑道白色挑檐立面",
        "TS08 · 一层功能房外墙",
        "TS08 · 南北端入口室外楼梯",
        "TS08 · 前通廊不锈钢栏杆",
        "TS08 · 看台坐阶 · 南绿区",
        "TS08 · 看台坐阶 · 南中黄区",
        "TS08 · 看台坐阶 · 中央红主席台",
        "TS08 · 看台坐阶 · 北中蓝区",
        "TS08 · 看台坐阶 · 北灰区",
        "TS08 · 看台白色径向阶梯",
        "TS08 · 中央主席台礼仪阶梯",
        "TS08 · 中央主席台白色翼墙",
        "TS08 · 通道箱下行内阶",
        "TS08 · 白色内凹通道箱围壁",
        "TS08 · 西侧弧形混凝土背墙",
        "TS08 · 弧形背墙白色压顶",
        "TS08 · 西侧弧形外绕步道",
        "TS08 · 南北主拱混凝土拱座",
        "TS08 · 主拱三弦白漆主钢管",
        "TS08 · 主拱三角横环与斜腹杆",
        "TS08 · 屋面放射三角管桁架",
        "TS08 · 背墙V型钢支座",
        "TS08 · 屋面弧形纵向钢檩条",
        "TS08 · 白色张拉PTFE膜屋面",
        "TS08 · 体育场LED投光灯壳",
    ]
    missing = [n for n in required_objs if n not in names]
    assert not missing, f"缺少关键实拍构件: {missing}"

    # 2. 底层柱廊净空核验（u ∈ [-3.55, -0.80], v ∈ [-40.0, +40.0], z ∈ [0.15, 2.75] 必须无遮挡）
    inv_wm = mesh_objs[0].matrix_world.inverted()
    blocked_colonnade = []
    for ob in mesh_objs:
        if any(k in ob.name for k in ("地坪", "台基", "铺装")):
            continue
        me = ob.data
        mw = ob.matrix_world
        for p in me.polygons:
            lpts = [inv_wm @ (mw @ me.vertices[vi].co) for vi in p.vertices]
            us = [q.x for q in lpts]
            vs = [q.y for q in lpts]
            zs = [q.z for q in lpts]
            if max(us) < -3.55 or min(us) > -0.80:
                continue
            if max(vs) < -40.0 or min(vs) > 40.0:
                continue
            if max(zs) < 0.15 or min(zs) > 2.75:
                continue
            blocked_colonnade.append(ob.name)
            break
    assert not blocked_colonnade, f"一层架空柱廊 2.75m×2.6m 步行净空被遮挡: {blocked_colonnade}"

    # 3. 两座内凹通道箱洞口未被实体坐阶封堵检查（在洞口上方半空间检查有无坐阶侵入）
    blocked_vom = []
    for ob in mesh_objs:
        if not ob.name.startswith("TS08 · 看台坐阶"):
            continue
        me = ob.data
        mw = ob.matrix_world
        for p in me.polygons:
            lpts = [inv_wm @ (mw @ me.vertices[vi].co) for vi in p.vertices]
            us = [q.x for q in lpts]
            vs = [q.y for q in lpts]
            for vc in C.VOMITORY_CENTERS:
                if min(vs) < vc + 1.05 and max(vs) > vc - 1.05:
                    if min(us) < -6.10 and max(us) > -9.60:
                        blocked_vom.append((ob.name, vc))
                        break
    assert not blocked_vom, f"内凹通道箱洞口被看台坐阶封堵: {blocked_vom}"

    # 4. 基础埋深检查
    footing_min_z = round(w_min[2], 3)
    assert footing_min_z < C.TERRAIN_PAD_Z - 0.30, f"基础裙座埋深不足: {footing_min_z:.3f}"

    # 5. 上下文场景中自动校验：西侧校园车行道零侵占、地面构件零侵占田径场塑胶跑道
    road_overlaps = 0
    track_ground_overlaps = 0
    terrain_checked = False
    if check_terrain:
        road_ob = next((o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("校园车行道")), None)
        track_ob = next((o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("泰山 · 八道田径场")), None)

        if road_ob and road_ob.data:
            terrain_checked = True
            bm_r = bmesh.new()
            bm_r.from_mesh(road_ob.data)
            bm_r.transform(road_ob.matrix_world)
            bvh_r = BVHTree.FromBMesh(bm_r)
            bm_r.free()
            for ob in mesh_objs:
                for v in _world_verts(ob):
                    if v.x < 562.0:
                        hit = bvh_r.ray_cast(Vector((v.x, v.y, 40.0)), Vector((0.0, 0.0, -1.0)), 80.0)
                        if hit[0]:
                            road_overlaps += 1
                            break
            assert road_overlaps == 0, f"新看台构件侵占西侧校园车行道 ({road_overlaps} 个对象)"

        if track_ob and track_ob.data:
            terrain_checked = True
            # 仅提取跑道低面（排除 Z > 8.0 的高杆灯），验证地面至低空构件（Z < 12.0 m）零侵入跑道
            bm_t = bmesh.new()
            bm_t.from_mesh(track_ob.data)
            bm_t.transform(track_ob.matrix_world)
            high_f = [f for f in bm_t.faces if any(v.co.z > 8.0 for v in f.verts)]
            if high_f:
                bmesh.ops.delete(bm_t, geom=high_f, context="FACES")
            bvh_t = BVHTree.FromBMesh(bm_t)
            bm_t.free()
            for ob in mesh_objs:
                for v in _world_verts(ob):
                    if v.z < 12.0 and v.x > 569.5:
                        hit = bvh_t.ray_cast(Vector((v.x, v.y, 30.0)), Vector((0.0, 0.0, -1.0)), 60.0)
                        if hit[0]:
                            track_ground_overlaps += 1
                            break
            assert track_ground_overlaps == 0, f"新看台地面构件侵入东区运动场跑道 ({track_ground_overlaps} 个对象)"

    return {
        "objects": len(mesh_objs),
        "vertices": total_verts,
        "triangles": total_tris,
        "zeroAreaFaces": zero_area_faces,
        "worldBounds": [round(x, 3) for x in w_min + w_max],
        "footingMinZ": footing_min_z,
        "mastClearanceXYM": round(mast_min_dist_xy, 3),
        "southBasketballClearanceM": south_bball_clearance,
        "nwTreeClearanceM": round(nw_tree_min_dist, 3),
        "colonnadeClearM": [2.75, 2.60],
        "roadOverlaps": road_overlaps,
        "trackGroundOverlaps": track_ground_overlaps,
        "terrainChecked": terrain_checked,
    }


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    has_ctx = any(o.type == "MESH" and o.name.startswith("校园车行道") for o in bpy.data.objects)
    report = run_checks(check_terrain=has_ctx)
    print(json.dumps(report, ensure_ascii=False, indent=2), flush=True)
    if argv:
        out = Path(argv[0]).resolve()
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
