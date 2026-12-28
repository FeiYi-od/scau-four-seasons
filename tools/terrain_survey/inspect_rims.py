# SPDX-License-Identifier: GPL-3.0-only
"""Review every registered ground opening against a pre-rim seam capture.

Compare both lips, exposed area and support before accepting a new host.
This reports proposals only. Neither the catalogue nor the packet is written.
"""

import argparse
import json
from collections import Counter
from pathlib import Path

from ground_rims import CATALOGUE, opening, outline, prepare_rims
from rim_geometry import Unbound
from survey import read, sha


def observations(tape, sites):
    for i, row in enumerate(sites):
        key, stamp, loop = row[:3]
        details = {"key": key, "xz": loop[0], "previous": stamp}
        region, exposed = outline(row), opening(row)
        try:
            # Unlike the release bake, compute ownership afresh. No replacement
            # signature is exposed if any mask, support or level check fails.
            result = tape.stitch(i, region, None, exposed)
        except Unbound as error:
            yield {**details, "status": "refused", "reason": str(error)}
            continue
        if result["stamp"] != stamp:
            yield {**details, "status": "review", "candidate": result}
        else:
            yield {**details, "status": "same", "current": result}


def inspect(scene, catalogue=CATALOGUE):
    geometry = read(scene / "fragment-frames.json")["geometry"]
    tape, sites = prepare_rims(scene, geometry, catalogue)
    rows = list(observations(tape, sites))
    return {
        "schema": 1,
        "geometry": geometry,
        "ledger": sha(catalogue),
        "total": len(rows),
        "counts": dict(Counter(row["status"] for row in rows)),
        "sites": rows,
    }


def save(report, path):
    raw = json.dumps(report, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    with path.open("x", encoding="utf-8") as stream:
        stream.write(raw + "\n")
    return report["counts"].get("same", 0) == report["total"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scene", type=Path, help="samples/seams directory from the candidate bake")
    parser.add_argument("report", type=Path, help="new output JSON file")
    parser.add_argument("--catalogue", type=Path, default=CATALOGUE)
    args = parser.parse_args()
    report = inspect(args.scene, args.catalogue)
    ok = save(report, args.report)
    for row in report["sites"]:
        if row["status"] != "same":
            print(
                row["key"],
                row["xz"],
                row["status"],
                row.get("reason", row.get("candidate", {}).get("parent")),
            )
    print(report["total"], report["counts"])
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
