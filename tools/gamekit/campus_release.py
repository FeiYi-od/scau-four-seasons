# SPDX-License-Identifier: MIT
"""Compare the *selected* playable map with the installed campus in this checkout.

An intact release can still be an older map. Extra hashed files left on Pages
for previous sessions must never count as currently installed content.
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from runtime import ROOT, Release, atlas_index


def compare(release, sites, atlas, sectors, overview):
    world = release.world
    current = release.manifest["maps"]["campus"]
    entities = {row["id"]: row for row in world["entities"]}
    paths = current["paths"]
    errors = []

    def check_file(label, path, expected):
        if not path or release.hashes.get(path) != expected:
            errors.append(label)

    installed = [s for s in sites if s["status"] == "installed"]
    for site in installed:
        asset, owner = site["asset"], site["owner"]
        name = f'{site["name"]} ({asset})'
        if entities.get(owner, {}).get("view", {}).get("asset") != asset:
            errors.append(f"{name} 实体 {owner}")
        for key in site["anchors"]:
            if entities.get(key, {}).get("anchor", {}).get("travel") is not True:
                errors.append(f"{name} 出发点 {key}")
        if world["models"].get(asset, {}).get("sha256") != site["glbSHA256"]:
            errors.append(f"{name} 模型签名")
        check_file(f"{name} 加载路径", paths.get(asset), site["glbSHA256"])

    # Layer order affects support selection. Match the compiled world AND
    # the transport paths, including terrain patches outside the site list.
    surface, compiled = current["surface"], world["atlas"]
    for key in ("navigation", "cover", "finishes", "contact"):
        if compiled[key] != atlas[key]:
            errors.append(atlas[key]["path"])
        check_file(key, surface.get(key), atlas[key]["sha256"])
    layers = atlas["layers"]
    if compiled["layers"] != layers or len(surface["layers"]) != len(layers):
        errors.append("地面碰撞层或装配顺序有变化")
    paths_in_order = surface["layers"]
    for i, item in enumerate(layers):
        path = paths_in_order[i] if i < len(paths_in_order) else None
        check_file(item["path"], path, item["sha256"])

    check_file("校园航拍", current.get("overflight"), overview["sha256"])
    flights = current.get("sectors", [])
    if len(flights) != len(sectors):
        errors.append("航拍分区数量")
    for source, tile in zip(sectors, flights):
        if source["box"] != tile["box"]:
            errors.append(f'{source["file"]} 分区范围')
        check_file(source["file"], tile["path"], source["sha256"])
    if errors:
        raise ValueError("运行地图与源码不符，检查以下项目\n" + "\n".join(errors))
    return len(installed), len(layers), len(sectors)


def check_restores(world, approvals, previous=None):
    """Every approved source must survive compilation into the selected map."""
    target = world.get("compatibility")
    sources = [value for row in world.get("upgrades", []) for value in row["from"]]
    expected = {value for row in approvals for value in row["from"]}
    if not target or target not in {row["to"] for row in approvals}:
        raise ValueError("当前地图没有对应的存档迁移目标，请重新核准地图变更")
    if len(set(sources)) != len(sources) or target in sources or set(sources) != expected:
        raise ValueError("编译后存档迁移路径与源码不符，请检查校验值和历史入口")
    # checkpointRule also accepts verified pre-survey maps. The compiler
    # reconstructs these keys from the alignment and its district parents.
    # They must not replace, repeat, or bypass the ordinary approval list.
    site_rows = world.get("siteUpgrades", [])
    if not isinstance(site_rows, list) or any(
        not isinstance(row, dict) or not isinstance(row.get("from"), list) or not row["from"]
        for row in site_rows
    ):
        raise ValueError("地形校准存档清单格式无效")
    site = [key for row in site_rows for key in row["from"]]
    if site:
        alignments = [row.get("reliefHistory", {}).get("revision", {}).get("alignment")
                      for row in approvals]
        if (not any(a and a.get("from") in site for a in alignments)
                or any(not isinstance(key, str) or not re.fullmatch("[0-9a-f]{64}", key) for key in site)
                or len(set(site)) != len(site) or (expected | {target}).intersection(site)):
            raise ValueError("地形校准存档来源无效或重复")
    if previous is not None:
        needed = {previous["compatibility"]}
        for table in ("upgrades", "siteUpgrades"):
            needed.update(value for row in previous.get(table, []) for value in row["from"])
        if needed - {target} - expected - set(site):
            raise ValueError("新版无法承接上一版已支持的全部存档")
    return len(sources) + len(site)


def check_departures(world, source, published):
    """The photo directory is a curated subset of the game's travel anchors."""
    travel = {e["id"] for e in world["entities"] if e.get("anchor", {}).get("travel") is True}

    def destinations(data):
        return {p["id"]: (s["area"], s["name"], s["main"], p["label"])
                for s in data["menu"] for p in s["points"]}

    expected, actual = destinations(source), destinations(published)
    changed = sorted(k for k in expected.keys() | actual.keys() if expected.get(k) != actual.get(k))
    if changed:
        raise ValueError("网站出发点与本版目录不一致 " + "、".join(changed))
    for site in published["menu"]:
        if not any(p["id"] == site["main"] for p in site["points"]):
            raise ValueError(f'{site["name"]} 的默认入口不在本地点内')
    missing = sorted(actual.keys() - travel)
    if missing:
        raise ValueError("选点页指向无法传送的实体 " + "、".join(missing))
    return len(actual)


def check(release, previous=None):
    content = ROOT / "engine/content"

    def load(name):
        return json.loads((content / name).read_bytes())

    counts = compare(release, load("authoring/districts/index.json")["sites"],
                     load("campus/atlas.json"), load("authoring/flight-regions.json")["tiles"],
                     load("authoring/overflight.json"))
    paths = check_restores(release.world, load("campus/checkpoints.json"), previous)
    source = json.loads((ROOT / "tools/landing/atlas/stops.json").read_bytes())
    stops = check_departures(release.world, source, atlas_index(release.root))
    print("地图核对 · 已装配地点 %d · 地面层 %d · 航拍分区 %d · 存档来源 %d · 网站出发点 %d" %
          (*counts, paths, stops))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("site", type=Path, help="已构建的完整试玩站或 gh-pages 工作树")
    cli.add_argument("--previous", type=Path, help="核对更新前的站点及其历代存档来源")
    args = cli.parse_args()
    game = Release(args.site)
    game.verify()
    previous = Release(args.previous) if args.previous else None
    if previous:
        previous.verify()
    check(game, previous.world if previous else None)
