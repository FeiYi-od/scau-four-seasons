# SPDX-License-Identifier: MIT
"""Rebuild additive road-finish masks on the installed, signed GLBs.

Run street_decks.py --check after a model, placement or grade changes. Use
--report FILE to inspect attribution, projected area, elevations and exclusions.
Each run refers to original triangle ordinals. No vertex or collider is moved.
"""

import argparse
import gzip
import io
import json
import struct
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np
from fixed import Model, read, require, write
from grade_models import apply_grade, mounted_grades

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "hsdepot"))
import east_join

ENGINE = Path(__file__).resolve().parents[3]
BOOK = "src/adapters/streetDecks.json"
ROAD = "tools/gamekit/road_mesh.py"
# Only the named, ground-level object from each publisher may enter this pass.
# The depot export groups the street in a 'building' object along with kerbs.
DEPOT = {
    "hsapron-streets-9": ("tools/gamekit/huashan_streets.py", "151718"),
    "hsapron-streets-10": ("tools/gamekit/huashan_streets.py", "151718"),
    "hsparcel-bank-1": ("tools/gamekit/huashan_bank.py", "111215"),
}
# Source IDs minted in src/campus/addons/zijing_detail/{approach,deck}.py
# and preserved by scripts/inspection/zijing/visual.py. Values are linear u16.
SPAN = {
    "Approach.Asphalt": [9445, 9072, 9635, 65535],
    "Deck.Asphalt": [12090, 11873, 12530, 65535],
    "Deck.Cycle": [13909, 13440, 13440, 65535],
}
# Surveyed bank transitions sharing an edge with the normal carriageway. The
# kerb follows these same low corners. No general reduction of the slope gate.
BANKS = {
    "hspool-road_mesh-0": [6585, 6600, 6601, 6616, 6617],
    "hsporch-road_mesh-0": [15972, 15983, 15984],
}
PRESERVE = {
    "eastapproach": "zijingeast/README.md: carriageway is WSP, GLB retains markings, humps and UV walk",
    "zijingspan": "Outside ±5.65 m Deck.Wing supports the promenade. Walk, Paint, kerbs and beds stay authored",
    "hsquay": "Huashan / asphalt is an authored texture, including the uphill parking ramp",
    "hsparcel-bank-2": "huashan_bank.py: ten coloured courses at the authored quay ramp, including separate stripe faces",
    "hsreturns": "hsreturns-streets-verge and bank-17 are authored turf",
    "hsmosaic": "streets-18 uses the arcade paving map",
    "arbgate": "The road network is printed on a directory sign",
    "hs17": "Architecture objects with 自行车 in their names are cycles, not cycle lanes",
    "gardenland": "garden/build.py: soil has its own authored texture",
    "huijinggate": "wushan_gates/east_parking.py: pavers, road_tar belongs only to 9 mm LotJoint strips",
    "zhuyuan": "paint includes brick, not a signed asphalt source",
}


def layer(root, atlas, name):
    path = "campus/" + name + ".bin.gz"
    (ref,) = (r for r in atlas["layers"] if r["path"] == path)
    data = (root / "public" / path).read_bytes()
    require(
        len(data) == ref["bytes"] and sha256(data).hexdigest() == ref["sha256"],
        "Changed layer " + name,
    )
    with gzip.GzipFile(fileobj=io.BytesIO(data)) as f:
        header = json.loads(f.read(struct.unpack("<I", f.read(4))[0]))
    require(
        header["name"] == name and header["geometry"] == atlas["geometry"]["sha256"],
        "Unrelated layer " + name,
    )
    return header


def model(root, pack, header, key, owner):
    (entity,) = (e for e in pack["entities"] if e.get("view", {}).get("asset") == key)
    require(
        entity["id"] == owner
        and entity["p"] == ([433, 0, 482] if key == "zijingspan" else [0, 0, 0])
        and not entity.get("yaw")
        and entity["view"] == {"kind": "model", "asset": key},
        "Changed placement " + key,
    )
    path = pack["models"][key]
    with (root / "public" / path).open("rb") as stream:
        size = stream.seek(-4, 2) + 4
        raw_size = int.from_bytes(stream.read(4), "little")
    return Model(
        {
            "asset": key,
            "path": path,
            "sha256": header["models"][key],
            "bytes": size,
            "rawBytes": raw_size,
            "origins": [entity["p"]],
        },
        root,
    )


