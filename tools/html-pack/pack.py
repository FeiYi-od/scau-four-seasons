# SPDX-License-Identifier: MIT
# Copyright (c) 2026 KevinYoung-Kw
"""将 index.html 和 assets/ 打包成单文件或按内容寻址的静态站。"""
import argparse
import base64
import gzip
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory


HERE = Path(__file__).resolve().parent
MARKER = "<!--WUSHAN-ASSETS-->"


def encode(data, compress):
    if compress and len(data) >= 512:
        packed = gzip.compress(data, compresslevel=6, mtime=0)
        if len(packed) * 10 < len(data) * 9:
            return packed, True
    return data, False


def pack(project, out, mode="both", compress=True):
    project, out = Path(project).resolve(), Path(out).resolve()
    assets = project / "assets"
    if mode not in ("both", "offline", "static"):
        raise ValueError("未知模式")
    if out.exists() or out.is_relative_to(assets):
        raise ValueError("请在 assets 以外选择一个尚不存在的输出目录")
    template = project / "index.html"
    if template.is_symlink() or assets.is_symlink() or not assets.is_dir():
        raise ValueError("需要本地 index.html 和 assets/ 目录，不能使用符号链接")
    page = template.read_text(encoding="utf-8")
    if page.count(MARKER) != 1:
        raise ValueError(f"请在游戏代码前单独放置一次 {MARKER}")
    loader = (HERE / "loader.js").read_text(encoding="utf-8")
    license_text = (HERE / "LICENSE-MIT").read_text(encoding="utf-8")
    files, payload, seen = {}, {}, set()
    out.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out.parent) as temp:
        result = Path(temp) / "build"
        result.mkdir()
        if mode != "offline":
            (result / "static/data").mkdir(parents=True)
        for path in sorted(assets.rglob("*")):
            key = path.relative_to(assets).as_posix()
            if path.is_symlink():
                raise ValueError(f"禁止打包符号链接 {key}")
            if path.is_dir() or any(p.startswith(".") for p in key.split("/")):
                continue
            if not path.is_file():
                raise ValueError(f"不能打包 {key}")
            raw = path.read_bytes()
            stored, compressed = encode(raw, compress)
            digest = hashlib.sha256(stored).hexdigest()
            files[key] = dict(hash=digest, size=len(raw), gzip=compressed)
            if digest in seen:
                continue
            seen.add(digest)
            if mode != "offline":
                (result / "static/data" / (digest + ".bin")).write_bytes(stored)
            if mode != "static":
                payload[digest] = base64.b64encode(stored).decode("ascii")
        if not files:
            raise ValueError("assets/ 没有可打包的文件")

        def emit(path, inline):
            # JSON.parse keeps "__proto__" as a normal asset name.
            manifest = json.dumps([files, inline], separators=(",", ":")).replace("<", r"\u003c")
            block = ("<!--\n" + license_text + "-->\n"
                     '<script type="application/json" id="wushan-data">' + manifest +
                     "</script>\n<script>\n" + loader + "\n</script>")
            path.write_bytes(page.replace(MARKER, block).encode("utf-8"))

        if mode != "offline":
            emit(result / "static/index.html", None)
        if mode != "static":
            emit(result / "offline.html", payload)
        result.rename(out)
    return len(files), len(seen)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path, help="含 index.html 和 assets/ 的目录")
    parser.add_argument("--out", type=Path, required=True, help="新的输出目录")
    parser.add_argument("--mode", choices=["both", "offline", "static"], default="both")
    parser.add_argument("--no-gzip", action="store_true", help="禁用浏览器解压")
    args = parser.parse_args()
    try:
        total, unique = pack(args.project, args.out, args.mode, not args.no_gzip)
    except (ValueError, OSError) as error:
        parser.error(str(error))
    print(f"打包 {total} 项，去重后 {unique} 份，输出到 {args.out.resolve()}")
