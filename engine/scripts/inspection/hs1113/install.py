# SPDX-License-Identifier: MIT
"""Bake a new partial engine tree for Huashan 11–13. No in-place install.

From engine/: python -I -B -X utf8 scripts/inspection/hs1113/install.py NEW_FOLDER
Use --parts east (or west or court or gallery) to verify a single authored subscene.
The generated NEW_FOLDER/engine/ overlays a separate clean engine checkout.
Always start from the original signed layers, not a previous staged revision.
"""
import argparse
from collections import defaultdict
from importlib import util
import json
import os
from pathlib import Path
import shutil
import sys

import numpy as np
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
# Load the signed, self-contained #48 packer without calling its historical
# preparation/checkout entry points. Its 'west' is a different legacy module.
sys.path[:0] = [str(HERE.parent / sub) for sub in ("hs40", "huashan", "hs48", "", "sitefit")]
import district
sys.path.insert(0, str(HERE))
from scene import Scene
from survey import ENGINE, contact_rows, render_rows, digest, read
from layers import Layers
from draws import HOST, PACK, masks, pretty, repack

PLACES = Path("content/campus/locations.json")
CORRIDORS = Path("content/campus/corridors.json")
PARKING = Path("content/campus/parking.json")
CROWNS = Path("src/adapters/huashanCrowns.json")


def native_crowns(scenes, pins, out, receipt):
    """Attach native foliage only to the same verified tree geometry."""
    groups = []
    for tag, s in scenes.items():
        if not s.crowns:
            continue
        if tag not in ("east", "west", "court") or not all(
                t["source"].startswith(f"hs1113.{tag}.") for t in s.crowns):
            raise ValueError("Tree must be attached to its own Huashan host")
        host = HOST[tag]
        groups.append(dict(asset=host, sha256=receipt["assets"][host]["sha256"],
                           recipe=f"engine/scripts/inspection/hs1113/{tag}.py",
                           sourceSha256=pins[tag + ".py"], trees=s.crowns))
        receipt["parts"][tag].update(trees=len(s.crowns),
                                    sprays=sum(len(t["sprays"]) for t in s.crowns))
    if groups:
        if read(ENGINE / CROWNS) != {"schema": 1, "groups": []}:
            raise ValueError("Begin with the empty 11–13 canopy registry")
        out[CROWNS] = pretty(dict(schema=1, groups=groups))


def load_scene(tag):
    name = "hs1113_" + tag
    spec = util.spec_from_file_location(name, HERE / (tag + ".py"))
    module = util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    s = Scene()
    module.build(s)
    if tag in ("west", "gallery") and hasattr(module, "shifts"):
        s.shifts = module.shifts
    if tag == "gallery" and hasattr(module, "shifts_contact"):
        s.shifts_contact = module.shifts_contact
    if tag == "west" and hasattr(module, "parking"):
        s.parking = module.parking
    return s


def unique_changes(scenes, key):
    result = {}
    for s in scenes.values():
        for ident, value in getattr(s, key).items():
            if ident in result and result[ident] != value:
                raise ValueError(f"Conflicting {key} changes: {ident}")
            result[ident] = value
    return result


