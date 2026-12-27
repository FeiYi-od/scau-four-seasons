# SPDX-License-Identifier: MIT
"""Check one contributor's area against the installed map, never edit or publish it.

From engine/:
  python3 -IB scripts/inspection/sitefit/intake.py NEW --asset eastapproach
  python3 -IB scripts/inspection/sitefit/intake.py NEW --box 615 475 624 487 \
      --path src/districts/taishan/zijing_east/street_furniture.py --against OLD
"""

import argparse
import gzip
import json
import math
import subprocess
import sys
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parents[2]
KIT = ENGINE / "src/content/landscape-kit.json"
ROADS = ENGINE.parent / "src/campus/terrain74/inputs/geo/base.json"
TAGS = ENGINE.parent / "tools/site_patch/finish_tags.py"


def require(test, message):
    if not test:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_bytes())


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def write(path, obj):
    with path.open("x", encoding="utf-8") as stream:
        json.dump(obj, stream, ensure_ascii=False, allow_nan=False, indent=2)
        stream.write("\n")


def node(path, *args):
    subprocess.run(["node", "--import", "tsx", HERE / path, *map(str, args)], cwd=ENGINE, check=True)


def run_py(script, *args):
    # trial.py uses sibling imports; each programme gets its own import scope.
    subprocess.run([sys.executable, "-B", str(script), *map(str, args)], cwd=ENGINE, check=True)


def covers(outer, inner):
    return (
        isinstance(inner, list)
        and len(inner) == 4
        and all(math.isfinite(n) for n in inner)
        and all(outer[i] <= inner[i] < inner[i + 2] <= outer[i + 2] for i in (0, 1))
    )


def focus_args(args, impact):
    if args.box:
        return ["--box", *args.box, "--border", args.border]
    if args.asset:
        return ["--asset", args.asset, "--border", args.border]
    if args.at:
        return ["--at", args.at, "--border", args.border]
    # Use the union only for one known site. A global asset or a long road
    # can touch remote regions. Never substitute the first item for all.
    tasks = [r for k in ("trials", "surfaces") for r in impact[k]]
    choices = [q["trialArgs"] for q in tasks if q.get("trialArgs")]
    require(
        len(choices) == len(tasks) == 1 and not impact["unresolved"],
        "Inspect impact/README.md and choose --box, --asset or --at for each area",
    )
    return choices[0]


def file_evidence(bundle, access):
    names = ["network.json", "roads.json", "trial/fixed.json", "trial/trial.json"]
    if access:
        names.append("access.json")
    for name in ("turns.json", "materials.json", "mounted-finishes.json", "impact/impact.json"):
        if (bundle / name).is_file():
            names.append(name)
    return {key: digest(bundle / key) for key in names}


def previous(root):
    if root is None:
        return None
    prior = read(root / "intake.json")
    require(
        prior.get("schema") == 1 and prior.get("kind") == "local-intake", "Use a complete previous intake"
    )
    require(prior["files"] == file_evidence(root, prior["access"] is not None), "Changed previous evidence")
    network = read(root / "network.json")
    require(
        prior["world"] == network["world"] == read(root / "trial/trial.json")["world"]
        and not network["scope"],
        "Incomplete previous network",
    )
    return prior


def same_map(trial, network, full, impact, access):
    require(
        trial.get("trial")
        and trial.get("world")
        and not full["scope"]
        and network["scope"] == {"box": trial["focus"]},
        "Incomplete trial or network",
    )
    for item in (network, full):
        require(
            all(trial[k] == item[k] for k in ("world", "source", "geometry", "navigation", "contact"))
            and trial["layers"] == {r["path"]: r["sha256"] for r in item["layers"]}
            and item["base"] == digest(ROADS),
            "World or roads changed during the trial",
        )
    if impact:
        require(impact["version"] == trial["world"], "Impact on a different map")
    if access:
        require(access["world"] == trial["world"], "Sections on a different map")


def access_summary(access, focus):
    if not access:
        return None
    outside = [
        route["id"]
        for route in access["routes"]
        if not route["rows"]
        or any(not all(focus[i] <= row["xz"][i] <= focus[i + 2] for i in (0, 1)) for row in route["rows"])
    ]
    return {**access["summary"], "outside": outside}


