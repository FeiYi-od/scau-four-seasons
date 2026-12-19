# SPDX-License-Identifier: GPL-3.0-only
"""Compare an edited take with its immutable base evidence."""
import json
from collections import Counter

import bpy
import numpy as np

from extract import fresh, source
from record import ID, ROLE, SEAL, Witness, assets, digest, require, sha, units, write

EPS = .0001  # 0.1 mm. Allow Blender to decompose and rebuild a transform.


def aligned(a, b):
    return bool(np.allclose(a, b, atol=EPS, rtol=0))


def delta(before, after, scale):
    a, b = (np.asarray(v["world"]) for v in (before, after))
    box1, box2 = (np.asarray(v["boundsM"]) for v in (before, after))
    ar, br = a[:3, :3], b[:3, :3]
    s, t = (np.linalg.norm(v, axis=0) for v in (ar, br))
    cos = np.sum(ar * br, axis=0) / np.maximum(s*t, 1e-15)
    extent = lambda box: box[1] - box[0]
    size = max(float(np.max(extent(box1))), EPS)
    return {"originM": np.round((b[:3, 3] - a[:3, 3])*scale, 6).tolist(),
            "elevationM": round(float(box2[0, 2] - box1[0, 2]), 6),
            "boundaryM": np.round(box2 - box1, 6).tolist(),
            "axisDeg": np.round(np.degrees(np.arccos(np.clip(cos, -1, 1))), 4).tolist(),
            "scaleRatio": np.round(t / np.maximum(s, 1e-15), 7).tolist(),
            "sizeRatio": round(float(np.max(extent(box2))) / size, 7),
            "mirrored": bool(np.linalg.det(ar)*np.linalg.det(br) < 0)}


def compare(before, after, scale, window, issue):
    """Return an explicit change set. Never guess a correction from a deviation."""
    name = before["name"]
    changed = []
    for field, code in [("type", "type_changed"), ("parent", "parent_changed"),
                        ("dependencies", "dependency_changed"), ("materials", "material_changed")]:
        if before[field] != after[field]:
            issue("error", code, None, None, before[field], after[field], "依赖或对象关系变化",
                  f"{name} 的 {field} 不在本次网格和变换回装范围内")
    if name != after["name"]:
        issue("warning", "name", None, None, name, after["name"], "改名",
              "已按稳定 ID 识别，回装时保留底本名称")
    if before["geometry"] != after["geometry"]:
        changed.append("geometry")
        ok = before["type"] == after["type"] == "MESH" and after["polygons"] > 0
        issue("info" if ok else "error", "geometry", None, None,
              before["geometry"], after["geometry"], "网格内容发生改变" if ok else "待查",
              f"原几何 {before['polygons']} 面，编辑后 {after['polygons']} 面")
    if not aligned(before["basis"], after["basis"]):
        changed.append("transform")
    moved = not aligned(before["world"], after["world"])
    changed_box = not aligned(before["boundsM"], after["boundsM"])
    if not (changed or moved or changed_box):
        return
    if not changed:
        changed.append("inherited")
    if before["protected"] or after["protected"]:
        issue("error", "protected", None, None, before["protected"], after["protected"],
              "对象有驱动、动画、约束、链接、实例或形态键", "须先在源项目中核对依赖")
    context = {"geometry": "网格发生变化", "transform": "对象变换", "inherited": "待查"}
    cause = "和".join(context[c] for c in changed)
    d = delta(before, after, scale)
    shift = float(np.linalg.norm(d["originM"]))
    if shift > EPS:
        xyz = [np.round(np.asarray(v["world"])[:3, 3] * scale, 6).tolist()
               for v in (before, after)]
        issue("warning", "position", round(shift, 6), "m", *xyz, cause,
              f"世界原点位移 {shift:.4f} 米")
    if abs(d["elevationM"]) > EPS:
        issue("warning", "elevation", abs(d["elevationM"]), "m",
              before["boundsM"][0][2], after["boundsM"][0][2], cause,
              f"世界边界底端有向变化 {d['elevationM']:+.4f} 米")
    boundary = float(np.abs(d["boundaryM"]).max())
    if boundary > EPS:
        cur = np.asarray(after["boundsM"])
        old = np.asarray(before["boundsM"])
        lower = np.minimum(window[0], old[0, :2])
        upper = np.maximum(window[1], old[1, :2])
        outside = bool(np.any(cur[0, :2] < lower - EPS) or np.any(cur[1, :2] > upper + EPS))
        issue("error" if outside else "warning", "boundary", boundary, "m",
              before["boundsM"], after["boundsM"], cause,
              "越出底本参照范围" if outside else "世界边界移动，需核对邻楼、檐口和接地")
    angle = max(d["axisDeg"])
    if angle > .01 or d["mirrored"]:
        issue("error" if angle >= 80 or d["mirrored"] else "warning", "axis", angle, "deg",
              [0., 0., 0.], d["axisDeg"], "局部坐标轴变向",
              "出现镜像" if d["mirrored"] else "比较三个基轴的世界夹角")
    ratios = d["scaleRatio"]
    if max(abs(r - 1.) for r in ratios) > .0001:
        value = max(ratios, key=lambda r: abs(r - 1.))
        issue("error" if min(ratios) <= .2 or max(ratios) >= 5 else "warning",
              "scale", value, "ratio", [1., 1., 1.], ratios, cause, "逐轴比较世界矩阵列长度")
    if before["type"] == "MESH" and (d["sizeRatio"] >= 5 or d["sizeRatio"] <= .2):
        issue("error", "size", d["sizeRatio"], "ratio", 1., d["sizeRatio"], "待查",
              "最长世界边界尺寸变化达到五倍，检查是否已将异常缩放应用到网格")
    return {"id": before["id"], "name": name, "fields": changed,
            "before": before, "after": after, "delta": d}


