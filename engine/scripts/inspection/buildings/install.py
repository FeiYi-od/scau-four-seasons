# SPDX-License-Identifier: GPL-3.0-only
"""From engine/: rebuild the installed buildings off line. Compare by default.

Only the current parcels are surveyed. An individual model is never a whole
campus replacement. Keep the relief body, add the shared contact directory
immediately before it, and prove the predecessor before signing a new batch.
"""
from argparse import ArgumentParser
from collections import defaultdict
from copy import deepcopy
import gzip
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT/p) for p in ("scripts", "scripts/campus", "scripts/inspection")]
from common import binary, compact, zipped
from place_names import bind_district_entries
from inspection.buildings.grade_claims import compatible
from inspection.buildings.pack import ATLAS, BOOK, FOLDER, LAND, LAYER, compose, store, pretty
from inspection.buildings.source import digest, read, require
from inspection.gzip_stamp import pinned
from inspection.shells import unpack

LINKS = Path("content/campus/links.json")
HISTORY = Path("content/campus/ground-history.json")
CHECKS = Path("content/campus/checkpoints.json")
# This is the normalized parent of the shared register, not the previous
# export of a particular lot. No terrain samples may change unnoticed.
BASE_HEADER = "d448c1c917251549069a9a952d24144772d1359eb0f2b85860fa55febeea7c24"
BASE_BODY = "109638a4689b4b8f4e0dffbb2cd1a2b58a73a4ed75e3131b0ffe307abeb2c7f3"


def measure(work, specs):
    areas = defaultdict(list)
    plots = {p["key"]: p["p"] for p in read("content/campus/plots.json")}
    for s in specs:
        areas[s["area"]].append(s)
    sources = {}
    for area, members in areas.items():
        scene = work/area
        centers = np.array([plots[s["parcel"]] for s in members])[:, [0, 2]]
        limits = np.r_[np.floor(centers.min(0)-120), np.ceil(centers.max(0)+120)].astype(int)
        subprocess.run(["node", "--import", "tsx", "scripts/inspection/sitefit/capture.ts", str(scene),
                        *map(str, limits), "4", "--authoring", "--seam-plan"], check=True)
        sources.update({s["id"]: scene for s in members})
    return sources


