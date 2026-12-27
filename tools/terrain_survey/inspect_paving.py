# SPDX-License-Identifier: GPL-3.0-only
"""Inspect a real paving bed or prepare a read-only proposal for peer review.

Input is the retained pre-seal samples/seams directory. It already contains
the owner's actual grades, room cuts, masks and tree insertions. This tool
does not install the result or authorize replacing an existing registration.
"""

import argparse
import json
import re
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely as sh
from game_relief import FACES
from ground_rims import ROAD, STONE
from paving_profiles import CATALOGUE, inventory, ledger, normal, patches
from rim_geometry import SCALE, Unbound
from survey import read


def bounds(box):
    if (
        len(box) != 4
        or not np.isfinite(box).all()
        or not (0 < box[2] - box[0] < 26 and 0 < box[3] - box[1] < 26)
    ):
        raise Unbound("expected a single local XZ survey")
    return [int(v) if int(v) == v else float(v) for v in box]


def discover(scene, box):
    area = sh.box(*(np.asarray(bounds(box)) * SCALE))
    rows = read(scene / "visible.json")
    capture = read(scene / "fragment-frames.json")
    pages = {
        p[11]
        for p in capture["pages"]
        if p[0] <= 1 and sh.intersects(area, sh.box(*(np.asarray([p[4], p[6], p[7], p[9]]) * SCALE)))
    }
    faces = np.memmap(scene / "visible.bin", mode="r", dtype=FACES)
    order = np.memmap(scene / "ordinals.u32", mode="r", dtype="<u4")
    ends = np.cumsum([r[-1] for r in rows])
    if len(faces) != len(order) or len(faces) != ends[-1]:
        raise Unbound("missing native ordinals")
    results = []
    for row, frame, end in zip(rows, capture["frames"], ends, strict=True):
        page, k, lod, _, count, n = row
        if page not in pages or lod > 1 or frame[6] or frame[4] not in (0.0005, 0.001, 0.002):
            continue
        raw = faces[end - n : end]
        ids = order[end - n : end]
        colour = raw["ink"].copy().view(">u4").ravel()
        xz = np.rint(raw["p"][:, :, ::2].astype(float) * SCALE).astype("i8")
        take = np.flatnonzero(
            (ids < count)
            & (ids == raw["face"])
            & (normal(xz) > 0)
            & np.isin(colour, ROAD + STONE)
            & (colour != 0xB3AB9200)
        )
        for i in take:
            shape = sh.Polygon(xz[i])
            hit = area.intersection(shape).area / SCALE**2
            if hit > 0:
                results.append(
                    {
                        "source": f"{page}/{k}/{ids[i]}",
                        "band": lod,
                        "ink": f"{colour[i]:08x}",
                        "areaM2": round(hit, 6),
                        "xyz": (np.rint(raw["p"][i].astype(float) * SCALE) / SCALE).tolist(),
                    }
                )
    return results


def parse(sources):
    keys = []
    for row in sources:
        if not re.fullmatch(r"[a-f0-9]{16}/(0|[1-9][0-9]*)/(0|[1-9][0-9]*)(,(0|[1-9][0-9]*))*", row):
            raise Unbound("expected PAGE/CHUNK/FACE[,FACE...]")
        p, k, faces = row.split("/")
        keys.extend((p, int(k), int(f)) for f in faces.split(","))
    if not keys or len(keys) != len(set(keys)):
        raise Unbound("missing or repeated paving source")
    return sorted(keys)


def propose(scene, site, box, sources, prior=None):
    if not re.fullmatch("[a-z][a-z0-9.-]*", site):
        raise Unbound("expected a stable site name")
    keys = parse(sources)
    cluster = defaultdict(list)
    for p, k, f in keys:
        cluster[p, k].append(f)
    blocks = [[p, k, v] for (p, k), v in cluster.items()]
    old = None
    for entry in read(CATALOGUE) if prior is None else prior:
        if entry["site"] == site:
            old = entry
            continue
        taken = [f"{page}/{k}/{f}" for page, k, ids in entry["blocks"] for f in ids if (page, k, f) in keys]
        if taken:
            raise Unbound("already claimed by " + entry["site"] + " " + ",".join(taken))
    tape = inventory(scene, keys)
    ids = np.arange(len(keys))
    proposal = {"site": site, "box": bounds(box), "blocks": blocks, "sha256": ledger(tape, ids)}
    patches(tape, ids, proposal["box"])
    report = []
    for i, key in enumerate(keys):
        k = tape.chunk[i]
        p = tape.p[i]
        x, y, z, q = tape.frames[k][1:5]
        top = np.reshape(tape.patches[k][i], (-1, 3, 3)) * q + [x, y, z]
        top = top[normal(top[:, :, ::2]) > 0]
        # Sample the original plane and bed at the same inserted knots.
        # These are diagnostics, not the visibility or passage checks.
        points = np.unique(top.reshape(-1, 3), axis=0)
        bed = tape.grade(points)
        n = tape.normal[i]
        old_y = p[0, 1] / SCALE - (points[:, ::2] - p[0, ::2] / SCALE) @ n[::2] / n[1]
        report.append(
            {
                "source": "/".join(map(str, key)),
                "tops": len(top),
                "samples": len(points),
                "belowBeforeMM": round(float(np.maximum(0, bed - old_y).max()) * 1000, 3),
                "belowAfterMM": round(float(np.maximum(0, bed - points[:, 1]).max()) * 1000, 3),
                "maxRiseMM": round(float((points[:, 1] - old_y).max()) * 1000, 3),
            }
        )
    return {"proposal": proposal, "previous": old, "unchanged": old == proposal, "samples": report}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("scene", type=Path)
    p.add_argument("--box", type=float, nargs=4, metavar=("X0", "Z0", "X1", "Z1"))
    p.add_argument("--site")
    p.add_argument("--source", action="append")
    a = p.parse_args()
    if not (a.site or a.box) or a.source and not (a.site and a.box):
        p.error("choose --box for discovery, --site for review, or both and --source for a proposal")
    if not a.site:
        data = {"candidates": discover(a.scene, a.box)}
    else:
        if not a.source:
            entry = next((s for s in read(CATALOGUE) if s["site"] == a.site), None)
            if not entry:
                p.error("new sites require --box and --source")
            a.source = [f"{key}/{k}/" + ",".join(map(str, ids)) for key, k, ids in entry["blocks"]]
            if not a.box:
                a.box = entry["box"]
        data = propose(a.scene, a.site, a.box, a.source)
    print(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False))


if __name__ == "__main__":
    main()
