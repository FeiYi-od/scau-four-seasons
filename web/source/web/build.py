# SPDX-License-Identifier: MIT
"""Build an offline WebGL 2 page with Python 3.9+ and the standard library."""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
ASSETS = ROOT / "assets"
LAYERS = {
    "land": "campus.gz", "ambientTex": "ao.webp", "shoots": "shoots.gz",
    "leafTex": "leaf.webp", "bloomTex": "flower.webp", "ground": "area.bin.gz",
    "built": "sites.bin.gz", "fine": "details.bin.gz", "pond": "pond.bin.gz",
    "walls": "walls.bin.gz", "life": "life.bin.gz", "shore": "shore.bin.gz",
    "colorTex": "color.webp", "bumpTex": "bump.webp", "barkTex": "bark.webp",
    "dayTex": "day.webp", "duskTex": "dusk.webp", "forest": "forest.gz",
    "guideMap": "plan.webp", "blue": "blue.bin.gz", "streets": "streets.bin.gz",
    "urban": "urban.bin.gz", "urban_near": "urban_near.bin.gz", "tune": "lake.m4a",
}


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def encode(name):
    return base64.b64encode((ASSETS / name).read_bytes()).decode("ascii")


def constant(name, data):
    value = json.dumps(data, ensure_ascii=False, allow_nan=False).replace("<", r"\u003c")
    return f"const {name}={value};\n"


def validate(config, count):
    if [b["id"] for b in config["bikes"]]!=["blue","yellow"]:
        raise ValueError("需要小蓝与小黄两个车模")
    share_base = config.get("shareBase", "")
    if not isinstance(share_base, str) or (share_base and not re.fullmatch(r"https?://[^\s#?]+/", share_base)):
        raise ValueError("shareBase 必须是以 / 结尾的 http(s) 地址，例如 https://wushan.kw-aigc.cn/")
    ids = set()
    for stop in config["landmarks"]:
        point = stop["position"]
        if (not re.fullmatch("[a-z0-9-]+", stop["id"]) or stop["id"] in ids
                or not stop["name"].strip() or len(point) != 3
                or not all(type(n) in (int, float) for n in [*point, stop["tilt"]])
                or type(stop["station"]) != int or not 0 <= stop["station"] < count
                or type(stop["season"]) != int or stop["season"] not in range(4)
                or type(stop["minutes"]) != int or stop["minutes"] not in range(450, 1381, 5)):
            raise ValueError(f"地标配置有误 {stop}")
        ids.add(stop["id"])
    if config["start"] not in ids:
        raise ValueError("start 必须是一个地标的 id")


if __name__ == "__main__":
    # Keep a single entry point for all variants, including the offline HTML.
    import runpy
    runpy.run_path(str(ROOT.parents[1]/"pack.py"),run_name="__main__")
