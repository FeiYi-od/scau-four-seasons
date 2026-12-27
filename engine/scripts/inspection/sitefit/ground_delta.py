# SPDX-License-Identifier: MIT
"""Compare dense ground_offsets / groundSupport reports at identical XZ.

From engine/ with --all-points --min-samples 1 for both surveys:
  python3 -B scripts/inspection/sitefit/ground_delta.py OLD/sites.json OLD/stands.json NEW/sites.json NEW/stands.json OUT.json
Append --before OLD_ENGINE OLD/scene OLD/fixed.json to check new-only rays
on a mounted old build. --after does the reverse. Each build must have its
own original runtime and capture plus the current inspection tools. Without
replay, missing samples remain unpaired, never evidence of a fix or regression.
Use the same groundSupport.ts and flightSource.ts on both authoring copies.
The default 5 cm change floor applies to absolute magnitude, not signed
movement. Isolated leads (<1 m² worth of rays or just one ray) stay visible.
Append --inspect small-crossing --inspect unpaired-new to retain all individual
checks of either kind under inspected. A filtered ray has no verified contact.
Its missing field records why, with the raw WSP source if one existed.
The replayed side, when present, uses a local replay site/probe index.
"""

import argparse
import json
import subprocess
import tempfile
from collections import Counter
from hashlib import sha256
from pathlib import Path

import numpy as np
from ground_offsets import Mesh, Places, context, exposed, material, raster, read
from overlap_faces import NAMES

LEADS = {"below-foot", "above-foot"}
CLEAR = LEADS | {"aligned"}
KINDS = (
    "unpaired-new", "unpaired-old", "now-aligned", "lost-clearance", "other-layer",
    "newly-clear", "different-support", "worse", "crossed", "small-crossing",
    "changed-side", "smaller", "within-1mm", "small-increase", "small-decrease",
)


def key(row):
    return tuple(row["point"][::2])


def replay(paths, doc, points, *, missing=None):
    """Recast only requested rays in the other build, including sub-threshold ones."""
    engine, scene, fixed = (Path(path).resolve() for path in paths)
    mesh, assets = Mesh(scene), read(fixed)
    if mesh.meta != doc["capture"]:
        raise ValueError("Replay capture is not the supplied survey")
    ground = context(mesh, engine, assets)
    places = Places(mesh, engine, assets)
    counts = Counter(requested=len(points))
    if not points:
        return {}, counts
    step = doc["step"]
    order = sorted(points)
    xz = np.asarray(order)
    lo = xz.min(0)
    i, j = ((xz - lo) / step).astype(int).T
    shape = (j.max() + 1, i.max() + 1)
    field = raster(mesh, lo, shape, step).reshape(shape)[j, i]
    keep = field != np.iinfo(np.int64).min
    counts["noSkin"] = int((~keep).sum())
    y, r = np.divmod(field[keep], 2 * len(mesh.v))
    data = (
        np.flatnonzero(keep),
        xz[keep],
        y * 1e-6,
        ground.height(xz[keep]),
        len(mesh.v) - 1 - r % len(mesh.v),
    )
    rejected = {} if missing is not None else None
    _, xz, y, bed, src = exposed(mesh, places, assets, ground, data, counts, engine, rejected=rejected)
    if missing is not None:
        # The full WSP top may have been hidden by a mounted GLB. Preserve
        # it as a clue only, never a stand or an input to compare().
        for i in np.flatnonzero(~keep):
            missing[order[i]] = {"reason": "noSkin"}
        lost = data[0].searchsorted(list(rejected))
        tags = material(mesh.v["ink"][data[4][lost]])
        for k, tag in zip(lost, tags, strict=True):
            i = data[0][k]
            address = data[4][k]
            x, z = order[i]
            missing[x, z] = {
                "reason": rejected[i],
                "point": [x, round(float(data[2][k]), 6), z],
                "source": mesh.source(address) | {"material": NAMES[tag]},
                "bed": round(float(data[3][k]), 6),
            }
        if len(missing) + len(src) != len(points):
            raise ValueError("Incomplete replay exclusions")
    if not len(src):
        return {}, counts
    sites = []
    for (x, z), h, b, address, tag in zip(xz.tolist(), y, bed, src, material(mesh.v["ink"][src]), strict=True):
        point = [x, round(float(h), 6), z]
        source = mesh.source(address) | {"material": NAMES[tag]}
        probe = {"point": point, "bed": round(float(b), 6), "source": source}
        sites.append({"samples": 1, "median": round(float(h - b), 6), "span": [x, z, x, z], "probes": [probe]})
    job = {k: doc[k] for k in ("schema", "capture", "box", "minimum", "step", "minSamples", "dense")}
    job.update(
        recheck=True, sites=sites, summary={"exposed": len(sites), "sites": len(sites), "probes": len(sites)}
    )
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "sites.json"
        out = Path(tmp) / "checks.json"
        raw.write_text(json.dumps(job, allow_nan=False), encoding="utf-8")
        subprocess.run(
            ["node", "--import", "tsx", "scripts/inspection/sitefit/groundSupport.ts", raw, out, "--recheck"],
            cwd=engine,
            check=True,
        )
        answers = read(out)
        if (
            not answers.get("recheck")
            or answers["world"] != mesh.meta["authoringWorld"]
            or answers["reportSHA256"] != sha256(raw.read_bytes()).hexdigest()
        ):
            raise ValueError("Wrong replay result")
        checks = {key(row): row for row in answers["checks"]}
        if len(checks) != len(answers["checks"]) or set(checks) != set(map(tuple, xz.tolist())):
            raise ValueError("Incomplete replay")
        return checks, counts


