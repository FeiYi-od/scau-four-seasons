# SPDX-License-Identifier: GPL-3.0-only
"""Blender entry point. Run from a fresh, noninteractive process."""
import argparse
import sys
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract import catalog, extract
from record import require


def parse(raw):
    parser = argparse.ArgumentParser(description="五山共建 · 只提取和回装指定建筑")
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("list", "reuse", "extract", "audit", "apply"):
        action = commands.add_parser(name)
        action.add_argument("--out", type=Path, required=True, help="新的输出目录")
        if name != "audit":
            action.add_argument("--base", type=Path, required=True, help="原始 .blend 底本")
        if name == "reuse":
            action.add_argument("--peer", action="append", type=Path, default=[], help="对照的其他底本，可重复")
            action.add_argument("--updated", type=Path, help="与 --base 同一工程的新版本")
        if name == "extract":
            action.add_argument("--site", required=True, help="已有站点编号或稳定地块名")
            action.add_argument("--scene", help="参照场景名，默认选择包含目标的活动场景或第一场景")
            action.add_argument("--margin", type=float, default=12., help="周边参照宽度，单位米")
            for option in ("collection", "object", "id", "reference", "exclude-reference"):
                action.add_argument("--" + option, action="append", default=[])
        if name in {"audit", "apply"}:
            action.add_argument("--manifest", type=Path, required=True)
            action.add_argument("--edited", type=Path, required=True)
    return parser.parse_args(raw)


def main():
    require("--" in sys.argv, "在 -- 后添加 list、reuse、extract、audit 或 apply")
    divider = sys.argv.index("--")
    flags = sys.argv[:divider]
    require(bpy.app.background and "--factory-startup" in flags and "--disable-autoexec" in flags
            and not bpy.data.filepath and not bpy.data.is_dirty
            and not bpy.context.preferences.filepaths.use_scripts_auto_execute,
            "请从全新进程以 --background --factory-startup --disable-autoexec 运行")
    opts = parse(sys.argv[divider + 1:])
    for name in ("base", "manifest", "edited"):
        if hasattr(opts, name):
            path = getattr(opts, name).expanduser().resolve(strict=True)
            require(path.is_file(), f"{name} 必须是文件")
            if name != "manifest":
                require(path.suffix.lower() == ".blend", f"{name} 需要 .blend 文件")
            setattr(opts, name, path)
    opts.out = opts.out.expanduser().resolve()
    require(not opts.out.exists(), f"输出目录已经存在，请另选新目录 {opts.out}")
    opts.out.mkdir(parents=True)
    if opts.command == "list":
        catalog(opts.base, opts.out)
    elif opts.command == "reuse":
        from reuse import scan
        scan(opts)
    elif opts.command == "extract":
        require(opts.site.strip(), "--site 不能为空")
        extract(opts.base, opts.out, opts)
    else:
        from review import audit
        result, manifest = audit(opts)
        require(result["ok"], f"本次审计发现阻断项，见 {opts.out / 'audit.json'}")
        if opts.command == "apply":
            from restore import apply
            apply(opts, result, manifest)
    print("输出", opts.out)


if __name__ == "__main__":
    main()
