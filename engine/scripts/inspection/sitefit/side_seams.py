# SPDX-License-Identifier: MIT
"""Inspect lateral openings at collinear ground seams in capture.ts --authoring.

Two ground triangles can cover every point from above while a low camera
sees right through a slope. Cancel identical XYZ edges first. Then compare
the two interpolated heights over each common span, subtracting real vertical
WSP faces in the same plane. Banded decks, intentional steps, fixed assets
and nearby overlapping solids still need an in-game inspection.
"""

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely as sh
from void_cover import polygons
from void_faces import BATCH, SCALE, Mesh, lattice, read


def vertex_ids(points):
    """Fast path for a campus-sized 0.5 mm integer lattice, lossless fallback."""
    a = points.min((0, 1)).astype("i8")
    b = points.max((0, 1)).astype("i8")
    steps = [int(q).bit_length() for q in b - a]
    if sum(steps) > 63:
        return np.unique(points.reshape(-1, 3), axis=0, return_inverse=True)[1].reshape(-1, 3)
    code = np.zeros(points.shape[:2], "i8")
    for j, bits in enumerate(steps):
        code <<= bits
        code |= points[..., j].astype("i8") - a[j]
    return np.unique(code, return_inverse=True)[1].reshape(-1, 3)


def loose(points):
    """Keep the source addresses of unpaired half edges, not a second mesh."""
    if not len(points):
        return np.empty(0, int)
    verts = vertex_ids(points)
    a, b = verts.ravel(), np.roll(verts, -1, axis=1).ravel()
    keys = (np.minimum(a, b) << 32) | np.maximum(a, b)
    order = np.argsort(keys, kind="stable")
    first = np.r_[0, np.flatnonzero(np.diff(keys[order])) + 1]
    south = (a < b)[order]
    # Duplicate upward copies in the same direction supply no opposite
    # edge. If both orientations exist, overlap.py owns duplicate checks.
    single = np.minimum.reduceat(south, first) == np.maximum.reduceat(south, first)
    return order[first[single]]


def lines(p, q):
    """Canonical directed XZ line and scalar coordinate. No float matching."""
    d = q.astype("i8") - p
    g = np.gcd(abs(d[:, 0]), abs(d[:, 1]))
    if (g == 0).any():
        raise ValueError("empty XZ side")
    d //= g[:, None]
    axis = (abs(d[:, 1]) > abs(d[:, 0])).astype(int)
    backwards = d[np.arange(len(p)), axis] < 0
    d[backwards] *= -1
    offset = d[:, 0] * p[:, 1] - d[:, 1] * p[:, 0]
    return d, offset, axis, backwards


def names(d, offset):
    return np.rec.fromarrays([d[:, 0], d[:, 1], offset], names="dx,dz,k")


def pairs(coords):
    """Start-ordered sweep within each exact line. Long chords may overlap
    several short, reversed neighbours. Keep work linear in actual overlaps.
    """
    d, off, axis, reverse = lines(coords[:, 0, ::2], coords[:, 1, ::2])
    i = np.arange(len(d))
    u = coords[i, 0, axis * 2]
    v = coords[i, 1, axis * 2]
    begin, end = np.minimum(u, v), np.maximum(u, v)
    order = np.lexsort((begin, off, d[:, 1], d[:, 0]))
    if not len(order):
        return
    changes = (off[order][1:] != off[order][:-1]) | np.any(d[order][1:] != d[order][:-1], axis=1)
    ranges = np.r_[0, 1 + np.flatnonzero(changes), len(order)]
    for at in np.flatnonzero(np.diff(ranges) > 1):
        group = order[ranges[at] : ranges[at + 1]]
        active = [{}, {}]
        for a in group:
            k = int(reverse[a])
            lo = int(begin[a])
            active[k][a] = end[a]
            other = active[1 - k]
            expired = []
            for b, stop in other.items():
                if stop <= lo:
                    expired.append(b)
                    continue
                line = (int(d[a, 0]), int(d[a, 1]), int(off[a]))
                yield line, (b, a) if k else (a, b), lo, int(min(stop, end[a]))
            for b in expired:
                del other[b]


def side_axis(line):
    return int(abs(line[1]) > abs(line[0]))


def at(line, t, y):
    dx, dz, k = line
    x, z = ((dx * t - k) / dz, t) if side_axis(line) else (t, (k + dz * t) / dx)
    return np.round(np.array([x, y, z]) / SCALE, 7).tolist()


def gaps(edges, minimum):
    """Use edge profiles, including the case where they cross in the middle."""
    for line, (a, b), low, high in pairs(edges):
        axis = side_axis(line) * 2

        def end(i, axis=axis, low=low, high=high):
            u, v = edges[i]
            slope = (int(v[1]) - int(u[1])) / (int(v[axis]) - int(u[axis]))
            return tuple(u[1] + (t - int(u[axis])) * slope for t in (low, high))

        u, v = end(a), end(b)
        p, q = u[0] - v[0], u[1] - v[1]
        scale = float(np.hypot(*line[:2])) / max(abs(line[0]), abs(line[1]))
        if max(abs(p), abs(q)) * (high - low) * scale < minimum * SCALE**2:
            continue
        # A crossing quad has two disjoint lobes, both need inspection.
        shape = sh.Polygon([(low, u[0]), (high, u[1]), (high, v[1]), (low, v[0])])
        if not shape.is_valid:
            shape = sh.make_valid(shape)
        for region in polygons(shape):
            if region.area * scale >= minimum * SCALE**2:
                yield line, a, b, region, scale