def survey(sites, stands):
    raw = Path(sites).read_bytes()
    doc, result = json.loads(raw), read(stands)
    m, summary = doc["capture"], doc["summary"]
    if (
        doc["schema"] != 1
        or result["schema"] != 1
        or doc.get("recheck")
        or result.get("recheck")
        or doc["dense"] is not True
        or doc["minSamples"] != 1
        or summary.get("isolatedSamples", 0)
        or doc["step"] not in (0.25, 0.5, 1)
        or not 0 < doc["minimum"] < float("inf")
        or any(doc[k] != result[k] for k in ("box", "step", "minimum", "dense"))
        or result["world"] != m["authoringWorld"]
        or sha256(raw).hexdigest() != result["reportSHA256"]
    ):
        raise ValueError("Expected paired, complete --all-points --min-samples 1 surveys")
    checks = result["checks"]
    if (
        len(doc["sites"]) != summary["sites"]
        or len(checks) != summary["probes"]
        or len(checks) != summary.get("exposed", 0)
        or Counter(q["state"] for q in checks) != result["counts"]
    ):
        raise ValueError("Incomplete support sample")
    rows = {}
    left, top, right, bottom = doc["box"]
    for i, site in enumerate(doc.pop("sites")):
        if (
            not site["samples"]
            or len(site["probes"]) != site["samples"]
            or len(rows) + site["samples"] > len(checks)
        ):
            raise ValueError("Sparse region")
        for j, pt in enumerate(site["probes"]):
            q = checks[len(rows)]
            x, z = key(q)
            if (
                q["site"] != i
                or q["probe"] != j
                or not (left <= x < right and top <= z < bottom)
                or x % doc["step"]
                or z % doc["step"]
                or (x, z) in rows
                or any(pt[k] != q[k] for k in ("point", "bed", "source"))
            ):
                raise ValueError("Unmatched witness or duplicate grid address")
            if q["state"] in CLEAR:
                h = q["atBed"]
                if (
                    not h
                    or not h["clear"]
                    or not h["id"].startswith("surface.ground.")
                    or not np.isfinite(gap(q))
                    or abs(q["point"][1] - h["y"] - gap(q)) > 1e-6
                    or (abs(gap(q)) >= doc["minimum"]) != (q["state"] in LEADS)
                    or q["state"] in LEADS
                    and (gap(q) > 0) != (q["state"] == "above-foot")
                ):
                    raise ValueError("Unverified support height")
            rows[x, z] = q
    doc["reportSHA256"] = result["reportSHA256"]
    return doc, rows


