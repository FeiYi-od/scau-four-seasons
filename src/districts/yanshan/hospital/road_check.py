# SPDX-License-Identifier: GPL-3.0-only
"""只读检查局部米制道路。用 Blender 后台先打开文件，再运行此脚本。
blender -b --factory-startup --disable-autoexec SCAU-Hospital.blend --python-exit-code 1 -P road_check.py
也可在 -P road_check.py 后使用 -- path/to/project.blend。写入 out/road-verification.json 与 out/routes.json。
"""

import json
import math
import sys
import traceback
from collections import Counter
from math import ceil, hypot
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hospital_routes import paths

ROOT = Path(__file__).resolve().parent / "out"
OUTPUT = ROOT / "road-verification.json"
FLOOR = ("SITE_机动车环路", "SITE_北门校道")
STEP = 0.16
TOP = 2.30
TOL = 0.016  # 标线与盖板 0.015 m，另留 1 mm 数值余量
DECKS = {"东南雨廊": (-20.28, -15.56), "东院连廊": (-1.055, 1.955)}


def stations(points):
    for (x, y), (u, v) in zip(points, points[1:]):
        length = hypot(u - x, v - y)
        if length < 1e-7:
            continue
        n = ceil(length / STEP)
        for j in range(n + 1):
            yield x + (u - x) * j / n, y + (v - y) * j / n, (y - v) / length, (u - x) / length


def coverage(routes):
    """建立 2 米粗网格的积分图，仅用于排除远离全部待测断面的三角形。"""
    grid = np.zeros((170, 170), dtype=np.int32)
    for pts in routes.values():
        for x, y, _, _ in stations(pts):
            i, j = math.floor(x / 2) + 85, math.floor(y / 2) + 85
            grid[i - 2 : i + 3, j - 2 : j + 3] = 1
    return np.pad(grid.cumsum(0).cumsum(1), ((1, 0), (1, 0)))


def clippable(grid, lo, hi):
    i, j = np.clip(np.floor(lo[:, :2] / 2).astype(np.int32) + 85, 0, 169).T
    k, l = np.clip(np.floor(hi[:, :2] / 2).astype(np.int32) + 86, 1, 170).T
    xy = (grid[k, l] - grid[k, j] - grid[i, l] + grid[i, j]) > 0
    # 东院向上追踪至 8 m，其他路段只测指定的车道净空。
    overhead = (lo[:, 0] < 43) & (hi[:, 0] > 36) & (lo[:, 1] < 2.4) & (hi[:, 1] > -21)
    return xy & (hi[:, 2] >= TOL) & ((lo[:, 2] <= TOP + 0.001) | (overhead & (lo[:, 2] < 8.01)))


class Rays:
    def __init__(self):
        self.v = []
        self.f = []
        self.owners = []
        self.count = 0

    def add(self, name, v, f):
        if not len(f):
            return
        indices, inv = np.unique(f.ravel(), return_inverse=True)
        self.f.extend((inv.reshape((-1, 3)) + len(self.v)).tolist())
        self.v.extend(v[indices].tolist())
        self.owners.extend([name] * len(f))

    def prepare(self):
        if not self.f:
            raise RuntimeError("缺少检测用三角面，请确认场景和物体名称")
        self.tree = BVHTree.FromPolygons(self.v, self.f, all_triangles=True)
        del self.v, self.f

    def cast(self, xyz, direction, dist):
        self.count += 1
        hit, normal, idx, depth = self.tree.ray_cast(xyz, direction, dist)
        if idx is None:
            return None
        return self.owners[idx], tuple(round(float(c), 5) for c in hit)


def mesh_trees(routes):
    # 从求值后的场景读取网格和实例，不应用修改器，不改动原始 mesh。
    grid = coverage(routes)
    road = Rays()
    scene = Rays()
    seen = set()
    deps = bpy.context.evaluated_depsgraph_get()
    for instance in deps.object_instances:
        ob = instance.object
        if ob.type != "MESH" or ob.hide_render:
            continue
        key = ob.name if ob.name in FLOOR else None
        mw = instance.matrix_world
        if not key:
            xyz = np.asarray([tuple(mw @ Vector(c)) for c in ob.bound_box], dtype=np.float32)
            if not clippable(grid, xyz.min(0)[None], xyz.max(0)[None])[0]:
                continue
        m = ob.data
        if not len(m.polygons):
            continue
        vv = np.empty(len(m.vertices) * 3, dtype=np.float32)
        m.vertices.foreach_get("co", vv)
        matrix = np.asarray(mw, dtype=np.float32)
        v = vv.reshape((-1, 3)) @ matrix[:3, :3].T + matrix[:3, 3]
        tt = np.empty(len(m.loop_triangles) * 3, dtype=np.int32)
        m.loop_triangles.foreach_get("vertices", tt)
        f = tt.reshape((-1, 3))
        if key:
            seen.add(key)
            road.add(key, v, f)
        # 分块处理绿植与大批量的合并几何，防止临时三角形数组占用过高。
        for start in range(0, len(f), 60000):
            faces = f[start : start + 60000]
            q = v[faces]
            mask = clippable(grid, q.min(1), q.max(1))
            if mask.any():
                scene.add(ob.name, v, faces[mask])
    if set(FLOOR) - seen:
        raise RuntimeError("未找到路面对象 " + ",".join(sorted(set(FLOOR) - seen)))
    road.prepare()
    scene.prepare()
    return road, scene