def seal(out, atlas, header):
    existing = read(ATLAS)
    before = existing["layers"][-1]
    target = Path("public") / LAND
    blob = target.read_bytes()
    require(before["path"] == LAND and digest(blob) == before["sha256"], "Stale relief")
    h, body = unpack(gzip.decompress(blob))
    spec = h["relief"]
    refs = [[f["path"], f["sha256"]] for f in [atlas["cover"], atlas["finishes"], *atlas["layers"][:-1]]]
    prior = [r for r in existing["layers"] if r["path"] == LAYER]
    require(spec["parents"] == refs+[[p["path"],p["sha256"]] for p in prior], "Layer order changed")
    spec["parents"] = refs
    signature = digest(json.dumps(h, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode())
    require(signature == BASE_HEADER and digest(body) == BASE_BODY, "Changed terrain; survey the new parent")
    overlay = atlas["layers"][-1]
    spec["parents"] = refs+[[overlay["path"], overlay["sha256"]]]
    packed = pinned(zipped(binary(h, body), 8))
    current = dict(path=LAND, bytes=len(packed), sha256=digest(packed))
    atlas["layers"].append(current)
    store(out, target, packed)
    store(out, ATLAS, compact(atlas)+b"\n")
    claims = defaultdict(list)
    for site in header["placements"]:
        for r in site["render"]:
            claims[r["page"], r["chunk"]].append((site, r))
    moved = {t[0] for site in header["placements"] for t in site.get("trees", [])}
    for path in ("src/view/grounds/gradeJoins.json", "src/view/botany/westRoots.json"):
        raw = Path(path).read_bytes()
        data = json.loads(raw)
        require(all(compatible(q, claims.get((q["page"], q["chunk"]))) for q in data.get("rows", []))
                and not moved.intersection(r["row"] for r in data.get("roots", [])),
                "Recheck joins or roots against the new geometry: "+path)
        require(data["relief"] == before["sha256"], "Stale terrain join: "+path)
        store(out, path, raw.replace(data["relief"].encode(),current["sha256"].encode(),1))


def migration(out, specs, rows, header):
    history = read(HISTORY)
    # Ground history predates independent parcels. Keep every other team's
    # formatting and values exactly, rewrite just the appended block.
    names = {s["site"] for s in specs}
    text = HISTORY.read_text().rstrip()
    present = [key for key in history if key in names]
    if present:
        require(list(history)[-len(present):] == present, "Stale ground history order")
        text = text[:text.index(',\n  "' + present[0] + '":')]+ "\n}"
    require(text.endswith("\n}") and json.loads(text) == {
        k: v for k, v in history.items() if k not in names}, "Unexpected ground history layout")
    block = {}
    for s, report in zip(specs, rows, strict=True):
        key = s["asset"]
        dest = report["arrival"]
        box = np.array(report["bounds"])
        extent = [*box, dest, *report["prior"].get("bounds", [])]
        for move in s.get("trees", []):
            extent.extend(np.array(move[1:]).reshape(2, 3)*.01)
        a = np.min(extent, axis=0)-[1., 2., 1.]
        b = np.max(extent, axis=0)+[1., 2., 1.]
        bounds = [a.round(3).tolist(), b.round(3).tolist()]
        kinds = [k for k in header["supports"] if k.startswith("buildings-"+key+"-") and not k.endswith("-roof")]
        change = dict(bounds=bounds, fallback="district."+key+".arrival")
        if kinds:
            change["regrade"] = dict(layer="buildings", cover=kinds, band=[round(dest[1]-.6, 3),round(dest[1]+1.32, 3)])
        block[s["site"]] = s.get("restore", [change])
    updated = text[:-2]+","+pretty(block).decode()[1:]
    require(json.loads(updated) == {**history, **block}, "Ground history data lost")
    store(out, HISTORY, updated.encode())


def assemble(work, specs):
    for site in specs:
        # A source directory may have underscores, a compiled geography id cannot.
        require(re.fullmatch(r"[a-z][a-z0-9.-]{0,79}", site["site"]),
                "Invalid placement id: "+site["site"])
    scene = measure(work, specs)
    out = work/"compiled"
    atlas, rows, header = compose(out, ROOT.parent, scene, specs)
    seal(out, atlas, header)
    def source(name):
        return read(out/name if (out/name).exists() else Path(name))
    links = read(LINKS)
    bind_district_entries(links, source(BOOK)["sites"], source)
    store(out, LINKS, pretty(links))
    migration(out, specs, rows, header)
    return out


def state():
    text = subprocess.check_output(["node", "--import", "tsx", "--input-type=module", "-e", """
        import {compile} from './src/content/compiler.ts'
        import {loadSources} from './src/content/load.ts'
        const d=compile(loadSources('campus'),'campus')
        console.log(JSON.stringify({key:d.compatibility,version:d.version,approvals:d.upgrades?.length??0}))
    """], text=True)
    return json.loads(text.splitlines()[-1])


def approval(group, specs, previous, atlas):
    pack = "campus."+group
    rows = read(CHECKS)
    active = [s for s in specs if s["group"] == group]
    require(active, "Unknown batch "+group)
    existing = rows[-1].get("district", {})
    updating = existing.get("pack") == pack
    file = CHECKS.read_text().rstrip()
    require(file.endswith("\n]"), "Checkpoints file format changed")
    if updating:
        revision = rows.pop()
        old = revision["from"][0]
        note = revision["district"]
        file = file[:file.rindex(",\n  {")]
    else:
        old = previous["key"]
        require(previous["approvals"] and rows[-1]["to"] == old, "Missing predecessor")
        tail, layer = atlas["layers"][-1], atlas["layers"][-2]
        note = dict(pack=pack, asset="buildings", previousRelief=tail["sha256"])
        if layer["path"] == LAYER:
            note["previousLayer"] = layer["sha256"]
        file = file[:-2]
    note.update(members=[s["asset"] for s in active])
    key = state()["key"]
    row = dict(district=note, groundSets=[s["site"] for s in active])
    row = {"from": [old], "to": key, **row}
    file += ",\n"+"\n".join("  "+t for t in pretty(row).decode().splitlines())+"\n]\n"
    require(json.loads(file) == rows+[row], "Changed another checkpoint")
    return file.encode()


def write(out, specs, group):
    paths = [p.relative_to(out) for p in out.rglob("*") if p.is_file() and p.name!="buildings.json"]
    changes = [p for p in paths if not p.is_file() or p.read_bytes()!=(out/p).read_bytes()]
    if changes and not group:
        raise ValueError("Building revision required: "+", ".join(map(str,changes)))
    backups = {}
    try:
        if changes:
            previous, atlas = state(), read(ATLAS)
            for p in [*changes, CHECKS, Path("content/campus/index.json"), Path("content/campus/places.json")]:
                backups[p] = p.read_bytes() if p.is_file() else None
            for p in changes:
                store(ROOT, p, (out/p).read_bytes())
            subprocess.run([sys.executable, "-B", "scripts/campus_index.py"], check=True)
            CHECKS.write_bytes(approval(group, specs, previous, atlas))
        subprocess.run([sys.executable, "-B", "scripts/campus_index.py", "--check"], check=True)
        result = state()
        require(result["key"]==read(CHECKS)[-1]["to"] and result["approvals"], "Lost previous checkpoints")
        print(result)
    except BaseException:
        for p, data in backups.items():
            if data is None:
                p.unlink(missing_ok=True)
            else:
                p.write_bytes(data)
        raise


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--install", metavar="GROUP", help="Install the reviewed current package")
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    require(Path.cwd()==ROOT, "Run in engine/")
    specs = [read(path) for path in sorted(FOLDER.glob("*.json"))]
    with TemporaryDirectory() as td:
        out = assemble(Path(td), specs)
        write(out, specs, args.install)
        if args.report:
            args.report.write_bytes((out/"buildings.json").read_bytes())


if __name__ == "__main__":
    main()
