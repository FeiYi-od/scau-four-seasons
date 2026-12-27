# SPDX-License-Identifier: GPL-3.0-only
"""Locate abrupt differences between rendered asphalt and the R74.4 spline.

Capture from engine/ with node --import tsx scripts/inspection/sitefit/capture.ts
OUT X0 Z0 X1 Z1 2 --authoring --seam-plan (installed) or --relief-plan (before
fan edits). Get the locked input with git show d6991615:web/source/web/pavement.gz
redirected to a new local file. No survey drawing is needed.
Run pavement_review.py OUT PAVEMENT.GZ [--at X Z] [--out REPORT.json].
From engine/, pipe --at X Z --request geometry into the matching Agent command
    npm run -s agent -- campus geometry
Use --request probe with npm run -s agent -- campus probe for physical support.
Compare the returned world or layers with the report before interpreting hits.
Use --at for the nearest dry, fully covered asphalt corner, including a
previous alert which no longer exceeds the threshold. Coordinates are game
metres, Y up. A cluster is evidence to review, never an instruction to move
a bridge, buried road, wall, surface, contact, stair or water boundary.
"""

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely as sh
from entrance_bake import Passage
from game_relief import ENGINE, TARGET
from grade_surface import Grade
from ground import header
from road_recovery import ASPHALT
from road_spline import DATUM, SOURCE, RoadSpline
from scipy.cluster.hierarchy import DisjointSet
from scipy.spatial import cKDTree
from survey import read, sha, write

CAMPUS = ENGINE / "content/campus"
PAVEMENT = "web/source/web/pavement.gz"
FRAME = {
    "x": -1600,
    "z": -1152,
    "width": 3200,
    "height": 1984,
    "stride": 32,
    "cell": 2,
    "cols": 1601,
    "rows": 993,
}
JOIN = 9.0
THRESHOLD = {"peakM": 0.25, "spanM": 0.22, "isolatedM": 1.0, "nearM": 0.04, "coverage": 1 - 1e-8}
NOTICE = (
    "Review only. The historical spline predates deck blending. Compare the actual upper "
    "and lower contacts, crossings, water and original artwork before changing any layer."
)


def validate(meta, frames, atlas, upstream, world=None, staged_relief=None):
    """Pin all parents. A build intermediate must supply both foreign hashes."""
    actual = meta.get("authoringWorld", "")
    if (
        meta.get("format") != 1
        or not isinstance(actual, str)
        or not re.fullmatch("[0-9a-f]{64}", actual)
        or (world is not None and world != actual)
    ):
        raise ValueError("expected the matching authoring world")
    if (
        meta.get("frame") != FRAME
        or frames.get("native") is not False
        or frames.get("geometry") != meta.get("geometry")
    ):
        raise ValueError("different survey or fragment frame")
    x0, z0, x1, z1 = meta["rect"]
    step = meta["step"]
    if (
        not np.isfinite([x0, z0, x1, z1, step]).all()
        or x1 <= x0
        or z1 <= z0
        or step < 0.05
        or [meta["w"], meta["h"]] != [int(np.ceil((x1 - x0) / step)), int(np.ceil((z1 - z0) / step))]
    ):
        raise ValueError("invalid capture rectangle")
    if (
        meta["source"] != atlas["source"]
        or meta["source"] != upstream["rev"]
        or upstream["sources"].get(PAVEMENT) != SOURCE
        or any(meta[k] != atlas[k]["sha256"] for k in ("geometry", "contact", "navigation"))
    ):
        raise ValueError("different pavement revision or source map")
    parents = meta["layers"]
    expected = atlas["layers"]
    if staged_relief is not None:
        if (
            world is None
            or not re.fullmatch("[0-9a-f]{64}", staged_relief)
            or not parents
            or parents[-1]["path"] != TARGET
            or parents[-1]["sha256"] != staged_relief
            or expected[-1]["path"] != TARGET
        ):
            raise ValueError("pin the authoring world and the staged relief digest together")
        parents, expected = parents[:-1], expected[:-1]
    if parents != expected:
        raise ValueError("different installed map layers")


