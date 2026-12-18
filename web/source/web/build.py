# SPDX-License-Identifier: MIT
"""Build an offline WebGL 2 page with Python 3.9+ and the standard library."""
import base64
import gzip
import math
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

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
    if not isinstance(share_base, str):
        raise ValueError("shareBase 必须是字符串")
    if share_base:
        base = urlsplit(share_base)
        if (base.scheme not in {"https", "http"} or not base.hostname or base.username is not None
                or not base.path.endswith("/") or re.search(r"[\s\\#?\x00-\x1f]", share_base)
                or base.port == 0):
            raise ValueError("shareBase 请填以 / 结尾的 http(s) 目录地址，不含账号、密码或参数")
    ids = set()
    surfaces = None
    replaced = set()

    def point3(point):
        return (isinstance(point, list) and len(point) == 3 and
                all(type(n) in (int, float) and math.isfinite(n) for n in point))

    for stop in config["landmarks"]:
        if stop["id"] == "album":
            raise ValueError("地标 id 不能使用 album，#album 已留给四季影集")
        point = stop["position"]
        if (not re.fullmatch("[a-z0-9-]+", stop["id"]) or stop["id"] in ids
                or not stop["name"].strip() or not point3(point)
                or type(stop["tilt"]) not in (int, float) or not math.isfinite(stop["tilt"])
                or type(stop["station"]) != int or not 0 <= stop["station"] < count
                or type(stop["season"]) != int or stop["season"] not in range(4)
                or type(stop["minutes"]) != int or stop["minutes"] not in range(450, 1381, 5)):
            raise ValueError(f"地标配置有误 {stop}")
        if "site" in stop:
            if surfaces is None:
                with gzip.open(ROOT / "site-nav.gz", "rt", encoding="utf-8") as f:
                    surfaces = {s["id"]: s for s in json.load(f)["sites"]}
            site = surfaces.get(stop["site"]) if isinstance(stop["site"], str) else None
            if not site or not site.get("spawns"):
                raise ValueError(f"地标缺少建筑入口 {stop['id']}")
            first = site["spawns"][0]
            if not point3(first["at"]) or not point3(first["target"]):
                raise ValueError(f"地标入口坐标有误 {stop['id']}")
            for key in ("pin", "overview"):
                if key in stop and not point3(stop[key]):
                    raise ValueError(f"地标 {key} 有误 {stop['id']}")
            if "replacesVisit" in stop:
                index = stop["replacesVisit"]
                if type(index) != int or index < 0 or index in replaced:
                    raise ValueError(f"地标目录编号有误 {stop['id']}")
                replaced.add(index)
        ids.add(stop["id"])
    # Use the actual postcard targets so forks can change the cover and stops together.
    cover_ids = set(re.findall(r"""\bdata-place\s*=\s*["']([^"']+)["']""", read("direct.html")))
    missing = sorted(cover_ids - ids)
    if missing:
        raise ValueError("四季封面的起点不在 landmarks 中 " + ", ".join(missing))
    if config["start"] not in ids:
        raise ValueError("start 必须是一个地标的 id")


if __name__ == "__main__":
    # Keep a single entry point for all variants, including the offline HTML.
    import runpy
    runpy.run_path(str(ROOT.parents[1]/"pack.py"),run_name="__main__")