def audit(opts):
    m = json.loads(opts.manifest.read_text(encoding="utf-8"))
    require(m["schema"] == 1, "不支持的 manifest 版本")
    issues, changes = [], []
    result = {"schema": 1, "site": m["site"], "source": m["source"], "edited": source(opts.edited),
              "manifestSha256": sha(opts.manifest), "issues": issues, "changes": changes}
    focus = {"id": "@scene", "name": m["sourceScene"]}

    def issue(severity, code, value, unit, expected, actual, cause, evidence):
        issues.append({"id": focus["id"], "name": focus.get("sourceName", focus["name"]),
                       "code": code, "severity": severity, "value": value, "unit": unit,
                       "expected": expected, "actual": actual, "cause": cause, "evidence": evidence})

    if opts.command == "apply":
        current = sha(opts.base)
        if current != m["source"]["sha256"]:
            issue("error", "source_mismatch", None, None, m["source"]["sha256"], current,
                  "底本指纹不一致", "请使用原底本，或从新底本重新提取")
    fresh(opts.edited)
    scene = bpy.context.scene
    if scene.get(SEAL) != digest(m) or len(bpy.data.scenes) != 1:
        issue("error", "manifest_mismatch", None, None, digest(m), scene.get(SEAL),
              "底本清单与编辑场景不对应", "请检查提取版本和场景数量")
    current = units(scene)
    if m["units"] != current:
        issue("error", "units", current["metersPerUnit"]/m["units"]["metersPerUnit"],
              "ratio", m["units"], current, "场景单位改变", "米制比例或显示单位不一致")
    if m["assets"] != assets():
        issue("error", "asset_changed", None, None, m["assets"], assets(),
              "依赖文件或打包状态变化", "纹理、字体和外链文件的指纹不一致")
    scale = current["metersPerUnit"]
    roles = [(r, x) for r, k in [("edit", "editable"), ("reference", "references"),
                                 ("dependency", "dependencies")] for x in m[k]]
    records = {x["id"]: (r, x) for r, x in roles}
    require(len(records) == len(roles), "清单中有重复的对象 ID")
    witness = Witness()
    seen = set()
    for obj in bpy.data.objects:
        key = obj.get(ID)
        if not isinstance(key, str) or key not in records:
            focus = {"id": "@unregistered", "name": obj.name_full}
            issue("error", "unknown_object", 1, "object", None, key, "待查",
                  "对象未登记，检查是否复制了原楼、导入了整图或删除了稳定 ID")
            continue
        role, focus = records[key]
        if key in seen:
            issue("error", "duplicate_id", 1, "object", focus["name"], obj.name_full,
                  "对象 ID 重复", "同一构件只能回装一次")
            continue
        seen.add(key)
        if obj.get(ROLE) != role or (role != "dependency" and obj.name not in scene.objects):
            issue("error", "role", None, None, role, obj.get(ROLE), "对象归属发生改变",
                  "编辑对象和参照需保留在提取场景中")
            continue
        try:
            row = witness.describe(obj, scale)
        except ValueError as ex:
            issue("error", "invalid_geometry", None, None, "finite", None, "待查", str(ex))
            continue
        if role != "edit":
            fields = [f for f in row if row[f] != focus[f]]
            if fields or not row["locked"]:
                issue("error", "reference_changed", len(fields), "field", [],
                      fields, "底座、邻域或依赖变化", "锁定参照不参与回装")
            continue
        change = compare(focus, row, scale, m["windowXYM"], issue)
        if change:
            changes.append(change)
    for key in sorted(set(records) - seen):
        _, focus = records[key]
        issue("error", "missing_id", 1, "object", key, None, "待查", "底本对象缺失或稳定 ID 被删除")
    counts = Counter(row["severity"] for row in issues)
    result["ok"] = counts["error"] == 0
    result["summary"] = {**{k: len(m[k]) for k in ("editable", "references", "dependencies")},
                         "changed": len(changes),
                         **{s: counts[s] for s in ("info", "warning", "error")}}
    write(opts.out / "audit.json", result)
    print("审计", result["summary"])
    return result, m
