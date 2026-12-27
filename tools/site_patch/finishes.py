# SPDX-License-Identifier: GPL-3.0-only
"""Build appendable Blender materials from the same catalogue as the campus client."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import re
import sys

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from record import require, sha, write

ENGINE = HERE.parents[1] / "engine"
KIT = ENGINE / "src/content/landscape-kit.json"
CAT = "fa6b9944-1d3e-4ce5-80b6-f3beeab05a21"
LIBRARY = "五山地面材质.blend"


def catalogue(data):
    kit = json.loads(data)
    require((kit["schema"], kit["units"], kit["up"]) == (1, "m", "+Y"), "请检查地面图册版本和坐标")
    asphalt = kit.get("streets", {}).get("asphalt", {})
    require(asphalt.get("id") == "path.asphalt" and asphalt.get("tone"), "请用含校道沥青的图册，或用 --kit 指定")
    rows = {}
    # Legacy survey codes, authorLinear and walk RGB aliases do not declare
    # a finish. A neutral preview for a channel is not an authored colour.
    for item in [asphalt, *kit["finishes"]]:
        key, tone, channel = item["id"], item.get("tone"), item.get("channel")
        require(re.fullmatch(r"(?:floor|path)\.[a-z][a-z0-9.-]*", key) and key not in rows,
                f"重复或未知材质 ID {key}")
        if tone is None:
            require(channel in ("r", "g", "b"), f"{key} 缺少显示色或图册通道")
            linear = [0.5] * 3
        else:
            require(re.fullmatch(r"[a-fA-F0-9]{6}", tone), f"{key} 显示色须用六位 sRGB")
            linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
                      for v in (n / 255 for n in bytes.fromhex(tone))]
        name = key + " · " + item["name"]
        require(len(name.encode()) <= 63, f"Blender 材质名过长 {key}")
        rows[key] = dict(id=key, material=name, tone=tone, baseColorLinear=linear,
                         pitch=item.get("pitch"), channel=channel)
    return rows


def swatches():
    # Reuse the checked, installed siteFit palette for thumbnails only.
    # The alpha plane stores a contact chart specific to the old site.
    atlas = json.loads((ENGINE / "content/campus/atlas.json").read_bytes())
    ref, = [f for f in atlas["layers"] if f["path"] == "campus/sitefit.bin.gz"]
    packet = (ENGINE / "public" / ref["path"]).read_bytes()
    require(len(packet) == ref["bytes"] and hashlib.sha256(packet).hexdigest() == ref["sha256"],
            "地面纹理包与图册不符")
    raw = gzip.decompress(packet)
    head = 4 + int.from_bytes(raw[:4], "little")
    desc = json.loads(raw[4:head])
    size = desc["fit"]["paint"]["size"]
    start = head + 18 * sum(p[3] for p in desc["pages"])
    tail = sum(22 * r["faces"] + 10 * r["clumps"] for r in desc["fit"].get("aprons", []))
    require(desc["name"] == "sitefit" and size in (256, 384, 512) and
            start + 4 * size**2 + tail == len(raw), "请核对三通道纹理位置")
    pixels = np.frombuffer(raw, dtype="u1", offset=start, count=4 * size**2).reshape(size, size, 4)
    return pixels, ref["sha256"]


def material(row, pixels):
    m = bpy.data.materials.new(row["material"])
    require(m.name == row["material"], "请在独立空工程制作材质库")
    m["wushanFinish"] = row["id"]
    m.diffuse_color = [*row["baseColorLinear"], 1.]
    if m.node_tree is None:
        m.use_nodes = True
    shader, = (n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = m.diffuse_color
    m.asset_mark()
    asset = m.asset_data
    asset.catalog_id = CAT
    asset.use_preferred_import_method = True
    asset.preferred_import_method = "APPEND"
    asset.tags.new("五山")
    asset.tags.new(row["id"])
    asset.description = row["material"] + (" · 中性参考" if not row["tone"] else "")
    tile = np.ones((128, 128, 4), dtype="f4")
    if row["tone"]:
        tile[:, :, :3] = np.array(list(bytes.fromhex(row["tone"]))) / 255
    elif pixels is not None:
        plane = pixels[:, :, "rgb".index(row["channel"])].astype("f4")
        signal = .5 * plane / plane.mean()
        step = len(signal) // 128
        thumb = signal.reshape(128, step, 128, step).mean(axis=(1, 3))
        tile[:, :, :3] = np.clip(1.055 * thumb[:, :, None] ** (1 / 2.4) - .055, 0, 1)
    else:
        tile[:, :, :3] = .735357
    preview = m.preview_ensure()
    preview.image_size = 128, 128
    preview.image_pixels_float = tile.ravel()
    return m


def build(folder, kit_path, solid):
    data = kit_path.read_bytes()
    rows = catalogue(data)
    pixels, stamp = (None, None) if solid else swatches()
    folder.mkdir(parents=True, exist_ok=False)
    materials = {material(r, pixels) for r in rows.values()}
    path = folder / LIBRARY
    # No scene, mesh, linked image or user project is saved here.
    bpy.data.libraries.write(str(path), materials, fake_user=True, compress=True)
    (folder / "blender_assets.cats.txt").write_text("VERSION 1\n\n" + CAT + ":五山/地面材质:地面材质\n", encoding="utf8")
    write(folder / "metadata.json", dict(schema=1, kitSHA256=hashlib.sha256(data).hexdigest(),
          units="m", up="+Y", library=LIBRARY, sha256=sha(path), previewSitefitSHA256=stamp,
          materials=list(rows.values())))
    print("已生成", path, "共", len(rows), "种可追加材质")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--kit", type=Path, default=KIT)
    parser.add_argument("--solid", action="store_true", help="不读取已装配地形，缩略图只用底色")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    build(args.out.resolve(), args.kit.resolve(strict=True), args.solid)