def archive(folder, ref, digest):
    data = (folder / (ref["id"] + ".json.gz")).read_bytes()
    require(
        ref["status"] == "installed"
        and len(data) == ref["bytes"]
        and sha256(data).hexdigest() == ref["digest"],
        "Unsigned record " + ref["id"],
    )
    source = json.loads(gzip.decompress(data))
    require(
        source["glbSHA256"] == digest
        and all(
            source[k] == ref[k] for k in ("asset", "owner", "id", "glbSHA256", "sha256")
        ),
        "Stale record " + ref["id"],
    )
    return source["objects"]


def primitive(m, name, material):
    (p,) = (p for p in m.parts() if p.node["name"] == name)
    require(
        not p.repeated
        and not p.order
        and p.albedo is None
        and p.material["name"] == material
        and "indices" in p.prim
        and "COLOR_0" in p.prim["attributes"],
        "Changed untextured source " + name,
    )
    return p


def bridge(p):
    selected = np.zeros(len(p.index), bool)
    ink = np.rint(p.attrib("COLOR_0") * 65535).astype(int)
    labels = {}
    for i, n, label in p.spans:
        if label not in SPAN:
            continue
        rows = slice(i, i + n)
        require(
            0 <= i < i + n <= len(p.index)
            and not selected[rows].any()
            and np.all(ink[p.index[rows]] == SPAN[label]),
            "Changed bridge course " + label,
        )
        labels[label] = labels.get(label, 0) + n
        selected[rows] = True
    required = (
        set(SPAN)
        if p.node["name"] == "zijing_0_mineral"
        else {"Deck.Asphalt", "Deck.Cycle"}
    )
    require(set(labels) == required, "Missing bridge lane")
    return selected, labels


def east_course(ink):
    # east_join.py: two sides, each four ribbons of 32 quads. The centreline
    # colour merge into the through road is not shared by the yellow/white lines.
    # The fitted LAST kerb station is 7.808 m along this signed road.
    stations = sorted([0.4 * q for q in range(1, 31)] + [5.7, 7.808])
    colours = [
        east_join.blend(east_join.ROAD, "63696c", east_join.ease((t - 1) / 10))
        for t in stations
    ]
    rgb = np.array([list(bytes.fromhex(c)) for c in colours]) / 255
    linear = np.rint(((rgb + 0.055) / 1.055) ** 2.4 * 255).astype(int)
    expected = np.tile(np.repeat(linear, 2, axis=0), (4, 1))
    mask = np.zeros(len(ink), bool)
    for start in (1336, 1784):
        rows = slice(start, start + len(expected))
        require(
            len(ink[rows]) == len(expected) and np.all(ink[rows] == expected[:, None]),
            "Changed east junction course",
        )
        mask[rows] = True
    return mask


def huashan(p, obj, ref):
    key, site, name = ref["asset"], ref["id"], p.node["name"]
    if name in DEPOT:
        require(
            obj["role"] == "building" and name.startswith(key + "-"),
            "Changed depot object",
        )
        filename, colour = DEPOT[name]
        uid = site + name[len(key) :]
    else:
        require(
            name == key + "-road_mesh-0" and obj["role"] == "ground",
            "Not an installed road " + name,
        )
        # road_mesh.py emits linear RGBA (32, 36, 38, 255) on the car band
        # at lift .066. Shoulders, lines and pedestrian bands share this node.
        filename, colour, uid = ROAD, "202426", site + ".road-mesh"
    total = len(p.index)
    require(
        obj["id"] == uid
        and obj["source"] == filename
        and obj["triangles"] == total
        and obj["draw"] == [{"node": name, "firstFace": 0, "faces": total}]
        and p.spans == [[0, total, uid]],
        "Changed draw ownership " + name,
    )
    ink = np.rint(p.attrib("COLOR_0") * 255).astype(int)[p.index]
    selected = np.all(ink == list(bytes.fromhex(colour + "ff")), axis=(1, 2))
    if name == "hsapron-streets-9":
        require(np.all(ink[:, :, 3] == 255), "Transparent street")
        selected |= east_course(ink[:, :, :3])
    return selected


