# SPDX-License-Identifier: MIT
"""Find new portions of WSP overlaps before grouping the two maps.

From engine/ after two like-for-like capture.ts --authoring runs:
  python3 -B scripts/inspection/sitefit/overlap_delta.py OLD NEW OUT.json
If navigation differs, add --navigation OLD_BIN NEW_BIN with the two
installed navigation.bin.gz files in capture order.
Add --lawn OLD_ENGINE OLD_FIXED NEW_ENGINE NEW_FIXED to test both
installed worlds for exposed turf. visibleLawn holds their full queues;
lawn.sites is only the newly exposed or worsened area.

A group can shrink while growing onto another stair. Re-evaluate the full
intersections under the same palette, including pieces too small to have
appeared on the old shortlist. Never infer walkability from this report.
"""

import argparse
import json
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import shapely as sh
from overlap import JOIN, priority, sites
from overlap_cells import EPS, NEAR, PAINT_GAP, pieces, surfaces, window
from overlap_faces import Tape, samples
from overlap_ground import Ground

# Same floor criterion as overlap.clusters, evaluated at every point of
# each polygon, instead of comparing a single representative per group.
LEVEL = 0.35
# Snap only boolean operations. This is 1/500 of the finest WSP lattice.
GRID = 1e-6


def keep_level(cells, eq, lower, upper):
    if not len(cells):
        return cells
    low, high = samples(cells, eq)
    return surfaces(window(cells, eq, low, high, lower, upper))


class Previous:
    """Union of prior exposure at the same XZ, kind and height band."""

    def __init__(self, cells, floor, gap):
        self.cells = surfaces(cells)
        self.floor = floor
        self.gap = gap
        self.tree = sh.STRtree(self.cells)

    def subtract(self, cells, floor, gap, raised):
        cells = surfaces(cells)
        remain = cells.copy()
        a, b = self.tree.query(cells)
        # A triangle often has many neighbours that touch only at an
        # outline. Remove unchanged repeats without a general overlay.
        different = ~sh.equals_exact(cells[a], self.cells[b], 0)
        identical = ~different & (floor[a] == self.floor[b]).all(1)
        if raised:
            identical &= (gap[a] == self.gap[b]).all(1)
        remain[a[identical]] = None
        need = ~sh.is_missing(remain[a])
        a, b = a[need], b[need]
        if len(a) == 0:
            return remain

        both = surfaces(sh.intersection(cells[a], self.cells[b], grid_size=GRID))
        valid = sh.area(both) > EPS
        a, b = a[valid], b[valid]
        covered = keep_level(both[valid], floor[a] - self.floor[b], -LEVEL, LEVEL)
        if raised:
            # A new peak more than the near-surface tolerance above all
            # existing conflicts at the point still requires inspection.
            valid = sh.area(covered) > EPS
            a, b = a[valid], b[valid]
            covered = keep_level(covered[valid], gap[a] - self.gap[b], None, NEAR)
        valid = sh.area(covered) > EPS
        at, covered = a[valid], covered[valid]
        if not len(at):
            return remain
        # Subtract each old footprint once. Fancy indexing directly with
        # repeated ids would discard all but one half of a re-cut panel.
        order = np.argsort(at, kind="stable")
        ids, start, counts = np.unique(at[order], return_index=True, return_counts=True)
        for n in range(int(counts.max())):
            active = counts > n
            i = ids[active]
            cut = covered[order[start[active] + n]]
            remain[i] = surfaces(sh.difference(remain[i], cut, grid_size=GRID))
        return remain


def captured_ground(tape, navigation):
    if navigation is None:
        return Ground(tape)
    if not tape.meta.get("navigation"):
        raise ValueError("Missing navigation digest in capture")
    return Ground(tape, navigation)


def fragments(a, b, cells):
    # One source fragment can have residuals on disconnected streets.
    parts, parents = sh.get_parts(surfaces(cells), return_index=True)
    ok = sh.area(parts) > EPS
    if ok.any():
        ids = parents[ok]
        yield a[ids], b[ids], parts[ok]


def describe(tape, ground, groups, minimum, counts):
    rows = [r for name, batch in groups.items() if batch for r in sites(tape, name, batch, minimum, counts)]
    if rows:
        scopes, roads = ground.describe(np.array([r["point"][::2] for r in rows]))
        for item, scope, road in zip(rows, scopes, roads, strict=True):
            item["scope"] = scope
            if road is not None:
                item["way"] = road
            item["score"] = round(priority(item), 7)
        rows.sort(key=lambda r: (-r["score"], r["point"], r["kind"]))
    return rows


def surface(tape, a, b, cells):
    floor = tape.equations[b]
    return cells, floor, tape.equations[a] - floor


def lawn_view(tape, ground, batch, minimum, inputs):
    from overlap_lawn import visible

    info, parts = visible(tape, batch, *inputs)
    info["visibleParts"] = sum(len(u) for u, _, _ in parts)
    info["sites"] = describe(tape, ground, {"soil-above": parts}, minimum, Counter())
    return info, parts


def previous(folder, box, navigation, minimum, lawn):
    tape = Tape(folder, box)
    captured = defaultdict(list)
    totals = Counter()
    ground = captured_ground(tape, navigation)
    soil = []
    for kind, a, b, cells in pieces(tape, ground, totals):
        captured[kind].append(surface(tape, a, b, cells))
        if lawn and kind == "soil-above":
            soil.extend(fragments(a, b, cells))
    view = None
    if lawn:
        view, parts = lawn_view(tape, ground, soil, minimum, lawn)
        # Build a separate same-floor index from the visible *parts*, not
        # their cluster centroids or the minimum-area shortlist.
        for run in parts:
            captured["visible-lawn"].append(surface(tape, *run))
    index = {
        kind: Previous(*(np.concatenate(part) for part in zip(*rows))) for kind, rows in captured.items()
    }
    return tape.meta, tape.box, totals, index, view