def compatible(a, b):
    if any(a[k] != b[k] for k in ("box", "step", "minimum")) or any(
        a["capture"][k] != b["capture"][k] for k in ("format", "frame", "rect", "source", "geometry")
    ):
        raise ValueError("Use the same world frame, WSP, XZ box, sampling step and offset threshold")


def gap(row):
    return row["visibleMinusBedContact"]


def compare(a, b, minimum):
    """Neither missing coverage nor a change of support counts as a fix."""
    old = a is not None and a["state"] in LEADS
    new = b is not None and b["state"] in LEADS
    if not (old or new):
        return
    if new and not a:
        return "unpaired-new"
    if old and not b:
        return "unpaired-old"
    if not new:
        if b["state"] == "aligned":
            return "now-aligned"
        return "lost-clearance" if b["state"] == "blocked" else "other-layer"
    if a["state"] not in CLEAR:
        return "newly-clear" if a["state"] == "blocked" else "different-support"
    increase = round(abs(gap(b)) - abs(gap(a)), 6)
    if increase >= minimum:
        return "worse" if old else "crossed"
    if not old:
        return "small-crossing"
    if gap(a) * gap(b) < 0:
        return "changed-side"
    if increase <= -minimum:
        return "smaller"
    if abs(increase) < 0.001:
        return "within-1mm"
    return "small-increase" if increase > 0 else "small-decrease"


def patches(points, step):
    """Split actual changed grid points, not the source report's expanding
    or merging clusters. Never bridge a missing sample or a vertical ledge.
    """
    pending = set(points)
    for seed in sorted(points):
        if seed not in pending:
            continue
        pending.remove(seed)
        group = [seed]
        for x, z in group:
            h = points[x, z]["point"][1]
            for k in ((x + step, z), (x - step, z), (x, z + step), (x, z - step)):
                if k in pending and abs(points[k]["point"][1] - h) <= step:
                    group.append(k)
                    pending.remove(k)
        yield group


def regions(a, b, step, minimum, *, selected=None):
    counts = Counter()
    buckets = {}
    for k in a.keys() | b.keys():
        old, new = a.get(k), b.get(k)
        name = compare(old, new, minimum)
        if not name:
            continue
        counts[name] += 1
        if selected is not None and name in selected:
            selected[name].append(k)
        kind = "increase" if name in ("crossed", "worse") else name
        if kind in (
            "increase",
            "changed-side",
            "unpaired-new",
            "newly-clear",
            "lost-clearance",
            "different-support",
        ):
            owner = old if kind == "lost-clearance" else new
            buckets.setdefault((kind, owner["state"]), {})[k] = owner
    result = []
    for (kind, direction), points in buckets.items():
        values = {
            k: round(abs(gap(b[k])) - abs(gap(a[k])), 6) if kind == "increase" else abs(gap(p))
            for k, p in points.items()
        }
        for group in patches(points, step):
            group.sort()
            k = max(group, key=values.get)
            old, new = a.get(k), b[k]
            x, z = zip(*group)
            peak = {"xz": list(k), "before": old, "after": new}
            if kind == "increase":
                peak.update(
                    increase=values[k],
                    visibleShift=round(new["point"][1] - old["point"][1], 6),
                    supportShift=round(new["atBed"]["y"] - old["atBed"]["y"], 6),
                )
            score = round(sum(values[p] for p in group) / len(group) ** 0.5, 6)
            result.append(
                {
                    "kind": kind,
                    "direction": direction,
                    "score": score,
                    "samples": len(group),
                    "isolated": len(group) < max(2, 1 / (step * step)),
                    "span": [min(x), min(z), max(x), max(z)],
                    "peak": peak,
                    "cells": [list(p) for p in group],
                }
            )
    result.sort(
        key=lambda r: (
            r["kind"] != "increase",
            r["isolated"],
            -r["score"],
            r["kind"],
            r["span"],
            r["peak"]["xz"],
        )
    )
    return dict(sorted(counts.items())), result


