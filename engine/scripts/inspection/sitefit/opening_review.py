# SPDX-License-Identifier: MIT
"""Join existing ground_voids and openingWitness evidence without recapturing the world.

python3 -B scripts/inspection/sitefit/opening_review.py voids.json witness.json NEW.json \
  [--reference OLD-voids.json [--prior OLD-witness.json] [--replay OLD-at-current.json]] [--strict]

"exposed" is a geometric finding at the measured XZ, not proof of screen size.
A wheel fit is not a traffic permission or a statement about every heading.
"""
import argparse
from collections import Counter
from hashlib import sha256
from itertools import combinations
import json
import math
from pathlib import Path

import shapely as sh

from ground_voids import previous

PAVING = {"797b7705", "74777505", "72757505", "77777305", "b5ad9900", "aa947a00",
          "cfbfac00", "aeaa9900", "aeaa9964", "aeaa9965", "aeaa9966", "aeaa9967"}


def rim_height(point, edge):
    x, _, z = point
    (a, h, b), (u, k, v) = edge
    length = (u-a)**2 + (v-b)**2
    if not length:
        return None
    t = min(1, max(0, ((x-a)*(u-a)+(z-b)*(v-b))/length))
    dx, dz = a+t*(u-a)-x, b+t*(v-b)-z
    return math.hypot(dx, dz), dx, dz, h+t*(k-h)


def lips(row):
    # The two closest segments can approach from the SAME side of an
    # overlapped seam. Require the second in the opposite half-plane.
    edges = [(rim_height(row["point"], face["edge"]), i) for i, face in enumerate(row["rim"])]
    edges = sorted((s, i) for s, i in edges if s and s[0] > 0)
    if edges:
        (d, x, z, y), i = edges[0]
        for (e, u, v, h), j in edges[1:]:
            if x*u + z*v < 0:
                return {"indices": [i, j], "heights": [y, h], "distances": [d, e]}


def quantised(row, witness):
    """Review candidates only. Moving XZ can remove overlap with a third
    course. Even a genuine half-cell offset is not an instruction to weld."""
    candidates = []
    for i, j in combinations(range(len(row["rim"])), 2):
        a, b = (row["rim"][k] for k in (i, j))
        u, v = (witness["edges"][k] for k in (i, j))
        if (a["ink"] not in PAVING or a["ink"] != b["ink"] or a["band"] or b["band"]
                or not u["original"] or not v["original"] or min(a["up"], b["up"]) <= 0):
            continue
        small, large = sorted([u["q"], v["q"]])
        if small not in (.0005, .001) or large != 2*small:
            continue
        ds = [round(2000*x)-round(2000*y) for p, q in zip(a["edge"], reversed(b["edge"]), strict=True)
              for x, y in zip(p, q, strict=True)]
        if max(map(abs, ds)) <= 1000*large and any(ds[k] for k in (0, 2, 3, 5)):
            # Extending over the complete quantisation strip can overdraw a
            # third course. Keep only evidence, never auto-install a filler.
            strip = sh.Polygon([p[::2] for p in a["edge"] + b["edge"]])
            visible = sh.union_all([sh.Polygon(q[0], q[1:]) for q in row["open"]])
            delta = [abs(v-round(v/small)*small) for p in sh.get_coordinates(visible) for v in p]
            extra = strip.difference(visible).area if strip.is_valid else None
            candidates.append({"indices": [i, j], "deltaHalfMM": ds, "pitch": small,
                               "offGrid": bool(max(delta) > 1e-8), "outsideOpenArea": extra})
    return candidates


def classify(row, witness):
    pair = lips(row)
    floor = witness.get("floor")
    parking = witness["parking"]
    open_directions = [v["angle"] for v in parking if v["blocked"] is None]
    parked = "not-tested" if not parking else "clear" if open_directions else "blocked"
    delta = [round(1000*(y-floor["y"]), 3) for y in pair["heights"]] if floor and pair else []
    # Allow ordinary paint/skin recess. Record physical depth even for a
    # retained or blocked patch; a low bed can be masked by a separate slab.
    if witness["wet"] or witness["deck"] or row["contacts"]:
        state = "protected"
    elif not delta:
        state = "unresolved"
    elif max(delta) < -20:
        state = "lower-layer"
    elif (row["omitted"] or not floor["id"].startswith("surface.ground.")
          or max(map(abs, delta)) > 20):
        state = "different-level"
    elif witness["standing"] or max(map(abs, delta)) > 6 or abs(delta[0]-delta[1]) > 2:
        state = "uncertain"
    else:
        state = "exposed"
    materials = sorted({e["ink"] for e in row["rim"]})
    candidate = quantised(row, witness)
    review = bool(candidate and state == "exposed" and len(materials) == 1
                  and row["openArea"] >= row["area"]-1e-8)
    return {"id": row["id"], "rank": row["rank"], "point": row["point"],
            "state": state, "below": "backdrop" if row["first"] else "void",
            "parking": parked, "parkingBlocked": [p["blocked"] for p in parking],
            "footOnly": witness["footOnly"], "standing": witness["standing"],
            "support": floor, "rimMM": delta, "materials": materials,
            "pair": pair, "quantised": candidate, "review": review,
            "openArea": row["openArea"], "meanWidth": row["meanWidth"]}