def tape(folder, world=None, staged_relief=None):
    if not (folder / "ordinals.u32").is_file():
        raise ValueError("capture with --authoring and --seam-plan or --relief-plan")
    meta = read(folder / "capture.json")
    frames = read(folder / "fragment-frames.json")
    validate(
        meta,
        frames,
        read(CAMPUS / "atlas.json"),
        read(CAMPUS / "upstream.json"),
        world,
        staged_relief,
    )
    site = Passage(folder)
    post = "pages" in frames
    if (
        (folder / "survey.i16").stat().st_size != FRAME["cols"] * FRAME["rows"] * 2
        or len(site.index) != len(site.blocks)
        or site.grid.size != FRAME["cols"] * FRAME["rows"]
    ):
        raise ValueError("incomplete grid or duplicate fragment")
    for i, (block, frame) in enumerate(zip(site.blocks, site.frames, strict=True)):
        page, chunk, band, fragment, size, count = block
        ids = site.ids[site.rows(i)]
        if (
            not re.fullmatch("[0-9a-f]{16}", page)
            or min(chunk, band, fragment) < 0
            or size < 1
            or count < 1
            or len(frame) != 7
            or frame[0] != size
            or frame[4] <= 0
            or frame[5] < size
            or not np.isfinite(frame[:6]).all()
            or np.any(ids[:-1] >= ids[1:])
            or (not post and ids[-1] >= frame[5])
        ):
            raise ValueError(f"invalid rendered addresses at {page}/{chunk}")
    return site, "installed" if post else "pre-fan"


def masks(folder):
    def bits(name, size):
        data = np.fromfile(folder / name, "u1")
        if len(data) != (size + 7) // 8:
            raise ValueError("invalid terrain mask " + name)
        return np.unpackbits(data, bitorder="little", count=size).astype(bool)

    c, r = FRAME["cols"], FRAME["rows"]
    return bits("water.u8", c * r), bits("gaps.u8", (c - 1) * (r - 1))


def dry(xz, wet, cut):
    """Reject wet nodes even under a possible span. Match JS Math.round."""
    f = FRAME
    u, v = np.moveaxis((xz - [f["x"], f["z"]]) / f["cell"], -1, 0)
    width, height = f["cols"] - 1, f["rows"] - 1
    inside = (u >= 0) & (v >= 0) & (u < width) & (v < height)
    clear = np.zeros_like(inside)
    i, j = u[inside], v[inside]
    clear[inside] = (
        ~wet[(i + 0.5).astype(int) + (width + 1) * (j + 0.5).astype(int)]
        & ~cut[i.astype(int) + width * j.astype(int)]
    )
    return clear.all(axis=1)


def components(points):
    """Exact 9 m centroid connectivity with linear storage even for dense overlaps.

    Every 6 m square has diameter < 9 m. Join two squares iff at least
    one nearest-neighbour query reaches the opposite square. Squares three
    columns or rows apart are already at least 12 m apart.
    """
    buckets = defaultdict(list)
    for i, key in enumerate(np.floor(points / 6).astype(int)):
        buckets[tuple(key)].append(i)
    groups = DisjointSet(buckets)
    for key, ids in buckets.items():
        a, b = key
        tree = None
        for j in range(a, a + 3):
            for k in range(b - 2, b + 3):
                peer = (j, k)
                if peer <= key or peer not in buckets or groups.connected(key, peer):
                    continue
                if tree is None:
                    tree = cKDTree(points[ids])
                if np.any(tree.query(points[buckets[peer]])[0] <= JOIN):
                    groups.merge(key, peer)
    out = defaultdict(list)
    for key, ids in buckets.items():
        out[groups[key]].extend(ids)
    return [np.array(sorted(group)) for group in out.values()]


