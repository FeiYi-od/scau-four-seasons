# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild the surveyed south entry without re-exporting unrelated parcels.

Run from engine/. By default compare against the installed packet. For a
review, pass a new --out directory and inspect its staged files first.
"""
import argparse
import gzip
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from inspection.buildings import install, pack
from inspection.buildings.source import read, require, digest
from inspection.gzip_stamp import pinned
from inspection.shells import unpack

SITE = "huashan-hs031"
PACK = Path("content/packs/campus.campusstudy.json")
KEY = "hs031"


def replace_pages(header, raw, pages, bodies):
    # Every existing contact page uses three signed 16-bit XYZ triples.
    prefix = "buildings-" + KEY + "-"
    offsets = np.cumsum([0]+[q[3]*18 for q in header["pages"]])
    require(offsets[-1] == len(raw) and all(q[2].startswith(prefix) for q in pages), "Page layout")
    rows = header["pages"]
    indices = [i for i, q in enumerate(rows) if q[2].startswith(prefix)]
    start, end = indices[0], indices[-1]+1
    require(len(indices) == end-start, "Interleaved host contact pages")
    header["pages"] = rows[:start] + pages + rows[end:]
    return raw[:offsets[start]] + b"".join(bodies) + raw[offsets[end]:]


def stage(out, scene):
    require(not out.exists(), "Stage into an unused folder")
    spec = read(pack.FOLDER/"HS-031.json")
    atlas = read(pack.ATLAS)
    old = atlas["layers"][-2]
    blob = (Path("public")/pack.LAYER).read_bytes()
    require(old["path"] == pack.LAYER and digest(blob) == old["sha256"], "Stale building archive")
    header, raw = unpack(gzip.decompress(blob))
    book = read(pack.BOOK)
    previous, = [q for q in book["sites"] if q["id"] == SITE]
    require(previous["asset"] == KEY and previous["glbSHA256"] == header["models"][KEY],
            "Prior model not registered")
    book["sites"].remove(previous)
    pack.store(out, pack.BOOK, pack.pretty(book))
    gl, parts = pack.load(pack.ROOT.parent, spec)
    model = pack.Building(spec, gl)
    xz = np.vstack([model.world(part.position)[:, [0, 2]] for part in parts])
    ground = pack.Ground.crop(scene, spec, np.r_[xz.min(axis=0)-5, xz.max(axis=0)+5])
    pack.adapt(model, parts, ground)
    file = model.save(out)
    pieces, header1 = [], dict(pages=[], materials={}, supports=[], models={}, regions={})
    pack.contacts(model, header1, pieces)
    require(all(header["materials"].get(k) == v for k,v in header1["materials"].items())
            and header1["supports"] == [k for k in header["supports"] if k.startswith("buildings-hs031-")],
            "Changed support contract")
    additions = dict(models={}, entities=[], paths=[])
    card = pack.register(out, additions, model, file, header1, pieces, ground)
    require(header["regions"][KEY] == header1["regions"][KEY], "Site boundary changed")
    old_place, = [q for q in header["placements"] if q["site"] == SITE]
    place, _ = pack.retire(pack.Survey(pack.ROOT), model.spec, file)
    require({**old_place, "sha256":file["sha256"]} == place, "Retired a different host")
    old_place.update(place)
    header["models"].update(header1["models"])
    raw = replace_pages(header, bytes(raw), header1["pages"], pieces)
    layer = pinned(pack.zipped(pack.binary(header, raw), 7))
    pack.store(out, "public/"+pack.LAYER, layer)
    atlas["layers"] = atlas["layers"][:-2]+[dict(path=pack.LAYER, bytes=len(layer), sha256=digest(layer))]
    install.seal(out, atlas, header)
    district = read(PACK)
    for field in ("entities", "paths"):
        for row in additions[field]:
            prior, = [q for q in district[field] if q["id"] == row["id"]]
            prior.clear()
            prior.update(row)
    pack.store(out, PACK, pack.pretty(district))
    links = read(install.LINKS)
    def source(path):
        return read(out/path if (out/path).exists() else Path(path))
    install.bind_district_entries(links, source(pack.BOOK)["sites"], source)
    pack.store(out, install.LINKS, pack.pretty(links))
    print("HS-031", card, "parent", old["sha256"], "current", header["models"][KEY])
    return model.spec, district, atlas


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--scene", type=Path, help="Reusable Huashan capture from install.measure")
    args = parser.parse_args()
    with TemporaryDirectory() as folder:
        work = Path(folder)
        specs = [read(p) for p in sorted(pack.FOLDER.glob("HS-*.json"))]
        scene = args.scene or install.measure(work, specs)["HS-031"]
        out = args.out or work/"check"
        stage(out, scene)
        if not args.out:
            for path in out.rglob("*"):
                if path.is_file():
                    require(path.read_bytes()==path.relative_to(out).read_bytes(), "Rebuild "+str(path.relative_to(out)))


if __name__ == "__main__":
    main()