def describe(p, mask, region, evidence):
    name = p.node["name"]
    positions = p.positions()
    a, b, c = positions[p.index].transpose(1, 0, 2)
    n = np.cross(b - a, c - a)
    up = n[:, 1] / np.maximum(np.linalg.norm(n, axis=1), 1e-12)
    steep = np.flatnonzero(mask & (up <= 0.94)).tolist()
    require(
        steep == BANKS.get(name, [])
        and np.all(up[mask] > 0.83)
        and np.all(n[mask, 1] > 0.001),
        "Not the signed top course " + name,
    )
    if not mask.any():
        return None
    xyz = positions[p.index[mask]].reshape(-1, 3)
    lo, hi = xyz.min(0), xyz.max(0)
    require(
        np.all(lo[[0, 2]] >= np.array(region[:2]) - 0.001)
        and np.all(hi[[0, 2]] <= np.array(region[2:]) + 0.001),
        "Outside placement " + name,
    )
    evidence.update(
        faces=int(mask.sum()),
        areaXZ=round(float(n[mask, 1].sum() / 2), 4),
        minUp=round(float(up[mask].min()), 6),
        low=lo.tolist(),
        high=hi.tolist(),
        bankFaces=steep,
    )
    cuts = np.flatnonzero(np.diff(np.r_[False, mask, False])).reshape(-1, 2)
    return {
        "name": name,
        "vertices": len(p.local),
        "faces": len(p.index),
        "material": p.material["name"],
        "axis": 0,
        "runs": [[int(i), int(j - i), 7] for i, j in cuts],
    }


def build(root, report):
    atlas = read(root / "content/campus/atlas.json")
    grades = mounted_grades(atlas["layers"], root)
    hs = layer(root, atlas, "hsreal")
    zj = layer(root, atlas, "zijing")
    packs = root / "content/packs"
    pack = read(packs / "campus.hsroads.json")
    folder = root / "content/authoring/huashan"
    sites = read(folder / "index.json")["sites"]
    require(
        set(pack["models"]) == set(hs["models"]) == {s["asset"] for s in sites},
        "Unreviewed Huashan asset",
    )
    known = {}
    for book in ("surfaceDecks", "commonsDecks"):
        for key, record in read(root / ("src/adapters/" + book + ".json")).items():
            if key in hs["models"]:
                require(record["sha256"] == hs["models"][key], "Stale " + book)
                known.update({part["name"]: book for part in record["parts"]})
    parts = {}
    report.update(selected=parts, preserved=PRESERVE.copy())
    key = "zijingspan"
    m = model(root, read(packs / "campus.zijing.json"), zj, key, "district.zijing.span")
    out = {key: {"sha256": m.row["sha256"], "parts": []}}
    for i in range(4):
        name = f"zijing_{i}_mineral"
        p = primitive(m, name, "mineral")
        mask, labels = bridge(p)
        parts[name] = {"asset": key, "sources": labels}
        out[key]["parts"].append(describe(p, mask, zj["regions"][key], parts[name]))
    for site in sites:
        key = site["asset"]
        objects = archive(folder, site, hs["models"][key])
        current = None
        for obj in objects:
            for draw in obj.get("draw", []):
                name = draw["node"]
                if name not in DEPOT and obj["id"] != site["id"] + ".road-mesh":
                    continue
                if name in known:
                    report["preserved"][name] = known[name]
                    continue
                if current is None:
                    current = model(root, pack, hs, key, site["owner"])
                p = primitive(current, name, "Huashan")
                spec = grades.get(key, {}).get(name)
                if spec:
                    apply_grade(p, spec, current.row["sha256"])
                mask = huashan(p, obj, site)
                evidence = {
                    "asset": key,
                    "source": obj["source"],
                    "object": obj["id"],
                    "publisher": site["source"],
                    "graded": bool(spec),
                }
                record = describe(p, mask, hs["regions"][key], evidence)
                if record is None:
                    report["preserved"][name] = "No car course in this road object"
                    continue
                require(name not in parts, "Duplicate course " + name)
                parts[name] = evidence
                out.setdefault(key, {"sha256": current.row["sha256"], "parts": []})[
                    "parts"
                ].append(record)
    require(
        set(DEPOT).issubset(parts) and set(BANKS).issubset(parts), "Missing road owner"
    )
    return out


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--engine", type=Path, default=ENGINE)
    cli.add_argument("--check", action="store_true")
    cli.add_argument("--report", type=Path)
    cli.add_argument("target", nargs="?", type=Path)
    args = cli.parse_args()
    target = args.target or args.engine / BOOK
    report = {}
    data = build(args.engine, report)
    if args.report:
        require(
            args.report.resolve() != target.resolve(),
            "Report would overwrite road masks",
        )
    if args.check:
        expected = (
            json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
        ).encode()
        require(target.read_bytes() == expected, "Stale road masks " + str(target))
    else:
        write(target, data)
    if args.report:
        write(args.report, report, pretty=True)
    print(
        len(data),
        "assets,",
        len(report["selected"]),
        "parts,",
        sum(x["faces"] for x in report["selected"].values()),
        "road triangles",
    )


if __name__ == "__main__":
    main()