def parking_heights(fn, out, receipt):
    """Follow the two surveyed turns around the central bed. Never move a bay."""
    original = (ENGINE / PARKING).read_bytes()
    before = json.loads(original)
    after = fn(json.loads(original))
    first = "hs-067-"
    expected = {f"{first}{i:02}" for i in range(1, 17)}
    # Only these shared approach points can turn north around the bed.
    turns = [[-1110.12,-1.922,-388.20], [-1106.0217,-1.862,-388.34],
             [-1102.2818,-1.802,-388.35], [-1097.7006,-1.74,-388.35],
             [-1092.15,-1.73,-388.1], [-1089.2,-1.73,-384.4002],
             [-1086.7,-.53,-384.4065], [-1085.53,-.53,-384.4083]]
    seen = set()
    result = original

    def encoded(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()

    for a, b in zip(before["branches"], after["branches"], strict=True):
        if a == b:
            continue
        key = a["key"]
        if key not in expected or key in seen or a != dict(b, points=a["points"]):
            raise ValueError("Unexpected parking edit " + key)
        for i, (old, new) in enumerate(zip(a["points"], b["points"], strict=True)):
            expected_point = old if i == 0 else (turns[i-1] if i <= 8 else
                                 [old[0], round(old[1]-2.05, 3), old[2]])
            if new != expected_point:
                raise ValueError(f"Unexpected stair waypoint at {key}/{i}")
        prior = encoded(a)
        if result.count(prior) != 1:
            raise ValueError("Unexpected parking source layout for " + key)
        result = result.replace(prior, encoded(b), 1)
        seen.add(key)
    if seen != expected or json.loads(result) != after:
        raise ValueError("Expected precisely the 16 HS-067 approaches")
    receipt["parking"] = sorted(seen)
    out[PARKING] = result
    # The same 16 machines occupy the same numbered bays. Preserve source
    # coordinates in origin/bakedP, plus every angle and horizontal position.
    # Only the live wheel point, its two access points and fitted rise move.
    commuters = Path("content/vehicles/commuter.json")
    src = (ENGINE / commuters).read_bytes()
    riders = json.loads(src)
    positions = {}
    for u in riders["units"]:
        if u["key"] not in expected:
            continue
        if (u["id"] != "fleet.commuter."+u["key"] or u["key"] in positions or
                u["origin"]["site"] != "hs" or u["origin"]["mesh"] != 67 or
                u["p"][1] != 3.003 or u["correction"]["rise"] != -.00387 or
                not u["correction"]["support"].startswith("surface.hs17-floor.")):
            raise ValueError("Unexpected original west vehicle " + u["id"])
        branch, = (r for r in after["branches"] if r["key"] == u["key"])
        for field in ("p", "entry", "approach"):
            u[field][1] = round(u[field][1]-2.05, 3)
        if [u["entry"], u["approach"]] != branch["points"][-2:]:
            raise ValueError("Detached west boarding point " + u["id"])
        u["correction"]["rise"] = -2.05387
        positions[u["key"]] = u["p"]
    if set(positions) != expected:
        raise ValueError("Missing west parking position")
    # Replace only these complete rows. Retain the input order, existing
    # projection metadata, whitespace and all unrelated vehicles byte for byte.
    lines = src.splitlines(keepends=True)
    replaced = 0
    for i, line in enumerate(lines):
        if not line.startswith(b'{"id":"fleet.commuter.hs-067-'):
            continue
        record = json.loads(line.rstrip(b",\r\n"))
        item, = (r for r in riders["units"] if r["id"] == record["id"])
        lines[i] = encoded(item) + line[len(line.rstrip(b",\r\n")):]
        replaced += 1
    updated = b"".join(lines)
    if replaced != 16 or json.loads(updated) != riders:
        raise ValueError("Unexpected commuter archive layout")
    out[commuters] = updated
    receipt["bays"] = positions


def stair_branches(branches):
    """Enter the western second floor from the eastern first floor.

    Descend each full flight to the service court. Each intermediate landing
    remains in its original stairwell column. Both branches share this stair.
    """
    for key in ("campus.hs.yard", "campus.hs.west"):
        original = branches[key]
        if (original[7] != [-1049.8466,6.595,-393.3085] or
                original[15] != [-1049.8634,2.995,-393.3285] or
                original[18] != [-1049.8575,2.712,-391.3585]):
            raise ValueError("Unknown HS17 gallery entrance " + key)
        def at(i, y):
            x, _, z = original[i]
            return [x, y, z]

        route = original[:7] + [[-1043.83,6.595,-393.3265], [-1046.86,7.42,-393.3175]]
        route += [at(i,y) for i,y in enumerate(
            (7.42,7.42,7.42,7.42,5.77,5.77,4.12,4.12,4.12), 7)]
        route += [at(i,y) for i,y in enumerate(
            (4.12,4.12,4.12,2.53,2.53,.945,.945,.945,.944,.80,.662), 8)]
        route += [at(i,.66) for i in range(19,25)]
        branches[key] = route + original[25:]

def waypoints(scenes, out, receipt):
    if hasattr(scenes.get("west"), "parking"):
        parking_heights(scenes["west"].parking, out, receipt)
    anchors = unique_changes(scenes, "anchors")
    branches = unique_changes(scenes, "branches")
    for field, path in (("locations", PLACES), ("entities", PACK)):
        doc = read(ENGINE / path)
        modified = False
        for item in (doc if path == PLACES else doc[field]):
            key = item["id"]
            if key not in anchors:
                continue
            p, target = anchors.pop(key)
            if not key.startswith(("campus.hs.", "huashan.")):
                raise ValueError("Unexpected travel edit " + key)
            receipt["anchors"][key] = {"before": item["p"], "after": p}
            item["p"] = list(p)
            if target is not None:
                (item if path == PLACES else item["anchor"])["target"] = list(target)
            modified = True
        if path == PACK and hasattr(scenes.get("court"), "shed_approach"):
            line, = [r for r in doc["paths"] if r["id"] == "walk.huashan.sheds"]
            if (not line["walkOnly"] or line["site"] != "hscourtyard"
                    or line["destination"] != "huashan.sheds"
                    or line["points"][-2:] != [[-1073.65, -2.164, -355.5],
                                              [-1073.65, -1.53, -360.78499999999997]]):
                raise ValueError("Unrecognised west approach to the courtyard")
            added = scenes["court"].shed_approach
            line["points"][-1:-1] = added
            receipt["corridors"][line["id"]] = {"keep": len(line["points"])-len(added),
                                                 "add": len(added)}
            modified = True
        if modified:
            out[path] = pretty(doc)
    if anchors:
        raise ValueError("Unresolved anchors " + str(list(anchors)))
    if branches:
        doc = read(ENGINE / CORRIDORS)
        site = next(row for row in doc if row["id"] == "hs")
        for key, (start, points) in branches.items():
            original = site["branches"][key]
            if start > len(original) or not points:
                raise ValueError("Invalid corridor change " + key)
            site["branches"][key] = original[:start] + points
            receipt["corridors"][key] = {"keep": start, "add": len(points)}
        if "west" in scenes:
            stair_branches(site["branches"])
        out[CORRIDORS] = (json.dumps(doc, ensure_ascii=False, indent=1, allow_nan=False) + "\n").encode()


def assemble(scenes, pins, scratch):
    out = {}
    receipt = dict(schema=1, inputs=pins, assets={}, parts={}, contacts={}, grade=[],
                   anchors={}, corridors={}, roots=[], retired={}, files={}, overlaps=[])
    native = Layers(receipt)
    cuts = defaultdict(dict)
    owner = {}
    for tag in scenes:
        receipt["parts"][tag] = dict(wsp=0, glb=0, contact=0)
    for p, rgb, key, ids, header in render_rows():
        retired = set()
        for tag, s in scenes.items():
            chosen = set(map(int, ids[s.select(p, key, rgb)]))
            if not chosen:
                continue
            if retired & chosen:
                receipt["overlaps"].append([tag, key, len(retired & chosen)])
                chosen -= retired
            if not chosen:
                continue
            retired |= chosen
            category, asset, node, *_ = key.split(":")
            if category == "wsp":
                native.cut_wsp(HOST[tag], key, header, chosen)
            else:
                cuts[asset].setdefault(node, set()).update(chosen)
                owner.setdefault(node, tag)
            receipt["parts"][tag][category] += len(chosen)
        if key.startswith("wsp:"):
            changes = None
            for s in scenes.values():
                if not hasattr(s, "shifts"):
                    continue
                patch = s.shifts(p, rgb, key, header)
                if patch is None:
                    continue
                if changes is None:
                    changes = np.full(p.shape[:2], np.nan)
                patch = np.asarray(patch, dtype=float)
                if patch.shape != changes.shape or np.any(np.isfinite(patch) & np.isfinite(changes)):
                    raise ValueError("Conflicting render corner shifts in " + key)
                changes[~np.isnan(patch)] = patch[~np.isnan(patch)]
            native.shift_wsp(p, key, ids, header, changes, retired)
        if retired:
            receipt["retired"][key] = len(retired)
    for p, key, ids, header in contact_rows():
        retired = set()
        for tag, s in scenes.items():
            chosen = set(map(int, ids[s.select(p, key)]))
            if retired & chosen:
                receipt["overlaps"].append([tag, key, len(retired & chosen)])
            receipt["parts"][tag]["contact"] += len(chosen - retired)
            retired |= chosen
        if hasattr(scenes.get("gallery"), "shifts_contact"):
            heights = scenes["gallery"].shifts_contact(p, key)
            native.shift_contact(p, key, ids, header, heights, retired)
        if retired:
            native.cut_physical(key, header, retired)
            receipt["retired"][key] = len(retired)
    for tag, s in scenes.items():
        receipt["parts"][tag]["added"] = len(s.triangles)+sum(map(len, s.textured.values()))
        if not s.triangles:
            raise ValueError("Missing authored triangles: " + tag)
    print("Survey", receipt["parts"], flush=True)
    native.grade(unique_changes(scenes, "grades"))
    native.add_contacts(scenes)
    if "gallery" in scenes:
        from gallery import Dorm, update_cover
        Dorm().emit(native, out, pins["gallery.py"])
        native.storey_changes()
        update_cover(native, out, scenes["gallery"])
    changed = repack(scenes, cuts, owner, native.hs, out, receipt, pins)
    native_crowns(scenes, pins, out, receipt)
    fit_change = native.save(out)
    masks(changed, out, scratch, fit_change)
    waypoints(scenes, out, receipt)
    for path in sorted(out):
        old = (ENGINE / path).read_bytes()
        if old == out[path]:
            del out[path]
            continue
        receipt["files"]["engine/" + path.as_posix()] = {
            "original": digest(old), "sha256": digest(out[path]), "bytes": len(out[path])}
    return out, receipt


def write_stage(dest, scenes, pins):
    dest = dest.resolve()
    if dest.exists() or dest.is_relative_to(ENGINE):
        raise ValueError("Choose a new external stage directory")
    dest.parent.mkdir(parents=True, exist_ok=True)
    if os.name == "nt" and shutil.disk_usage(dest.parent).free < 31*2**30:
        raise ValueError("Insufficient free space for a new stage")
    with TemporaryDirectory(dir=dest.parent, prefix="hs1113-") as root:
        root = Path(root)
        out, report = assemble(scenes, pins, root / "masks")
        ready = root / "ready"
        for path, blob in out.items():
            target = ready / "engine" / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(blob)
        (ready / "receipt.json").write_bytes(pretty(report))
        ready.rename(dest)
    print("Changed assets:", report["assets"])
    print("Verified source addresses. Staged", len(out), "files in", dest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--parts", nargs="+", choices=list(HOST), default=list(HOST))
    args = parser.parse_args()
    if len(set(args.parts)) != len(args.parts):
        parser.error("Choose each subscene only once")
    names = ["scene.py", "survey.py", "blocks.mjs", "draws.py", "layers.py", "install.py",
             *(tag + ".py" for tag in args.parts)]
    if "gallery" in args.parts:
        names += ["relevel.py", "seam.py", "arc.py"]
    pins = {name: digest((HERE / name).read_bytes()) for name in names}
    scenes = {tag: load_scene(tag) for tag in args.parts}
    if any(digest((HERE / name).read_bytes()) != sig for name, sig in pins.items()):
        raise ValueError("Inputs changed during assembly. Retry from a stable source snapshot.")
    write_stage(args.out, scenes, pins)


if __name__ == "__main__":
    main()
