# SPDX-License-Identifier: MIT
"""Find WSP tops above or below the terrain grid, then verify actual support.

From engine/, reuse a fresh full capture and fixed-model survey from the same build:
  node --import tsx scripts/inspection/sitefit/capture.ts JOB/scene -1600 -1152 1600 832 8 --authoring
  node --import tsx scripts/inspection/sitefit/survey.ts JOB/fixed.json
  python3 -B scripts/inspection/sitefit/ground_offsets.py JOB/scene JOB/fixed.json JOB/sites.json
  node --import tsx scripts/inspection/sitefit/groundSupport.ts JOB/sites.json JOB/stands.json

The capture step controls grid.f32 only. This pass casts its own half-metre
rays on the final triangles and samples the mounted fine road grade. Use
--box x z X Z for a half-open subregion on the same lattice. By default,
verify the peak, centre and far end of clusters with at least four samples.
Use --all-points --min-samples 1 to verify every exposed lead. A positive
delta means material above the bed. Never use the bed as proof of contact.
"""

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np
import shapely as sh
from ground_voids import ENGINE, Places, context
from overlap_faces import NAMES, PAINT, ROAD, SOIL, STEP, WALK, kinds, planes
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from void_cover import EYE, Occlusion
from void_faces import Mesh, read


def material(ink):
    """Same turf, brick and paving palette as void_faces.Mesh.find."""
    tag = kinds(ink)
    key = ink.copy().view(">u4").ravel()
    tag[(tag == PAINT) | ((tag == SOIL) & (ink[:, 3] == 4) & (key != 0x99B76104))] = 0
    tag[key == 0xB3AB9200] = WALK
    return tag


def raster(mesh, origin, shape, step):
    """One top source per XZ. Tie at a micron favours paving, then file order."""
    height, width = shape
    n = len(mesh.v)
    top = np.full(height * width, np.iinfo(np.int64).min, dtype=np.int64)
    for start in range(0, n, 16384):
        data = mesh.v[start : start + 16384]
        tag = material(data["ink"])
        k = np.flatnonzero(tag)
        ids = k[mesh.bands[mesh.ends.searchsorted(start + k, side="right")] <= 1] + start
        ids = ids[~np.isin(ids, mesh.backdrop)]
        if not len(ids):
            continue
        p = mesh.v["p"][ids].astype(float)
        normal = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        up = normal[:, 1] > 1e-9
        ids, p = ids[up], p[up]
        mesh.skin[ids] = True
        xy = (p[:, :, ::2] - origin) / step
        lo = np.ceil(xy.min(1)).astype(int).clip(0, [width, height])
        hi = (np.floor(xy.max(1)).astype(int) + 1).clip(0, [width, height])
        size = hi - lo
        counts = size.prod(1)
        ends = counts.cumsum()
        eq = planes(p)
        # Bound temporary storage even for a single unusually long triangle.
        for a in range(0, int(counts.sum()), 600000):
            row = np.arange(a, min(a + 600000, ends[-1]))
            j = ends.searchsorted(row, side="right")
            v, u = np.divmod(row - (ends[j] - counts[j]), size[j, 0])
            u += lo[j, 0]
            v += lo[j, 1]
            inside = np.ones(len(j), bool)
            for side in range(3):
                x, z = xy[j, side].T
                dx, dz = xy[j, side - 1].T - [x, z]
                inside &= dx * (v - z) >= dz * (u - x)
            j, u, v = j[inside], u[inside], v[inside]
            y = eq[j, 0] * (origin[0] + u * step) + eq[j, 1] * (origin[1] + v * step) + eq[j, 2]
            # A signed fixed-point height and a reversible source tie-break.
            hard = tag[ids[j] - start] != SOIL
            score = np.rint(y * 1e6).astype(np.int64) * (2 * n) + hard * n + n - 1 - ids[j]
            np.maximum.at(top, v * width + u, score)
    return top