def scan(site, spline, wet, cut, at=None):
    totals = Counter(rendered=len(site.faces), asphalt=0, up=0, dry=0, covered=0, alerts=0)
    found = []
    bands = np.asarray([b[2] for b in site.blocks])
    sizes = np.asarray([b[4] for b in site.blocks])
    closest = None
    for start in range(0, len(site.faces), 32768):
        raw = site.faces[start : start + 32768]
        ink = raw["ink"].copy().view(">u4").ravel()
        ids = start + np.flatnonzero(ink == int(ASPHALT, 16))
        slots = site.start.searchsorted(ids, "right") - 1
        low = bands[slots] <= 1
        ids, sizes_here = ids[low], sizes[slots[low]]
        if not len(ids):
            continue
        ordinal, original = site.ids[ids], site.faces["face"][ids]
        if np.any((original >= sizes_here) | ((ordinal < sizes_here) & (ordinal != original))):
            raise ValueError("invalid asphalt parent")
        totals["asphalt"] += len(ids)
        xyz = site.faces["p"][ids].astype(float)
        if not np.isfinite(xyz).all():
            raise ValueError("nonfinite pavement coordinates")
        a, b, c = xyz.transpose(1, 0, 2)
        up = np.cross(b - a, c - a)[:, 1] > 1e-5
        clear = up & dry(xyz[:, :, ::2], wet, cut)
        totals["up"] += int(up.sum())
        totals["dry"] += int(clear.sum())
        ids, xyz = ids[clear], xyz[clear]
        if not len(ids):
            continue
        design, w = spline.sample(xyz[:, :, ::2])
        full = (w >= THRESHOLD["coverage"]).all(axis=1)
        totals["covered"] += int(full.sum())
        if not full.any():
            continue
        ids, xyz, design = ids[full], xyz[full], design[full]
        delta = xyz[:, :, 1] - design
        peak = np.max(abs(delta), axis=1)
        select = (peak > THRESHOLD["peakM"]) & (
            (np.ptp(delta, axis=1) > THRESHOLD["spanM"]) | (peak > THRESHOLD["isolatedM"])
        )
        if select.any():
            found.append(ids[select])
        if at is not None:
            dist = np.linalg.norm(xyz[:, :, ::2] - at, axis=-1)
            i, j = np.unravel_index(dist.argmin(), dist.shape)
            item = (float(dist[i, j]), int(ids[i]), int(j))
            if closest is None or item < closest:
                closest = item
    chosen = np.concatenate(found) if found else np.array([], dtype=int)
    totals["alerts"] = len(chosen)
    return chosen, closest, dict(totals)


class Landmarks:
    """The nearest named anchor and the closest source way in game XZ.
    A plan-distance match is not evidence of the contacted vertical layer.
    """

    def __init__(self, meta):
        if sha(ENGINE / "public/campus/navigation.bin.gz") != meta["navigation"]:
            raise ValueError("different navigation source")
        self.roads = header("navigation")["roads"]
        self.lines = sh.STRtree([sh.LineString(row[4]) for row in self.roads])
        self.named = [i for i, r in enumerate(self.roads) if r[1]]
        self.namedLines = sh.STRtree(self.lines.geometries[self.named])
        self.places = read(CAMPUS / "locations.json")
        self.points = np.asarray([row["p"][::2] for row in self.places])

    def way(self, point, idx):
        key, name, _, kind, _ = self.roads[idx]
        line = self.lines.geometries[idx]
        return {
            "id": key,
            "name": name or None,
            "kind": kind,
            "distanceM": round(line.distance(point), 3),
            "alongM": round(line.project(point), 3),
        }

    def nearest(self, xz):
        point = sh.Point(xz)
        closest = self.way(point, min(self.lines.query_nearest(point)))
        distance = np.linalg.norm(self.points - xz, axis=1)
        i = int(distance.argmin())
        place = self.places[i]
        return {
            "nearestSourceWay": closest,
            "nearestNamedWay": self.way(point, self.named[min(self.namedLines.query_nearest(point))])
            if self.named
            else None,
            "nearestLandmark": {
                "id": place["id"],
                "name": place["name"],
                "distanceM": round(float(distance[i]), 3),
            },
        }


