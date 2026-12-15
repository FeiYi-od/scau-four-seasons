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
    if not config["paints"]:
        raise ValueError("请至少保留一种车漆")
    for paint in config["paints"]:
        if not paint["name"].strip() or not re.fullmatch("#[0-9a-fA-F]{6}", paint["color"]):
            raise ValueError(f"车漆名称或颜色有误 {paint}")
    ids = set()
    for stop in config["landmarks"]:
        point = stop["position"]
        if (not re.fullmatch("[a-z0-9-]+", stop["id"]) or stop["id"] in ids
                or not stop["name"].strip() or len(point) != 3
                or not all(type(n) in (int, float) for n in [*point, stop["tilt"]])
                or type(stop["station"]) != int or not 0 <= stop["station"] < count
                or type(stop["season"]) != int or stop["season"] not in range(4)
                or type(stop["minutes"]) != int or stop["minutes"] not in range(450, 1021, 5)):
            raise ValueError(f"地标配置有误 {stop}")
        ids.add(stop["id"])
    if config["start"] not in ids:
        raise ValueError("start 必须是一个地标的 id")


def build():
    places = json.loads(read("places.json"))
    config = json.loads((ROOT / "customize.json").read_text(encoding="utf-8"))
    validate(config, len(places))
    for entry in places:
        entry["thumb"] = "data:image/webp;base64," + encode(f'thumbs/{entry["id"]}.webp')
    bank = "".join(f'<script id="{key}" type="application/octet-stream">{encode(file)}</script>'
                   for key, file in LAYERS.items())
    engine = "\n".join(read(name + ".js") for name in (
        "decoder", "nav", "sun", "sprigs", "post", "markers", "petal", "bicycle", "clock", "gl"))
    controls = "\n".join([
        read("profile.js"), constant("roadSpawns", json.loads(read("roads.json"))),
        constant("customize", config), read("ride.js"), read("visits.js"), read("navigation.js")
    ])
    script = constant("reel", places) + engine + "\n" + read("main.js").replace("/*CAMERAS*/", controls)
    notice = (ROOT.parent / "LICENSE-MIT").read_text(encoding="utf-8")
    page = (read("scene.html").replace("/*CSS*/", read("style.css") + read("ride.css"))
            .replace("<!--RIDING-->", read("ride.html"))
            .replace("<!--PACK-->", f"<!-- Web client code\n{notice} -->\n" + bank)
            .replace("/*JS*/", script))
    out = ROOT / "dist" / "wushan-ride.html"
    out.parent.mkdir(exist_ok=True)
    out.write_bytes(page.encode("utf-8"))
    print(out, out.stat().st_size, "bytes")


if __name__ == "__main__":
    build()
