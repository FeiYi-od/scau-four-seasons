# SPDX-License-Identifier: MIT
"""在仓库根目录按 Git 差异检查分区，或用 --all 检查当前工作区。
--list 只列命令。执行会运行工作区代码，请先审阅，PR 只用无密钥的隔离环境。
"""
import argparse
import os
from pathlib import Path
import subprocess
import sys

ROOT = "src/districts/"
CAMPUS = "web/source/web/assets/campus.gz"
CHECKERS = ("tools/ci/check_districts.py", "tools/ci/test_districts.py")
# 固定十区与非标准入口。历史建筑区、嵩山和启林北补上 model.py 后也能自动检查。
DISTRICTS = (
    "center", "south", "history", "huashan", "songshan", "taishan",
    "qilin_north", "yanshan", "qilin_south", "chashan",
)
EXTRA_TESTS = {
    "center": ("library_test.py",),
    "taishan": ("shop_test.py", "zhiyuan_test.py"),
    "yanshan": ("check.py",),
}
# R78 的 package.py 汇总这些区的模型/status 与 fit.json 锚点；改其中任一区都应复测，
# 否则锚点或“待移除 ID”不一致只能等到整校/手动 --all 才暴露。
FACADE_DEPENDENCIES = ("south", "center", "taishan", "qilin_south")


def paths(*args, scope=(ROOT,)):
    data = subprocess.check_output(["git", *args, "--", *scope])
    return {os.fsdecode(p) for p in data.split(b"\0") if p}


def diff(*revisions, scope=(ROOT,)):
    # 把重命名拆成删、增，原区与新区都要检查。
    return paths("diff", "--name-only", "-z", "--no-renames", "--no-ext-diff",
                 "--no-textconv", "--end-of-options", *revisions, scope=scope)


def plan(base, head):
    changed = diff(base, head, scope=(ROOT, CAMPUS, *CHECKERS)) if base else set()
    inputs = {p.removeprefix(ROOT) for p in changed
              if p.startswith(ROOT) and p.lower().endswith((".py", ".json", ".json.gz"))}
    full = not base or bool(changed.intersection(CHECKERS))
    shared = full or any("/" not in p for p in inputs)
    touched = {p.split("/", 1)[0] for p in inputs if "/" in p}
    if CAMPUS in changed:  # 茶山的视点测试依赖网页地面掩码。
        touched.add("chashan")
    if not shared and not touched.intersection((*DISTRICTS, "facade78")):
        return []

    # --list 可查看历史提交。被删的入口仍要检查，不能因删除变绿。
    if base:
        entries = paths("ls-tree", "-rz", "--name-only", "--end-of-options", head) | changed

    def present(path):
        return ROOT + path in entries if base else Path(ROOT, path).is_file()

    # 只把登记的名字传给脚本，不按提交中的文件名发现可执行入口。
    models, tests = [], []
    for zone in DISTRICTS:
        if not shared and zone not in touched:
            continue
        if present(f"{zone}/model.py"):
            models.append(zone)
        for name in ("test_model.py", *EXTRA_TESTS.get(zone, ())):
            if present(f"{zone}/{name}"):
                tests.append((ROOT + zone + "/" + name,))

    # 芷园的几何检查复用南区的 Inspector。
    if not shared and "south/test_model.py" in inputs and "taishan" not in touched:
        if present("taishan/zhiyuan_test.py"):
            tests.append((ROOT + "taishan/zhiyuan_test.py",))
    if (full or "facade78" in touched or "scene.py" in inputs
            or touched.intersection(FACADE_DEPENDENCIES)) and present("facade78/package.py"):
        tests.append((ROOT + "facade78/package.py",))
    if models:  # scene.py 无参数会扫描整个目录，始终显式传区名。
        tests.insert(0, (ROOT + "scene.py", *models))
    return tests


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--base", help="基线提交 SHA")
    mode.add_argument("--all", action="store_true", help="检查当前工作区所有可用入口")
    parser.add_argument("--head", help="与 --base 搭配的目标提交，默认 HEAD")
    parser.add_argument("--list", action="store_true", help="只列出检查命令")
    args = parser.parse_args()
    if args.all and args.head:
        parser.error("--head 只与 --base 搭配使用")
    head = args.head or "HEAD"
    commands = plan(args.base, head)
    if not commands:
        print("跳过分区建模检查，未涉及已登记的可运行入口。")
        return 0
    if not args.list:
        if os.getenv("GITHUB_EVENT_NAME") == "pull_request_target":
            parser.error("禁止在 pull_request_target 中运行分区代码，请使用普通 pull_request")
        if args.base and diff(head, scope=(ROOT, CAMPUS)):
            parser.error("工作区的分区文件与 --head 不一致，请检出目标版本或使用 --list")

    print(f"分区建模检查共 {len(commands)} 项" + ("（仅列计划）" if args.list else ""), flush=True)
    for command in commands:
        # 禁用 Python 环境变量、第三方包和字节码缓存，保留同目录导入（R78 的 garden）。
        print("python3 -E -S -B", *command, flush=True)
        if not args.list:
            code = subprocess.run([sys.executable, "-E", "-S", "-B", *command]).returncode
            if code:
                print("分区检查失败", *command, file=sys.stderr)
                return code
    if not args.list:
        print("分区建模检查通过。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