def rows(raw, doc, evidence):
    if (doc["schema"] != 1 or evidence["schema"] != 1 or doc["world"] != evidence["world"]
            or sha256(raw).hexdigest() != evidence["sha256"]):
        raise ValueError("Opening witness does not match this report")
    result = {}
    for row, proof in zip(doc["sites"], evidence["rows"], strict=True):
        if (row["id"] in result or any(row[k] != proof[k] for k in ("id", "rank", "point"))
                or len(row["rim"]) != len(proof["edges"])):
            raise ValueError("Missing, reordered or duplicate opening")
        result[row["id"]] = classify(row, proof)
    if len(result) != doc["summary"]["sites"]:
        raise ValueError("Incomplete site list")
    return result


def recheck(doc, reference, witness, replay, now):
    """Support and parking from the reference engine at the *current* XZ.
    Never infer an old visual opening from a contact or a parking pose."""
    if (replay["schema"] != 1 or replay["world"] != reference["world"]
            or replay["replay"] != doc["world"] or replay["sha256"] != witness["sha256"]
            or replay["vehicle"] != witness["vehicle"]):
        raise ValueError("Wrong physical replay")
    counts = Counter(replayed=0, parkingPairs=0, lostStand=0, lostParking=0, recoveredParking=0)
    for current, old in zip(witness["rows"], replay["rows"], strict=True):
        if current["id"] != old["id"] or old["point"][::2] != current["point"][::2]:
            raise ValueError("Different replay point")
        row = now[old["id"]]
        counts["replayed"] += 1
        row["oldSupport"] = old.get("floor")
        row["lostStand"] = old["standing"] is None and current["standing"] is not None
        if row["lostStand"]:
            counts["lostStand"] += 1
        if current["parking"]:
            counts["parkingPairs"] += 1
        row["lostParking"] = row["recoveredParking"] = False
        for before, after in zip(old["parking"], current["parking"], strict=True):
            if before["angle"] != after["angle"]:
                raise ValueError("Different parking headings")
            if before["blocked"] is None and after["blocked"] is not None:
                row["lostParking"] = True
            if before["blocked"] is not None and after["blocked"] is None:
                row["recoveredParking"] = True
        for key in ("lostParking", "recoveredParking"):
            if row[key]:
                counts[key] += 1
    return counts


def compare(doc, now, reference=None, prior=None):
    # Reuse the actual polygon subtraction, not rank, parent or nearest XZ.
    # An old geometric match says nothing about a change of physical level.
    if reference is not None:
        previous(doc, reference)
    counts = Counter(pairedOpenings=0, unpairedOpenings=0)
    if reference is not None:
        counts["newExposure"] = 0
    if prior is not None:
        counts["newlyExposed"] = 0
    for raw in doc["sites"]:
        row = now[raw["id"]]
        if reference is not None:
            row["addedArea"] = raw["addedArea"]
            row["newExposure"] = raw["addedArea"] >= doc["settings"]["minimum"]
            if row["newExposure"]:
                counts["newExposure"] += 1
                row["addedXZ"] = raw["addedXZ"]
        old = prior and prior.get(raw["id"])
        if not old or old["point"][::2] != row["point"][::2]:
            counts["unpairedOpenings"] += 1
            continue
        counts["pairedOpenings"] += 1
        row["newlyExposed"] = old["state"] != "exposed" and row["state"] == "exposed"
        if row["newlyExposed"]:
            counts["newlyExposed"] += 1
    return {"schema": 1, "world": doc["world"], "reference": reference and reference["world"],
            "states": dict(Counter(v["state"] for v in now.values())),
            "parking": dict(Counter(v["parking"] for v in now.values())),
            "review": [v["id"] for v in now.values() if v["review"]],
            "comparison": dict(counts), "sites": list(now.values())}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("report", type=Path)
    cli.add_argument("probe", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--reference", type=Path)
    cli.add_argument("--prior", type=Path)
    cli.add_argument("--replay", type=Path)
    cli.add_argument("--strict", action="store_true")
    args = cli.parse_args()
    if (args.strict or args.prior or args.replay) and not args.reference:
        cli.error("--strict, --prior and --replay require --reference")
    raw = args.report.read_bytes()
    doc = json.loads(raw)
    witness = json.loads(args.probe.read_bytes())
    now = rows(raw, doc, witness)
    ref = old = None
    if args.reference:
        previous_raw = args.reference.read_bytes()
        ref = json.loads(previous_raw)
        if args.prior:
            before = json.loads(args.prior.read_bytes())
            if before["vehicle"] != witness["vehicle"]:
                raise ValueError("Compare one vehicle on both builds")
            old = rows(previous_raw, ref, before)
    result = compare(doc, now, ref, old)
    if args.replay:
        checks = recheck(doc, ref, witness, json.loads(args.replay.read_bytes()), now)
        result["comparison"].update(checks)
    text = json.dumps(result, allow_nan=False, separators=(",", ":"))
    with args.output.open("x", encoding="utf-8") as target:
        target.write(text + "\n")
    print(result["states"], result["parking"], result["comparison"])
    if args.strict and any(result["comparison"].get(k) for k in ("newExposure", "newlyExposed", "lostParking", "lostStand")):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
