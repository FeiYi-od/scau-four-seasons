# SPDX-License-Identifier: GPL-3.0-only
"""Compare two extraction manifests. No Blender, input writes or model corrections."""
import argparse
import hashlib
import itertools
import json
import math
from pathlib import Path
from statistics import median

MM = .001


def dot(a, b):
    return sum(x*y for x, y in zip(a, b))


def cross(a, b):
    return [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]]


def transform(matrix, point, shift):
    return [dot(row, point)+v for row, v in zip(matrix, shift)]


def relative(a, b, source_unit, target_unit):
    """B A^-1 using metre frames. Translation is NOT world_origin - local_origin for a rotated asset."""
    ax = [[x*source_unit for x in r[:3]] for r in a[:3]]
    bx = [[x*target_unit for x in r[:3]] for r in b[:3]]
    area = cross(ax[1], ax[2])
    det = dot(ax[0], area)
    if abs(det) <= max(1e-22, math.prod(math.hypot(*r) for r in ax)*1e-9):
        raise ValueError("singular")
    inverse_columns = [area, cross(ax[2], ax[0]), cross(ax[0], ax[1])]
    linear = [[dot(row, v)/det for v in inverse_columns] for row in bx]
    local = [r[3]*source_unit for r in a[:3]]
    origin = [row[3]*target_unit - dot(l, local) for row, l in zip(b, linear)]
    return linear, origin


def index(m):
    result = {}
    seen = set()
    for item in m["editable"]:
        key = item["id"]
        if key in seen:
            raise ValueError(f"清单中的 ID 重复 {key}")
        seen.add(key)
        if not item.get("geometry") or item["type"] == "EMPTY":
            continue
        data = [*item["world"], *item["boundsM"]]
        if (list(map(len, data)) != [4, 4, 4, 4, 3, 3] or data[3] != [0, 0, 0, 1]
                or not all(math.isfinite(v) for r in data for v in r)):
            raise ValueError(f"坐标数据无效 {key}")
        result[key] = item
    return result


def columns(matrix):
    return list(zip(*matrix))


def extent_error(box, other, linear, offset):
    """The rotated enclosing box can grow, but must still contain the actual geometry."""
    p = [transform(linear, corner, offset) for corner in itertools.product(*zip(*box))]
    return max(max(0., min(row) - other[0][i], other[1][i] - max(row))
               for i, row in enumerate(columns(p)))


def pose(linear, translation):
    return [[*v, t] for v, t in zip(linear, translation)] + [[0, 0, 0, 1]]


def evidence(manifest):
    if manifest["schema"] != 1:
        raise ValueError("不支持的清单版本")
    unit = manifest["units"]["metersPerUnit"]
    if not math.isfinite(unit) or unit <= 0:
        raise ValueError("无效的米制换算")
    return {"source": manifest["source"], "scene": manifest["sourceScene"],
            "site": manifest["site"], "units": manifest["units"], "boundsM": manifest["boundsM"]}