def witness(k, a, b, omitted, rechecked):
    old, new = a.get(k), b.get(k)
    row = {"xz": list(k), "before": old, "after": new}
    for side, matches in rechecked.items():
        if k in matches:
            row["replayed"] = side
    if not old or not new:
        side = "before" if not old else "after"
        absent = omitted[side][k] if side in rechecked else {"reason": "notRechecked"}
        row["missing"] = {"side": side, **absent}
    elif old["state"] in CLEAR and new["state"] in CLEAR:
        row.update(
            increase=round(abs(gap(new)) - abs(gap(old)), 6),
            visibleShift=round(new["point"][1] - old["point"][1], 6),
            supportShift=round(new["atBed"]["y"] - old["atBed"]["y"], 6),
        )
    return row


def scan(old_sites, old_stands, new_sites, new_stands, minimum=0.05, before=None, after=None, inspect=()):
    if not 0 < minimum < float("inf"):
        raise ValueError("Expected positive increase in metres")
    selected = {name: [] for name in inspect}
    if not selected.keys() <= set(KINDS):
        raise ValueError("Unknown inspection kind")
    old, a = survey(old_sites, old_stands)
    new, b = survey(new_sites, new_stands)
    compatible(old, new)
    extra, omitted, rechecked = {}, {"before": {}, "after": {}}, {}
    for name, paths, doc, ref, target in [("before", before, old, a, b), ("after", after, new, b, a)]:
        if paths:
            needs = [k for k in target.keys() - ref.keys() if target[k]["state"] in LEADS]
            trace = "unpaired-new" if name == "before" else "unpaired-old"
            matches, extra[name] = replay(paths, doc, needs, missing=omitted[name] if trace in selected else None)
            ref.update(matches)
            if selected:
                rechecked[name] = matches
    counts, groups = regions(a, b, old["step"], minimum, selected=selected or None)
    result = {
        "schema": 1,
        "before": old["capture"]["authoringWorld"],
        "after": new["capture"]["authoringWorld"],
        "reports": [old["reportSHA256"], new["reportSHA256"]],
        "step": old["step"],
        "box": old["box"],
        "threshold": old["minimum"],
        "minIncrease": minimum,
        "rechecked": extra,
        "counts": counts,
        "regions": groups,
        "note": "Signed metres, visible minus standing contact. Rank non-isolated increases first. Four-neighbour cells are samples, never area or route verdicts. Unpaired and changed-clearance leads require inspection.",
    }
    if selected:
        result["inspected"] = {
            name: [witness(k, a, b, omitted, rechecked) for k in sorted(points)]
            for name, points in selected.items()
        }
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ("old_sites", "old_stands", "new_sites", "new_stands", "out"):
        parser.add_argument(name, type=Path)
    for name in ("before", "after"):
        parser.add_argument("--" + name, nargs=3, type=Path, metavar=("ENGINE", "SCENE", "FIXED"))
    parser.add_argument("--increase", type=float, default=0.05, help="minimum increase in absolute gap, metres")
    parser.add_argument("--inspect", action="append", default=[], choices=KINDS,
                        help="include every before/after witness in this counter (repeatable)")
    args = parser.parse_args()
    report = scan(
        args.old_sites, args.old_stands, args.new_sites, args.new_stands, args.increase, args.before, args.after,
        inspect=args.inspect,
    )
    with args.out.open("x", encoding="utf-8") as f:
        json.dump(report, f, allow_nan=False, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(report["counts"])
    for group in report["regions"][:10]:
        peak = group["peak"]
        source = peak["after"]["source"]
        print(
            group["kind"],
            group["samples"],
            group["span"],
            "peak",
            peak["xz"],
            peak.get("increase"),
            "{page}/{chunk}/{face}".format(**source),
        )
