"""Verify the published offline pack and install only the five runtime assets."""
import argparse
import hashlib
from pathlib import Path
import shutil
import tempfile
import zipfile

PACK_SHA256 = "6a0dc7ff7e38b70c24f6f0aa3c4fbe2ef5fd265549f8ab2d65e905cc62a32a1b"
FILES = ("tiga.glb", "target-m1.glb", "field-sfx.wav", "giant-sfx.wav", "three-LICENSE.txt")


def main():
    parser = argparse.ArgumentParser(description="校验并安装五山 · 迪迦 v1.0.0 的试玩资源")
    parser.add_argument("pack", type=Path, help="下载的 tiga-play.zip 路径")
    args = parser.parse_args()
    assets = Path(__file__).resolve().parent / "assets"
    with args.pack.open("rb") as source:
        if hashlib.sha256(source.read()).hexdigest() != PACK_SHA256:
            parser.error("压缩包校验失败，请确认版本与下载完整性。未写入资源。")
        source.seek(0)
        assets.mkdir(exist_ok=True)
        with zipfile.ZipFile(source) as pack, tempfile.TemporaryDirectory(dir=assets) as folder:
            tmp = Path(folder)
            for name in FILES:
                with pack.open("lab/" + name) as src, (tmp / name).open("wb") as dst:
                    shutil.copyfileobj(src, dst)
                target = assets / name
                if target.exists() and target.read_bytes() != (tmp / name).read_bytes():
                    parser.error(f"本地有不同版本的 {name}，请移走后再试。未覆盖已有资源。")
            for name in FILES:
                if not (assets / name).exists():
                    (tmp / name).replace(assets / name)
    print("已验证并安装五项资源。下一步运行 node models/tiga/bundle.cjs")


if __name__ == "__main__":
    main()