def mounted(files, world, out):
    if not files:
        return None
    assets = [term for r in files for term in ("--asset", r["asset"])]
    dest = out / "mounted-finishes.json"
    node("mountedFinishes.ts", "--out", dest, "--world", world, *assets)
    info = read(dest)
    require(info["world"] == world and not info["trial"], "Unexpected material trial")
    expected = {r["asset"]: r["sha256"] for r in files}
    found = {r["asset"]: r["sha256"] for r in info["assets"]}
    require(
        len(info["assets"]) == len(expected)
        and found == expected
        and all(r["installed"] and r["mountedSHA256"] == r["sha256"] for r in info["assets"]),
        "Mounted model set changed during the trial",
    )
    return info


def candidate(files, glb, asset, out):
    if glb is None:
        return None
    # No Blender callbacks or externally referenced files are executed.
    report = out / "materials.json"
    call = subprocess.run(
        [sys.executable, "-IB", str(TAGS), str(glb), "--out", str(report)], cwd=ENGINE, check=False
    )
    if call.returncode not in (0, 1) or not report.exists():
        call.check_returncode()
    labels = read(report)
    require((call.returncode == 0) == labels["ok"], "Incomplete finish check")
    matched = []
    for ref in files:
        if (asset and asset != ref["asset"]) or ref.get("rawBytes") != glb.stat().st_size:
            continue
        data = (ENGINE / "public" / ref["path"]).read_bytes()
        require(sha256(data).hexdigest() == ref["sha256"], "Model changed during the trial")
        if sha256(gzip.decompress(data)).hexdigest() == labels["sha256"]:
            matched.append(ref["asset"])
    return {
        "name": glb.name,
        "sha256": labels["sha256"],
        "ok": labels["ok"],
        "summary": labels["summary"],
        "installed": matched,
    }


def boundaries(impact, focus):
    if not impact:
        return None
    return {
        "paths": impact["paths"],
        "unresolved": impact["unresolved"],
        "modelCount": len(impact["trials"]),
        "surfaceCount": len(impact["surfaces"]),
        "outsideModels": [r["asset"] for r in impact["trials"] if not covers(focus, r["extent"])],
        "outsideSurfaces": [
            r.get("way") or r.get("id") or r.get("path") or "unknown"
            for r in impact["surfaces"]
            if not covers(focus, r.get("box"))
        ],
        "staleSources": [r["asset"] for r in impact["trials"] if r.get("changedInputs")],
        "sourceOnly": [r["asset"] for r in impact["trials"] if r.get("status") == "source-only"],
        "omitted": impact.get("omitted", False),
        "geometryMatched": impact.get("geometryMatched"),
    }


def turns(report):
    if not report:
        return None
    return [
        {
            "key": r["key"],
            "attempts": [
                t.get("skip") or t["first"].get("error") or t["first"]["stage"] for t in r.get("turns", [])
            ],
            "skip": r.get("skip"),
        }
        for r in report["rows"]
    ]


def selected_turns(previous_turns, requested, local):
    keys = {r["key"] for r in local["links"]}
    wanted = list(dict.fromkeys([r["key"] for r in previous_turns or []] + (requested or [])))
    return [k for k in wanted if k in keys], [k for k in wanted if k not in keys]


def classify(summary):
    # Historical gaps are for humans to review, never a global ban.
    errors, review = [], []
    materials, impact = summary["materials"], summary["impact"]
    if summary.get("finishIssues"):
        errors.append("装配后有声明未生效或铺装签名已过期，核对模型和父级变换")
    if materials:
        if not materials["ok"]:
            errors.append("导出的材质标记与几何不兼容")
        if len(materials["installed"]) != 1:
            review.append("未在取景范围唯一匹配原件，试烘焙只代表当前地图")
        elif materials.get("summary", {}).get("eligible") and materials["installed"][0] in summary.get(
            "signedSurfaces", {}
        ):
            review.append("装配件已有面级铺装签名，新材质槽由旧签名接管，核对原面与新声明")
    if impact:
        if impact["omitted"]:
            review.append("未找到源版本，影响范围只覆盖本地来源")
        if impact["sourceOnly"]:
            review.append("只有建模源文件变化，需确认导出件已重建")
        if impact["geometryMatched"] is False:
            review.append("底本已更换，需重新核对控制点")
        if impact["unresolved"] or impact["outsideModels"] or impact["outsideSurfaces"]:
            review.append("有未定位或取景范围外的改动，详见影响清单")
        if impact["staleSources"]:
            review.append("上游输入已变更，复核导出与签名")
    if summary["missingTurns"]:
        review.append("转向未在本次范围找到，核对旧键与新位置")
    if summary["lost"]:
        review.append("原共用接点发生变化，核对两侧高程并逐向复走")
    if summary["baseline"] and summary["coverage"] != "full":
        review.append("前后覆盖范围不全，补采旧址与新址")
    if summary["access"]:
        if summary["access"].get("outside"):
            review.append("剖面路线超出检查范围，扩大取景或拆分路线后比对")
        if summary["access"]["conflictRoutes"]:
            errors.append("通行剖面存在冲突")
        elif summary["access"]["state"] != "measured":
            review.append("层级、净空、支撑或实走有变化")
    if any(
        row["skip"] or not row["attempts"] or set(row["attempts"]) != {"complete"}
        for row in summary["turns"] or []
    ):
        review.append("转向实走未全部完成，检查轴线、花箱或踏步")
    return errors, review