def leads(mesh, ground, box, step, minimum, counts):
    x, z, X, Z = box
    a, b, c, d = mesh.meta["rect"]
    if not (a <= x < X <= c and b <= z < Z <= d and minimum > 0):
        raise ValueError("Expected a box within the capture and a positive threshold")
    x0, z0, x1, z1 = np.ceil(np.array(box) / step).astype(int)
    width = x1 - x0
    if width <= 0 or z1 <= z0 or width * (z1 - z0) > 32000000:
        raise ValueError("Empty or oversized lattice; narrow --box")
    counts["rays"] = int(width * (z1 - z0))
    top = raster(mesh, [x0 * step, z0 * step], (z1 - z0, width), step)
    batches = []
    for start in range(0, len(top), 250000):
        field = top[start : start + 250000]
        k = np.flatnonzero(field != np.iinfo(np.int64).min)
        counts["land"] += len(k)
        y, r = np.divmod(field[k], 2 * len(mesh.v))
        j, i = np.divmod(start + k, width)
        xz = np.column_stack((x0 + i, z0 + j)) * step
        bed = ground.height(xz)
        y = y * 1e-6
        pick = np.flatnonzero(np.rint(abs(y - bed) * 1e6) >= minimum * 1e6)
        if len(pick):
            batches.append(
                (k[pick] + start, xz[pick], y[pick], bed[pick], len(mesh.v) - 1 - r[pick] % len(mesh.v))
            )
    counts["overThreshold"] = sum(len(t[0]) for t in batches)
    return width, tuple(np.concatenate(seq) for seq in zip(*batches)) if batches else ()


class Cover(Occlusion):
    """Reuse the signed GLB transforms, aprons and secondary WSP geometry.
    Reject a lower candidate hidden from above, not a high overhead canopy.
    """

    def __init__(self, xz, y, bed):
        self.tree = sh.STRtree(sh.points(xz))
        self.xz = xz
        self.lower = y - 0.001
        self.upper = np.maximum(y, bed) + EYE
        self.hidden = np.zeros(len(xz), dtype=bool)

    def add(self, p, source):
        xz = p[:, :, ::2]
        a, b = xz[:, 1] - xz[:, 0], xz[:, 2] - xz[:, 0]
        valid = abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) > 1e-9
        if not valid.any():
            return
        p = p[valid]
        j, i = self.tree.query(sh.polygons(p[:, :, ::2]), predicate="intersects")
        if len(i):
            y = (planes(p[j]) * np.c_[self.xz[i], np.ones(len(i))]).sum(1)
            self.hidden[i[(y >= self.lower[i]) & (y <= self.upper[i])]] = True


def exposed(mesh, places, assets, ground, data, counts, root, *, rejected=None):
    """When requested, retain each dropped ray's first exclusion by input ID."""
    def reject(name, index):
        if rejected is not None:
            for row in data[0][index].tolist():
                rejected.setdefault(row, name)

    _, xz, y, bed, _ = data
    f = ground.frame
    x, z = xz.T
    local = (xz - [f["x"], f["z"]]) / f["cell"]
    i, j = np.floor(local).astype(int).T
    u, v = np.floor(local + 0.5).astype(int).T
    keep = sh.contains_xy(ground.boundary, x, z)
    outside = ~keep
    counts["outside"] = int(outside.sum())
    reject("outside", outside)
    # The water mask can include a bridge. A removed bed may have an authored
    # floor instead. Neither has a credible single terrain reference here.
    for name, mask in (
        ("wetOrCrossing", places.wet[u + v * f["cols"]].astype(bool) | sh.intersects_xy(places.water, x, z)),
        ("building", sh.intersects_xy(places.buildings, x, z)),
        ("cut", places.gaps[i + j * (f["cols"] - 1)].astype(bool)),
    ):
        blocked = keep & mask
        counts[name] = int(blocked.sum())
        reject(name, blocked)
        keep &= ~mask
    ids = np.flatnonzero(keep)
    if len(ids):
        cover = Cover(xz[ids], y[ids], bed[ids])
        cover.secondary(mesh)
        counts["wspOrApron"] = int(cover.hidden.sum())
        if rejected is not None:
            reject("wspOrApron", ids[cover.hidden])
        cover.models(mesh, assets, root)
        counts["fixedModel"] = int(cover.hidden.sum()) - counts["wspOrApron"]
        if rejected is not None:
            reject("fixedModel", ids[cover.hidden])
        ids = ids[~cover.hidden]
    counts["exposed"] = len(ids)
    return tuple(column[ids] for column in data)


def groups(k, width, tag, delta, y, step):
    """Four-neighbours only, no wrapping, no link between opposite offsets,
    across a vertical ledge or between a lawn and the adjacent paving.
    """
    kind = np.where(np.isin(tag, [SOIL, ROAD, STEP]), tag, WALK)
    a, b = [], []
    for offset in (1, width):
        j = np.searchsorted(k, k + offset).clip(max=len(k) - 1)
        edge = (
            (k[j] == k + offset)
            & (kind == kind[j])
            & ((delta > 0) == (delta[j] > 0))
            & (abs(y - y[j]) <= step)
            & (abs(delta - delta[j]) <= step)
        )
        if offset == 1 and width > 1:
            edge &= k // width == k[j] // width
        a.append(np.flatnonzero(edge))
        b.append(j[edge])
    left, right = np.concatenate(a), np.concatenate(b)
    graph = coo_matrix((np.ones(len(left), bool), (left, right)), shape=(len(k), len(k)))
    _, labels = connected_components(graph, directed=False)
    return np.split(np.argsort(labels, kind="stable"), np.bincount(labels).cumsum()[:-1])


