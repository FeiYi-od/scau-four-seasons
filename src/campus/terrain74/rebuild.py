# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild the Wushan terrain revision from the published, packed parent scene."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
BASE = json.loads((HERE / "base.json").read_text(encoding="utf-8"))
STAGES = """
trend design mesh74 earth roads74 profiles decks contacts edges shots place rooted details reclip portal74 footings returns74 waterpass wallplate west74 rim74 approaches
sport74 place west74
""".split()


def verify(path):
    with path.open("rb") as file:
        actual = hashlib.file_digest(file, "sha256").hexdigest()
    if actual != BASE["sha256"]:
        raise SystemExit(f"底本校验失败，请用 download.py 下载指定的 R60.1 文件。{actual}")


def validate(report):
    errors = [key for key in ("lost_objects", "external_libraries", "unpacked_file_images",
                              "unexpected_delta", "marker_mismatch", "unpacked_sounds", "unpacked_fonts") if report[key]]
    if report["terrain_max_error_m"] > 1e-4 or max(
            data[3] for data in report["mesh_diffs"].values()) > 1e-4:
        errors.append("geometry")
    if errors:
        raise SystemExit(f"回读检查未通过，详见 checked/reopen.json。{errors}")
    print(f"回读通过。{report['scenes']} 个场景，{report['marked_views']} 个巡看机位。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, default=Path(BASE["name"]))
    parser.add_argument("--out", type=Path)
    parser.add_argument("--blender", default="blender")
    parser.add_argument("--ground-only", action="store_true",
                        help="只生成地形、校道与桥梁研究模型，无需整校底本")
    args = parser.parse_args()
    blender = shutil.which(args.blender)
    if not blender:
        raise SystemExit("找不到 Blender，请用 --blender 指定可执行文件。")
    blender = str(Path(blender).absolute())
    if not args.ground_only and not args.base.is_file():
        raise SystemExit("请先下载底本，或用 --base 指定 R60.1 文件。")
    for package in ("numpy", "scipy", "rasterio", "shapely"):
        __import__(package)
    base = args.base.resolve()
    if not args.ground_only:
        verify(base)
    out = (args.out or Path("Wushan-ground" if args.ground_only else "Wushan-R74")).resolve()
    if out.exists():
        raise SystemExit(f"输出目录已存在，请用 --out 指定新目录。{out}")
    shutil.copytree(HERE / "inputs", out)
    (out / "arena").mkdir(exist_ok=True)
    shutil.copyfile(HERE.parent / "arena/gym.py", out / "arena/gym.py")
    work = out / "terrain74"
    for source in HERE.glob("*.py"):
        if source.name not in ("rebuild.py", "download.py"):
            shutil.copyfile(source, work / source.name)
    target = out / "Wushan-R74.blend"
    env = dict(os.environ, T=str(work), DEST="checked", PYTHONUTF8="1", PYTHONHASHSEED="0")
    env["SCAU_GROUND_ONLY"] = "1" if args.ground_only else "0"
    env.pop("TARGET", None)
    env.pop("PYTHONPATH", None)

    def run(command, **extra):
        print(">", *command, flush=True)
        subprocess.run(command, cwd=work, env={**env, **extra}, check=True)

    def scene(path, scripts, **extra):
        command = [blender, "-b", "-t", "8", "--factory-startup", "--disable-autoexec",
                   str(path), "--python-exit-code", "1"]
        for script in scripts:
            command.extend(("-P", script + ".py"))
        run(command, **extra)

    if args.ground_only:
        from ground_data import prepare
        prepare(work, HERE / "street-seeds.npz")
        for stage in STAGES[:STAGES.index("edges") + 1] + ["ground_data"]:
            run([sys.executable, "-B", "-u", stage + ".py"])
        result = out / "Wushan-ground.blend"
        run([blender, "-b", "-t", "8", "--factory-startup", "--disable-autoexec",
             "--python-exit-code", "1", "-P", "ground_scene.py"], TARGET=str(result))
        scene(result, ["ground_verify"])
        print("Blender 地形工程", result)
        return

    scene(base, ["inventory74", "extract74", "anchors", "inspect_surfaces", "facade_scan"])
    for stage in STAGES:
        run([sys.executable, "-B", "-u", stage + ".py"])
    scene(base, ["apply74"], TARGET=str(target))
    scene(target, ["readback"])
    validate(json.loads((work / "checked/reopen.json").read_text(encoding="utf-8")))
    for stage in ["audit74", "checkmesh"]:
        run([sys.executable, "-B", "-u", stage + ".py", "checked"])
    print("Blender 工程", target)


if __name__ == "__main__":
    main()