def text_report(s):
    rows = [
        "# 分区接入检查",
        "",
        f"地图 `{s['world']}`  ·  单位米  ·  X 东、Y 上、Z 南",
        "",
        f"检查范围 XZ {s['focus']}。试烘焙窗口 {s['window']}。",
        "",
        "[局部画面与高度](trial/index.html) · [道路与来源](roads.json) · [检查数据](intake.json)",
        "",
        f"覆盖 {len(s['assets'])} 个模型、{len(s['sectors'])} 个航拍分区、{s['roads']['roads']} 条道路。",
    ]
    if s["baseline"]:
        rows.append(f"对照地图 `{s['baseline']}`，原共用接点变化 {len(s['lost'])} 组。")
    else:
        rows.append("这份结果可作后续对照的基线。尚未比较两个版本。")
    if s["impact"]:
        i = s["impact"]
        rows.append(
            f"[来源影响清单](impact/README.md)涉及 {i['modelCount']} 个模型与 {i['surfaceCount']} 处地面。"
        )
    if s["materials"]:
        m = s["materials"]
        rows.append(
            f"[导出图元](materials.json)共 {m['summary']['primitives']} 组，作者标记 {m['summary']['tagged']} 组，"
            f"其中符合公共材质条件 {m['summary']['eligible']} 组。"
            f"同源装配件 {len(m['installed'])} 件。"
        )
    if s["mounts"]:
        counts = s["mounts"]
        rows.append(
            f"[实装铺装](mounted-finishes.json)核对 {counts['assets']} 个模型，按原签名接入 {counts['signedFaces']} 面，"
            f"按作者声明接入 {counts['faces']} 面。"
        )
    if s["signedSurfaces"]:
        rows.append("已绑定原面铺装的模型优先沿用原签名。")
        for asset, tables in s["signedSurfaces"].items():
            rows.append(f"- `{asset}`　{'、'.join(tables)}")
    if s["access"]:
        rows.append(
            f"[入口剖面](access.json)共 {s['access']['stations']} 个站点，实走完成 {s['access']['walked']} 条。"
        )
    if s["turns"]:
        rows.append(f"[路口逐向实走](turns.json)共 {len(s['turns'])} 组。")
    rows.extend(
        [
            "",
            "## 复核范围",
            "",
            "试烘焙只读取已安装的校园模型，不会将待审 GLB 覆盖旧楼。道路共点仅代表静态证据。手绘纹理、异层道路和可见缝仍需同机位检查。",
        ]
    )
    rows.extend("- " + msg for msg in s["errors"] + s["review"])
    if s["candidates"]:
        rows += ["", "## 接点候选", "", "以下接点供查证，不能仅凭距离将其并入同一层。", ""]
        for r in s["candidates"][:16]:
            rows.append(f"- `{r['key']}`　{r['reason']}　{r['xz']}")
    return "\n".join(rows) + "\n"


