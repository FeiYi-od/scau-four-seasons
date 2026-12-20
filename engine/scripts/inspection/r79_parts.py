# SPDX-License-Identifier: MIT
"""Publish independently queryable R79 authoring pages without shipping mesh data."""
import argparse
import gzip
import hashlib
import io
import json
from pathlib import Path
import re

from r79_blender import DATUM, FRAME, save
from r79_blender_audit import read, require, validate


def rounded(values):
    if isinstance(values, list):
        return [rounded(value) for value in values]
    return round(values, 3) or 0


def pack(obj):
    data = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    out = io.BytesIO()
    with gzip.GzipFile(fileobj=out, mode="wb", mtime=0, compresslevel=9) as stream:
        stream.write(data)
    return out.getvalue()


EVIDENCE = (
    ("盆栽|种植 · 黄杨原株", "plant"), ("窗帘|抽褶床帘", "curtain"),
    ("床单与枕被", "bedding"), ("通风晾晒", "laundry"), ("组合柜", "cabinet"),
    ("上铺与钢架|螺接钢制床", "bed"), ("顶灯", "light"),
    ("冷凝器原件|分体式空调外机|室外机附装", "ac"),
    ("计算机主机与散热网罩", "computer"), ("英寸显示器", "monitor"),
    ("机位屏显", "display"), ("有线鼠标", "mouse"), ("键帽和导光柱", "keyboard"),
    ("保温杯 · 砂面", "bottle"), ("课间 · 书包软身", "backpack"),
)


def part_row(obj):
    row = {k: v for k, v in obj.items() if k != "relative"}
    row["bounds"] = rounded(row["bounds"])
    # Stop assigning "window" to potted plants and curtains merely because
    # their Blender names mention a windowsill.
    if row["mesh"]:
        label = row["name"] + " " + row["mesh"]
        row["role"] = next((role for pattern, role in EVIDENCE if re.search(pattern, label)), row["role"])
    return row


def page(site):
    header = {k: site[k] for k in ("id", "name", "zone", "codes", "collection", "counts",
                                   "sha256", "parcel", "retired", "pivotSource")}
    header.update(pivot=rounded(site["pivot"]), bounds=rounded(site["bounds"]))
    body = dict(schema=1, id=site["id"], materials=[mat["name"] for mat in site["materials"]],
                objects=[part_row(o) for o in site["objects"]])
    return header, body


def lab_page(lab, lift, plot):
    """Combine separate static collections. Originating face offsets stay per packet."""
    header, body = page(lab)
    header.update(parcel=plot["key"], name="东区实验楼（公共基础课实验教学中心）",
                  sources=[lab["id"]], pivotSource=plot["id"], pivot=rounded(plot["p"]))
    # One alternate monitor slide is stored in screen-local coordinates near
    # Blender's origin. Preserve its identity without stretching the building
    # footprint all the way back to (0,0) or picking it on the lawn.
    for obj in body["objects"]:
        if obj.get("collection") == "423 · 屏幕 A · 直走" and abs(obj["bounds"][0][0]) < 1:
            obj.update(role="prototype", spatial=False)
    visible = [o["bounds"] for o in body["objects"] if o.get("spatial", True)]
    header["bounds"] = [[op(a) for a in zip(*(b[i] for b in visible))]
                        for i, op in enumerate((min, max))]
    if not lift:
        return header, body
    extra, page2 = page(lift)
    require(extra["sha256"] == header["sha256"] and not extra["counts"]["instances"],
            "Unexpected elevator data")
    header["sources"].append(lift["id"])
    offset = len(body["materials"])
    body["materials"].extend(page2["materials"])
    for obj in page2["objects"]:
        obj["source"] = lift["id"]
        obj["materials"] = [slot + offset for slot in obj["materials"]]
        body["objects"].append(obj)
    counts = {k: v + extra["counts"][k] for k, v in header["counts"].items()}
    counts["uniqueMeshes"] = len({obj["mesh"] for obj in body["objects"]})
    header["counts"] = counts
    header["bounds"] = [[op(x, y) for x, y in zip(a, b)] for op, a, b in
                        zip((min, max), header["bounds"], extra["bounds"])]
    return header, body


def generate(root, dest, manifest, plots):
    pages = []
    for packet in ("raw", "lab"):
        folder = root / packet
        index = read(folder / "index.json")
        require(index["sha256"] == manifest["blend"], "R79 source mismatch")
        items = {item["id"]: item for item in index["sites"]}
        for name, item in items.items():
            require(re.fullmatch(r"[a-z0-9-]+", name), "Invalid packet id")
            require(item["datum"] == DATUM and item["coordinateFrame"] == FRAME, name)
            require(item["sha256"] == manifest["blend"] and item["geometry"] == "raw", name)
            validate(folder / (name + ".bin"), item)
        if packet == "lab":
            lab = items["taishan-eastlab"]
            plot, = (p for p in plots if p["key"] in lab["keys"])
            pages.append(lab_page(lab, items.get("taishan-eastlab-lift"), plot))
        else:
            require(set(items) == {site["id"] for site in manifest["sites"]}, "Incomplete R79 inventory")
            pages.extend(page(item) for item in items.values())
    headers = []
    dest.mkdir(exist_ok=True, parents=True)
    for header, body in sorted(pages, key=lambda pair: pair[0]["id"]):
        data = pack(body)
        header.update(digest=hashlib.sha256(data).hexdigest(), bytes=len(data))
        headers.append(header)
        path = dest / (header["id"] + ".json.gz")
        if not path.exists() or path.read_bytes() != data:
            staging = path.with_suffix(".gz.tmp")
            staging.write_bytes(data)
            staging.replace(path)
    save(dest / "index.json", dict(schema=1, coordinateFrame=FRAME, datum=DATUM, sites=headers))
    print(len(headers), "sites", sum(h["counts"]["objects"] for h in headers), "objects",
          sum(h["bytes"] for h in headers), "compressed bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("--out", type=Path, default=Path("content/authoring/blender"))
    parser.add_argument("--catalog", type=Path, default=Path("content/authoring/r79.json"))
    parser.add_argument("--plots", type=Path, default=Path("content/campus/plots.json"))
    args = parser.parse_args()
    generate(args.root, args.out, read(args.catalog), read(args.plots))
