# SPDX-License-Identifier: MIT
"""Rank WSP soil, surfacing and stripe conflicts. Output is an inspection queue.

From engine/ after capture.ts --authoring (not --relief-plan):
  python3 -B scripts/inspection/sitefit/overlap.py CAPTURE OUT.json [--box X Z X Z]

Distances are metres, areas are horizontal square metres. Each point is a
witness on the second source. The signed gap is source 1 Y minus source 2 Y.
An XZ overlap is not itself a bug. Confirm the top layer and inspect at eye
level: attached GLBs, walls, foliage, decals and dynamics are not in this test.
"""

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely as sh

from overlap_cells import NEAR, PAINT_GAP, pieces
from overlap_faces import NAMES, Tape, samples
from overlap_ground import Ground

JOIN = 0.035


def clusters(cells, y):
    """Group adjacent fragments of one problem without inflating its area."""
    i, j = sh.STRtree(cells).query(cells, predicate="dwithin", distance=JOIN)
    join = (i < j) & (abs(y[i] - y[j]) < 0.35)
    parent = list(range(len(cells)))

    def root(k):
        while parent[k] != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k

    for a, b in zip(i[join].tolist(), j[join].tolist()):
        u, v = root(a), root(b)
        parent[max(u, v)] = min(u, v)
    group = defaultdict(list)
    for k in range(len(parent)):
        group[root(k)].append(k)
    return group.values()


def sites(tape, name, batch, minimum, summary):
    u, v, cells = (np.concatenate(col) for col in zip(*batch))
    area = sh.area(cells)
    points = sh.get_coordinates(sh.point_on_surface(cells))
    eq = tape.equations[v]
    floor = (points * eq[:, :2]).sum(1) + eq[:, 2]
    plane = tape.equations[u] - eq
    low, high = samples(cells, plane)
    for rows in clusters(cells, floor):
        if area[rows].sum() < minimum:
            summary["small"] += 1
            continue
        region = cells[rows[0]] if len(rows) == 1 else sh.union_all(cells[rows])
        if region.area < minimum:
            summary["small"] += 1
            continue
        # A few mm of verge around a plaza should not outrank a blocked
        # carriageway even if its perimeter is hundreds of metres long.
        edge = 2 * region.area < 0.1 * region.length
        k = rows[np.argmax(area[rows])]
        x, z = points[k]
        peak = float(high[rows].max())
        span = float(low[rows].min())
        yield {
            "kind": name,
            "area": round(region.area, 8),
            "box": [round(r, 6) for r in region.bounds],
            "point": [round(float(r), 6) for r in (x, floor[k], z)],
            "gap": round(float(plane[k] @ [x, z, 1]), 7),
            "low": round(span, 7),
            "peak": round(peak, 7),
            "edge": edge,
            "pairs": len(rows),
            "sources": [tape.source(u[k]), tape.source(v[k])],
        }


def priority(row):
    """Human review order only. Thin edges, repeated pigment and off-campus
    approaches stay queryable rather than becoming failures or exclusions.
    """
    kind = row["kind"]
    weight = {"soil-above": 1.0, "stripe-above": 0.6, "paving-near": 0.45, "soil-near": 0.15, "repeat": 0.01}[
        kind
    ]
    if kind.endswith("above"):
        weight *= 1 + min(max(0, row["peak"]) * 10, 5)
    if row["edge"]:
        weight *= 0.035
    if row["scope"] == "outside":
        weight *= 0.015
    return row["area"] ** 0.7 * weight


def scan(folder, box=None, minimum=0.0025):
    if not np.isfinite(minimum) or minimum < 0:
        raise ValueError("Expected a non-negative minimum site area")
    tape = Tape(folder, box)
    ground = Ground(tape)
    summary = Counter(
        dict.fromkeys(
            ["pairs", "clearSoil", "soilPairs", "stripePairs", "otherLevels", "covered", "small"], 0
        )
    )
    grouped = defaultdict(list)
    for name, a, b, cells in pieces(tape, ground, summary):
        grouped[name].append((a, b, cells))
    report = []
    for name, batch in grouped.items():
        report.extend(sites(tape, name, batch, minimum, summary))
    if report:
        scopes, roads = ground.describe(np.array([r["point"][::2] for r in report]))
        for item, scope, road in zip(report, scopes, roads):
            item["scope"] = scope
            if road is not None:
                item["way"] = road
            item["score"] = round(priority(item), 7)
        report.sort(key=lambda r: (-r["score"], r["point"], r["kind"]))
    meta = tape.meta
    return {
        "schema": 1,
        "world": meta["authoringWorld"],
        "geometry": meta["geometry"],
        "contact": meta.get("contact"),
        "source": meta.get("source"),
        "navigation": meta.get("navigation"),
        "layers": meta.get("layers", []),
        "rect": tape.box,
        "settings": {"palette": 2, "near": NEAR, "stripeGap": PAINT_GAP, "join": JOIN, "minimum": minimum},
        "summary": {
            "captureFaces": len(tape.v),
            "examined": len(tape.kind),
            "materials": dict(Counter(NAMES[i] for i in tape.kind)),
            **summary,
            "sites": len(report),
            "byKind": dict(Counter(r["kind"] for r in report)),
            "byScope": dict(Counter(r["scope"] for r in report)),
        },
        "sites": report,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("capture", type=Path)
    parser.add_argument("report", type=Path)
    parser.add_argument("--box", nargs=4, type=float, metavar=("X0", "Z0", "X1", "Z1"))
    parser.add_argument("--minimum", type=float, default=0.0025, help="Minimum site area in m², 0 for all")
    args = parser.parse_args()
    if args.report.exists() or args.report.is_symlink():
        parser.error("Choose a new report path")
    result = scan(args.capture, args.box, args.minimum)
    content = json.dumps(result, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    args.report.parent.mkdir(parents=True, exist_ok=True)
    with args.report.open("x", encoding="utf-8") as out:
        out.write(content + "\n")
    print(json.dumps(result["summary"], ensure_ascii=False, allow_nan=False))


if __name__ == "__main__":
    main()
