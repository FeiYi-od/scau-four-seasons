# SPDX-License-Identifier: MIT
"""Create a small optional provenance page for the seven derived roof groups."""
from argparse import ArgumentParser
import gzip
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys

import numpy as np

from audit import require, verify
from geometry import PACKET, SITE, address, bounds, lab, world
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from r79_parts import pack, rounded


def page(folder, study):
    check = verify(folder, study)
    raw = json.loads((folder / (SITE+".json")).read_bytes())
    model = gzip.decompress((study/"public/models/eastlab.glb.gz").read_bytes())
    magic, ver, size, length = struct.unpack_from("<4sIII", model)
    require(magic == b"glTF" and ver == 2 and size == len(model), "Invalid GLB")
    doc = json.loads(model[20:20+length])
    nodes = {n["name"]: n for n in doc["nodes"] if n["name"].startswith(PACKET+".")}
    manifest = json.loads((study/"source.json").read_bytes())["roof"]
    names = json.loads((study/"content/packs/eastlab.json").read_bytes())["entities"]
    bodies = {e["id"] for e in names}
    labels = manifest["objects"]
    require(len(nodes) == len(labels) == 7, "Roof groups changed")
    rows = []
    materials = []
    triangles = 0
    for obj in labels:
        key = obj["id"]
        require(key == address(obj["name"]), "Unstable provenance")
        node = nodes[key]
        require(node["extras"]["sourceIds"] == [key], "Unexpected roof instancing")
        draw = []
        for primitive, item in enumerate(doc["meshes"][node["mesh"]]["primitives"]):
            count = doc["accessors"][item["indices"]]["count"]
            require(count % 3 == 0, "Bad primitive")
            draw.append(dict(node=key, primitive=primitive, firstFace=0, faces=count//3))
        refs = []
        for i in obj["materials"]:
            name = raw["materials"][i]["name"]
            if name not in materials:
                materials.append(name)
            refs.append(materials.index(name))
        contacts = []
        role = "roof"
        name = obj["name"]
        if "双跑" in name:
            role = "stair"
            contacts = ["turn"] + [f"run{k}.t{j}" for k in range(2) for j in range(12)]
        elif "扶手" in name:
            role = "rail"
            contacts = ["guard"] + [f"run{k}.guard{j}" for k in range(2) for j in (-1, 1)]
        elif "门扇" in name:
            role, contacts = "entry", ["leaf", "bar"]
        elif "围护" in name:
            role, contacts = "wall", ["house."+k for k in ("west", "east", "rear", "window", "jamb")]
        elif "门套" in name:
            role, contacts = "window", ["head", "sill", "house.window"]
        elif "顶灯" in name:
            role = "light"
        elif "层牌" in name:
            role = "sign"
        contact_ids = ["east.access."+s for s in contacts]
        require(set(contact_ids).issubset(bodies), "Missing roof hosts")
        n = sum(d["faces"] for d in draw)
        # The first face is local to the group. Primitive-specific offsets
        # are given by draw, independent of adjacent material ranges.
        rows.append(dict(**{k:obj[k] for k in ("id","name","type","mesh","collection","derivedFrom")},
                         bounds=rounded(obj["bounds"]), materials=refs, draw=draw, role=role,
                         contacts=contact_ids, start=0, triangles=n, source=PACKET))
        triangles += n
    body = dict(schema=1, id=PACKET, glbSHA256=check["sha256"], materials=materials, objects=rows)
    payload = pack(body)
    site = dict(schema=1, id=PACKET, name="东实南翼 · 游戏补建屋面出口", zone="taishan",
                collection=rows[0]["collection"], parcel="205381523", codes=["TS-006"], asset="eastlab",
                prefix=PACKET+".", status=manifest["status"], glbSHA256=check["sha256"],
                sha256=raw["sha256"], digest=sha256(payload).hexdigest(), bytes=len(payload),
                counts=dict(objects=len(rows), meshes=len(rows), triangles=triangles),
                bounds=bounds(np.array([o["bounds"] for o in rows])), pivot=world(-.765,4.64,23.446))
    return dict(schema=1, coordinateFrame=raw["coordinateFrame"], datum=raw["datum"], sites=[site]), payload


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("study", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    index, buf = page(args.folder, args.study)
    root = args.study / "content/authoring/roof"
    meta, part = root/"index.json", root/(PACKET+".json.gz")
    if args.check:
        require(json.loads(meta.read_bytes()) == index and part.read_bytes() == buf, "Stale roof index")
    else:
        root.mkdir(parents=True, exist_ok=True)
        if meta.exists() or part.exists():
            raise FileExistsError("Generate a fresh study before replacing a page")
        part.write_bytes(buf)
        lab.save(meta, index)
    print(index["sites"][0]["counts"], len(buf), "bytes")