def locate(site, spline, grade, landmarks, row, corner):
    block = site.start.searchsorted(row, "right") - 1
    page, chunk, band, fragment, _, _ = site.blocks[block]
    ordinal = int(site.ids[row])
    face = int(site.faces[row]["face"])
    if site.face((page, chunk, fragment, ordinal), derived=True)[1] != row:
        raise ValueError("different pavement face identity")
    # Decode from the signed local lattice for the jump. Keep scan arithmetic
    # on the Float32 tape for reproducible threshold and rank comparisons.
    _, x, y, z, step, _, masked = site.frames[block]
    p = site.faces[row]["p"].astype(float)
    xyz = site.local(block, p) * step + [x, y, z]
    if np.max(abs(p - xyz)) > 0.00013:
        raise ValueError("pavement corners outside the authored lattice")
    pos = xyz[corner]
    xz = pos[::2]
    design, cover = spline.sample(xz)
    if cover < THRESHOLD["coverage"] - 1e-6 or not np.isfinite(design):
        raise ValueError("uncovered pavement corner")
    h = float(grade(pos[None])[0])
    i, j = np.floor((xz - spline.origin) / 2 + 0.5).astype(int)
    knot = spline.origin + 2 * np.array([i, j])
    point = pos.round(5).tolist()
    return dict(
        page=page,
        chunk=chunk,
        fragment=fragment,
        band=band,
        face=face,
        ordinal=ordinal,
        corner=int(corner),
        masked=masked,
        point=point,
        designY=round(float(design), 6),
        bedY=round(h, 6),
        visibleMinusSplineM=round(float(pos[1] - design), 6),
        bedMinusSplineM=round(h - float(design), 6),
        visibleMinusBedM=round(float(pos[1] - h), 6),
        nearestKnot={
            "row": int(j),
            "column": int(i),
            "xz": knot.tolist(),
            "mask": int(spline.mask[j, i]),
            "y": round(float(spline.knots[j, i]) * 0.001 - DATUM, 3),
        },
        geometry={
            "schema": 1,
            "face": {
                "page": page,
                "chunk": chunk,
                "fragment": fragment,
                "level": band,
                "sourceFace": face,
                "revision": site.meta["source"],
            },
        },
        probe={"p": [point[0], round(max(h, point[1]) + 0.013, 6), point[2]], "radius": 3},
        **landmarks.nearest(xz),
    )


def runs(site, ids):
    """Group by capture block and render ordinal. Never renumber clipped faces."""
    blocks = site.start.searchsorted(ids, "right") - 1
    out = []
    for group in np.split(np.arange(len(ids)), np.flatnonzero(np.diff(blocks)) + 1):
        page, chunk, _, fragment, *_ = site.blocks[blocks[group[0]]]
        seq = site.ids[ids[group]].astype(int)
        starts = np.r_[0, np.flatnonzero(np.diff(seq) != 1) + 1]
        ranges = np.c_[seq[starts], np.diff(np.r_[starts, len(seq)])].tolist()
        out.append({"page": page, "chunk": chunk, "fragment": fragment, "ordinalRuns": ranges})
    return out


def summarize(site, spline, grade, landmarks, ids, closest):
    nearest = None
    if closest is not None:
        distance, row, corner = closest
        nearest = locate(site, spline, grade, landmarks, row, corner)
        nearest.update(distanceM=round(distance, 4), cluster=None)
    if not len(ids):
        return [], nearest
    p = site.faces["p"][ids].astype(float)
    design, _ = spline.sample(p[:, :, ::2])
    diff = p[:, :, 1] - design
    bed = grade(p)
    groups = components(p.mean(axis=1)[:, ::2])
    ranked = sorted(groups, key=lambda a: (-np.max(abs(diff[a])), int(a[0])))
    clusters = []
    for rank, group in enumerate(ranked, 1):
        i, j = np.unravel_index(abs(diff[group]).argmax(), (len(group), 3))
        chosen = ids[group]
        focus = locate(site, spline, grade, landmarks, chosen[i], j)
        if nearest is not None and closest[1] in chosen:
            nearest["cluster"] = rank
        pts = p[group][:, :, ::2].reshape(-1, 2)
        clusters.append(
            {
                "rank": rank,
                "faces": len(group),
                "nearSplineFaces": int((abs(diff[group]) < THRESHOLD["nearM"]).any(1).sum()),
                "box": np.r_[pts.min(0), pts.max(0)].round(4).tolist(),
                "maxAbsBedMinusSplineM": round(float(np.max(abs(bed[group] - design[group]))), 6),
                "maxAbsVisibleMinusBedM": round(float(np.max(abs(p[group, :, 1] - bed[group]))), 6),
                "peak": focus,
                "blocks": runs(site, chosen),
            }
        )
    return clusters, nearest


