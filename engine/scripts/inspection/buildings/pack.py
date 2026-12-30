# SPDX-License-Identifier: GPL-3.0-only
"""Build one spatial layer for all lots. Authoring entry point: install.py."""
from dataclasses import replace
import json
from pathlib import Path
import sys

import numpy as np

SCRIPTS = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(SCRIPTS), str(SCRIPTS/"campus")]
from common import binary, compact, zipped
from inspection.buildings.aprons import Apron
from inspection.buildings.contact import contacts, retire, select
from inspection.buildings.ground import Ground
from inspection.buildings.landing import settle
from inspection.buildings.paint import Building
from inspection.buildings.source import HERE, ROOT, digest, load, read, require
from inspection.districts.registry import record
from inspection.exteriors.plots import PINS, Survey
from inspection.shells import unpack
import gzip

LAYER = "campus/buildings.bin.gz"
LAND = "campus/relief.bin.gz"
BOOK = Path("content/authoring/districts/index.json")
ATLAS = Path("content/campus/atlas.json")
FOLDER = HERE/"sites"


def store(root, path, data):
    target = root/path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)


def adapt(model, parts, ground):
    spec = model.spec
    omit = set(spec.get("omit", []))
    exclude = set(spec.get("omitParts", []))
    require(omit <= {p.node for p in parts} and exclude <= {p.key for p in parts},
            "Unrecognised foreground crop")
    keep = [p for p in parts if p.node not in omit and p.key not in exclude]
    from inspection.buildings.facade import fit, stairs
    keep = fit(keep, ground, spec)
    from inspection.buildings.coplanar import resolve, resolve_seated
    original = {part.key: part for part in keep}
    keep, edits = resolve(keep, spec)
    if spec['id'] == 'HS-031':
        from .hs031_portal import calibrate
        original, keep, spec = calibrate(original, keep, edits, spec, ground)
        model.spec = spec
    apron = Apron(ground, spec)
    keep = apron.build(keep)
    priority = [key for group in spec["contacts"].values() for key in group]
    require(len(priority) == len(set(priority)) and set(priority) <= {p.key for p in keep},
            "Unbound or repeated component contact")
    require(set(spec.get("glass", {})) <= {p.key for p in keep}, "Missing source glazing")
    fitted = []
    for item in keep:
        if item.key in spec.get("foundation", []):
            # Extend only the buried bottom lip of the plinth. The datum,
            # storeys, facade and roof never depend on the underlying slope.
            p = item.position.copy()
            live = np.unique(item.faces)
            low = live[p[live, 1] < p[live, 1].min()+.001]
            target = ground.bed(p[low][:, [0, 2]])-.15
            p[low, 1] = np.minimum(p[low, 1], target)
            if item.key in spec.get("foundationMin", {}):
                p[low, 1] = np.minimum(p[low, 1], spec["foundationMin"][item.key])
            item = replace(item, position=p)
        select(model, original[item.key] if item.key in edits.get("parts", {}) else item)
        fitted.append(item)
    fitted, seated = resolve_seated(fitted, spec)
    for item in fitted:
        model.collect(item)
    for part, kind in stairs(model):
        model.collect(part)
        select(model, part, kind)
    return {**apron.audit, "cut": edits.get("counts", []), "seated": seated.get("counts", [])}


def pretty(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2).encode()+b"\n"


def point(p):
    return np.asarray(p).round(4).tolist()


def register(out, pack, model, file, header, bodies, ground):
    spec, key = model.spec, model.asset
    owner = "district."+key
    anchor = owner+".arrival"
    target = spec["arrival"]
    xz = np.asarray([target])[..., [0, 2]]
    y = float(ground.bed(xz)[0])
    if spec.get("apron"):
        inside = Apron(ground, spec)
        y = float(inside.pavement(xz)[0])
    dest = point(model.world([target[0], y+target[1], target[2]]))
    dest = settle(spec, dest, header, bodies)
    view = point(model.world(spec["look"]))
    pack["models"][key] = file["path"]
    pack["entities"].append(dict(id=owner, name=spec["title"], p=point(model.origin),
                                 view=dict(kind="model", asset=key)))
    pack["entities"].append(dict(id=anchor, name=spec["title"]+" · "+spec["name"],
                                 p=dest, tags=["district."+spec["area"]],
                                 anchor=dict(travel=True, target=view, aliases=spec["aliases"])))
    route = []
    for q in spec["road"]:
        if len(q) == 3:
            route.append(q)
        else:
            at = (np.r_[q[0], 0, q[1]] - model.origin) @ ground.turn
            h = float(ground.bed(at[[0, 2]])[0]) + model.origin[1]
            route.append([q[0], round(h, 3), q[1]])
    pack["paths"].append(dict(id="walk."+anchor, destination=anchor, site=key,
                              walkOnly=True, points=route+[dest]))
    card = record(out, site=spec["site"], area=spec["area"], codes=[spec["id"]],
                  name=spec["title"], owner=owner, anchors=[anchor], origin=model.ref,
                  signature=spec["glb"]["sha256"], asset=file, parts=model.parts, parcel=spec["parcel"],
                  parents=model.parents, roles=model.roles, materials=model.palette, note=spec["note"])
    from inspection.gzip_stamp import pinned
    part = out/BOOK.parent/(spec["site"]+".json.gz")
    data = pinned(part.read_bytes())
    part.write_bytes(data)
    book = read(out/BOOK)
    entry, = [r for r in book["sites"] if r["id"] == spec["site"]]
    entry.update(digest=digest(data), bytes=len(data), buildingGroup=spec["group"],
                 occupancy=spec.get("occupancy", "exterior-model"))
    store(out, BOOK, pretty(book))
    lo, hi = np.asarray(card["bounds"])[:, [0, 2]]
    header["models"][key] = file["sha256"]
    header["regions"][key] = np.r_[np.floor(lo), np.ceil(hi)].astype(int).tolist()
    return dict(arrival=dest, target=view, bounds=card["bounds"], parts=card["objects"])