def witnesses(ids, xz, delta):
    """Peak, near centre and far end. Never invent a centroid hit in a gap."""
    peak = ids[np.argmax(abs(delta[ids]))]
    points = xz[ids]
    centre = ids[np.argmin(np.square(points - points.mean(0)).sum(1))]
    far = ids[np.argmax(np.square(points - xz[peak]).sum(1))]
    return list(dict.fromkeys([peak, centre, far]))


def regions(mesh, places, ground, data, width, step, min_samples, counts, dense):
    k, xz, y, bed, src = data
    delta = y - bed
    tag = material(mesh.v["ink"][src])
    result = []
    for ids in groups(k, width, tag, delta, y, step):
        if len(ids) < min_samples:
            counts["isolatedSamples"] += len(ids)
            continue
        points = xz[ids]
        probes = []
        peak = ids[np.argmax(abs(delta[ids]))]
        for i in np.r_[peak, ids[ids != peak]] if dense else witnesses(ids, xz, delta):
            probes.append(
                {
                    "point": [float(xz[i, 0]), round(float(y[i]), 6), float(xz[i, 1])],
                    "bed": round(float(bed[i]), 6),
                    "source": mesh.source(src[i]) | {"material": NAMES[tag[i]]},
                }
            )
        median = float(np.median(delta[ids]))
        result.append(
            {
                "samples": len(ids),
                "median": round(median, 6),
                "span": [*points.min(0).tolist(), *points.max(0).tolist()],
                "probes": probes,
            }
        )
    if not result:
        return result
    # A high and broad offset deserves attention. This is only a queue;
    # a valid independent deck can sit many metres above the bed.
    result.sort(key=lambda s: -abs(s["median"]) * s["samples"] ** 0.25)
    peak = np.array([r["probes"][0]["point"][::2] for r in result])
    _, roads = ground.describe(peak)
    points = sh.points(peak)
    near = places.blocks.nearest(points)
    distances = sh.distance(points, places.blocks.geometries[near])
    for row, road, i, d in zip(result, roads, near, distances, strict=True):
        plot = places.plots[i]
        row.update(nearPlot=[plot["key"], plot["name"], round(float(d), 2)], road=road)
    return result


def scan(folder, fixed, box=None, step=0.5, minimum=0.2, min_samples=4, dense=False, root=ENGINE):
    mesh = Mesh(folder)
    assets = read(fixed)
    ground = context(mesh, root, assets)
    places = Places(mesh, root, assets)
    box = box or mesh.meta["rect"]
    if step not in (0.25, 0.5, 1) or not np.isfinite(minimum) or min_samples < 1 or ground.boundary is None:
        raise ValueError("Expected a registered campus, valid lattice and positive sample count")
    counts = Counter()
    width, data = leads(mesh, ground, box, step, minimum, counts)
    sites = []
    if data:
        exposed_data = exposed(mesh, places, assets, ground, data, counts, root)
        if len(exposed_data[0]):
            sites = regions(mesh, places, ground, exposed_data, width, step, min_samples, counts, dense)
    counts.update(sites=len(sites), probes=sum(len(row["probes"]) for row in sites))
    return {
        "schema": 1,
        "capture": mesh.meta,
        "box": list(box),
        "step": step,
        "minimum": minimum,
        "minSamples": min_samples,
        "dense": dense,
        "summary": dict(counts),
        "sites": sites,
        "note": "Half-open XZ. Point is visible WSP. Median = WSP minus terrain in metres. Sample counts are not areas or confirmed defects.",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("capture", type=Path)
    parser.add_argument("fixed", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--box", nargs=4, type=float)
    parser.add_argument("--step", type=float, default=0.5, choices=(0.25, 0.5, 1))
    parser.add_argument("--minimum", type=float, default=0.2, help="absolute offset in metres")
    parser.add_argument("--min-samples", type=int, default=4)
    parser.add_argument("--all-points", action="store_true")
    parser.add_argument("--root", type=Path, default=ENGINE, help="engine owning the captured fixed assets")
    args = parser.parse_args()
    report = scan(
        args.capture,
        args.fixed,
        args.box,
        args.step,
        args.minimum,
        args.min_samples,
        args.all_points,
        args.root,
    )
    with args.out.open("x", encoding="utf-8") as fd:
        json.dump(report, fd, allow_nan=False, ensure_ascii=False, separators=(",", ":"))
        fd.write("\n")
    print(report["summary"])