def review(capture, pavement, *, world=None, staged_relief=None, at=None):
    spline = RoadSpline.read(pavement)
    site, stage = tape(capture, world, staged_relief)
    meta = site.meta
    if at is not None:
        x0, z0, x1, z1 = meta["rect"]
        if not (x0 <= at[0] <= x1 and z0 <= at[1] <= z1):
            raise ValueError("query outside capture")
    grade = Grade(capture, FRAME, site.grid.reshape(FRAME["rows"], FRAME["cols"]))
    landmarks = Landmarks(meta)
    ids, closest, counts = scan(site, spline, *masks(capture), at=at)
    clusters, nearest = summarize(site, spline, grade, landmarks, ids, closest)
    files = (
        "capture.json",
        "visible.bin",
        "visible.json",
        "ordinals.u32",
        "fragment-frames.json",
        "survey.i16",
        "road-grade.json",
        "gaps.u8",
        "water.u8",
    )
    return {
        "schema": 1,
        "notice": NOTICE,
        "world": meta["authoringWorld"],
        "stage": stage,
        "frame": FRAME,
        "rect": meta["rect"],
        "source": {
            "revision": meta["source"],
            "pavement": PAVEMENT,
            "sha256": SOURCE,
            "geometry": meta["geometry"],
            "contact": meta["contact"],
            "navigation": meta["navigation"],
            "layers": meta["layers"],
            "landmarks": sha(CAMPUS / "locations.json"),
            "inputs": {name: sha(capture / name) for name in files},
        },
        "criteria": dict(ink=ASPHALT, bands=[0, 1], joinM=JOIN, **THRESHOLD),
        "addressing": (
            "XYZ metres, Y up. Page/chunk, face and corner are zero-based; ordinalRuns are "
            "[first,count] in the captured stage. Nearest landmarks and ways are plan references, "
            "not surface owners. Feed probe to campus probe on the same world."
        ),
        "counts": counts,
        "clusters": clusters,
        "at": at,
        "nearest": nearest,
    }


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("capture", type=Path)
    parser.add_argument("pavement", type=Path, help="pinned web/source/web/pavement.gz")
    parser.add_argument("--world", help="require the full capture world digest")
    parser.add_argument(
        "--staged-relief",
        help="digest of an intermediate relief layer, requires --world and identical parents",
    )
    parser.add_argument(
        "--at",
        type=float,
        nargs=2,
        metavar=("X", "Z"),
        help="also locate the nearest dry, fully covered asphalt corner",
    )
    parser.add_argument("--out", type=Path, help="write a new JSON file instead of standard output")
    parser.add_argument(
        "--request",
        choices=("probe", "geometry"),
        help="only emit the named read-only campus Agent request at the nearest corner",
    )
    args = parser.parse_args()
    if args.request and (args.at is None or args.out):
        parser.error("--request needs --at X Z and writes to standard output")
    try:
        report = review(
            args.capture,
            args.pavement,
            world=args.world,
            staged_relief=args.staged_relief,
            at=args.at,
        )
        if args.request:
            if not report["nearest"]:
                parser.error("no dry, fully covered asphalt corner in this capture")
            print(json.dumps(report["nearest"][args.request], allow_nan=False))
        elif args.out:
            write(args.out, report)
            print(
                f"{report['counts']['alerts']} candidate faces in {len(report['clusters'])} clusters. {NOTICE}",
                file=sys.stderr,
            )
        else:
            print(json.dumps(report, ensure_ascii=False, allow_nan=False))
    except (OSError, ValueError, TypeError, IndexError, KeyError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
