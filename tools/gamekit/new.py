# SPDX-License-Identifier: MIT
"""Create one editable activity pack. Never fetch a runtime or edit existing files."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import shlex
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build
import packs
from runtime import ROOT, Release


KINDS = {"zone": "区域", "seat": "座位", "travel": "旅行点", "anchor": "定位点"}


def places(base, sources, release):
    """The small index has IDs and capabilities, but no anchor coordinates."""
    objects = {e["id"]: e for e in release.world["entities"]} if release else {}
    result = {}
    for owner, groups in base["gamekit"]["names"].items():
        for kind in KINDS:
            for key in groups.get(kind, []):
                if release or kind in ("zone", "seat"):
                    result[key] = (owner, kind, objects.get(key, {}))
    # Local authors can also refer to each other's zones and seats.
    checked = packs.compose(base, sources)
    for e in checked.get("entities", []):
        kind = next((k for k in ("zone", "seat", "anchor") if k in e), None)
        if kind:
            result[e["id"]] = (checked["index"][e["id"]]["pack"], kind, e)
    return result


def activity(name, title, route, catalog):
    action = name + ".visit"
    requires, entities, steps = set(), [], []
    for i, key in enumerate(route, 1):
        if key not in catalog:
            raise ValueError(f"找不到可用地点 {key}。用 --list 查询，底图旅行点和定位点需加 --base。")
        owner, kind, obj = catalog[key]
        requires.add(owner)
        if kind == "seat":
            label = "沿导航找到座位，坐下"
            event = {"type": "seat.occupied", "where": {"host": key}}
        else:
            label = "走进标记范围"
            target = key
            if kind != "zone":
                # Anchors have no arrival event. Keep the authored navigation
                # target, and sense a player walking through its real location.
                target = f"{name}.area{i}"
                x, y, z = obj["p"]
                entities.append({"id": target, "name": f"第 {i} 站", "p": [x, y + 1, z],
                                 "zone": {"size": [4, 2.6, 4]}})
            event = {"type": "zone.entered", "subject": "player", "target": target}
        steps.append({"label": label, "guide": key, "on": event})
    instructions = "沿导航前往目的地，快速旅行会取消活动。"
    if any(step["on"]["type"] == "zone.entered" for step in steps):
        instructions += "已在目标区域内时，先离开再进入。"
    return {
        "schema": 1, "map": "campus", "id": name, "title": title, "requires": sorted(requires),
        "entities": entities,
        "actions": [{"id": action, "title": title, "description": instructions, "icon": "flag", "steps": steps}],
        "rules": [{"id": name + ".finish", "on": {"type": "activity.completed", "subject": action},
                   "do": [{"op": "increment", "key": name + ".count", "amount": 1}]}],
        "apps": [{"id": name + ".phone", "title": title, "description": instructions, "icon": "route",
                  "entries": [{"id": "start", "title": "开始活动", "icon": "flag",
                               "cmd": {"type": "action", "id": action}}]}]
    }


def main():
    cli = argparse.ArgumentParser(
        description="五山引擎 · 在 game/packs/ 新建一个 JSON 玩法包，不覆盖已有文件",
        epilog="示例  python3 -I tools/gamekit/new.py --id my.walk --title 散步 --place garden.seat.1 --preview",
        allow_abbrev=False)
    cli.add_argument("--list", nargs="?", const="", metavar="关键词", help="按地点 ID 或来源包筛选，配合 --base 可搜中文名")
    cli.add_argument("--id", help="自己的包名和 ID 前缀，如 my.walk")
    cli.add_argument("--title", help="活动和手机入口的名字")
    cli.add_argument("--place", action="append", metavar="ID", help="区域或座位 ID，可重复指定，按输入顺序完成")
    cli.add_argument("--base", type=Path, help="本地锁定版本目录，另可选择旅行点和定位点。不会联网")
    cli.add_argument("--preview", action="store_true", help="只输出已校验的 JSON，不写文件")
    args = cli.parse_args()
    if args.list is not None:
        if args.preview or any(arg is not None for arg in (args.id, args.title, args.place)):
            cli.error("--list 仅供查询，可配合 --base 使用")
    elif not (args.id and args.title and args.place):
        cli.error("先用 --list 查找地点，再指定 --id、--title 和 --place")
    try:
        lock, base, sources = build.inputs()
        release = Release(args.base) if args.base else None
        if release and (release.game != lock["game"] or packs.preview_index(release.world) != base):
            raise ValueError("本地运行版与 game/runtime.lock.json 或 game/base.json 不一致")
        catalog = places(base, sources, release)
        if args.list is not None:
            hits = 0
            for key, (owner, kind, obj) in sorted(catalog.items()):
                row = "\t".join((key, KINDS[kind], owner, obj.get("name", ""))).rstrip()
                if args.list.casefold() in row.casefold():
                    print(row)
                    hits += 1
            if not hits:
                print("没有匹配的地点。试试 --list 或加 --base 查询底图中文名。", file=sys.stderr)
            return
        pack = activity(args.id, args.title, args.place, catalog)
        file = f"game/packs/{args.id}.json"
        if file in sources:
            raise ValueError(f"{file} 已存在，请换一个 --id")
        # Check the whole graph, including aliases, reserved IDs, local phone
        # buttons and output path, before opening any file for writing.
        candidate = {**sources, file: pack}
        packs.compose(base, candidate)
        if release:
            packs.compose(release.world, candidate)
        text = json.dumps(pack, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
        if args.preview:
            print(text, end="")
            return
        with (ROOT / file).open("x", encoding="utf-8", newline="\n") as stream:
            stream.write(text)
        print(f"已创建 {file}。修改此文件即可调整活动，移除文件并重新构建即可撤下。")
        print("检查   python3 -I tools/gamekit/build.py --check")
        local = f" --base {shlex.quote(str(args.base))}" if args.base else ""
        print(f"试玩   python3 -I tools/gamekit/build.py{local} --serve")
        print(f"游戏内按 P → {args.title} → 开始活动。{pack['actions'][0]['description']}")
    except (OSError, ValueError, TypeError, KeyError) as exc:
        cli.exit(1, f"操作未完成 — {exc}\n")


if __name__ == "__main__":
    main()
