# SPDX-License-Identifier: MIT
"""Pack the gym interior model and exterior shell for the web page.

    python3 pack_arena.py                 # interior only, keeps the shipped shell
    python3 pack_arena.py --shell         # also rebuild Gym.blend and re-export the shell
    python3 pack_arena.py --web           # interior only, in the lighter web edition

Sources are src/campus/arena/indoor/. The interior needs only the standard
library; the shell needs Blender and a Chinese font. Normal HTML builds use
the shipped files and need neither.

The shipped interior is the HD edition: the sports client draws the full seat
shells and 12-sided rods. The campus walker reads the same file but only its
walk data (decks, stairs, entry), which is identical in both editions; the
campus engine's own geometry layer is exported separately by
pack_arena_layer.py and stays in the web edition.
"""
import argparse
import gzip
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INDOOR = ROOT.parents[2] / "src/campus/arena/indoor"


def report(name, raw):
    print(json.dumps({name: dict(bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest())}))


def gzip_deterministic(data, level=9):
    # Python <3.14 lets zlib write OS=3 in the gzip header when mtime=0, while
    # 3.14+ writes OS=255. Pin the OS byte so committed packs regenerate
    # byte-for-byte on CI (3.13) and local (3.14+).
    packed = bytearray(gzip.compress(data, compresslevel=level, mtime=0))
    packed[9] = 0xFF
    return bytes(packed)


def interior(web=False):
    edition = "web" if web else "hd"
    with tempfile.TemporaryDirectory() as folder:
        out = Path(folder) / "indoor.json"
        subprocess.run([sys.executable, "-B", str(INDOOR / "model.py"), *(["--web"] if web else []), "--out", str(out)], check=True)
        raw = out.read_bytes()
    assert json.loads(raw)["edition"] == edition
    packed = gzip_deterministic(raw)
    (ROOT / "arena-indoor.gz").write_bytes(packed)
    report("arena-indoor.gz", packed)


def shell(blender, font):
    with tempfile.TemporaryDirectory() as folder:
        gym = Path(folder) / "Gym.blend"
        out = Path(folder) / "shell"
        base = [blender, "-b", "--factory-startup", "--disable-autoexec", "--python-exit-code", "1"]
        fonts = ["--font", str(font.resolve())] if font else []
        subprocess.run([*base, "-P", str(INDOOR / "blender_build.py"), "--", "--output", str(gym), *fonts], check=True)
        subprocess.run([*base, str(gym), "-P", str(INDOOR / "export_shell.py"), "--", "--out", str(out)], check=True)
        packed = (out / "web.bin.gz").read_bytes()
    (ROOT / "arena-shell.bin.gz").write_bytes(packed)
    report("arena-shell.bin.gz", packed)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--shell", action="store_true", help="用 Blender 重新生成并导出外景外壳")
    parser.add_argument("--web", action="store_true", help="内景打包网页版而不是默认的 HD 版")
    parser.add_argument("--blender", default="blender")
    parser.add_argument("--font", type=Path, help="中文字体路径，找不到默认字体时使用")
    args = parser.parse_args()
    interior(args.web)
    if args.shell:
        shell(args.blender, args.font)
    elif not (ROOT / "arena-shell.bin.gz").is_file():
        parser.error("缺少 arena-shell.bin.gz，请加 --shell 用 Blender 生成")