def compose(out, sources, measurements, specs):
    require(not out.exists() and specs, "Provide an unused output directory and at least one source")
    fd = Survey(ROOT)
    from .legacy_equipment import art_layer
    store(out, "src/content/art24Roof.json", compact(art_layer(fd))+b"\n")
    atlas = fd.atlas
    base = read(BOOK)
    retired = {}
    retained = []
    for old in atlas["layers"]:
        if old["path"] == LAYER:
            retired = old
        elif old["path"] != LAND:
            retained.append(old)
    # Previously registered models keep their IDs. A selective preview can
    # never accidentally remove another contributor's registered building.
    keys = {s["asset"] for s in specs}
    require(len(keys) == len(specs) == len({s["id"] for s in specs}) == len({s["parcel"] for s in specs}),
            "Duplicate code, asset or parcel")
    if retired:
        previous, _ = unpack(gzip.decompress((ROOT/"public"/LAYER).read_bytes()))
        require(set(previous["models"]) <= keys, "Missing prior building in this batch")
    sites = {s["site"] for s in specs}
    base["sites"] = [s for s in base["sites"] if not (s["asset"] in keys and s["id"] in sites and retired)]
    plots = {s["key"]: s for s in read("content/campus/plots.json")}
    store(out, BOOK, compact(base))
    packs = {}
    layer = dict(schema=1, name="buildings", geometry=PINS["geometry"], contact=PINS["contact"],
                 parentLayer=PINS["architecture"], models={}, regions={}, placements=[],
                 pages=[], supports=[], materials={})
    bodies, rows = [], []
    for spec in specs:
        code, parcel = spec["id"], spec["parcel"]
        group = spec["group"]
        pack = packs.setdefault(group, dict(schema=1, id="campus."+group, title="五山 · "+group,
                                             map="campus", requires=[], models={}, entities=[], paths=[]))
        old = plots[parcel]
        require(code in old["inventory"] and old["area"] == spec["area"], f"{code}: wrong source lot")
        require(not any(s.get("parcel") == parcel or code in s["codes"] for s in base["sites"]),
                f"{code}: duplicate installed source")
        gl, parts = load(sources, spec)
        model = Building(spec, gl)
        lo, hi = np.asarray([fn(np.vstack([model.world(part.position) for part in parts])[:, [0, 2]], axis=0)
                             for fn in (np.min, np.max)])
        require(np.all((lo < old["p"][::2]) & (old["p"][::2] < hi)), f"Wrong pivot for {code}")
        ground = Ground.crop(measurements if not isinstance(measurements,dict) else measurements[code], spec, np.r_[lo-5, hi+5])
        audit = adapt(model, parts, ground)
        file = model.save(out)
        counts = contacts(model, layer, bodies)
        card = register(out, pack, model, file, layer, bodies, ground)
        replacement, prior = retire(fd, model.spec, file)
        layer["placements"].append(replacement)
        receipt = dict(id=code, asset=file, ground=audit, contact=counts, prior=prior, **card)
        rows.append(receipt)
        print(code, "arrival", card["arrival"], "contact", counts, flush=True)
    data = binary(layer, b"".join(bodies))
    from inspection.gzip_stamp import pinned
    blob = pinned(zipped(data, 7))
    store(out, "public/"+LAYER, blob)
    ref = dict(path=LAYER, bytes=len(blob), sha256=digest(blob))
    atlas["layers"] = retained+[ref]
    store(out, ATLAS, compact(atlas))
    for group, pack in packs.items():
        store(out, "content/packs/campus."+group+".json", pretty(pack))
    store(out, "buildings.json", json.dumps(dict(schema=1, entries=rows, layer=ref, decoded=len(data)),
                                           ensure_ascii=False, indent=2).encode()+b"\n")
    print("buildings", len(rows), "layer", len(data), len(blob), "model bytes",
          sum(r["asset"]["bytes"] for r in rows))

    return atlas, rows, layer