def covers(mesh, wanted):
    """Collect only vertical WSP sections that can close a candidate side."""
    if not wanted:
        return
    table = np.array(sorted(wanted), "i8")
    keys = names(table[:, :2], table[:, 2])
    for start in range(0, len(mesh.v), BATCH):
        tri = lattice(mesh.v["p"][start : start + BATCH])
        a = tri[:, 1, ::2].astype("i8") - tri[:, 0, ::2]
        b = tri[:, 2, ::2].astype("i8") - tri[:, 0, ::2]
        along = a[:, 0] * b[:, 1] == a[:, 1] * b[:, 0]
        loc = np.flatnonzero(along & ((a != 0).any(1) | (b != 0).any(1)))
        loc = loc[mesh.bands[mesh.ends.searchsorted(loc + start, side="right")] <= 1]
        if not len(loc):
            continue
        first = tri[loc, 0, ::2]
        stop = tri[loc, 1 + np.all(a[loc] == 0, axis=1), ::2]
        d, k, axis, _ = lines(first, stop)
        values = names(d, k)
        ids = np.minimum(keys.searchsorted(values), len(keys) - 1)
        for i in np.flatnonzero(keys[ids] == values):
            key = tuple(map(int, table[ids[i]]))
            face = tri[loc[i]]
            # Check the small interval before constructing any polygons.
            if face[:, 1].max() < wanted[key][0] or face[:, 1].min() > wanted[key][1]:
                continue
            sheet = sh.Polygon(face[:, [2 * axis[i], 1]])
            if sheet.area > 0:
                yield key, sheet


def inspect(mesh, minimum):
    ids = mesh.surfaces()
    pts = lattice(mesh.v["p"][ids])
    left = loose(pts)
    parents = ids[left // 3]
    edges = pts.reshape(-1, 3)[np.column_stack([left, left // 3 * 3 + (left + 1) % 3])]
    del pts
    candidates = list(gaps(edges, minimum))
    vertical = {}
    for line, _, _, poly, _ in candidates:
        _, lo, _, hi = poly.bounds
        prev = vertical.get(line, (lo, hi))
        vertical[line] = (min(prev[0], lo), max(prev[1], hi))
    sheets = defaultdict(list)
    for line, face in covers(mesh, vertical):
        sheets[line].append(face)
    panel = {k: sh.union_all(rows) for k, rows in sheets.items()}
    summary = {
        "faces": len(ids),
        "unpaired": len(left),
        "spans": len(candidates),
        "returns": sum(map(len, sheets.values())),
    }
    sites = []
    for line, a, b, poly, scale in candidates:
        if line in panel:
            poly = sh.difference(poly, panel[line], grid_size=0.00001)
        for g in polygons(poly):
            area = g.area * scale / SCALE**2
            if area < minimum:
                continue
            u = sh.point_on_surface(g)
            addresses = [dict(**mesh.source(parents[i]), side=int(left[i] % 3)) for i in (a, b)]
            rings = [
                np.round(np.asarray(loop.coords)[:-1], 5).tolist() for loop in [g.exterior, *g.interiors]
            ]
            span = (g.bounds[2] - g.bounds[0]) * scale / SCALE
            sites.append(
                {
                    "line": line,
                    "loops": rings,
                    "point": at(line, u.x, u.y),
                    "span": round(span, 7),
                    "area": round(area, 9),
                    "meanHeight": round(area / span, 7),
                    "origins": addresses,
                }
            )
    sites.sort(key=lambda r: (-r["area"], r["point"]))
    summary["sites"] = len(sites)
    return summary, sites


def compare(report, old):
    for key in ("schema", "geometry", "source", "rect", "minimum"):
        if report[key] != old[key]:
            raise ValueError(f"Incompatible side reference {key}")
    by_line = defaultdict(list)
    for q in old["sites"]:
        outer, *inner = q["loops"]
        by_line[tuple(q["line"])].append(sh.Polygon(outer, inner))
    cover = {k: sh.union_all(g) for k, g in by_line.items()}
    report["reference"] = old["world"]
    count = 0
    for q in report["sites"]:
        key = tuple(q["line"])
        before = cover.get(key)
        outer, *inner = q["loops"]
        now = sh.Polygon(outer, inner)
        diff = now if before is None else sh.difference(now, before, grid_size=0.00001)
        area = q["area"] * diff.area / now.area
        q["addedArea"] = round(area, 9)
        if area >= report["minimum"]:
            count += 1
            p = sh.point_on_surface(max(polygons(diff), key=lambda g: g.area))
            q["addedPoint"] = at(key, p.x, p.y)
    report["summary"]["added"] = count


def scan(scene, minimum=0.00005, reference=None):
    if not np.isfinite(minimum) or minimum < 1e-9:
        raise ValueError("Invalid side area threshold")
    mesh = Mesh(scene)
    summary, sites = inspect(mesh, minimum)
    m = mesh.meta
    report = {
        "schema": 1,
        "world": m["authoringWorld"],
        "source": m["source"],
        "geometry": m["geometry"],
        "rect": m["rect"],
        "layers": m["layers"],
        "minimum": minimum,
        "summary": summary,
        "sites": sites,
    }
    if reference:
        compare(report, read(reference))
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scene", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--minimum", type=float, default=0.00005)
    parser.add_argument("--reference", type=Path)
    args = parser.parse_args(argv)
    if args.out.exists() or args.out.is_symlink():
        parser.error("Choose a new report path")
    report = scan(args.scene, args.minimum, args.reference)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("x", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        f.write("\n")
    print(report["world"][:12], report["summary"])


if __name__ == "__main__":
    main()