def compare(local, world, expect=None, expected_yaw=None):
    left, right = evidence(local), evidence(world)
    small, large = index(local), index(world)
    su, tu = [m["units"]["metersPerUnit"] for m in (left, right)]
    problems, pairs, transforms = [], [], []
    report = {"schema": 1, "site": local["site"], "dryRun": True, "local": left, "world": right,
              "expectedOriginM": expect, "expectedYawDeg": expected_yaw,
              "issues": problems, "matches": pairs, "transform": None}
    if left["site"] != right["site"]:
        problems.append({"code": "site", "cause": "站点登记不同，待查"})
    if left["units"]["axes"] != right["units"]["axes"]:
        problems.append({"code": "axes", "cause": "坐标轴声明不同，待查"})
    for key, a in small.items():
        b = large.get(key)
        failure = {"id": key, "name": a["name"]}
        if not b:
            problems.append(dict(failure, code="missing_id", cause="全校未找到同 ID 对象"))
            continue
        if a["geometry"] != b["geometry"] or a["type"] != b["type"]:
            problems.append(dict(failure, code="geometry", cause="同名或同 ID，几何版本不同"))
            continue
        try:
            linear, origin = relative(a["world"], b["world"], su, tu)
        except ValueError:
            problems.append(dict(failure, code="singular", cause="局部矩阵不可逆"))
            continue
        problems_here = []
        factors = list(map(lambda col: math.hypot(*col), columns(linear)))
        if max(abs(v-1.) for v in factors) > .0001:
            problems_here.append("scale")
        if dot(linear[0], cross(linear[1], linear[2])) <= 0:
            problems_here.append("mirrored_or_collapsed")
        if math.dist(columns(linear)[2], [0, 0, 1]) > .0001:
            problems_here.append("vertical_axis")
        if max(abs(dot(u, v)) for u, v in itertools.combinations(columns(linear), 2)) > .0001:
            problems_here.append("shear")
        for code in problems_here:
            problems.append(dict(failure, code=code, cause="米制坐标系间不是保持竖直的刚性变换"))
        pairs.append({**failure, "worldName": b["name"], "geometry": a["geometry"],
                      "sameMaterials": a["materials"] == b["materials"], "scaleRatio": factors,
                      "localBoundsM": a["boundsM"], "worldBoundsM": b["boundsM"]})
        transforms.append((linear, origin))
    signatures = len({o["geometry"] for o in pairs})
    if signatures < 2:
        problems.append({"code": "insufficient", "cause": "不足两个独立几何指纹，无法交叉核验"})
    report["summary"] = {"localCandidates": len(small), "worldCandidates": len(large),
                         "matched": len(pairs), "independentGeometry": signatures,
                         "sameMaterials": sum(p["sameMaterials"] for p in pairs)}
    if transforms:
        # The median is a diagnostic proposal, not an outlier rejection rule.
        # Every paired object must pass the comparison independently.
        t = [median(v) for v in zip(*(q for _, q in transforms))]
        c = median(m[0][0]+m[1][1] for m, q in transforms)
        s = median(m[1][0]-m[0][1] for m, q in transforms)
        yaw = math.atan2(s, c)
        cs, sn = math.cos(yaw), math.sin(yaw)
        rotation = [[cs, -sn, 0], [sn, cs, 0], [0, 0, 1.]]
        back = columns(rotation)
        inverse_offset = [-dot(row, t) for row in back]
        for pair, (m, q) in zip(pairs, transforms):
            # Two affine maps differ by no more over the actual object than
            # the largest difference on these eight enclosing corners.
            corners = itertools.product(*zip(*pair["localBoundsM"]))
            worst = max(math.dist(transform(m, p, q), transform(rotation, p, t)) for p in corners)
            axis = max(math.dist(x, y) for x, y in zip(columns(m), columns(rotation)))
            pair["maxCornerErrorM"] = worst
            a, b = pair["localBoundsM"], pair["worldBoundsM"]
            extent = max(extent_error(a, b, rotation, t),
                         extent_error(b, a, back, inverse_offset))
            pair["outsideBoundsM"] = extent
            if extent > MM:
                problems.append({"id": pair["id"], "name": pair["name"], "code": "bounds",
                                 "cause": "求值边界不能相互包容，待查", "outsideM": extent})
            if worst > MM or axis > .0001:
                problems.append({"id": pair["id"], "name": pair["name"], "code": "inconsistent",
                                 "cause": "该件与整体变换不吻合，待查", "maxCornerErrorM": worst})
        report["summary"]["maxCornerErrorM"] = max(p["maxCornerErrorM"] for p in pairs)
        report["summary"]["maxOutsideBoundsM"] = max(p["outsideBoundsM"] for p in pairs)
        report["observed"] = {"medianOriginM": t, "yawDeg": math.degrees(yaw)}
        if expect is not None:
            delta = math.dist(t, expect)
            report["observed"]["expectedOriginErrorM"] = delta
            if delta > MM:
                problems.append({"code": "origin", "cause": "与指定的原点位置不符", "distanceM": delta})
        if expected_yaw is not None:
            diff = abs(math.remainder(expected_yaw-math.degrees(yaw), 360.))
            if diff > .01:
                problems.append({"code": "yaw", "cause": "与指定的朝向不符", "angleDeg": diff})
        if not problems:
            report["transform"] = {
                "worldFromLocalM": pose(rotation, t),
                "worldFromLocalBU": pose([[v*su/tu for v in row] for row in rotation],
                                         [x/tu for x in t])}
    report["ok"] = not problems
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local", required=True, type=Path)
    parser.add_argument("--world", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--expect", nargs=3, metavar=("X", "Y", "Z"), type=float,
                        help="核对局部原点在全校 Blender 空间的实测坐标，单位米")
    parser.add_argument("--yaw", type=float, help="核对水平转角，绕 +Z 逆时针为正，单位度")
    opts = parser.parse_args()
    if not all(math.isfinite(x) for x in [*(opts.expect or []), opts.yaw or 0]):
        parser.error("预期坐标和朝向须为有限值")
    raw = [p.read_bytes() for p in (opts.local, opts.world)]
    report = compare(*map(json.loads, raw), opts.expect, opts.yaw)
    for key, body in zip(("local", "world"), raw):
        report[key]["manifestSha256"] = hashlib.sha256(body).hexdigest()
    opts.out.mkdir(parents=True)
    path = opts.out/"anchor.json"
    with path.open("x", encoding="utf-8") as stream:
        json.dump(report, stream, ensure_ascii=False, allow_nan=False, indent=2)
        stream.write("\n")
    print(report["site"], report["summary"], report.get("observed"), path)
    if not report["ok"]:
        raise SystemExit("未通过。位置未写入，请逐件查看 issues。")


if __name__ == "__main__":
    main()
