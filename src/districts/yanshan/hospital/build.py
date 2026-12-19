# SPDX-License-Identifier: GPL-3.0-only
"""Blender entry point for the independent YS-016 scene."""

import sys
from pathlib import Path

import bpy


def main():
    root = Path(__file__).resolve().parent
    if not bpy.app.background:
        raise RuntimeError("请在独立的 Blender 后台进程内运行，避免清空已打开的工程。")
    if not (root / "out" / "network.json").is_file():
        raise FileNotFoundError("请先用 Python 和 Shapely 运行同目录的 network.py。")
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if (root / "out" / "SCAU-Hospital.blend").exists() and "--overwrite" not in args:
        raise FileExistsError("out 下已有同名工程。另存修改后，可加 --overwrite 重建。")
    sys.path.insert(0, str(root))
    import hospital_scene

    hospital_scene.main()


if __name__ == "__main__":
    main()