def run(args):
    out = args.out.resolve()
    require(
        not any(out.is_relative_to(ENGINE / p) for p in ("public", "content", "src", "dist")),
        "Use a separate authoring directory",
    )
    for key in ("against", "glb", "plan"):
        if value := getattr(args, key):
            setattr(args, key, value.resolve())
    prior = previous(args.against)
    if prior:
        require(bool(prior["access"]) == bool(args.plan), "Use the same access plan on both builds")
    out.mkdir(parents=True)
    impact = access = replay = None
    if args.path or args.base:
        changed = ["--path=" + p for p in args.path] if args.path else ["--base=" + args.base]
        node("../library/impact.mjs", out / "impact", *changed)
        impact = read(out / "impact/impact.json")
    selector = focus_args(args, impact)
    before = ["--against", args.against / "trial"] if prior else []
    run_py(HERE / "trial.py", out / "trial", *selector, *before)
    trial = read(out / "trial/trial.json")
    box = trial["focus"]
    road_path = out / "roads.json"
    compare = ["--before", args.against / "network.json"] if prior else []
    node(
        "roadLinks.ts",
        road_path,
        "--box",
        ",".join(map(str, box)),
        "--archive",
        out / "network.json",
        *compare,
    )
    network = read(road_path)
    older = read(args.against / "turns.json") if prior and "turns.json" in prior["files"] else None
    selected, missing = selected_turns(turns(older), args.turn, network)
    if selected:
        node("roadLinksReplay.ts", road_path, out / "turns.json", *selected)
        replay = read(out / "turns.json")
        require(
            replay["world"] == network["world"] and replay["reportSHA256"] == digest(road_path),
            "Changed road replay",
        )
    if args.plan:
        previous_access = ["--before", args.against / "access.json"] if prior else []
        node("accessProfile.ts", args.plan, out / "access.json", *previous_access)
        access = read(out / "access.json")
    same_map(trial, network, read(out / "network.json"), impact, access)
    files = read(out / "trial/fixed.json")["files"]
    models = [r for r in files if r["asset"] in trial["models"]]
    materials = candidate(models, args.glb, args.asset, out)
    surfaces = mounted(models, network["world"], out)
    if materials and materials["installed"]:
        require(
            surfaces
            and all(
                row["rawSHA256"] == materials["sha256"]
                for row in surfaces["assets"]
                if row["asset"] in materials["installed"]
            ),
            "Raw delivery differs from mounted source",
        )
    doc = {
        "schema": 1,
        "kind": "local-intake",
        "world": network["world"],
        "geometry": network["geometry"],
        "baseline": prior["world"] if prior else None,
        "coverage": trial.get("against", {}).get("coverage"),
        "source": network["source"],
        "palette": digest(KIT),
        "focus": box,
        "window": trial["window"],
        "assets": trial["models"],
        "sectors": trial["sectors"],
        "anchors": [p["id"] for p in trial["anchors"]],
        "neighbours": trial["neighbours"],
        "roads": network["counts"],
        "access": access_summary(access, box),
        "signedSurfaces": {r["asset"]: r["signed"] for r in surfaces["assets"] if r["signed"]}
        if surfaces
        else {},
        "mounts": surfaces and surfaces["totals"],
        "finishIssues": surfaces["issues"] if surfaces else [],
        "lost": network.get("diff", {}).get("lost", []),
        "missingTurns": missing,
        "candidates": [
            {"key": j["key"], "xz": j["a"]["xz"], "state": j["state"], "reason": j["reason"]}
            for j in network["links"]
            if j["state"] in {"review", "gap", "overlap"}
        ],
        "impact": boundaries(impact, box),
        "materials": materials,
        "turns": turns(replay),
        "files": file_evidence(out, access),
    }
    doc["errors"], doc["review"] = classify(doc)
    write(out / "intake.json", doc)
    with (out / "README.md").open("x", encoding="utf-8") as f:
        f.write(text_report(doc))
    print(out / "README.md")
    print(len(doc["errors"]), "conflicts", len(doc["review"]), "review items")
    return 1 if doc["errors"] or (args.strict and doc["review"]) else 0


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("out", type=Path)
    area = cli.add_mutually_exclusive_group()
    area.add_argument("--box", nargs=4, type=float, metavar=("X0", "Z0", "X1", "Z1"))
    area.add_argument("--asset")
    area.add_argument("--at")
    cli.add_argument("--border", type=float, default=14)
    source = cli.add_mutually_exclusive_group()
    source.add_argument("--path", action="append", help="changed file relative to the repository root")
    source.add_argument("--base", help="Git revision to compare source changes against")
    cli.add_argument("--plan", type=Path, help="accessProfile.ts route plan")
    cli.add_argument("--turn", action="append", help="joint key inside this area")
    cli.add_argument("--glb", type=Path, help="raw candidate for material and digest checks")
    cli.add_argument("--against", type=Path, help="older intake root with full trial and network")
    cli.add_argument("--strict", action="store_true", help="also exit nonzero on unresolved changes")
    args = cli.parse_args()
    if not any((args.asset, args.at, args.box, args.path, args.base)):
        cli.error("Choose --asset, --at, --box or a source for impact analysis")
    try:
        return run(args)
    except (ValueError, OSError) as error:
        cli.error(str(error))


if __name__ == "__main__":
    sys.exit(main())