def check(name, pts, road, scene, bridge=False):
    width = 5.16 if bridge else (2.4 if "横过路面" in name else 1.80)
    half = width / 2
    subdivisions = ceil(half / 0.18)
    stats = Counter()
    counts = Counter()
    hits = Counter()
    bad = []
    sample_count = 0
    deck_min = None
    head_xy = None

    def issue(kind, hit):
        counts[kind] += 1
        obj, where = hit
        hits[obj] += 1
        if len(bad) < 10 and (hits[obj] <= 2 or len(bad) < 3):
            bad.append(dict(类别=kind, 位置米=where, 对象=obj))

    for x, y, nx, ny in stations(pts):
        for i in range(-subdivisions, subdivisions + 1):
            off = half * i / subdivisions
            u, v = x + nx * off, y + ny * off
            sample_count += 1
            pavement = road.cast((u, v, 0.085), (0.0, 0.0, -1.0), 0.18)
            if not pavement:
                issue("未命中机动车道路面", ("无", tuple(round(a, 4) for a in (u, v, 0))))
            else:
                stats[pavement[0]] += 1
                if abs(pavement[1][2]) > 0.002:
                    issue("路面高程偏离零基准", pavement)
            hit = scene.cast((u, v, TOL), (0.0, 0.0, 1.0), (8.0 if bridge else TOP) - TOL + 0.0001)
            if hit and hit[1][2] <= TOP + 0.0001:
                issue("竖向净空内有几何体", hit)
            if bridge:
                if hit:
                    z = hit[1][2]
                    if deck_min is None or z < deck_min:
                        deck_min = z
                        head_xy = hit
                else:
                    issue("连廊下未命中上方顶板", ("无", tuple(round(a, 4) for a in (u, v, 8.0))))
        # 断面横向射线补查细杆、竖直挡板等可能与竖向射线平行的面。
        for z in (0.07, 0.26, 0.65, 1.13, 1.65, 2.23):
            side = scene.cast((x - nx * half, y - ny * half, z), (nx, ny, 0.0), width)
            if side:
                issue("横断面有阻挡", side)
    d = {
        "分段": name,
        "结果": "需复核" if counts else "通过",
        "纵向长度米": round(sum(math.dist(p, q) for p, q in zip(pts, pts[1:])), 2),
        "横向检查宽度米": width,
        "路面采样数": sample_count,
        "路面命中": dict(stats),
        "异常射线数": dict(counts),
    }
    if bridge:
        d.update({"最低上方命中高程米": deck_min, "最低点位置与物体": head_xy})
    if counts:
        d.update({"问题对象": dict(hits.most_common(20)), "定位样例": bad})
    return d


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if args and args[0].lower().endswith(".blend"):
        bpy.ops.wm.open_mainfile(filepath=str(Path(args[0]).resolve()), load_ui=False, use_scripts=False)
    if not bpy.data.filepath:
        raise RuntimeError("请在 Blender 中打开待检 .blend，或在 -- 后给出其路径。")
    routes = paths()
    (ROOT / "routes.json").write_text(json.dumps(routes, ensure_ascii=False), encoding="utf-8")
    road, scene = mesh_trees(routes)
    details = [check(k, p, road, scene) for k, p in routes.items()]
    for title, (y0, y1) in DECKS.items():
        details.append(check(title, [(39.65, y0), (39.65, y1)], road, scene, bridge=True))
    # Trace the same strips in reverse, including both canopy clearances.
    if "--both-directions" in args:
        for title, pts in routes.items():
            details.append(check(title + "（反向）", pts[::-1], road, scene))
        for title, (y0, y1) in DECKS.items():
            details.append(check(title + "（反向）", [(39.65, y1), (39.65, y0)], road, scene, bridge=True))
    failures = [s["分段"] for s in details if s["结果"] != "通过"]
    return {
        "工程": Path(bpy.data.filepath).name,
        "Blender": bpy.app.version_string,
        "结果": "需复核" if failures else "通过",
        "检查分段数": len(details),
        "异常分段": failures,
        "路面采样数": sum(r["路面采样数"] for r in details),
        "竖向与横向射线总数": road.count + scene.count,
        "净空检查上限米": TOP,
        "纵向最大采样间隔米": STEP,
        "横向最大采样间隔米": 0.18,
        "说明": "检查静态模型。以指定路面 Z=0 为基准，路面允许偏差 2 mm，略过 16 mm 以内的薄标线与盖板。"
        "按 1.8 m 宽的中心通道、两侧 2.4 m 宽的横过路面区域及两处 5.16 m 宽的廊下区域采样。"
        "路线从既有北门内侧起，未测试校门开启。只覆盖采样带，不含整车转弯包络、车辆动力学、实际道路导航或消防验收。",
        "各段": details,
    }


if __name__ == "__main__":
    try:
        result = main()
    except Exception as exc:
        OUTPUT.write_text(
            json.dumps(
                {"结果": "检查未完成", "原因": str(exc), "错误位置": traceback.format_exc()},
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )
        raise
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        "道路几何复核",
        result["结果"],
        result["路面采样数"],
        "个路面采样点",
        result["异常分段"],
        str(OUTPUT),
        flush=True,
    )
    if result["异常分段"] and "--strict" in sys.argv:
        raise RuntimeError("有异常，请读取 road-verification.json。")