def scan(before, after, box=None, minimum=0.0025, *, navigation=None, lawn=None):
    if not np.isfinite(minimum) or minimum < 0:
        raise ValueError("Expected non-negative minimum area")
    if lawn is not None:
        if len(lawn) != 4:
            raise ValueError("Expected --lawn OLD_ENGINE OLD_FIXED NEW_ENGINE NEW_FIXED")
        if navigation is None:
            navigation = [root / "public/campus/navigation.bin.gz" for root in lawn[::2]]
    left, right = navigation if navigation is not None else (None, None)
    old, bounds, counts, index, earlier = previous(before, box, left, minimum, lawn and lawn[:2])
    tape = Tape(after, box)
    meta = tape.meta
    if tape.box != bounds or any(meta.get(k) != old.get(k) for k in ("rect", "step", "frame")):
        raise ValueError("Use the same survey window, frame and step")
    if meta["geometry"] != old["geometry"] or meta.get("source") != old.get("source"):
        raise ValueError("WSP has changed; re-establish the local reference first")
    ground = captured_ground(tape, right)
    totals = Counter()
    new = defaultdict(list)
    soil = []
    for name, a, b, cells in pieces(tape, ground, totals):
        # A removed stair or a different paint weight may expose the
        # exact same pair of triangles. Collect BEFORE raw subtraction.
        if lawn and name == "soil-above":
            soil.extend(fragments(a, b, cells))
        if name in index:
            cells = index[name].subtract(*surface(tape, a, b, cells), name.endswith("above"))
        new[name].extend(fragments(a, b, cells))
    rows = describe(tape, ground, new, minimum, totals)
    extra = {}
    if lawn:
        from overlap_lawn import BLEND, COVER, EYE

        current, parts = lawn_view(tape, ground, soil, minimum, lawn[2:])
        prior = index.get("visible-lawn")
        delta = []
        for a, b, cells in parts:
            if prior is not None:
                cells = prior.subtract(*surface(tape, a, b, cells), True)
            delta.extend(fragments(a, b, cells))
        added = describe(tape, ground, {"soil-above": delta}, minimum, Counter())
        extra["visibleLawn"] = {"before": earlier, "after": current}
        extra["lawn"] = {
            "reviewedUTC": datetime.now(timezone.utc).date().isoformat(),
            "baseline": earlier["world"], "world": current["world"],
            "visible": [len(earlier["sites"]), len(current["sites"])],
            "minimum": minimum, "clearance": NEAR, "level": LEVEL, "join": JOIN,
            "coverClearance": COVER, "eye": EYE, "paintBoundary": BLEND,
            "pieces": current["pieces"], "coverTriangles": current["coverTriangles"],
            "sites": added,
        }
    return {
        **extra,
        "schema": 1,
        "baseline": old["authoringWorld"],
        "baselineNavigation": old.get("navigation"),
        "world": meta["authoringWorld"],
        "geometry": meta["geometry"],
        "contact": meta.get("contact"),
        "navigation": meta.get("navigation"),
        "source": meta.get("source"),
        "layers": meta.get("layers", []),
        "rect": bounds,
        "settings": {
            "palette": 2,
            "near": NEAR,
            "stripeGap": PAINT_GAP,
            "join": JOIN,
            "level": LEVEL,
            "precision": GRID,
            "minimum": minimum,
        },
        "summary": {"sites": len(rows)},
        "pairs": [counts["pairs"], totals["pairs"]],
        "byKind": dict(Counter(r["kind"] for r in rows)),
        "byScope": dict(Counter(r["scope"] for r in rows)),
        "sites": rows,
        "note": "New XZ coverage or raised by >4 mm. Each gap is the current separation, not its change. Inspect in game.",
    }


def main():
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    cli.add_argument("before", type=Path)
    cli.add_argument("after", type=Path)
    cli.add_argument("out", type=Path)
    cli.add_argument("--box", nargs=4, type=float)
    cli.add_argument("--minimum", type=float, default=0.0025)
    cli.add_argument("--versions", nargs=2, metavar=("OLD", "NEW"))
    cli.add_argument("--navigation", nargs=2, type=Path, metavar=("OLD_BIN", "NEW_BIN"))
    cli.add_argument("--lawn", nargs=4, type=Path,
                     metavar=("OLD_ENGINE", "OLD_FIXED", "NEW_ENGINE", "NEW_FIXED"),
                     help="compare exposed turf using each world’s paving, water, steps and fixed models")
    args = cli.parse_args()
    if args.out.exists() or args.out.is_symlink():
        cli.error("Choose a new output path")
    data = scan(args.before, args.after, args.box, args.minimum, navigation=args.navigation, lawn=args.lawn)
    if args.versions and any(
        len(v) < 12 or not data[k].startswith(v)
        for k, v in zip(("baseline", "world"), args.versions, strict=True)
    ):
        cli.error("Unexpected map version")
    with args.out.open("x", encoding="utf-8") as f:
        print(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False), file=f)
    print(data["pairs"], data["byKind"], data["byScope"])


if __name__ == "__main__":
    main()
