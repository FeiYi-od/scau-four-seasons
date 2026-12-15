# SPDX-License-Identifier: GPL-3.0-only
"""Save any standalone example from the public project as a native .blend."""
import argparse
import os
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent
EXAMPLES = {
    "five": "campus/demo_five.py",
    "five-layers": "campus/demo_five.py",
    "arena": "campus/demo_arena.py",
    "landmark": "campus/demo_landmark.py",
    "lotus": "seasons/demo_lotus.py",
}
SAVE = """import bpy, os
from pathlib import Path
target = Path(os.environ["SCAU_EXAMPLE"])
scene = bpy.context.scene
if target.exists() or not scene.camera or not any(o.type == "MESH" for o in scene.objects):
    raise RuntimeError(target)
if 'FINISHED' not in bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True):
    raise RuntimeError('Blender did not save the example')
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default=Path("examples"), type=Path)
    parser.add_argument("--blender", default="blender")
    parser.add_argument("--only", choices=EXAMPLES)
    args = parser.parse_args()
    folder = args.out.resolve()
    folder.mkdir(parents=True, exist_ok=True)
    for key, script in EXAMPLES.items():
        if args.only and key != args.only:
            continue
        dest = folder / (key + ".blend")
        if dest.exists():
            raise SystemExit(f"保留现有文件，请换一个 --out 目录。{dest}")
        command = [args.blender, "-b", "--factory-startup", "--disable-autoexec",
                   "--python-exit-code", "1", "--python-expr", "import sys; sys.dont_write_bytecode=True",
                   "-P", str(ROOT / script), "--python-expr", SAVE]
        if key == "five-layers":
            command.extend(["--", "--explode"])
        subprocess.run(command, env=dict(os.environ, SCAU_EXAMPLE=str(dest)), check=True)
        print(dest)


if __name__ == "__main__":
    main()
